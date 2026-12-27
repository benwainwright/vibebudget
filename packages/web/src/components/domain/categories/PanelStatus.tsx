import { Loading } from '#src/components/core/Loading.tsx';
import { LoadFailed } from '#src/components/core/LoadFailed/LoadFailed.tsx';
import { Notice } from '#src/components/core/Notice.tsx';

interface PanelStatusProperties {
  readonly error: Error | null | undefined;
  readonly missing?: boolean;
}

export function PanelStatus({ error, missing }: PanelStatusProperties) {
  if (error) {
    return <LoadFailed what="your budget" />;
  }
  if (missing === true) {
    return <Notice type="warning" title="That category no longer exists." />;
  }
  return <Loading />;
}
