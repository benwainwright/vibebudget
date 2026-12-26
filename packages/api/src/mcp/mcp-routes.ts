import { createMcpHandler } from '@modelcontextprotocol/server';
import { type Context, Hono } from 'hono';
import { type SignInCheck, personOfAccessToken } from '#src/app/require-sign-in.ts';
import { HttpStatus } from '#src/http-status.ts';
import { log } from '#src/log.ts';
import { bearer, publicUrl } from '#src/routes/context.ts';
import { Approvals } from './approval.ts';
import { type McpCaller, mcpServer } from './mcp-server.ts';

interface McpRoutesInput extends SignInCheck {
  callApi: McpCaller['callApi'];
}

export const originOf = (request: Context): string => new URL(publicUrl(request.req.url, request.req.header('x-forwarded-proto'))).origin;

export function mcpRoutes({ callApi, ...check }: McpRoutesInput) {
  const approvals = new Approvals(check);
  return new Hono().all('/mcp', async (request) => {
    const token = bearer(request.req.header('authorization'));
    const access = await personOfAccessToken(token, check);
    if (!access) {
      return request.json({ error: 'Not signed in' }, HttpStatus.Unauthorized);
    }
    const budget = await check.budgetOf(access.person);
    const caller = { access, budget, token, origin: originOf(request), approvals, callApi };
    const handler = createMcpHandler(() => mcpServer(caller), {
      onerror: (error) => {
        log.warn({ area: 'mcp', error: error.message }, 'MCP request refused');
      },
    });
    return handler.fetch(request.req.raw);
  });
}
