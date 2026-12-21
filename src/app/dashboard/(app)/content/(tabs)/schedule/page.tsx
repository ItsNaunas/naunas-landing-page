import Link from 'next/link';
import { getIndex, CHANNELS, CHANNEL_LABEL, CHANNEL_CODE, type IndexRow, type ChannelStatus } from '@/lib/content';
import { demoOn } from '@/lib/ops/demo';
import { Card, Empty, Badge } from '@/components/dashboard/ui';
import { queueSlots } from '@/lib/slots';
import { FUNNEL } from '@/config/funnel';

export const dynamic = 'force-dynamic';

const TZ = FUNNEL.ownerTz;
const US = FUNNEL.content.usTz;
const dayKey = (t: string | number | Date) => new Date(t).toLocaleDateString('en-CA', { timeZone: TZ });
const clock = (t: string | Date, tz: string = TZ) => new Date(t).toLocaleTimeString('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit' });
const DOT: Record<ChannelStatus, string> = {
  off: 'bg-white/10', ready: 'bg-white/40', scheduled: 'bg-sky-400', publishing: 'bg-amber-300', posted: 'bg-emerald-400', failed: 'bg-rose-400', held: 'bg-amber-400', drafted: 'bg-violet-400',
};
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

type Entry = { id: string; at: string; title: string; kind: 'scheduled' | 'posted' | 'overdue' | 'queued'; row: IndexRow };
const TONE: Record<Entry['kind'], string> = {
  scheduled: 'border-sky-400/40 bg-sky-400/10 text-sky-100',
  posted: 'border-emerald-400/30 bg-emerald-400/[0.08] text-emerald-100',
  overdue: 'border-rose-400/50 bg-rose-400/10 text-rose-100',
  queued: 'border-dashed border-white/25 bg-transparent text-white/65',
};
const KIND_LABEL: Record<Entry['kind'], string> = { scheduled: 'Scheduled', posted: 'Posted', overdue: 'Overdue', queued: 'Draft, not scheduled' };

const isReady = (r: IndexRow) => r.status === 'draft' && (r.source === 'studio' || (!!r.kind && Object.values(r.channels).some((s) => s && s !== 'off')));

/**
 * Content → Schedule: a month calendar (the owner's time zone) of what is scheduled and what went out, plus the
 * finished drafts pencilled in on the days Drafts has lined them up for (dashed: nothing sends until scheduled).
 */
export default async function Schedule({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const today = dayKey(Date.now());
  const asked = (await searchParams).m;
  const [y, mo] = (/^\d{4}-(0[1-9]|1[0-2])$/.test(asked ?? '') ? asked! : today.slice(0, 7)).split('-').map(Number);
  const key = (yy: number, mm: number, dd: number) => new Date(Date.UTC(yy, mm - 1, dd)).toISOString().slice(0, 10);
  const monthKey = (yy: number, mm: number) => key(yy, mm, 1).slice(0, 7);
  const first = new Date(Date.UTC(y, mo - 1, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const daysIn = new Date(Date.UTC(y, mo, 0)).getUTCDate();
  const cells = Array.from({ length: Math.ceil((lead + daysIn) / 7) * 7 }, (_, i) => key(y, mo, i - lead + 1));
  const inMonth = (k: string) => k.slice(0, 7) === monthKey(y, mo);

  const rows = demoOn() ? [] : await getIndex().catch(() => [] as IndexRow[]);
  const live = rows.filter((r) => r.status !== 'draft');
  const ready = rows.filter(isReady).sort((a, b) => a.createdAt.localeCompare(b.createdAt)).slice(0, 14);
  const taken = live.filter((r) => CHANNELS.some((c) => r.channels[c] && r.channels[c] !== 'off')).map((r) => new Date(r.when));
  const slots = queueSlots(taken, ready.length, FUNNEL.content.defaultTimes, US);

  const entries: Entry[] = [
    ...live.map((r): Entry => ({
      id: r.id, at: r.when, title: r.idea || 'Untitled', row: r,
      kind: r.status === 'scheduled' ? (Date.parse(r.when) < Date.now() - 10 * 60_000 ? 'overdue' : 'scheduled') : 'posted',
    })),
    ...ready.flatMap((r, i): Entry[] => (slots[i] ? [{ id: r.id, at: slots[i].toISOString(), title: r.idea || 'Untitled draft', row: r, kind: 'queued' }] : [])),
  ].sort((a, b) => a.at.localeCompare(b.at));
  const onDay = (k: string) => entries.filter((e) => dayKey(e.at) === k);
  const upcoming = entries.filter((e) => e.kind === 'scheduled' || e.kind === 'overdue');
  const queued = entries.filter((e) => e.kind === 'queued');
  const monthDays = cells.filter(inMonth);
  const title = first.toLocaleDateString('en-GB', { timeZone: 'UTC', month: 'long', year: 'numeric' });
  const nav = (d: number) => `/dashboard/content/schedule?m=${monthKey(y, mo + d)}`;
  const dots = (r: IndexRow) => CHANNELS.filter((c) => r.channels[c] && r.channels[c] !== 'off');

  return (
    <>
      <Card pad={false}>
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 md:px-5 py-3 border-b border-white/[0.06]">
          <h2 className="text-base font-medium">{title}</h2>
          <div className="flex items-center gap-1.5">
            <Link href={nav(-1)} aria-label="Previous month" className="rounded-lg bg-white/[0.06] hover:bg-white/[0.12] px-2.5 py-1.5 text-sm">←</Link>
            <Link href="/dashboard/content/schedule" className="rounded-lg bg-white/[0.06] hover:bg-white/[0.12] px-2.5 py-1.5 text-sm">Today</Link>
            <Link href={nav(1)} aria-label="Next month" className="rounded-lg bg-white/[0.06] hover:bg-white/[0.12] px-2.5 py-1.5 text-sm">→</Link>
          </div>
        </div>

        {/* Month grid (tablet and up) */}
        <div className="hidden md:block">
          <div className="grid grid-cols-7 border-b border-white/[0.06]">
            {WEEKDAYS.map((d) => <p key={d} className="px-2 py-1.5 text-[11px] font-medium text-white/55">{d}</p>)}
          </div>
          <div className="grid grid-cols-7">
            {cells.map((k) => {
              const list = onDay(k);
              return (
                <div key={k} className={`min-h-[104px] border-b border-r border-white/[0.05] [&:nth-child(7n)]:border-r-0 p-1.5 flex flex-col gap-1 ${inMonth(k) ? '' : 'opacity-35'} ${k === today ? 'bg-[#F2613F]/[0.08]' : ''}`}>
                  <p className={`text-[11px] tabular-nums ${k === today ? 'font-semibold text-[#ff8a6d]' : 'text-white/55'}`}>{Number(k.slice(8))}{k === today ? ' · today' : ''}</p>
                  {list.map((e, i) => (
                    <Link key={e.id + i} href={e.kind === 'queued' ? '/dashboard/content/drafts' : `/dashboard/content/${e.id}`} title={`${KIND_LABEL[e.kind]}: ${e.title}`}
                      className={`rounded-md border px-1.5 py-1 text-[11px] leading-tight hover:brightness-125 ${TONE[e.kind]}`}>
                      <span className="tabular-nums font-medium">{clock(e.at)}</span> <span className="line-clamp-2">{e.title}</span>
                    </Link>
                  ))}
                </div>
              );
            })}
          </div>
        </div>

        {/* Agenda (phone): only the days with something on */}
        <ul className="md:hidden divide-y divide-white/[0.05]">
          {monthDays.filter((k) => onDay(k).length || k === today).map((k) => (
            <li key={k} className={`px-4 py-3 flex gap-3 ${k === today ? 'bg-[#F2613F]/[0.08]' : ''}`}>
              <p className="w-14 shrink-0 text-xs text-white/65">{new Date(`${k}T00:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric' })}</p>
              <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                {onDay(k).length === 0 && <p className="text-xs text-white/50">Nothing on today.</p>}
                {onDay(k).map((e, i) => (
                  <Link key={e.id + i} href={e.kind === 'queued' ? '/dashboard/content/drafts' : `/dashboard/content/${e.id}`} className={`rounded-md border px-2 py-1.5 text-xs ${TONE[e.kind]}`}>
                    <span className="tabular-nums font-medium">{clock(e.at)}</span> {e.title}
                  </Link>
                ))}
              </div>
            </li>
          ))}
        </ul>

        <p className="px-4 md:px-5 py-2.5 text-[11px] text-white/60 flex flex-wrap gap-x-4 gap-y-1">
          {(['scheduled', 'posted', 'overdue', 'queued'] as Entry['kind'][]).map((k) => (
            <span key={k} className="flex items-center gap-1.5"><span className={`inline-block size-2.5 rounded-sm border ${TONE[k]}`} />{KIND_LABEL[k]}</span>
          ))}
          <span className="ml-auto">Times are yours ({TZ.split('/')[1].replace(/_/g, ' ')}).</span>
        </p>
      </Card>

      <div className="grid lg:grid-cols-2 gap-3 md:gap-4">
        <Card title={`Scheduled · ${upcoming.length}`} pad={false}>
          {upcoming.length ? (
            <ul className="divide-y divide-white/[0.05]">
              {upcoming.map((e) => (
                <li key={e.id}>
                  <Link href={`/dashboard/content/${e.id}`} className="px-5 py-3 flex items-center gap-3 hover:bg-white/[0.02]">
                    <span className="w-[108px] shrink-0 text-xs text-white/70 tabular-nums">
                      {new Date(e.at).toLocaleDateString('en-GB', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' })}<br />
                      <span className="text-white/50">{clock(e.at)} · {clock(e.at, US)} ET</span>
                    </span>
                    <span className="flex-1 min-w-0 truncate text-[13px] text-white/85">{e.title}</span>
                    <span className="hidden sm:flex gap-2 shrink-0">
                      {dots(e.row).map((c) => (
                        <span key={c} className="flex items-center gap-1 text-[11px] text-white/55" title={`${CHANNEL_LABEL[c]}: ${e.row.channels[c]}`}>
                          <span className={`size-1.5 rounded-full ${DOT[e.row.channels[c]!]}`} />{CHANNEL_CODE[c].toUpperCase()}
                        </span>
                      ))}
                    </span>
                    {e.kind === 'overdue' && <Badge tone="bad">Overdue</Badge>}
                  </Link>
                </li>
              ))}
            </ul>
          ) : <Empty>Nothing scheduled yet. Schedule the finished drafts from the Drafts tab.</Empty>}
        </Card>

        <Card title={`Drafts lined up, not scheduled · ${queued.length}`} pad={false} action={queued.length ? <Link href="/dashboard/content/drafts" className="text-xs text-[#ff8a6d] hover:text-white">Open Drafts →</Link> : undefined}>
          {queued.length ? (
            <ul className="divide-y divide-white/[0.05]">
              {queued.map((e) => (
                <li key={e.id}>
                  <Link href="/dashboard/content/drafts" className="px-5 py-3 flex items-center gap-3 hover:bg-white/[0.02]">
                    <span className="w-[108px] shrink-0 text-xs text-white/60 tabular-nums">{new Date(e.at).toLocaleDateString('en-GB', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' })} · {clock(e.at)}</span>
                    <span className="flex-1 min-w-0 truncate text-[13px] text-white/75">{e.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <Empty>No finished drafts waiting.</Empty>}
        </Card>
      </div>
    </>
  );
}
