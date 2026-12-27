import { Button } from 'antd';
import { Notice } from '#src/components/core/Notice.tsx';
import { reloadAfresh } from '#src/lib/reload-afresh.ts';

interface FailedProperties {
  readonly title: string;
}

export function Failed({ title }: FailedProperties) {
  return (
    <Notice
      type="error"
      showIcon
      title={title}
      description="Reloading usually fixes this."
      action={
        <Button size="small" onClick={() => void reloadAfresh()}>
          Reload
        </Button>
      }
    />
  );
}
