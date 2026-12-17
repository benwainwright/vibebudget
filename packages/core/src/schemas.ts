import { z } from 'zod';
import { isIsoDate, isMonth, monthRange } from './month.ts';
import { DIRECTIONS, FREQUENCIES, JOINS, TEXT_FIELDS, TEXT_OPERATORS } from './matching.ts';
import { parseQuery } from './query.ts';
import { ACCOUNT_TYPES, BANK_PROVIDERS, DASHBOARD_SECTIONS, TRANSACTION_SORTS, TRANSFER_CATEGORY_ID } from './types.ts';
import { TARGET_KINDS, TARGET_MODES, TARGET_UNITS } from './targets.ts';
import { FORECAST_TARGETS } from './forecast.ts';

export const monthSchema = z.string().refine(isMonth, 'Expected a month in the form YYYY-MM');
export const isoDateSchema = z.string().refine(isIsoDate, 'Expected a date in the form YYYY-MM-DD');
/** Minor units (pence). */
export const amountSchema = z.number().int().safe();
const name = z.string().trim().min(1).max(100);

export const loginSchema = z.object({ password: z.string().min(1) });

export const createGroupSchema = z.object({ name });
const potId = z.string().min(1).nullable();

export const updateGroupSchema = z.object({
  name: name.optional(),
  sortOrder: z.number().int().optional(),
  potId: potId.optional(),
});

export const createCategorySchema = z.object({ groupId: z.string().min(1), name });
export const updateCategorySchema = z.object({
  name: name.optional(),
  groupId: z.string().min(1).optional(),
  sortOrder: z.number().int().optional(),
  hidden: z.boolean().optional(),
  potId: potId.optional(),
});

export const assignSchema = z.object({ amount: amountSchema });

export const moveMoneySchema = z
  .object({
    fromCategoryId: z.string().min(1),
    toCategoryId: z.string().min(1),
    amount: amountSchema.positive(),
  })
  .refine((value) => value.fromCategoryId !== value.toCategoryId, 'Choose two different categories');

export const createAccountSchema = z.object({
  name,
  type: z.enum(ACCOUNT_TYPES),
  onBudget: z.boolean().default(true),
  currency: z.string().length(3).default('GBP'),
  startingBalance: amountSchema.default(0),
  startingDate: isoDateSchema.optional(),
});

export const updateAccountSchema = z.object({
  name: name.optional(),
  type: z.enum(ACCOUNT_TYPES).optional(),
  onBudget: z.boolean().optional(),
  closed: z.boolean().optional(),
  hidden: z.boolean().optional(),
});

/** A transfer needs the other account: without one the money would go nowhere. */
export const TRANSFER_NEEDS_ACCOUNT = 'Choose the account a transfer goes to or comes from';
const transferHasAccount = (value: { categoryId?: string | null; transferAccountId?: string | null }) =>
  value.categoryId !== TRANSFER_CATEGORY_ID || Boolean(value.transferAccountId);

/** Most tags one transaction can have. */
export const MAX_TAGS = 20;

/** A tag as it's stored: trimmed, lower case, single-spaced, without a leading #. */
export const normaliseTag = (tag: string) => tag.trim().replace(/^#+/, '').replace(/\s+/g, ' ').toLowerCase();

export const tagSchema = z
  .string()
  .transform(normaliseTag)
  .pipe(z.string().min(1, 'A tag can’t be empty').max(40, 'Keep tags to 40 characters'));

/** Tags on a transaction, with repeats dropped. */
export const tagsSchema = z
  .array(tagSchema)
  .transform((tags) => [...new Set(tags)])
  .pipe(z.array(z.string()).max(MAX_TAGS, `A transaction can have up to ${MAX_TAGS} tags`));

const noteSchema = z.string().trim().max(2000);

export const createTransactionSchema = z
  .object({
    accountId: z.string().min(1),
    date: isoDateSchema,
    amount: amountSchema,
    payee: z.string().trim().max(200).default(''),
    memo: z.string().trim().max(500).default(''),
    note: noteSchema.default(''),
    tags: tagsSchema.default([]),
    categoryId: z.string().min(1).nullable().default(null),
    /** Makes it a transfer to or from this account, with a matching transaction there. */
    transferAccountId: z.string().min(1).nullable().default(null),
  })
  .refine(transferHasAccount, { message: TRANSFER_NEEDS_ACCOUNT, path: ['transferAccountId'] });

export const updateTransactionSchema = z.object({
  date: isoDateSchema.optional(),
  amount: amountSchema.optional(),
  payee: z.string().trim().max(200).optional(),
  memo: z.string().trim().max(500).optional(),
  note: noteSchema.optional(),
  tags: tagsSchema.optional(),
  categoryId: z.string().min(1).nullable().optional(),
  /** Makes it a transfer to or from this account; null stops it being one. */
  transferAccountId: z.string().min(1).nullable().optional(),
});

export const transactionQuerySchema = z.object({
  accountId: z.string().min(1).optional(),
  month: monthSchema.optional(),
  uncategorised: z.enum(['true', 'false']).optional(),
  recurringId: z.string().min(1).optional(),
  /** Only transactions with this tag. */
  tag: tagSchema.optional(),
  /** Only transactions paid from or into this savings pot. */
  potId: z.string().min(1).optional(),
  /** Only transactions in this category, whole or as part of a split. */
  categoryId: z.string().min(1).optional(),
  /** Only transactions a search query matches; see query.ts. */
  q: z.string().max(1000).optional(),
  /** Page size, 1 to 500. Defaults to 100. */
  limit: z
    .string()
    .regex(/^\d+$/, 'Expected a whole number')
    .refine((value) => Number(value) >= 1 && Number(value) <= 500, 'Expected 1 to 500')
    .optional(),
  cursor: z.string().min(1).optional(),
  /** Newest first by date unless given. */
  sort: z.enum(TRANSACTION_SORTS).optional(),
  order: z.enum(['asc', 'desc']).optional(),
});

/** The longest stretch a report covers, so one request can't ask for decades. */
export const MAX_REPORT_MONTHS = 60;

export const reportQuerySchema = z
  .object({ from: monthSchema, to: monthSchema })
  .refine(({ from, to }) => from <= to, 'The first month must come before the last')
  .refine(({ from, to }) => monthRange(from, to).length <= MAX_REPORT_MONTHS, `A report covers at most ${MAX_REPORT_MONTHS} months`);

/** The longest a forecast looks ahead, in months after this one. */
export const MAX_FORECAST_MONTHS = 12;

export const forecastQuerySchema = z.object({
  months: z.coerce.number().int().min(0).max(MAX_FORECAST_MONTHS).default(3),
  /** Whether targets spend only what's funded for them, or all they ask for. */
  targets: z.enum(FORECAST_TARGETS).default('funded'),
});

const dayOfMonth = z.number().int().min(1).max(31);
const size = amountSchema.nonnegative().nullable();

/** NOT, and how a condition joins the one before. */
const modifiers = { not: z.boolean().optional(), join: z.enum(JOINS).optional() };

export const conditionSchema = z.discriminatedUnion('type', [
  z.object({
    ...modifiers,
    type: z.literal('text'),
    field: z.enum(TEXT_FIELDS),
    operator: z.enum(TEXT_OPERATORS),
    value: z.string().trim().min(1, 'Enter some text to match').max(200),
  }),
  z
    .object({ ...modifiers, type: z.literal('amount'), direction: z.enum(DIRECTIONS), min: size, max: size })
    .refine((c) => c.min === null || c.max === null || c.min <= c.max, 'The lowest amount must not be above the highest'),
  z
    .object({ ...modifiers, type: z.literal('date'), from: isoDateSchema.nullable(), to: isoDateSchema.nullable() })
    .refine((c) => c.from === null || c.to === null || c.from <= c.to, 'The start date must not be after the end date'),
  z.object({ ...modifiers, type: z.literal('day_of_month'), from: dayOfMonth, to: dayOfMonth }),
  z.object({ ...modifiers, type: z.literal('account'), accountId: z.string().min(1) }),
]);

/** A query that rules and schedules match transactions with; see query.ts. */
export const querySchema = z
  .string()
  .trim()
  .min(1, 'Enter a query to match transactions with')
  .max(2000)
  .superRefine((text, context) => {
    const parsed = parseQuery(text);
    if (!parsed.ok) context.addIssue({ code: 'custom', message: parsed.error.message });
  });

/** What a rule says when it would neither categorise nor rename. */
export const RULE_DOES_NOTHING = 'Choose a category for the rule to set, or a name to rename the payee to';

/** A payee name a rule renames to. Blank means it doesn't rename. */
const rulePayee = z
  .string()
  .trim()
  .max(200)
  .nullable()
  .transform((value) => (value ? value : null));

export const ruleSchema = z
  .object({
    name,
    enabled: z.boolean().default(true),
    query: querySchema,
    categoryId: z.string().min(1).nullable().default(null),
    /** With the transfer category: the account the money goes to or comes from. */
    transferAccountId: z.string().min(1).nullable().default(null),
    /** Renames the payee of matching transactions to this. */
    payee: rulePayee.default(null),
  })
  .refine(transferHasAccount, { message: TRANSFER_NEEDS_ACCOUNT, path: ['transferAccountId'] })
  .refine((rule) => rule.categoryId !== null || rule.payee !== null, { message: RULE_DOES_NOTHING, path: ['categoryId'] });
// Changes name only what changes: no defaults, which would quietly reset what's left out.
export const updateRuleSchema = z.object({
  name: name.optional(),
  enabled: z.boolean().optional(),
  query: querySchema.optional(),
  categoryId: z.string().min(1).nullable().optional(),
  transferAccountId: z.string().min(1).nullable().optional(),
  payee: rulePayee.optional(),
});

export const reorderSchema = z.object({ ids: z.array(z.string().min(1)).min(1) });

/** A schedule has no other account, so it can't make what it matches a transfer. */
const scheduleCategory = z
  .string()
  .min(1)
  .refine((id) => id !== TRANSFER_CATEGORY_ID, 'A scheduled transaction can’t be a transfer; use a rule for that')
  .nullable();

const recurringFields = z.object({
  name,
  frequency: z.enum(FREQUENCIES),
  categoryId: scheduleCategory.default(null),
  query: querySchema,
  amount: amountSchema.nullable().default(null),
  anchorDate: isoDateSchema.nullable().default(null),
  nextDate: isoDateSchema.nullable().default(null),
  matchFrom: isoDateSchema.nullable().default(null),
  endDate: isoDateSchema.nullable().default(null),
  isSalary: z.boolean().default(false),
});
const oneOffHasDate = (value: { frequency?: string; anchorDate?: string | null }) =>
  value.frequency !== 'once' || (value.anchorDate ?? null) !== null;
const ONE_OFF_DATE = { message: 'Choose the date of a one-off payment', path: ['anchorDate'] };

const nextAfterFirst = (value: { anchorDate?: string | null; nextDate?: string | null }) =>
  (value.nextDate ?? null) === null || (value.anchorDate != null && value.nextDate! > value.anchorDate);
const NEXT_AFTER_FIRST = { message: 'The next payment must come after the first', path: ['nextDate'] };
const endsAfterStart = (value: { anchorDate?: string | null; endDate?: string | null }) =>
  value.endDate == null || value.anchorDate == null || value.endDate >= value.anchorDate;
const ENDS_AFTER_START = { message: 'The last payment can’t come before the first', path: ['endDate'] };
export const recurringSchema = recurringFields
  .refine(oneOffHasDate, ONE_OFF_DATE)
  .refine(nextAfterFirst, NEXT_AFTER_FIRST)
  .refine(endsAfterStart, ENDS_AFTER_START);
export const updateRecurringSchema = z
  .object({
    name: name.optional(),
    frequency: z.enum(FREQUENCIES).optional(),
    categoryId: scheduleCategory.optional(),
    query: querySchema.optional(),
    amount: amountSchema.nullable().optional(),
    anchorDate: isoDateSchema.nullable().optional(),
    nextDate: isoDateSchema.nullable().optional(),
    matchFrom: isoDateSchema.nullable().optional(),
    endDate: isoDateSchema.nullable().optional(),
    isSalary: z.boolean().optional(),
  })
  .refine(oneOffHasDate, ONE_OFF_DATE);

/** Splits a transaction across categories. An empty list puts it back to a single category (none). */
/** A part of a transaction typed in by hand: a category and an amount, and who was paid if it's someone else. */
const handPartSchema = z.object({
  categoryId: z.string().min(1),
  amount: amountSchema,
  payee: z.string().trim().max(200).default(''),
});

const handPartsSchema = z
  .array(handPartSchema)
  .max(20)
  .refine((splits) => splits.length !== 1, 'Split across at least two categories');

/** A transaction typed in by hand, such as on a phone, which waits for the bank's to pair with. */
export const handEntrySchema = z
  .object({
    accountId: z.string().min(1),
    date: isoDateSchema,
    amount: amountSchema,
    payee: z.string().trim().min(1, 'Who was it paid to?').max(200),
    note: noteSchema.default(''),
    categoryId: z.string().min(1).nullable().default(null),
    splits: handPartsSchema.default([]),
  })
  .refine(({ splits, amount }) => splits.length === 0 || splits.reduce((total, split) => total + split.amount, 0) === amount, {
    message: 'The parts must add up to the amount',
    path: ['splits'],
  });
export type HandEntryInput = z.infer<typeof handEntrySchema>;

/** Pairs a transaction typed in with the bank's; new parts for a split, when the bank's amount is different. */
export const pairSchema = z.object({
  bankTransactionId: z.string().min(1),
  splits: handPartsSchema.optional(),
});

export const pairPendingSchema = z.object({
  accountId: z.string().min(1),
  importId: z.string().min(1),
});

export const splitsSchema = z.object({
  splits: z
    .array(
      z
        .object({
          categoryId: z.string().min(1),
          amount: amountSchema,
          payee: z.string().trim().max(200).default(''),
          /** With the transfer category: the account this part goes to or comes from. */
          transferAccountId: z.string().min(1).nullable().default(null),
        })
        .refine(transferHasAccount, { message: TRANSFER_NEEDS_ACCOUNT, path: ['transferAccountId'] }),
    )
    .max(20)
    .refine((splits) => splits.length !== 1, 'Split across at least two categories'),
});

export const previewMatchSchema = z.object({ query: querySchema });

const bankProvider = z.enum(BANK_PROVIDERS);

export const institutionsQuerySchema = z.object({ country: z.string().length(2), provider: bankProvider.optional() });

export const startBankLinkSchema = z.object({
  institutionId: z.string().min(1),
  /** The origin of the web app, used to build the bank's redirect URL. */
  redirectOrigin: z.url(),
  /** Which provider to link through. Defaults to the first one configured. */
  provider: bankProvider.optional(),
});

/** What the bank sent back on the redirect. Enable Banking sends a code; GoCardless sends nothing extra. */
export const completeBankLinkSchema = z.object({ code: z.string().min(1).optional() });

export type CreateAccountInput = z.infer<typeof createAccountSchema>;
export type UpdateAccountInput = z.infer<typeof updateAccountSchema>;
export type CreateTransactionInput = z.infer<typeof createTransactionSchema>;
export type UpdateTransactionInput = z.infer<typeof updateTransactionSchema>;
/**
 * A category's target from a month on; a null amount ends it. Left out, it's
 * monthly, due on the last day, and refills, as targets were before kinds.
 */
export const targetSchema = z
  .object({
    amount: amountSchema.nonnegative().nullable(),
    kind: z.enum(TARGET_KINDS).default('monthly'),
    mode: z.enum(TARGET_MODES).default('refill'),
    dueDate: isoDateSchema.nullable().default(null),
    repeat: z.boolean().default(true),
    every: z.number().int().min(1).max(365).default(1),
    unit: z.enum(TARGET_UNITS).default('month'),
  })
  .refine((target) => target.repeat || target.dueDate !== null, {
    message: 'Choose when a target that doesn’t repeat is due',
    path: ['dueDate'],
  });
export type TargetInput = z.input<typeof targetSchema>;

/** Changes to the pot settings; anything left out stays as it is. */
export const potSettingsSchema = z
  .object({
    accountId: z.string().min(1).nullable(),
    laterPotId: z.string().min(1).nullable(),
    enabled: z.boolean(),
    rolloverDays: z.number().int().min(0).max(27),
    autoBudgetOnIncome: z.boolean(),
    keepInAccount: amountSchema.nonnegative(),
    hiddenPotIds: z.array(z.string().min(1)).max(500),
    potMinimums: z.record(z.string().min(1), amountSchema.nonnegative()),
  })
  .partial();

export type PotSettingsInput = z.infer<typeof potSettingsSchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
export type UpdateGroupInput = z.infer<typeof updateGroupSchema>;
export type MoveMoneyInput = z.infer<typeof moveMoneySchema>;
export type RuleInput = z.infer<typeof ruleSchema>;
export type UpdateRuleInput = z.infer<typeof updateRuleSchema>;
export type RecurringInput = z.infer<typeof recurringSchema>;
export type UpdateRecurringInput = z.infer<typeof updateRecurringSchema>;

/** Deleting a category or group: where its transactions and assigned money go. Left out, they become uncategorised. */
export const deleteCategorySchema = z.object({ moveTo: z.string().min(1).optional() });

/** Categorising a pending payment, ready for when it settles. */
export const pendingCategorySchema = z
  .object({ categoryId: z.string().min(1).nullable(), transferAccountId: z.string().min(1).nullable() })
  .refine(
    ({ categoryId, transferAccountId }) => !transferAccountId || categoryId === TRANSFER_CATEGORY_ID,
    'A transfer needs the transfer category',
  );

/** Merging payees: every transaction with one of these payees gets the new name. */
export const mergePayeesSchema = z.object({
  payees: z.array(z.string().max(200)).min(1).max(500),
  name: z.string().trim().min(1, 'Give the payee a name').max(200),
  /** Also adds rules, so future transactions with these payees get the new name. */
  addRules: z.boolean().default(true),
});
export type MergePayeesInput = z.infer<typeof mergePayeesSchema>;

/** A payee in use, and how often. */
export interface PayeeSummary {
  name: string;
  count: number;
  lastDate: string;
  /** Rules that rename other payees to this one. */
  renamedFrom: number;
}

const dashboardSection = z.enum(DASHBOARD_SECTIONS);
/** The home page's layout, saved whole. */
export const dashboardLayoutSchema = z.object({
  order: z.array(dashboardSection).max(DASHBOARD_SECTIONS.length),
  hidden: z.array(dashboardSection).max(DASHBOARD_SECTIONS.length),
  categories: z.array(z.string().min(1)).max(500),
});
