import { Button } from 'antd';
import { Notice } from '#src/components/core/Notice.tsx';
import { ApiError } from '#src/api/api-error.ts';
import { useTryAgain } from './useTryAgain.ts';

interface LoadFailedProperties {
  readonly what: string;
  readonly error?: unknown;
}

const FIRST_SERVER_FAULT = 500;

const findReasonToShow = (error: unknown) => (error instanceof ApiError && error.status < FIRST_SERVER_FAULT ? error.message : undefined);

export function LoadFailed({ what, error }: LoadFailedProperties) {
  const { isTrying, tryAgain } = useTryAgain();
  return (
    <Notice
      type="error"
      showIcon
      description={findReasonToShow(error)}
      title={`Couldn’t load ${what}`}
      action={
        <Button size="small" loading={isTrying} onClick={tryAgain}>
          Try again
        </Button>
      }
    />
  );
}
