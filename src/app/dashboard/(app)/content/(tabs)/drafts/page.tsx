import Link from 'next/link';
import { getIndex, getPost, CHANNELS, CHANNEL_LABEL, CHANNEL_CODE, type IndexRow, type ContentPost, type ChannelKey } from '@/lib/content';
import { demoOn } from '@/lib/ops/demo';
import { Card, Empty, ago, linkProps } from '@/components/dashboard/ui';
import { mediaLink } from '@/lib/mediaLink';
import { queueSlots } from '@/lib/slots';
import { FUNNEL } from '@/config/funnel';
import { DeleteDraftButton } from '../../DeleteDraftButton';
import { ScheduleAllButton } from '../../QueueButtons';
import { DraftGrid, type DraftCard } from '../../DraftGrid';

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
 * next free day, oldest first, as small cards (DraftGrid); opening one shows the video and a tab per channel. The
 * rest are loose ideas.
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

  const cards: DraftCard[] = ready.map((r, i) => {
    const p = posts[i];
    const at = slots[i];
    const texts = p ? CHANNELS.map((c) => captionOf(p, c)) : [];
    return {
      id: r.id, n: i + 1, kind: r.kind, src: src(r), studio: r.source === 'studio', added: ago(r.createdAt),
      // No idea written (a video uploaded straight into a post): name it by its first caption line.
      title: r.idea || texts.find((t) => t.trim())?.trim().split('\n')[0].slice(0, 120) || 'Untitled',
      at: at?.toISOString(), when: at ? fmt(at) : undefined, usTime: at ? time(at, US) : undefined, ownerTime: at ? time(at, TZ) : undefined,
      channels: CHANNELS.map((c, k) => ({
        key: c, label: CHANNEL_LABEL[c], code: CHANNEL_CODE[c].toUpperCase(), on: p ? p.channels[c].enabled : !!r.channels[c] && r.channels[c] !== 'off',
        text: texts[k] ?? '', firstComment: c === 'linkedin' ? p?.channels.linkedin.firstComment || undefined : undefined,
      })),
    };
  });

  return (
    <>
      <section aria-label="Ready to schedule" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-sm font-medium text-white/80">Ready to schedule <span className="text-white/55 tabular-nums">{ready.length}</span></h2>
            <p className="text-[12px] text-white/60 mt-1">Lined up one a day from the next free day, oldest first. Open one to watch it, read each channel’s caption and schedule it. Nothing goes out until you do.</p>
          </div>
          {queue.length > 1 && <ScheduleAllButton items={queue} />}
        </div>

        {ready.length === 0 && <Card><Empty>No finished drafts waiting. Videos sent from the studio land here with their captions.</Empty></Card>}

        {cards.length > 0 && <DraftGrid items={cards} />}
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
