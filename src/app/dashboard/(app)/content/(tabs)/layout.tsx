import { SectionHeader } from '@/components/dashboard/Tabs';
import { newContentPost } from '@/app/dashboard/actions';
import { attention } from '@/lib/ops/attention';
import { getIndex } from '@/lib/content';
import { demoOn } from '@/lib/ops/demo';

export default async function ContentLayout({ children }: { children: React.ReactNode }) {
  const a = await attention();
  // Finished drafts waiting for a day (studio drops, or media with a channel on): the Drafts tab's counter.
  const ready = demoOn() ? 0 : (await getIndex().catch(() => [])).filter((r) => r.status === 'draft' && (r.source === 'studio' || (!!r.kind && Object.values(r.channels).some((c) => c && c !== 'off')))).length;
  return (
    <>
      <SectionHeader title="Content"
        action={<form action={newContentPost}><button className="rounded-lg bg-[#F2613F] px-4 py-2 text-sm font-medium text-[#0C0C0C] hover:bg-[#ff7553]">+ New post</button></form>}
        tabs={[
          { href: '/dashboard/content', label: 'Plan', badge: a.content },
          { href: '/dashboard/content/drafts', label: 'Drafts', badge: ready },
          { href: '/dashboard/content/schedule', label: 'Schedule' },
          { href: '/dashboard/content/performance', label: 'Performance' },
          { href: '/dashboard/content/keywords', label: 'Keyword DMs' },
          // All three MailerLite sequences plus the weekly newsletter live here, so "Email" rather than "Newsletter".
          { href: '/dashboard/content/newsletter', label: 'Email' },
        ]} />
      {children}
    </>
  );
}
