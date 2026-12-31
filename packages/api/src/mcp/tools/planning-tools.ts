import { forecastQuerySchema, reportActivityQuerySchema, reportQuerySchema, scenarioSchema } from '@budget/core';
import type { Tool } from '#src/mcp/tool.ts';
import { idParameter } from '#src/routes/context.ts';

const REPORT_TOOLS: Tool[] = [
  {
    name: 'get_spending_report',
    title: 'See spending by category',
    description: 'Income and spending by category for each month between two dates or months.',
    method: 'GET',
    path: '/reports/spending',
    query: reportQuerySchema,
  },
  {
    name: 'list_spending_report_transactions',
    title: 'See what is behind a spending report',
    description:
      'The transactions behind amounts in the spending report. categories is category ids joined by commas, with none for no category.',
    method: 'GET',
    path: '/reports/spending/activity',
    query: reportActivityQuerySchema,
  },
  {
    name: 'get_balance_report',
    title: 'See account balances over time',
    description:
      'What each account held at the end of each month between two dates or months, on and off the budget. Added up, they are the net worth. Accounts that held nothing throughout are left out.',
    method: 'GET',
    path: '/reports/balances',
    query: reportQuerySchema,
  },
  {
    name: 'get_payee_report',
    title: 'See spending by payee',
    description: 'Spending by payee between two dates or months.',
    method: 'GET',
    path: '/reports/payees',
    query: reportQuerySchema,
  },
  {
    name: 'get_forecast',
    title: 'Forecast the budget',
    description:
      'Plays the budget and schedules forward and says whether every target and payment is funded. Give months ahead, or both from and to. scenario is a scenario’s id.',
    method: 'GET',
    path: '/reports/forecast',
    query: forecastQuerySchema,
  },
];

const SCENARIO_TOOLS: Tool[] = [
  {
    name: 'list_scenarios',
    title: 'List scenarios',
    description: 'The saved "what if" scenarios. A scenario is laid over the budget in a forecast and never changes it.',
    method: 'GET',
    path: '/scenarios',
  },
  {
    name: 'get_scenario_base',
    title: 'See what a scenario starts from',
    description: 'The whole budget and every schedule, as a scenario would change them. This is large.',
    method: 'GET',
    path: '/scenarios/base',
  },
  {
    name: 'create_scenario',
    title: 'Add a scenario',
    description: 'Save a "what if": targets, snoozes and payments to change, and schedules to stop, from this month on.',
    method: 'POST',
    path: '/scenarios',
    body: scenarioSchema,
  },
  {
    name: 'update_scenario',
    title: 'Change a scenario',
    description: 'Save a scenario in place of what it was; pass all of it. id is the scenario.',
    method: 'PUT',
    path: '/scenarios/:id',
    params: idParameter,
    body: scenarioSchema,
  },
  {
    name: 'delete_scenario',
    title: 'Delete a scenario',
    description: 'Delete a scenario. The budget is not touched. id is the scenario.',
    method: 'DELETE',
    path: '/scenarios/:id',
    params: idParameter,
  },
];

export const PLANNING_TOOLS: Tool[] = [...REPORT_TOOLS, ...SCENARIO_TOOLS];
