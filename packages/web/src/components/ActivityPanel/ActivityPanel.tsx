import type { ReportActivityFilter } from '#src/queries/report-queries.ts';
import { SlideIn } from '#src/components/SlideIn/SlideIn.tsx';
import { Activity } from './Activity/Activity.tsx';

export interface ActivityOf extends Omit<ReportActivityFilter, 'categoryIds'> {
  title: string;
  categories: { readonly id: string | null; readonly name: string }[];
}

interface ActivityPanelProperties {
  readonly of: ActivityOf | null;
  readonly onClose: () => void;
}

export function ActivityPanel({ of, onClose }: ActivityPanelProperties) {
  return (
    <SlideIn open={of !== null} title={of?.title} onClose={onClose} width={560}>
      {of && <Activity of={of} />}
    </SlideIn>
  );
}
