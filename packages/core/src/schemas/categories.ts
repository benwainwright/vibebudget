import { z } from 'zod';
import { nameSchema, nullableIdSchema, idSchema, amountSchema, isChanging, NOTHING_TO_CHANGE } from './fields.ts';

export const newGroupSchema = z.object({ name: nameSchema });

export const updateGroupSchema = z
  .object({
    name: nameSchema.optional(),
    sortOrder: z.number().int().optional(),
    potId: nullableIdSchema.optional(),
  })
  .refine(isChanging, NOTHING_TO_CHANGE);

export const newCategorySchema = z.object({ groupId: z.string().min(1), name: nameSchema });

export const updateCategorySchema = z
  .object({
    name: nameSchema.optional(),
    groupId: idSchema.optional(),
    sortOrder: z.number().int().optional(),
    hidden: z.boolean().optional(),
    potId: nullableIdSchema.optional(),
  })
  .refine(isChanging, NOTHING_TO_CHANGE);

export const assignSchema = z.object({
  amount: amountSchema,
  was: amountSchema.optional().describe('What it was assigned when last seen. If that has changed since, nothing is saved.'),
});

export const moveMoneySchema = z
  .object({
    fromCategoryId: idSchema,
    toCategoryId: idSchema,
    amount: amountSchema.positive(),
  })
  .refine((value) => value.fromCategoryId !== value.toCategoryId, 'Choose two different categories');

export const resetSchema = z.object({ categoryIds: z.array(idSchema).min(1).optional() });

export const snoozeSchema = z.object({ snoozed: z.boolean() });

export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;

export type UpdateGroupInput = z.infer<typeof updateGroupSchema>;

export const categoryDeletionSchema = z.object({ moveTo: idSchema.optional() });
