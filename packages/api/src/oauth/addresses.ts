import type { Context } from 'hono';
import { resolvePublicUrl } from '#src/routes/context.ts';

const MCP_PATH = '/api/mcp';

export const findOrigin = (request: Context): string =>
  new URL(resolvePublicUrl(request.req.url, request.req.header('x-forwarded-proto'))).origin;

export const buildMcpAddress = (origin: string): string => `${origin}${MCP_PATH}`;

export const RESOURCE_METADATA_PATH = '/.well-known/oauth-protected-resource';

export const buildResourceMetadataAddress = (origin: string): string => `${origin}${RESOURCE_METADATA_PATH}${MCP_PATH}`;
