import { declareResponseEtag } from '#src/app/answer-not-modified.ts';
import { type Context, Hono } from 'hono';
import { HttpStatus } from '#src/http-status.ts';
import type { SignedIn } from '#src/routes/people.ts';
import { buildMcpAddress, findOrigin, RESOURCE_METADATA_PATH } from './addresses.ts';

function describeResource(request: Context) {
  const origin = findOrigin(request);
  return request.json(
    {
      resource: buildMcpAddress(origin),
      resource_name: 'Budget',
      authorization_servers: [origin],
      bearer_methods_supported: ['header'],
    },
    HttpStatus.Ok,
  );
}

function describeSignIn(request: Context) {
  const origin = findOrigin(request);
  return request.json(
    {
      issuer: origin,
      authorization_endpoint: `${origin}/connect`,
      token_endpoint: `${origin}/api/oauth/token`,
      registration_endpoint: `${origin}/api/oauth/register`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none'],
      authorization_response_iss_parameter_supported: true,
    },
    HttpStatus.Ok,
  );
}

export const createDiscoveryRoutes = () =>
  new Hono<SignedIn>()
    .get(RESOURCE_METADATA_PATH, declareResponseEtag, describeResource)
    .get(`${RESOURCE_METADATA_PATH}/api/mcp`, declareResponseEtag, describeResource)
    .get('/.well-known/oauth-authorization-server', declareResponseEtag, describeSignIn);
