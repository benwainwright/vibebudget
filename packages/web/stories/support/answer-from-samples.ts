import { HttpStatus, replyTo } from './sample-replies.ts';

type Fetch = typeof globalThis.fetch;

const isForApi = ({ origin, pathname }: URL) => origin === location.origin && pathname.startsWith('/api/');

export const answerFromSamples =
  (reallyFetch: Fetch): Fetch =>
  (input, init) => {
    const { url, method } = new Request(input, init);
    const address = new URL(url);
    if (!isForApi(address)) {
      return reallyFetch(input, init);
    }
    const reply = replyTo(method, address);
    return Promise.resolve(
      reply === undefined
        ? Response.json({ error: `Storybook has no sample for ${method} ${address.pathname}` }, { status: HttpStatus.NotFound })
        : Response.json(reply),
    );
  };
