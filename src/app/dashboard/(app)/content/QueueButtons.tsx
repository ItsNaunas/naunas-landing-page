'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { scheduleContent } from '../../actions';

/** The red (blocking) items from a refused schedule, so the reason shows without opening the post. */
const reds = (issues?: { level: string; text: string }[]) => { const b = (issues ?? []).filter((i) => i.level === 'block').map((i) => i.text); return b.length ? ` ${b.join(' ')}` : ''; };

/** Content → Drafts: schedule one waiting draft for the day it is lined up for, without opening it. */
export function ScheduleDraftButton({ id, at, label }: { id: string; at: string; label: string }) {
  const [busy, start] = useTransition();
  const [err, setErr] = useState('');
  const router = useRouter();
  return (
    <span className="flex flex-col gap-1">
      <button type="button" disabled={busy}
        onClick={() => start(async () => { setErr(''); const r = await scheduleContent(id, at, true); if (r.error) setErr(`${r.error}${reds(r.issues)}`); else router.refresh(); })}
        className="rounded-lg bg-[#F2613F] px-3 py-2 text-sm font-medium text-[#0C0C0C] hover:bg-[#ff7553] disabled:opacity-50">{busy ? 'Scheduling…' : `Schedule for ${label}`}</button>
      {err && <span role="alert" className="text-xs text-rose-300">{err} Open the draft to sort it.</span>}
    </span>
  );
}

/** Content → Drafts: schedule every waiting draft in order, one a day. Stops at the first one that can't go. */
export function ScheduleAllButton({ items }: { items: { id: string; at: string; idea: string }[] }) {
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState('');
  const router = useRouter();
  return (
    <span className="flex flex-col items-end gap-1">
      <button type="button" disabled={busy}
        onClick={() => {
          if (!window.confirm(`Schedule all ${items.length} drafts, one a day, at the times shown?`)) return;
          start(async () => {
            setMsg('');
            let done = 0;
            let notes = 0;
            for (const it of items) {
              const r = await scheduleContent(it.id, it.at, true);
              if (r.error) { setMsg(`${done} scheduled. Stopped at “${it.idea.slice(0, 40)}”: ${r.error}${reds(r.issues)}`); return router.refresh(); }
              done++;
              notes += (r.issues ?? []).filter((i) => i.level === 'warn').length;
            }
            setMsg(`${done} scheduled.${notes ? ` Went ahead with ${notes} warning${notes === 1 ? '' : 's'}; they are on each post’s page.` : ''}`);
            router.refresh();
          });
        }}
        className="rounded-lg bg-white/[0.08] hover:bg-white/[0.14] px-3 py-2 text-sm disabled:opacity-50">{busy ? 'Scheduling…' : `Schedule all ${items.length}, one a day`}</button>
      {msg && <span role="status" className="text-xs text-white/70 max-w-sm text-right">{msg}</span>}
    </span>
  );
}
