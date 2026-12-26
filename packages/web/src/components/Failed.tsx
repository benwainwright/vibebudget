import { Alert, Button } from 'antd';
import { reloadAfresh } from '#src/lib/reload-afresh.ts';

interface FailedProperties {
  readonly title: string;
}

export function Failed({ title }: FailedProperties) {
  return (
    <Alert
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
