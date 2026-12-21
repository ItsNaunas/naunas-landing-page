'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { DeleteDraftButton } from './DeleteDraftButton';
import { ScheduleDraftButton } from './QueueButtons';

export type DraftCard = {
  id: string; n: number; title: string; kind?: 'video' | 'image'; src?: string; studio: boolean; added: string;
  /** The day it is lined up for: ISO time, the owner's-zone label, and the two clock times. */
  at?: string; when?: string; usTime?: string; ownerTime?: string;
  channels: { key: string; label: string; code: string; on: boolean; text: string; firstComment?: string }[];
};

/**
 * Content → Drafts: finished drafts as small cards to scan (video, name, day, where it posts). Clicking one opens
 * the whole post: the video to watch, one tab per channel with its caption, and the schedule button.
 * Cards never load their video (each is 100 MB+ served whole through /m/); only the opened one does.
 */
export function DraftGrid({ items }: { items: DraftCard[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const [tab, setTab] = useState(0);
  const cur = items.find((i) => i.id === open) ?? null;

  useEffect(() => {
    if (!cur) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null); };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [cur]);

  const live = cur?.channels.filter((c) => c.on) ?? [];
  const shown = live[Math.min(tab, Math.max(live.length - 1, 0))];

  return (
    <>
      <ul className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
        {items.map((d) => (
          <li key={d.id} className="min-w-0">
            <button type="button" onClick={() => { setTab(0); setOpen(d.id); }} aria-haspopup="dialog"
              className="group w-full text-left rounded-2xl border border-white/[0.08] bg-[#141414] hover:border-[#F2613F]/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#F2613F] p-2.5 flex flex-col gap-2.5">
              <span className="relative block aspect-[4/5] rounded-xl bg-black overflow-hidden">
                {d.src && (d.kind === 'image'
                  ? <img src={d.src} alt="" className="absolute inset-0 size-full object-cover" />
                  : <span aria-hidden className="absolute inset-0 grid place-items-center bg-gradient-to-b from-white/[0.06] to-black"><span className="rounded-full bg-white/10 size-11 grid place-items-center text-lg text-white/80">▶</span></span>)}
                <span className="absolute top-2 left-2 rounded-full bg-black/70 size-6 grid place-items-center text-xs font-semibold tabular-nums">{d.n}</span>
                {d.studio && <span className="absolute top-2 right-2 rounded-full bg-[#F2613F] px-2 py-0.5 text-[10px] font-semibold text-[#0C0C0C]">Studio</span>}
              </span>
              <span className="text-[13px] font-medium text-white/90 line-clamp-2 min-h-[2.6em]">{d.title}</span>
              <span className="text-[12px] text-white/70 tabular-nums">{d.when ?? 'No free day yet'}</span>
              <span className="flex items-center justify-between gap-2">
                <span className="flex flex-wrap gap-1">
                  {d.channels.filter((c) => c.on).map((c) => <span key={c.key} className="rounded-md bg-white/[0.07] px-1.5 py-0.5 text-[10px] font-medium text-white/70">{c.code}</span>)}
                </span>
                <span className="text-[11px] text-[#ff8a6d] group-hover:text-white shrink-0">Open →</span>
              </span>
            </button>
          </li>
        ))}
      </ul>

      {cur && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/70 p-0 md:p-6" onClick={() => setOpen(null)}>
          <div role="dialog" aria-modal="true" aria-label={cur.title} onClick={(e) => e.stopPropagation()}
            className="w-full md:max-w-4xl max-h-[92vh] overflow-y-auto rounded-t-2xl md:rounded-2xl border border-white/10 bg-[#121212] p-4 md:p-5 flex flex-col md:flex-row gap-5">
            <div className="w-full max-w-[220px] md:w-[240px] md:max-w-none shrink-0 self-center md:self-start">
              <div className="relative aspect-[9/16] rounded-xl bg-black overflow-hidden">
                {cur.src && (cur.kind === 'image'
                  ? <img src={cur.src} alt="" className="absolute inset-0 size-full object-cover" />
                  : <video key={cur.id} src={`${cur.src}#t=0.5`} controls playsInline preload="metadata" className="absolute inset-0 size-full object-contain" />)}
              </div>
            </div>

            <div className="flex-1 min-w-0 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] text-white/55">Draft {cur.n}{cur.studio ? ' · from the studio' : ''} · added {cur.added}</p>
                  <h3 className="text-base font-medium text-white/90 mt-1">{cur.title}</h3>
                </div>
                <button type="button" onClick={() => setOpen(null)} aria-label="Close" className="shrink-0 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] size-8 grid place-items-center text-white/70">✕</button>
              </div>

              <div className="flex flex-wrap items-start gap-3">
                {cur.at && cur.when
                  ? <ScheduleDraftButton id={cur.id} at={cur.at} label={cur.when} />
                  : <span className="text-xs text-white/60">No free day in the next month.</span>}
                <Link href={`/dashboard/content/${cur.id}`} className="rounded-lg bg-white/[0.06] hover:bg-white/[0.12] px-3 py-2 text-sm">Edit or pick another time</Link>
              </div>
              {cur.usTime && <p className="text-[11px] text-white/55 -mt-1">{cur.usTime} US East, {cur.ownerTime} your time.</p>}

              {live.length ? (
                <div className="rounded-xl border border-white/[0.07] bg-black/20 min-w-0">
                  <div role="tablist" aria-label="Where it posts" className="flex gap-1 border-b border-white/[0.07] px-2">
                    {live.map((c, i) => (
                      <button key={c.key} type="button" role="tab" aria-selected={c.key === shown?.key} onClick={() => setTab(i)}
                        className={`relative px-3 py-2.5 text-sm ${c.key === shown?.key ? 'text-white' : 'text-white/60 hover:text-white/80'}`}>
                        {c.label}
                        {c.key === shown?.key && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-[#F2613F]" />}
                      </button>
                    ))}
                  </div>
                  {shown && (
                    <div role="tabpanel" className="p-3 md:p-4">
                      <p className="text-[11px] text-white/50 tabular-nums mb-2">{shown.text.length} characters</p>
                      {shown.text
                        ? <p className="text-[13px] leading-relaxed text-white/80 whitespace-pre-wrap break-words">{shown.text}</p>
                        : <p className="text-xs text-white/50 italic">No caption yet.</p>}
                      {shown.firstComment && (
                        <p className="mt-3 pt-3 border-t border-white/[0.07] text-[12px] text-white/65 whitespace-pre-wrap break-words"><span className="text-white/50">First comment: </span>{shown.firstComment}</p>
                      )}
                    </div>
                  )}
                </div>
              ) : <p className="text-xs text-white/55">No channel is switched on for this draft.</p>}

              <div className="flex justify-end"><DeleteDraftButton id={cur.id} label={cur.title} /></div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
