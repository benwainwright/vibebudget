import type { Tool } from '#src/mcp/tool.ts';
import { ACCOUNT_TOOLS } from './account-tools.ts';
import { BUDGET_TOOLS } from './budget-tools.ts';
import { CATEGORY_TOOLS } from './category-tools.ts';
import { PAYEE_AND_RULE_TOOLS } from './payee-and-rule-tools.ts';
import { PLANNING_TOOLS } from './planning-tools.ts';
import { SCHEDULE_TOOLS } from './schedule-tools.ts';
import { TRANSACTION_TOOLS } from './transaction-tools.ts';

export const ALL_TOOLS: readonly Tool[] = [
  ...BUDGET_TOOLS,
  ...CATEGORY_TOOLS,
  ...ACCOUNT_TOOLS,
  ...TRANSACTION_TOOLS,
  ...PAYEE_AND_RULE_TOOLS,
  ...SCHEDULE_TOOLS,
  ...PLANNING_TOOLS,
];
