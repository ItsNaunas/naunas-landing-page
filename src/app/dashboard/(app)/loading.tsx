'use client';

import { usePathname } from 'next/navigation';
import { GenericSkeleton, TodaySkeleton, LeadsSkeleton, MoneySkeleton, PostSkeleton } from '@/components/dashboard/Skeletons';

// Skeleton while a page's live data loads (each page calls several APIs), shaped like the page being opened so
// nothing jumps when it lands. Pages under a tab bar have their own (tabs)/loading.tsx and keep the tabs on screen.
export default function Loading() {
  const path = usePathname();
  if (path === '/dashboard') return <TodaySkeleton />;
  if (path === '/dashboard/leads') return <LeadsSkeleton />;
  if (path.startsWith('/dashboard/money')) return <MoneySkeleton />;
  if (/^\/dashboard\/content\/[^/]+$/.test(path) && !['performance', 'keywords', 'newsletter'].includes(path.split('/').pop()!)) return <PostSkeleton />;
  return <GenericSkeleton />;
}
