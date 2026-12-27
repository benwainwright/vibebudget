import {
  Client,
  StreamableHTTPClientTransport,
  type ClientOptions,
} from '@modelcontextprotocol/client';
import { onTestFinished } from 'vitest';
import type { TestApp } from './test-app.ts';

interface ConnectInput {
  app: TestApp['app'];
  token: string;
  options?: ClientOptions;
}

export const MCP_ADDRESS = 'http://localhost/api/mcp';

export async function connectMcp({ app, token, options }: ConnectInput) {
  const client = new Client(
    { name: 'test', version: '1' },
    { versionNegotiation: { mode: 'auto' }, ...options },
  );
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
