import { Alert, Skeleton } from 'antd';

interface PanelStatusProperties {
  readonly error: Error | null | undefined;
  readonly missing?: boolean;
}

export function PanelStatus({ error, missing }: PanelStatusProperties) {
  if (error) {
    return <Alert type="error" title={error.message} />;
  }
  if (missing === true) {
    return <Alert type="warning" title="That category no longer exists." />;
  }
  return <Skeleton active />;
}
