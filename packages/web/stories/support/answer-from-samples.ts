import { findChosenReply } from './chosen-replies.ts';
import { Refusal } from './refusal.ts';
import { HttpStatus, findReply } from './sample-replies.ts';

type Fetch = (...request: Parameters<typeof globalThis.fetch>) => ReturnType<typeof globalThis.fetch>;

const isForApi = ({ origin, pathname }: URL) => origin === location.origin && pathname.startsWith('/api/');

function answerTo(method: string, address: URL): Response {
  const asked = `${method} ${address.pathname}`;
  const reply = findChosenReply(asked, address) ?? findReply(method, address);
  if (reply instanceof Refusal) {
    return Response.json(reply.answer, { status: HttpStatus.BadRequest });
  }
  return reply === undefined
    ? Response.json({ error: `Storybook has no sample for ${asked}` }, { status: HttpStatus.NotFound })
    : Response.json(reply);
}

export const answerFromSamples =
  (reallyFetch: Fetch): Fetch =>
  (input, init) => {
    const { url, method } = new Request(input, init);
    const address = new URL(url);
    return isForApi(address) ? Promise.resolve(answerTo(method, address)) : reallyFetch(input, init);
  };
