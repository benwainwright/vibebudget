import { z } from 'zod';
import { MAX_NAME_LENGTH, nameSchema } from './fields.ts';

const MAX_PASSWORD_LENGTH = 200;

const MAX_CLIENT_ID_LENGTH = 200;

const MAX_CLIENT_SECRET_LENGTH = 500;

export const loginSchema = z.object({
  name: z.string().trim().max(MAX_NAME_LENGTH).optional(),
  password: z.string().min(1).max(MAX_PASSWORD_LENGTH),
});

export const MIN_PASSWORD_LENGTH = 10;

const newPassword = z
  .string()
  .min(MIN_PASSWORD_LENGTH, `Use at least ${String(MIN_PASSWORD_LENGTH)} characters`)
  .max(MAX_PASSWORD_LENGTH);

export const newUserSchema = z.object({ name: nameSchema, password: newPassword });

export const resetPasswordSchema = z.object({ password: newPassword });

export const updateMeSchema = z.object({ name: nameSchema });

export const changePasswordSchema = z.object({
  current: z.string().min(1, 'Enter your current password').max(MAX_PASSWORD_LENGTH),
  password: newPassword,
});

export const monzoClientSchema = z.object({
  clientId: z.string().trim().min(1, 'Enter the client ID').max(MAX_CLIENT_ID_LENGTH),
  clientSecret: z.string().trim().min(1, 'Enter the client secret').max(MAX_CLIENT_SECRET_LENGTH),
});

export const newAccessTokenSchema = z.object({
  name: nameSchema,

  canChange: z.boolean().default(false),
});

export type CreateAccessTokenInput = z.infer<typeof newAccessTokenSchema>;
