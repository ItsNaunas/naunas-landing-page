import Link from 'next/link';
import { getIndex, getPost, CHANNELS, CHANNEL_LABEL, type IndexRow, type ContentPost, type ChannelKey } from '@/lib/content';
import { demoOn } from '@/lib/ops/demo';
import { Card, Empty, Badge, ago, linkProps } from '@/components/dashboard/ui';
import { mediaLink } from '@/lib/mediaLink';
import { queueSlots } from '@/lib/slots';
import { FUNNEL } from '@/config/funnel';
import { DeleteDraftButton } from '../../DeleteDraftButton';
import { ScheduleDraftButton, ScheduleAllButton } from '../../QueueButtons';

export const dynamic = 'force-dynamic';

const TZ = FUNNEL.ownerTz;
const US = FUNNEL.content.usTz;
const fmt = (d: Date, tz = TZ) => d.toLocaleString('en-GB', { timeZone: tz, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const time = (d: Date, tz: string) => d.toLocaleTimeString('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit' });

/** A draft with media and a channel on (or a studio drop): everything is there, it only needs a day. */
const isReady = (r: IndexRow) => r.status === 'draft' && (r.source === 'studio' || (!!r.kind && Object.values(r.channels).some((s) => s && s !== 'off')));

const captionOf = (p: ContentPost, c: ChannelKey) => (c === 'linkedin' ? p.channels.linkedin.text : c === 'instagram' ? p.channels.instagram.caption : p.channels.tiktok.caption) ?? '';

/**
 * Content → Drafts: every draft in one place. The ready ones (video + captions) are lined up one a day from the
 * next free day, oldest first, with the video and all three captions readable here; the rest are loose ideas.
 */
export default async function Drafts() {
  const rows = demoOn() ? [] : await getIndex().catch(() => [] as IndexRow[]);
  const ready = rows.filter(isReady).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).slice(0, 14);
  const loose = rows.filter((r) => r.status === 'draft' && !isReady(r));
  const taken = rows.filter((r) => r.status !== 'draft' && CHANNELS.some((c) => r.channels[c] && r.channels[c] !== 'off')).map((r) => new Date(r.when));
  const slots = queueSlots(taken, ready.length, FUNNEL.content.defaultTimes, US);
  const posts = await Promise.all(ready.map((r) => getPost(r.id).catch(() => null)));
  const src = (r: IndexRow) => { try { return r.media ? mediaLink(r.media, 4 * 3600).replace(FUNNEL.site, '') : undefined; } catch { return undefined; } };
  const queue = ready.flatMap((r, i) => (slots[i] ? [{ id: r.id, at: slots[i].toISOString(), idea: r.idea || 'Untitled' }] : []));

  return (
    <>
      <section aria-label="Ready to schedule" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-medium text-white/80">Ready to schedule <span className="text-white/55 tabular-nums">{ready.length}</span></h2>
            <p className="text-[12px] text-white/60 mt-1">Lined up one a day from the next free day, oldest first. Watch each one and read its captions here, then schedule it. Nothing goes out until you do.</p>
          </div>
          {queue.length > 1 && <ScheduleAllButton items={queue} />}
        </div>

        {ready.length === 0 && <Card><Empty>No finished drafts waiting. Videos sent from the studio land here with their captions.</Empty></Card>}

        {ready.map((r, i) => {
          const p = posts[i];
          const at = slots[i];
          const m = src(r);
          return (
            <article key={r.id} className="rounded-2xl border border-[#F2613F]/25 bg-[#141414] p-4 flex flex-col md:flex-row gap-4 min-w-0">
              <div className="w-full max-w-[200px] md:w-[180px] shrink-0 self-start">
                <div className="relative aspect-[9/16] rounded-xl bg-black overflow-hidden">
                  {m && (r.kind === 'image'
                    ? <img src={m} alt="" className="absolute inset-0 size-full object-cover" />
                    : <video src={`${m}#t=0.5`} controls playsInline preload="metadata" className="absolute inset-0 size-full object-contain" />)}
                </div>
              </div>
              <div className="flex-1 min-w-0 flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-white/[0.08] size-6 grid place-items-center text-xs font-semibold tabular-nums">{i + 1}</span>
                  {r.source === 'studio' && <Badge tone="accent">From the studio</Badge>}
                  <span className="text-[11px] text-white/55">added {ago(r.createdAt)}</span>
                </div>
                <p className="text-[15px] font-medium text-white/90 line-clamp-2">{r.idea || 'Untitled'}</p>
                <div className="flex flex-wrap items-start gap-3">
                  {at
                    ? <ScheduleDraftButton id={r.id} at={at.toISOString()} label={fmt(at)} />
                    : <span className="text-xs text-white/60">No free day in the next month.</span>}
                  <Link href={`/dashboard/content/${r.id}`} className="rounded-lg bg-white/[0.06] hover:bg-white/[0.12] px-3 py-2 text-sm">Open to edit or pick a time</Link>
                  <DeleteDraftButton id={r.id} label={r.idea || 'Untitled'} />
                </div>
                {at && <p className="text-[11px] text-white/55 -mt-1">{time(at, US)} US East, {time(at, TZ)} your time.</p>}
                {p ? (
                  <div className="grid lg:grid-cols-3 gap-3">
                    {CHANNELS.map((c) => {
                      const on = p.channels[c].enabled;
                      const text = captionOf(p, c);
                      return (
                        <details key={c} open className="rounded-xl border border-white/[0.07] bg-black/20 min-w-0">
                          <summary className="px-3 py-2 text-xs font-medium text-white/75 cursor-pointer flex items-center justify-between gap-2">
                            <span>{CHANNEL_LABEL[c]}</span>
                            <span className="font-normal text-white/50 tabular-nums">{on ? `${text.length} characters` : 'off'}</span>
                          </summary>
                          <div className="px-3 pb-3 max-h-72 overflow-y-auto">
                            {text ? <p className="text-[12.5px] leading-relaxed text-white/75 whitespace-pre-wrap break-words">{text}</p> : <p className="text-xs text-white/50 italic">No caption yet.</p>}
                            {c === 'linkedin' && p.channels.linkedin.firstComment && (
                              <p className="mt-3 pt-3 border-t border-white/[0.07] text-[12px] text-white/65 whitespace-pre-wrap break-words"><span className="text-white/50">First comment: </span>{p.channels.linkedin.firstComment}</p>
                            )}
                          </div>
                        </details>
                      );
                    })}
                  </div>
                ) : <p className="text-xs text-white/55">Captions didn’t load. Open the draft to read them.</p>}
              </div>
            </article>
          );
        })}
      </section>

      <Card title={`Ideas and unfinished drafts · ${loose.length}`} pad={false}>
        {loose.length ? (
          <ul className="divide-y divide-white/[0.05]">
            {loose.map((r) => (
              <li key={r.id} className="flex items-center gap-2 pr-3">
                <Link href={`/dashboard/content/${r.id}`} className="flex-1 min-w-0 px-5 py-2.5 flex items-center gap-3 hover:bg-white/[0.02]">
                  <span className="text-xs text-white/60 w-[92px] shrink-0 tabular-nums">{ago(r.createdAt)}</span>
                  <span className={`flex-1 min-w-0 truncate text-[13px] ${r.idea ? 'text-white/85' : 'text-white/55 italic'}`}>{r.idea || 'Empty draft'}</span>
                  <span className="hidden sm:inline text-[11px] text-white/50 shrink-0">{r.kind ? 'has media, no channel on' : 'no video yet'}</span>
                </Link>
                {r.inspiration && <a href={r.inspiration.url} {...linkProps} className="shrink-0 rounded-md px-2 py-1.5 text-xs text-[#ff8a6d] hover:text-white" title="Watch the post that inspired this">Inspo{r.inspiration.label ? ` ${r.inspiration.label}` : ''} ↗</a>}
                <DeleteDraftButton id={r.id} label={r.idea || 'Empty draft'} />
              </li>
            ))}
          </ul>
        ) : <Empty>No loose drafts.</Empty>}
      </Card>
    </>
  );
}
