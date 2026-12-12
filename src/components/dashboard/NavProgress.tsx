'use client';

import { useEffect, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useLinkStatus } from 'next/link';

// Instant feedback on a slow line: a thin orange bar across the top from the moment any in-app link is clicked
// (or a button calls busy()), finishing when the new page arrives. It only shows if the wait passes 120 ms, so
// fast navigations never flash. Mounted once in the dashboard layout, inside Suspense (useSearchParams).

const EVENT = 'naunas:busy';
const DONE = 'naunas:idle';
/** Start the top bar by hand, for things that aren't link clicks (a button saving and refreshing the page). */
export const busy = () => window.dispatchEvent(new Event(EVENT));
/** Finish it: the same page was refreshed, so there's no route change to end it. */
export const idle = () => window.dispatchEvent(new Event(DONE));

export function NavProgress() {
  const path = usePathname();
  const search = useSearchParams();
  const [state, setState] = useState<'idle' | 'loading' | 'done'>('idle');

  // The route changed: the new page is here. (Adjusted during render, React's pattern for reacting to a prop change.)
  const route = `${path}?${search}`;
  const [lastRoute, setLastRoute] = useState(route);
  if (route !== lastRoute) {
    setLastRoute(route);
    if (state === 'loading') setState('done');
  }
  useEffect(() => {
    if (state === 'idle') return;
    const t = setTimeout(() => setState('idle'), state === 'done' ? 350 : 25_000);
    return () => clearTimeout(t);
  }, [state]);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a');
      if (!a || !a.href || a.hasAttribute('download') || (a.target && a.target !== '_self')) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || (url.pathname === location.pathname && url.search === location.search)) return;
      setState('loading');
    };
    const start = () => setState('loading');
    const finish = () => setState((s) => (s === 'loading' ? 'done' : s));
    document.addEventListener('click', onClick, true);
    window.addEventListener(EVENT, start);
    window.addEventListener(DONE, finish);
    return () => { document.removeEventListener('click', onClick, true); window.removeEventListener(EVENT, start); window.removeEventListener(DONE, finish); };
  }, []);

  if (state === 'idle') return null;
  return (
    <div aria-hidden className="fixed top-0 inset-x-0 z-[60] h-[3px] pointer-events-none">
      <div className={`h-full origin-left bg-[#F2613F] shadow-[0_0_8px_#F2613F] ${state === 'loading' ? 'animate-[navgrow_12s_cubic-bezier(.1,.8,.2,1)_120ms_both]' : 'scale-x-100 opacity-0 transition-[opacity,transform] duration-300'}`} />
      <style>{'@keyframes navgrow{from{transform:scaleX(0)}to{transform:scaleX(.9)}}'}</style>
    </div>
  );
}

/** Goes inside a <Link>: a small spinner that shows while that link's page is loading. */
export function LinkSpinner({ className = '' }: { className?: string }) {
  const { pending } = useLinkStatus();
  return <span aria-hidden className={`size-3.5 rounded-full border-2 border-white/25 border-t-[#F2613F] animate-spin transition-opacity delay-100 ${pending ? 'opacity-100' : 'opacity-0'} ${className}`} />;
}

/** Goes inside a tab <Link>: the orange underline appears under the clicked tab straight away, pulsing until it loads. */
export function TabPending() {
  const { pending } = useLinkStatus();
  return pending ? <span aria-hidden className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-[#F2613F]/70 animate-pulse" /> : null;
}
