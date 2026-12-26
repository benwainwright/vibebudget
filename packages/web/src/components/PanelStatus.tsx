import { Loading } from '#src/components/Loading.tsx';
import { LoadFailed } from '#src/components/LoadFailed/LoadFailed.tsx';
import { Alert } from 'antd';

interface PanelStatusProperties {
  readonly error: Error | null | undefined;
  readonly missing?: boolean;
}

export function PanelStatus({ error, missing }: PanelStatusProperties) {
  if (error) {
    return <LoadFailed what="your budget" />;
  }
  if (missing === true) {
    return <Alert type="warning" title="That category no longer exists." />;
  }
  return <Loading />;
}
