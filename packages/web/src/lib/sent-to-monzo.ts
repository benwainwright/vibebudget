import { unwrap } from '#src/api/unwrap.ts';
import { client } from '#src/api/client.ts';
import { notifyError } from '#src/notify/notify.ts';

export const browser = {
  go: (url: string) => {
    location.assign(url);
  },
};

export async function wasSentToMonzo(): Promise<boolean> {
  try {
    const { link } = await unwrap(
      client.bank.links.$post({ json: { redirectOrigin: location.origin } }),
    );
    browser.go(link);
    return true;
  } catch (error) {
    notifyError(error);
    return false;
  }
}
