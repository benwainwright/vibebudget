import { Alert, Button } from 'antd';
import { reloadAfresh } from '../../lib/reload-afresh.ts';

export function Failed({ title }: { title: string }) {
  return (
    <Alert
      type="error"
      showIcon
      title={title}
      description="Reloading usually fixes this."
      action={
        <Button size="small" onClick={reloadAfresh}>
          Reload
        </Button>
      }
    />
  );
}
