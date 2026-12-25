import type { ReportActivityFilter } from '../../queries/queries.ts';
import { SlideIn } from '../SlideIn/SlideIn.tsx';
import { Activity } from './Activity/Activity.tsx';

export interface ActivityOf extends Omit<ReportActivityFilter, 'categoryIds'> {
  title: string;
  categories: { id: string | null; name: string }[];
}

export function ActivityPanel({ of, onClose }: { of: ActivityOf | null; onClose: () => void }) {
  return (
    <SlideIn open={of !== null} title={of?.title} onClose={onClose} width={560}>
      {of && <Activity of={of} />}
    </SlideIn>
  );
}
