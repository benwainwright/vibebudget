import { createMcpHandler } from '@modelcontextprotocol/server';
import { Hono } from 'hono';
import { type SignInCheck, findAccessTokenPerson } from '#src/app/require-sign-in.ts';
import { HttpStatus } from '#src/http-status.ts';
import { log } from '#src/log.ts';
import { findOrigin, buildResourceMetadataAddress } from '#src/oauth/addresses.ts';
import { readBearer } from '#src/routes/context.ts';
import { type McpCaller, createMcpServer } from './mcp-server.ts';

interface McpRoutesInput extends SignInCheck {
  callApi: McpCaller['callApi'];
}

export function createMcpRoutes({ callApi, ...check }: McpRoutesInput) {
  return new Hono().all('/mcp', async (request) => {
    const token = readBearer(request.req.header('authorization'));
    const access = await findAccessTokenPerson(token, check);
    if (!access) {
      const challenge = `Bearer resource_metadata="${buildResourceMetadataAddress(findOrigin(request))}"`;
      return request.json({ error: 'Not signed in' }, HttpStatus.Unauthorized, { 'WWW-Authenticate': challenge });
    }
    const caller = { access, token, origin: findOrigin(request), callApi };
    const handler = createMcpHandler(() => createMcpServer(caller), {
      onerror: (error) => {
        log.warn({ area: 'mcp', error: error.message }, 'MCP request refused');
      },
    });
    return handler.fetch(request.req.raw);
  });
}
