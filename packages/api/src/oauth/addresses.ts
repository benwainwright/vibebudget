import type { Context } from 'hono';
import { publicUrl } from '#src/routes/context.ts';

const MCP_PATH = '/api/mcp';

export const originOf = (request: Context): string =>
  new URL(publicUrl(request.req.url, request.req.header('x-forwarded-proto'))).origin;

export const mcpAddress = (origin: string): string => `${origin}${MCP_PATH}`;

export const RESOURCE_METADATA_PATH = '/.well-known/oauth-protected-resource';

export const resourceMetadataAddress = (origin: string): string =>
  `${origin}${RESOURCE_METADATA_PATH}${MCP_PATH}`;
