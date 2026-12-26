import { Skeleton } from 'antd';

interface LoadingProperties {
  readonly rows?: number;
}

const USUAL_ROWS = 3;

export function Loading({ rows = USUAL_ROWS }: LoadingProperties) {
  return <Skeleton active paragraph={{ rows }} />;
}
