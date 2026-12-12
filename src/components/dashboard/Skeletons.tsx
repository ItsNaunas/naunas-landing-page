// Loading skeletons shaped like the real pages, so nothing jumps when the data lands. Used by the loading.tsx
// files: (app)/loading picks by path (Today, Leads, Money, a post), each (tabs) folder shows TabBody under its
// tab bar. Pulse is delayed 150 ms so fast loads never flash grey.

const B = 'rounded-2xl bg-white/[0.045] animate-pulse [animation-delay:150ms]';
const Line = ({ w = 'w-full', h = 'h-3' }: { w?: string; h?: string }) => <div className={`rounded-md bg-white/[0.06] ${w} ${h}`} />;

function Shell({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="flex flex-col gap-6" aria-busy="true" aria-live="polite"><span className="sr-only">{label}</span>{children}</div>;
}

const Title = ({ sub = true }: { sub?: boolean }) => (
  <div className="flex flex-col gap-2"><div className={`${B} h-8 w-64`} />{sub && <div className={`${B} h-4 w-80 max-w-full rounded-lg`} />}</div>
);

const Kpis = () => (
  <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 md:gap-4">{[0, 1, 2, 3].map((i) => (
    <div key={i} className={`${B} h-32 p-5 flex flex-col gap-3`}><Line w="w-24" /><Line w="w-16" h="h-7" /><Line w="w-20" /></div>
  ))}</div>
);

/** A card holding list rows: what most dashboard sections are. */
export const Rows = ({ n = 5, className = '' }: { n?: number; className?: string }) => (
  <div className={`${B} divide-y divide-white/[0.04] ${className}`}>{Array.from({ length: n }, (_, i) => (
    <div key={i} className="px-5 py-3.5 flex items-center gap-3"><div className="size-7 rounded-full bg-white/[0.06] shrink-0" /><div className="flex-1 flex flex-col gap-2"><Line w={i % 2 ? 'w-2/3' : 'w-1/2'} /><Line w="w-1/3" h="h-2.5" /></div><Line w="w-14" h="h-6" /></div>
  ))}</div>
);

export function GenericSkeleton() {
  return (
    <Shell label="Loading">
      <Title />
      <Kpis />
      <div className="grid lg:grid-cols-3 gap-3 md:gap-4"><Rows n={6} className="lg:col-span-2" /><Rows n={4} /></div>
    </Shell>
  );
}

/** Today: greeting, four numbers, "Needs you" list, then the contact list and activity. */
export function TodaySkeleton() {
  return (
    <Shell label="Loading Today">
      <Title />
      <Kpis />
      <div className="flex flex-col gap-3"><div className={`${B} h-4 w-32 rounded-lg`} /><Rows n={5} /></div>
      <div className="grid lg:grid-cols-3 gap-3 md:gap-4"><Rows n={5} className="lg:col-span-2" /><Rows n={3} /></div>
    </Shell>
  );
}

/** Leads: header, view chips and search, then the long list. */
export function LeadsSkeleton() {
  return (
    <Shell label="Loading leads">
      <Title sub={false} />
      <div className="flex flex-wrap gap-2">{[20, 24, 20, 28].map((w, i) => <div key={i} className={`${B} h-8 rounded-full`} style={{ width: `${w * 4}px` }} />)}<div className={`${B} h-8 w-56 rounded-lg ml-auto`} /></div>
      <Rows n={9} />
    </Shell>
  );
}

/** Money: four numbers, a chart, then invoices. */
export function MoneySkeleton() {
  return (
    <Shell label="Loading money">
      <Title sub={false} />
      <Kpis />
      <div className={`${B} h-56`} />
      <Rows n={5} />
    </Shell>
  );
}

/** A single post in the composer: video on one side, the channel boxes on the other. */
export function PostSkeleton() {
  return (
    <Shell label="Loading post">
      <div className={`${B} h-8 w-72`} />
      <div className="grid lg:grid-cols-[minmax(0,1fr)_360px] gap-4">
        <div className="flex flex-col gap-3">{[0, 1, 2].map((i) => <div key={i} className={`${B} h-40`} />)}</div>
        <div className={`${B} h-[420px]`} />
      </div>
    </Shell>
  );
}

/** The body under a tab bar (Content, Outreach, Pipeline, System): the header and tabs stay on screen. */
export function TabBodySkeleton() {
  return (
    <Shell label="Loading">
      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">{[0, 1, 2].map((i) => <div key={i} className={`${B} h-28`} />)}</div>
      <Rows n={6} />
    </Shell>
  );
}
