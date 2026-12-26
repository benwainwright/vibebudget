import { Client, StreamableHTTPClientTransport, type ClientOptions, type ElicitResult } from '@modelcontextprotocol/client';
import { onTestFinished } from 'vitest';
import type { TestApp } from './test-app.ts';

export type Reply = (message: string) => ElicitResult;

interface ConnectInput {
  app: TestApp['app'];
  token: string;
  reply?: Reply;
  options?: ClientOptions;
}

export const MCP_ADDRESS = 'http://localhost/api/mcp';

export async function connectMcp({ app, token, reply, options }: ConnectInput) {
  const client = new Client(
    { name: 'test', version: '1' },
    { versionNegotiation: { mode: 'auto' }, capabilities: reply ? { elicitation: { form: {} } } : {}, ...options },
  );
  if (reply) {
    client.setRequestHandler('elicitation/create', (request) => Promise.resolve(reply(request.params.message)));
  }
  const transport = new StreamableHTTPClientTransport(new URL(MCP_ADDRESS), {
    requestInit: { headers: { authorization: `Bearer ${token}` } },
    fetch: (input, init) => Promise.resolve(app.request(input, init)),
  });
  await client.connect(transport);
  onTestFinished(() => client.close());
  const use = async (name: string, arguments_: Record<string, unknown> = {}) => {
    const { content, isError = false } = await client.callTool({ name, arguments: arguments_ });
    const [first] = content;
    return { isError, text: first?.type === 'text' ? first.text : '' };
  };
  const read = async <Body>(name: string, arguments_?: Record<string, unknown>): Promise<Body> => {
    const { isError, text } = await use(name, arguments_);
    if (isError) {
      throw new Error(`${name} failed: ${text}`);
    }
    return JSON.parse(text) as Body;
  };
  return { client, use, read };
}
