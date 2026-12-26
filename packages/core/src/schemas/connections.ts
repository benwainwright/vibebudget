import { z } from 'zod';

const MAX_PARAMETER_LENGTH = 4000;
const CHALLENGE_LENGTH = 43;

const parameter = z.string().min(1).max(MAX_PARAMETER_LENGTH);

export const connectionRequestSchema = z.object({
  response_type: z.literal('code'),
  client_id: parameter,
  redirect_uri: parameter,
  code_challenge: z.string().length(CHALLENGE_LENGTH),
  code_challenge_method: z.literal('S256'),
  state: z.string().max(MAX_PARAMETER_LENGTH).optional(),
});

export type ConnectionRequest = z.infer<typeof connectionRequestSchema>;

export const connectionAnswerSchema = z.object({
  request: connectionRequestSchema,
  allow: z.boolean(),
  canChange: z.boolean(),
});
