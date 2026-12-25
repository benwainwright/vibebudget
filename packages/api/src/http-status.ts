export const HttpStatus = {
  Ok: 200,
  Created: 201,
  NotModified: 304,
  BadRequest: 400,
  Unauthorized: 401,
  Forbidden: 403,
  NotFound: 404,
  Conflict: 409,
  Gone: 410,
  TooManyRequests: 429,
  ServerError: 500,
  BadGateway: 502,
} as const;
