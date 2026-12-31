import { BadRequestError } from '#src/errors.ts';
import type { Tool } from './tool.ts';
import type { ToolArguments, ToolInput } from './tool-input.ts';

interface ApiRequestInput {
  tool: Tool;
  input: ToolInput;
  args: ToolArguments;
  origin: string;
  token: string;
}

const PATH_STEPS = new Set(['.', '..']);

function encodePathPart(value: string): string {
  if (PATH_STEPS.has(value)) {
    throw new BadRequestError(`“${value}” isn’t an id`);
  }
  return encodeURIComponent(value);
}

const pickGiven = (values: ToolArguments, names: readonly string[]) => Object.entries(values).filter(([name]) => names.includes(name));

function buildContent({ tool, input, args }: ApiRequestInput): { type: string; body: string } | null {
  if (tool.upload !== undefined) {
    return { type: 'text/csv', body: String(args[tool.upload]) };
  }
  return tool.body ? { type: 'application/json', body: JSON.stringify(Object.fromEntries(pickGiven(args, input.bodyNames))) } : null;
}

export function buildApiRequest(call: ApiRequestInput): Request {
  const { tool, input, args, origin, token } = call;
  const values = new Map(Object.entries(args));
  const path = tool.path.replaceAll(/:(\w+)/g, (_match, name: string) => encodePathPart(String(values.get(name))));
  const url = new URL(`/api${path}`, origin);
  for (const [name, value] of pickGiven(args, input.queryNames)) {
    url.searchParams.set(name, String(value));
  }
  const content = buildContent(call);
  const headers = new Headers({ authorization: `Bearer ${token}` });
  if (content !== null) {
    headers.set('content-type', content.type);
  }
  return new Request(url.href, {
    method: tool.method,
    headers,
    ...(content && { body: content.body }),
  });
}
