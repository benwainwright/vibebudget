import {
  assignSchema,
  budgetMonthsQuerySchema,
  dashboardLayoutSchema,
  historyQuerySchema,
  moveMoneySchema,
  notificationChoiceSchema,
  notificationKindParameterSchema,
  resetSchema,
  reviewChangesSchema,
  snoozeSchema,
  targetSchema,
} from '@budget/core';
import type { Tool } from '#src/mcp/tool.ts';
import { autoBudgetSeenSchema } from '#src/routes/budget/auto.ts';
import { categoryMonthParameter } from '#src/routes/budget/category-month.ts';
import { monthParameter } from '#src/routes/context.ts';

const MONTH_TOOLS: Tool[] = [
  {
    name: 'get_budget_month',
    title: 'See a month’s budget',
    description:
      'A month’s Ready to Assign and, for every category, what is assigned, spent and available, its target and its scheduled payments. In the current month, surplus is what a category has beyond those, or is short of them if negative. cashSetAside is what cash accounts hold, which is left out of Ready to Assign. cashActivity is what was paid in cash: it comes out of that, not out of the category’s available money, and isn’t in activity. A weekly or monthly target asks for that much less. overspentEarlier is overspending from this month on, before the month just gone, that Ready to Assign is still paying for. Category ids are here too.',
    method: 'GET',
    path: '/budget/:month',
    params: monthParameter,
  },
  {
    name: 'get_budget_months',
    title: 'See several months’ budgets',
    description:
      'The same as get_budget_month for several months at once, up to 24. months is a list such as 2026-11,2026-12. Each month is long, so ask for only a few.',
    method: 'GET',
    path: '/budgets',
    query: budgetMonthsQuerySchema,
  },
  {
    name: 'get_category_activity',
    title: 'See a category’s transactions in a month',
    description: 'What makes up a category’s activity in a month, payments in cash included. id is the category.',
    method: 'GET',
    path: '/budget/:month/categories/:id/activity',
    params: categoryMonthParameter,
  },
  {
    name: 'assign_to_category',
    title: 'Set what a category is assigned',
    description: 'Set the total assigned to a category in a month, in place of what it had. id is the category.',
    method: 'PUT',
    path: '/budget/:month/categories/:id',
    params: categoryMonthParameter,
    body: assignSchema,
  },
  {
    name: 'move_money_between_categories',
    title: 'Move budgeted money between categories',
    description:
      'Move available money from one category to another. Use "income" for Ready to Assign. If that leaves the first one short of its target, the target asks for that much less this month (targetGivenUp), so auto budget doesn’t refill it.',
    method: 'POST',
    path: '/budget/:month/move',
    params: monthParameter,
    body: moveMoneySchema,
  },
  {
    name: 'reset_assigned',
    title: 'Clear everything assigned in a month',
    description: 'Set what every category is assigned in a month to nothing.',
    method: 'POST',
    path: '/budget/:month/reset',
    params: monthParameter,
  },
  {
    name: 'reset_available',
    title: 'Empty categories in a month',
    description:
      'Send all available money back to Ready to Assign, leaving every category with nothing available, or only the ones in categoryIds.',
    method: 'POST',
    path: '/budget/:month/reset-available',
    params: monthParameter,
    body: resetSchema,
  },
  {
    name: 'reset_month_onwards',
    title: 'Empty a month and clear the later ones',
    description:
      'Leave every category with nothing available in a month, and set what is assigned in every later month to nothing, so that all of it goes back to Ready to Assign. Follow it with run_auto_budget to share the money out again after changing targets or categories. month is normally the current one.',
    method: 'POST',
    path: '/budget/:month/reset-onwards',
    params: monthParameter,
  },
  {
    name: 'reset_overfunded',
    title: 'Take back overfunding this month',
    description:
      'Send what categories have beyond their targets and scheduled payments back to Ready to Assign, for every category or only the ones in categoryIds. month has to be the current one.',
    method: 'POST',
    path: '/budget/:month/reset-overfunded',
    params: monthParameter,
    body: resetSchema,
  },
];

const TARGET_PATH = '/budget/:month/categories/:id/target';

const TARGET_TOOLS: Tool[] = [
  {
    name: 'set_category_target',
    title: 'Set a category’s target',
    description:
      'Set what a category asks for from a month on, until a later month sets another. amount null means no target. id is the category.',
    method: 'PUT',
    path: TARGET_PATH,
    params: categoryMonthParameter,
    body: targetSchema,
  },
  {
    name: 'reset_category_target',
    title: 'Undo a month’s own target',
    description: 'Drop the target set in this month, so the category goes back to the earlier one. id is the category.',
    method: 'DELETE',
    path: TARGET_PATH,
    params: categoryMonthParameter,
  },
  {
    name: 'snooze_category_target',
    title: 'Snooze a category’s target',
    description: 'Have a target ask for nothing in one month, or stop snoozing it. id is the category.',
    method: 'PUT',
    path: `${TARGET_PATH}/snooze`,
    params: categoryMonthParameter,
    body: snoozeSchema,
  },
  {
    name: 'ask_again_for_given_up_money',
    title: 'Ask again for money moved out of a category',
    description:
      'Have a target ask again for what was moved out of its category in a month (targetGivenUp), so auto budget refills it. id is the category.',
    method: 'DELETE',
    path: `${TARGET_PATH}/given-up`,
    params: categoryMonthParameter,
  },
];

const REVIEW_TOOLS: Tool[] = [
  {
    name: 'get_month_review',
    title: 'Review last month',
    description:
      'What came in and went out last month, whether it has been reviewed (isReviewed), and the targets that don’t fit what the last three full months spent. A low one was gone over in most of those months; a high one was never nearly reached. suggested is a better amount, by the week for a weekly target.',
    method: 'GET',
    path: '/review',
  },
  {
    name: 'preview_month_review',
    title: 'See what changing targets in a review would do',
    description:
      'For each month from this one on, what new targets would send back to Ready to Assign (takenBack) and assign (added). short is what Ready to Assign can’t cover, and fromLater what later months could give towards it. Only categories get_month_review suggests can be changed. Changes nothing.',
    method: 'POST',
    path: '/review/preview',
    body: reviewChangesSchema,
    readsOnly: true,
  },
  {
    name: 'save_month_review',
    title: 'Finish reviewing last month',
    description:
      'Set new targets from this month on, move money in the months already funded to match, and mark last month as reviewed. Give no changes to leave every target as it is. Preview it first. A month can only be reviewed once.',
    method: 'POST',
    path: '/review',
    body: reviewChangesSchema,
  },
];

const AUTO_BUDGET_TOOLS: Tool[] = [
  {
    name: 'run_auto_budget',
    title: 'Run auto budget',
    description: 'Share out Ready to Assign between categories by their payments and targets, then move money between pots to match.',
    method: 'POST',
    path: '/budget/auto',
  },
  {
    name: 'list_auto_budget_runs',
    title: 'See what auto budget did',
    description: 'The latest auto budget runs: what set each off, what it gave or took back and why, and the pots it moved.',
    method: 'GET',
    path: '/budget/auto/runs',
  },
  {
    name: 'mark_auto_budget_runs_seen',
    title: 'Mark auto budget runs as seen',
    description: 'Stop the app pointing out runs up to the one that started at startedAt.',
    method: 'POST',
    path: '/budget/auto/runs/seen',
    body: autoBudgetSeenSchema,
  },
];

const HOME_TOOLS: Tool[] = [
  {
    name: 'get_notification_settings',
    title: 'See what the app notifies about',
    description:
      'Which kinds of notification are on (notify), and which count towards the number on the app’s icon (badge). They apply to every device with notifications on.',
    method: 'GET',
    path: '/settings/notifications',
  },
  {
    name: 'set_notification_choice',
    title: 'Change what the app notifies about',
    description: 'Set whether one kind notifies, and whether it counts towards the number on the app’s icon. Give both.',
    method: 'PUT',
    path: '/settings/notifications/:kind',
    params: notificationKindParameterSchema,
    body: notificationChoiceSchema,
  },
  {
    name: 'get_dashboard',
    title: 'See the home page',
    description:
      'The pay period, bills at risk and due, which categories are likely to run out before the month ends, payments coming up, transactions to categorise and recent ones.',
    method: 'GET',
    path: '/dashboard',
  },
  {
    name: 'get_dashboard_layout',
    title: 'See how the home page is laid out',
    description: 'Which cards the home page shows, in what order, and the categories picked for it.',
    method: 'GET',
    path: '/settings/dashboard',
  },
  {
    name: 'set_dashboard_layout',
    title: 'Change how the home page is laid out',
    description: 'Set which cards the home page shows, in what order, and the categories picked for it.',
    method: 'PUT',
    path: '/settings/dashboard',
    body: dashboardLayoutSchema,
  },
  {
    name: 'list_history',
    title: 'See the history of changes',
    description:
      'Budget moves, auto budget runs and pot moves, newest first. For the next page, pass both values of next as before and beforeId.',
    method: 'GET',
    path: '/history',
    query: historyQuerySchema,
  },
];

export const BUDGET_TOOLS: Tool[] = [...MONTH_TOOLS, ...TARGET_TOOLS, ...REVIEW_TOOLS, ...AUTO_BUDGET_TOOLS, ...HOME_TOOLS];
