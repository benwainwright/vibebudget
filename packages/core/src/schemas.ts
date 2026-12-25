import { z } from 'zod';
import { addMonths, dayPartOf, isIsoDate, isMonth, lastDayOf, monthOf, monthRange } from './month.ts';
import { FREQUENCIES, MAX_REPEAT, type CustomFrequency } from './matching.ts';
import { REPEAT_UNITS } from './repeats.ts';
import { parseQuery } from './query/index.ts';
import { ACCOUNT_TYPES, DASHBOARD_SECTIONS, TRANSACTION_SORTS, TRANSFER_CATEGORY_ID } from './types.ts';
import { TARGET_KINDS, TARGET_MODES, TARGET_UNITS } from './targets.ts';
import { MONTHS_PER_YEAR } from './units.ts';

const MAX_NAME_LENGTH = 100;
const MAX_PASSWORD_LENGTH = 200;
const MAX_CLIENT_ID_LENGTH = 200;
const MAX_CLIENT_SECRET_LENGTH = 500;
const CURRENCY_CODE_LENGTH = 3;
const MAX_TAG_LENGTH = 40;
const MAX_NOTE_LENGTH = 2000;
const MAX_PAYEE_LENGTH = 200;
const MAX_MEMO_LENGTH = 500;
const MAX_BULK_TRANSACTIONS = 2000;
const MAX_SEARCH_LENGTH = 1000;
const MAX_PAGE_SIZE = 500;
const MAX_QUERY_LENGTH = 2000;
const MAX_SPLIT_PARTS = 20;
const MAX_SCENARIO_CHANGES = 2000;
const MAX_SCENARIO_ID_LENGTH = 100;
/** Short enough that money for a month never moves before the month before it has begun. */
const MAX_ROLLOVER_DAYS = 27;
const MAX_LISTED_IDS = 500;

export const monthSchema = z.string().refine(isMonth, 'Expected a month in the form YYYY-MM');
export const isoDateSchema = z.string().refine(isIsoDate, 'Expected a date in the form YYYY-MM-DD');
/** Minor units (pence). */
export const amountSchema = z.number().int();
const name = z.string().trim().min(1).max(MAX_NAME_LENGTH);

/** Without a name, it's the first person signing in, as when the app had only one. */
export const loginSchema = z.object({
  name: z.string().trim().max(MAX_NAME_LENGTH).optional(),
  password: z.string().min(1).max(MAX_PASSWORD_LENGTH),
});

export const MIN_PASSWORD_LENGTH = 10;
const newPassword = z
  .string()
  .min(MIN_PASSWORD_LENGTH, `Use at least ${String(MIN_PASSWORD_LENGTH)} characters`)
  .max(MAX_PASSWORD_LENGTH);

export const createUserSchema = z.object({ name, password: newPassword });
export const resetPasswordSchema = z.object({ password: newPassword });
export const updateMeSchema = z.object({ name });
export const changePasswordSchema = z.object({ current: z.string().min(1).max(MAX_PASSWORD_LENGTH), password: newPassword });

/** A client made at developers.monzo.com. */
export const monzoClientSchema = z.object({
  clientId: z.string().trim().min(1).max(MAX_CLIENT_ID_LENGTH),
  clientSecret: z.string().trim().min(1).max(MAX_CLIENT_SECRET_LENGTH),
});

/** A token for reaching the API from another program, such as a script. */
export const createAccessTokenSchema = z.object({
  name,
  /** Left off, the token can only read. */
  canChange: z.boolean().default(false),
});
export type CreateAccessTokenInput = z.infer<typeof createAccessTokenSchema>;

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
  currency: z.string().length(CURRENCY_CODE_LENGTH).default('GBP'),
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
  .pipe(
    z
      .string()
      .min(1, 'A tag can’t be empty')
      .max(MAX_TAG_LENGTH, `Keep tags to ${String(MAX_TAG_LENGTH)} characters`),
  );

/** Tags on a transaction, with repeats dropped. */
export const tagsSchema = z
  .array(tagSchema)
  .transform((tags) => [...new Set(tags)])
  .pipe(z.array(z.string()).max(MAX_TAGS, `A transaction can have up to ${String(MAX_TAGS)} tags`));

const noteSchema = z.string().trim().max(MAX_NOTE_LENGTH);

export const createTransactionSchema = z
  .object({
    accountId: z.string().min(1),
    date: isoDateSchema,
    amount: amountSchema,
    payee: z.string().trim().max(MAX_PAYEE_LENGTH).default(''),
    memo: z.string().trim().max(MAX_MEMO_LENGTH).default(''),
    note: noteSchema.default(''),
    tags: tagsSchema.default([]),
    categoryId: z.string().min(1).nullable().default(null),
    /** Makes it a transfer to or from this account, with a matching transaction there. */
    transferAccountId: z.string().min(1).nullable().default(null),
  })
  .refine(transferHasAccount, { error: TRANSFER_NEEDS_ACCOUNT, path: ['transferAccountId'] });

export const updateTransactionSchema = z.object({
  date: isoDateSchema.optional(),
  amount: amountSchema.optional(),
  payee: z.string().trim().max(MAX_PAYEE_LENGTH).optional(),
  memo: z.string().trim().max(MAX_MEMO_LENGTH).optional(),
  note: noteSchema.optional(),
  tags: tagsSchema.optional(),
  categoryId: z.string().min(1).nullable().optional(),
  /** Makes it a transfer to or from this account; null stops it being one. */
  transferAccountId: z.string().min(1).nullable().optional(),
});

const idsSchema = z.array(z.string().min(1)).min(1, 'Choose some transactions').max(MAX_BULK_TRANSACTIONS);

/** Changes to make to many transactions at once; what's left out stays as it is. */
export const bulkEditSchema = z.object({
  ids: idsSchema,
  categoryId: z.string().min(1).nullable().optional(),
  transferAccountId: z.string().min(1).nullable().optional(),
  payee: z.string().trim().min(1, 'Give the payee a name').max(MAX_PAYEE_LENGTH).optional(),
  addTags: tagsSchema.optional(),
  removeTags: tagsSchema.optional(),
});
export type BulkEditInput = z.infer<typeof bulkEditSchema>;

export const bulkDeleteSchema = z.object({ ids: idsSchema });

/** How a change to many transactions went: those it couldn't make are left as they were. */
export interface BulkResult {
  changed: number;
  skipped: { id: string; reason: string }[];
}

export const transactionQuerySchema = z.object({
  accountId: z.string().min(1).optional(),
  uncategorised: z.enum(['true', 'false']).optional(),
  /** Only transactions with this tag. */
  tag: tagSchema.optional(),
  /** Only transactions paid from or into this savings pot. */
  potId: z.string().min(1).optional(),
  /** Only transactions a search query matches; see query/. */
  q: z.string().max(MAX_SEARCH_LENGTH).optional(),
  /** Page size, 1 to 500. Defaults to 100. */
  limit: z
    .string()
    .regex(/^\d+$/, 'Expected a whole number')
    .refine((value) => Number(value) >= 1 && Number(value) <= MAX_PAGE_SIZE, `Expected 1 to ${String(MAX_PAGE_SIZE)}`)
    .optional(),
  cursor: z.string().min(1).optional(),
  /** Newest first by date unless given. */
  sort: z.enum(TRANSACTION_SORTS).optional(),
  order: z.enum(['asc', 'desc']).optional(),
});

/** The longest stretch a report covers, so one request can't ask for decades. */
export const MAX_REPORT_MONTHS = 60;

/**
 * The days a report covers, from and to either dates or whole months (the
 * first month from its first day, the last to its last).
 */
export const reportQuerySchema = z
  .object({ from: z.union([isoDateSchema, monthSchema]), to: z.union([isoDateSchema, monthSchema]) })
  .transform(({ from, to }) => ({
    from: isMonth(from) ? `${from}-01` : from,
    to: isMonth(to) ? lastDayOf(to) : to,
  }))
  .refine(({ from, to }) => from <= to, 'The first day must come before the last')
  .refine(
    ({ from, to }) => monthRange(monthOf(from), monthOf(to)).length <= MAX_REPORT_MONTHS,
    `A report covers at most ${String(MAX_REPORT_MONTHS)} months`,
  );

/** The longest stretch of payments coming up to list at once. */
export const MAX_UPCOMING_MONTHS = 60;

/** The days to list scheduled payments for, both included. */
export const upcomingQuerySchema = z
  .object({ from: isoDateSchema, to: isoDateSchema })
  .refine(({ from, to }) => from <= to, 'The first day must come before the last')
  .refine(
    ({ from, to }) => to < addMonths(monthOf(from), MAX_UPCOMING_MONTHS) + `-${dayPartOf(from)}`,
    `Pick dates less than ${String(MAX_UPCOMING_MONTHS / MONTHS_PER_YEAR)} years apart`,
  );

/** Stands for transactions without a category in a list of category ids. */
export const NO_CATEGORY = 'none';

/** Which of a spending report's amounts to list the transactions of: its days, and categories separated by commas. */
export const reportActivityQuerySchema = z.intersection(
  reportQuerySchema,
  z.object({
    kind: z.enum(['spending', 'income']),
    categories: z
      .string()
      .min(1)
      .transform((ids) => ids.split(',').map((id) => (id === NO_CATEGORY ? null : id))),
  }),
);

/** The longest a forecast looks ahead, in months after this one. */
export const MAX_FORECAST_MONTHS = 60;

/** Forecasts some whole months ahead, or the days from `from` to `to`, both included. */
export const forecastQuerySchema = z
  .object({
    months: z.coerce.number().int().min(0).max(MAX_FORECAST_MONTHS).default(MONTHS_PER_YEAR),
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
    /** The id of a scenario to forecast instead of the budget as it is. */
    scenario: z.string().min(1).optional(),
  })
  .refine(({ from, to }) => (from === undefined) === (to === undefined), 'Pick both the first day and the last')
  .refine(({ from = '', to = '' }) => from <= to, 'The first day must come before the last');

/** A query that rules and schedules match transactions with; see query.ts. */
export const querySchema = z
  .string()
  .trim()
  .min(1, 'Enter a query to match transactions with')
  .max(MAX_QUERY_LENGTH)
  .superRefine((text, context) => {
    const parsed = parseQuery(text);
    if (!parsed.ok) context.addIssue({ code: 'custom', message: parsed.error.message });
  });

/** What a rule says when it would change nothing. */
export const RULE_DOES_NOTHING = 'Choose a category or memo for the rule to set, or a name to rename the payee to';

/** A payee name a rule renames to. Blank means it doesn't rename. */
const rulePayee = z
  .string()
  .trim()
  .max(MAX_PAYEE_LENGTH)
  .nullable()
  .transform((value) => (value ? value : null));

/** A memo a rule sets. Blank clears the memo; null leaves it alone. */
const ruleMemo = z.string().trim().max(MAX_MEMO_LENGTH).nullable();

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
    /** Gives matching transactions this memo. */
    memo: ruleMemo.default(null),
  })
  .refine(transferHasAccount, { error: TRANSFER_NEEDS_ACCOUNT, path: ['transferAccountId'] })
  .refine((rule) => rule.categoryId !== null || rule.payee !== null || rule.memo !== null, {
    error: RULE_DOES_NOTHING,
    path: ['categoryId'],
  });
// Changes name only what changes: no defaults, which would quietly reset what's left out.
export const updateRuleSchema = z.object({
  name: name.optional(),
  enabled: z.boolean().optional(),
  query: querySchema.optional(),
  categoryId: z.string().min(1).nullable().optional(),
  transferAccountId: z.string().min(1).nullable().optional(),
  payee: rulePayee.optional(),
  memo: ruleMemo.optional(),
});

export const reorderSchema = z.object({ ids: z.array(z.string().min(1)).min(1) });

/** A schedule has no other account, so it can't make what it matches a transfer. */
const scheduleCategory = z
  .string()
  .min(1)
  .refine((id) => id !== TRANSFER_CATEGORY_ID, 'A scheduled transaction can’t be a transfer; use a rule for that')
  .nullable();

const customFrequency = z.custom<CustomFrequency>(
  (value) => {
    const [, count, unit] = /^every ([1-9]\d{0,2}) (\w+)$/.exec(String(value)) ?? [];
    return Number(count) <= MAX_REPEAT && (REPEAT_UNITS as readonly string[]).includes(unit as string);
  },
  `Choose how often it repeats, up to every ${String(MAX_REPEAT)}`,
);
const frequencySchema = z.union([z.enum(FREQUENCIES), customFrequency]);

/** Without a date there's no telling when it falls, so the budget and forecast would leave it out. */
const NEEDS_DATE = 'Choose a date, or the budget and forecast will leave it out';
const scheduleDate = z.string(NEEDS_DATE).refine(isIsoDate, 'Expected a date in the form YYYY-MM-DD');

export const recurringSchema = z
  .object({
    name,
    frequency: frequencySchema,
    categoryId: scheduleCategory.default(null),
    query: querySchema,
    amount: amountSchema.nullable().default(null),
    anchorDate: scheduleDate,
    nextDate: isoDateSchema.nullable().default(null),
    isSalary: z.boolean().default(false),
  })
  .refine(({ anchorDate, nextDate }) => nextDate === null || nextDate > anchorDate, {
    error: 'The next payment must come after the first',
    path: ['nextDate'],
  });
export const updateRecurringSchema = z
  .object({
    name: name.optional(),
    frequency: frequencySchema.optional(),
    categoryId: scheduleCategory.optional(),
    query: querySchema.optional(),
    amount: amountSchema.nullable().optional(),
    anchorDate: scheduleDate.optional(),
    nextDate: isoDateSchema.nullable().optional(),
    isSalary: z.boolean().optional(),
  })
  .refine(({ frequency, anchorDate }) => frequency !== 'once' || anchorDate !== undefined, {
    error: NEEDS_DATE,
    path: ['anchorDate'],
  });

/** One payment of a schedule, changed just this once. */
export const paymentChangeSchema = z
  .object({
    date: isoDateSchema,
    amount: amountSchema.nullable(),
    splits: z
      .array(
        z.object({
          categoryId: z
            .string()
            .min(1)
            .refine((id) => id !== TRANSFER_CATEGORY_ID, 'Part of a scheduled payment can’t be a transfer'),
          amount: amountSchema,
        }),
      )
      .max(MAX_SPLIT_PARTS)
      .refine((splits) => splits.length !== 1, 'Split across at least two categories')
      .default([]),
  })
  .refine(({ amount, splits }) => splits.length === 0 || splits.reduce((total, part) => total + part.amount, 0) === amount, {
    error: 'The parts must add up to the amount',
    path: ['splits'],
  })
  .refine(({ amount, splits }) => splits.every((part) => part.amount !== 0 && part.amount > 0 === (amount as number) > 0), {
    error: 'Each part needs an amount, going the same way as the payment',
    path: ['splits'],
  });

/** A part of a transaction typed in by hand: a category and an amount, and who was paid if it's someone else. */
const handPartSchema = z.object({
  categoryId: z.string().min(1),
  amount: amountSchema,
  payee: z.string().trim().max(MAX_PAYEE_LENGTH).default(''),
});

const handPartsSchema = z
  .array(handPartSchema)
  .max(MAX_SPLIT_PARTS)
  .refine((splits) => splits.length !== 1, 'Split across at least two categories');

/** A transaction typed in by hand, such as on a phone, which waits for the bank's to pair with. */
export const handEntrySchema = z
  .object({
    accountId: z.string().min(1),
    date: isoDateSchema,
    amount: amountSchema,
    payee: z.string().trim().min(1, 'Who was it paid to?').max(MAX_PAYEE_LENGTH),
    note: noteSchema.default(''),
    categoryId: z.string().min(1).nullable().default(null),
    splits: handPartsSchema.default([]),
  })
  .refine(({ splits, amount }) => splits.length === 0 || splits.reduce((total, split) => total + split.amount, 0) === amount, {
    error: 'The parts must add up to the amount',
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

/** Splits a transaction across categories. An empty list puts it back to a single category (none). */
export const splitsSchema = z.object({
  splits: z
    .array(
      z
        .object({
          categoryId: z.string().min(1),
          amount: amountSchema,
          payee: z.string().trim().max(MAX_PAYEE_LENGTH).default(''),
          /** With the transfer category: the account this part goes to or comes from. */
          transferAccountId: z.string().min(1).nullable().default(null),
        })
        .refine(transferHasAccount, { error: TRANSFER_NEEDS_ACCOUNT, path: ['transferAccountId'] }),
    )
    .max(MAX_SPLIT_PARTS)
    .refine((splits) => splits.length !== 1, 'Split across at least two categories'),
});

export const previewMatchSchema = z.object({ query: querySchema });

export const startBankLinkSchema = z.object({
  /** The origin of the web app, used to build the redirect URL. */
  redirectOrigin: z.url(),
});

/** What Monzo sent back on the redirect: a code, unless access was refused. */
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
    every: z.number().int().min(1).max(MAX_REPEAT).default(1),
    unit: z.enum(TARGET_UNITS).default('month'),
  })
  .refine((target) => target.repeat || target.dueDate !== null, {
    error: 'Choose when a target that doesn’t repeat is due',
    path: ['dueDate'],
  })
  // Only a monthly one can do without, as it's then due by the end of the month. One being removed needs nothing.
  .refine((target) => target.kind === 'monthly' || target.amount === null || target.dueDate !== null, {
    error: 'Choose when the target is due',
    path: ['dueDate'],
  });

/**
 * What a scenario lays over the budget; see scenarios.ts. It names categories
 * and schedules by id, and leaves out any that have since been deleted.
 */
export const scenarioOverlaySchema = z.object({
  targets: z
    .array(
      targetSchema.safeExtend({
        categoryId: z.string().min(1),
        /** The first month it's for. */
        month: monthSchema,
        /** The last month it's for, or null to carry on. */
        until: monthSchema.nullable().default(null),
      }),
    )
    .max(MAX_SCENARIO_CHANGES),
  snoozes: z.array(z.object({ categoryId: z.string().min(1), month: monthSchema, snoozed: z.boolean() })).max(MAX_SCENARIO_CHANGES),
  /** Payments and income the budget doesn't have, or has differently. */
  payments: z
    .array(
      z
        .object({
          id: z.string().min(1).max(MAX_SCENARIO_ID_LENGTH),
          name,
          /** Signed like a transaction: negative for a payment. */
          amount: amountSchema.refine((amount) => amount !== 0, 'Enter an amount'),
          frequency: frequencySchema,
          /** The first payment, or the only one. */
          date: isoDateSchema,
          /** The last day there can be one, or null to carry on. */
          until: isoDateSchema.nullable().default(null),
          categoryId: scheduleCategory.default(null),
          isSalary: z.boolean().default(false),
          /** Paid with what a longer target in its category saves up, rather than on top of it. */
          fromTarget: z.boolean().default(false),
          /** The schedule this stands in for, if it does. */
          recurringId: z.string().min(1).nullable().default(null),
        })
        .refine(({ date, until }) => until === null || until >= date, {
          error: 'It must end after the first payment',
          path: ['until'],
        }),
    )
    .max(MAX_SCENARIO_CHANGES),
  /** The budget's own schedules that stop, and the first day they have no more payments. */
  stopped: z.array(z.object({ recurringId: z.string().min(1), from: isoDateSchema })).max(MAX_SCENARIO_CHANGES),
});

export const scenarioSchema = z.object({ name, overlay: scenarioOverlaySchema });
export type ScenarioInput = z.infer<typeof scenarioSchema>;
export type ScenarioOverlay = z.infer<typeof scenarioOverlaySchema>;

/** Whether a category's target is snoozed in a month. */
export const snoozeSchema = z.object({ snoozed: z.boolean() });

/** Changes to the pot settings; anything left out stays as it is. */
export const potSettingsSchema = z
  .object({
    accountId: z.string().min(1).nullable(),
    laterPotId: z.string().min(1).nullable(),
    enabled: z.boolean(),
    rolloverDays: z.number().int().min(0).max(MAX_ROLLOVER_DAYS),
    autoBudgetOnIncome: z.boolean(),
    keepInAccount: amountSchema.nonnegative(),
    hiddenPotIds: z.array(z.string().min(1)).max(MAX_LISTED_IDS),
    potMinimums: z.record(z.string().min(1), amountSchema.nonnegative()),
  })
  .partial();

/** The category money put in a pot counts as spent on, or null for a pot whose money is still yours to budget. */
export const potSpendingSchema = z.object({ categoryId: z.string().min(1).nullable() });

export type PotSettingsInput = z.infer<typeof potSettingsSchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
export type UpdateGroupInput = z.infer<typeof updateGroupSchema>;
export type RuleInput = z.infer<typeof ruleSchema>;
export type UpdateRuleInput = z.infer<typeof updateRuleSchema>;
export type RecurringInput = z.infer<typeof recurringSchema>;
export type PaymentChangeInput = z.infer<typeof paymentChangeSchema>;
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

const payeeName = z.string().max(MAX_PAYEE_LENGTH);
const payeeNames = z.array(payeeName).max(MAX_LISTED_IDS);
/** It takes two names to look alike. */
const FEWEST_ALIKE = 2;

/** Merging payees: every transaction with one of these payees gets the new name. */
export const mergePayeesSchema = z.object({
  payees: payeeNames.min(1),
  name: z.string().trim().min(1, 'Give the payee a name').max(MAX_PAYEE_LENGTH),
  /** Also adds rules, so future transactions with these payees get the new name. */
  addRules: z.boolean().default(true),
});
export type MergePayeesInput = z.infer<typeof mergePayeesSchema>;

/** Payees that look alike but aren't the same, so they aren't suggested for merging again. */
export const notSamePayeesSchema = z.union([
  z.object({ payees: payeeNames.min(FEWEST_ALIKE) }),
  /** Only this one isn't any of the others, which may still be one another. */
  z.object({ payee: payeeName, others: payeeNames.min(1) }),
]);
export type NotSamePayeesInput = z.infer<typeof notSamePayeesSchema>;

/** A payee in use, and how often. */
export interface PayeeSummary {
  name: string;
  count: number;
  lastDate: string;
  /** Rules that rename other payees to this one. */
  renamedFrom: number;
  /** Tags you gave it. */
  tags: string[];
}

/** A payee's tags, all of them. */
export const payeeTagsSchema = z.object({
  payee: z.string().trim().min(1).max(MAX_PAYEE_LENGTH),
  tags: tagsSchema,
});
export type PayeeTagsInput = z.infer<typeof payeeTagsSchema>;

const dashboardSection = z.enum(DASHBOARD_SECTIONS);
/** The home page's layout, saved whole. */
export const dashboardLayoutSchema = z.object({
  order: z.array(dashboardSection).max(DASHBOARD_SECTIONS.length),
  hidden: z.array(dashboardSection).max(DASHBOARD_SECTIONS.length),
  categories: z.array(z.string().min(1)).max(MAX_LISTED_IDS),
});
