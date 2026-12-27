import { Skeleton } from 'antd';

interface LoadingProperties {
  readonly rows?: number;
}

const USUAL_ROWS = 3;

export function Loading({ rows = USUAL_ROWS }: LoadingProperties) {
  return (
    <div role="status" aria-label="Loading">
      <div aria-hidden>
        <Skeleton active paragraph={{ rows }} />
      </div>
    </div>
  );
}
