import { SpokenOnly } from '#src/components/core/SpokenOnly/SpokenOnly.tsx';
import { Typography } from 'antd';

export function ClientSteps() {
  return (
    <>
      <Typography.Text>
        Monzo lets you use your own account with apps through a “client” that you make. It’s free and takes a couple of minutes.
      </Typography.Text>
      <ol style={{ margin: 0, paddingInlineStart: 20 }}>
        <li>
          Sign in at{' '}
          <Typography.Link href="https://developers.monzo.com" target="_blank" rel="noreferrer">
            developers.monzo.com
            <SpokenOnly> (opens in a new tab)</SpokenOnly>
          </Typography.Link>{' '}
          with your Monzo email, and allow access in the Monzo app.
        </li>
        <li>Open Clients and make a new OAuth client. Any name will do.</li>
        <li>
          Set its redirect URL to{' '}
          <Typography.Text code copyable style={{ wordBreak: 'break-all' }}>
            {`${location.origin}/bank/callback`}
          </Typography.Text>
        </li>
        <li>Set Confidentiality to Confidential, and save it.</li>
        <li>Open it again, and copy its client ID and secret here.</li>
      </ol>
    </>
  );
}
