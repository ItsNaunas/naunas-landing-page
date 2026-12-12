import { TabBodySkeleton } from '@/components/dashboard/Skeletons';

// Switching tabs: the section title and tab bar (layout.tsx) stay put, only the body shows a skeleton.
export default function Loading() {
  return <TabBodySkeleton />;
}
