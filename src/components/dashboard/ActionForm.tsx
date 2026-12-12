'use client';

import { useEffect, useRef, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { busy, idle } from './NavProgress';

/**
 * A <form> for dashboard buttons that call a server action. The button you pressed shows a spinner (its label
 * hidden, so it keeps its width) and the others grey out, so a tick can't be sent twice; the top bar runs too.
 * When the action finishes, only this page's data is refreshed (router.refresh), not a full reload: a reload re-ran
 * every API call on the page and felt frozen on a slow line. (2026-10-21 a full reload was added because the Today
 * tab kept the old screen after a save; e2e re-checked 2026-12-11 with the refresh. If a screen goes stale again,
 * pass reload to that form.)
 */
export function ActionForm({ action, className, children, reload = false }: { action: (form: FormData) => Promise<unknown>; className?: string; children: React.ReactNode; reload?: boolean }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  // The pressed button keeps its spinner until the refreshed page has landed (the transition ends), not just the action.
  const pressed = useRef<HTMLElement | null>(null);
  const faded = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (pending || !pressed.current) return;
    pressed.current.removeAttribute('data-busy');
    pressed.current = null;
    // A row that's still on screen after the refresh (e.g. Undo, or the save failed) comes back to full strength.
    if (faded.current) { faded.current.style.opacity = ''; faded.current = null; }
    idle();
  }, [pending]);
  return (
    <form className={className} aria-busy={pending}
      onSubmit={(e) => {
        e.preventDefault();
        if (pending) return;
        const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
        const form = new FormData(e.currentTarget, submitter);
        // Instant tick: a list item fades straight away (the refresh then removes it).
        const item = e.currentTarget.closest<HTMLElement>('[data-item]');
        if (item && submitter?.textContent?.match(/Done|Sent|Connected|Request sent|Accepted|Nudged|Approve|Skip|Drop|replied|Undo/i)) { item.style.opacity = '0.35'; faded.current = item; }
        submitter?.setAttribute('data-busy', '');
        pressed.current = submitter;
        busy();
        start(async () => {
          await action(form);
          if (reload) { window.location.reload(); return; }
          router.refresh();
        });
      }}>
      <fieldset disabled={pending} className={`contents ${pending ? '[&_button:not([data-busy])]:opacity-50 [&_button]:cursor-wait' : ''}`}>{children}</fieldset>
    </form>
  );
}
