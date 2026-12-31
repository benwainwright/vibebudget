import { paymentChangeSchema, reorderSchema, upcomingQuerySchema, updateRecurringSchema } from '@budget/core';
import type { Tool } from '#src/mcp/tool.ts';
import { idParameter } from '#src/routes/context.ts';
import { changeParameter } from '#src/routes/schedules/changes.ts';
import { paidBySchema, paymentParameter } from '#src/routes/schedules/payments.ts';
import { newRecurringSchema } from '#src/routes/schedules/series.ts';
import { dismissSchema, scopeQuery } from '#src/routes/schedules/suggestions.ts';

const SERIES_TOOLS: Tool[] = [
  {
    name: 'list_scheduled_transactions',
    title: 'List scheduled payments',
    description:
      'Every bill, regular payment and income expected, with when it is next due. priceRise is set when its latest payments cost more than its amount, with the extra cost in a year.',
    method: 'GET',
    path: '/recurring',
  },
  {
    name: 'list_upcoming_payments',
    title: 'List payments coming up',
    description: 'Each scheduled payment due between two dates.',
    method: 'GET',
    path: '/recurring/upcoming',
    query: upcomingQuerySchema,
  },
  {
    name: 'create_scheduled_transaction',
    title: 'Schedule a transaction',
    description:
      'Schedule a bill or income. query recognises its transactions when they arrive, anchorDate is the first payment, and isSalary marks your pay. It goes last, or before the schedule whose id is before. changes sets single payments apart, each by its own date in the schedule, due, and dismissed is the date of an overdue payment that isn’t coming.',
    method: 'POST',
    path: '/recurring',
    body: newRecurringSchema,
  },
  {
    name: 'update_scheduled_transaction',
    title: 'Change a scheduled payment',
    description: 'Change every payment of a schedule; only what you pass changes. id is the schedule.',
    method: 'PATCH',
    path: '/recurring/:id',
    params: idParameter,
    body: updateRecurringSchema,
  },
  {
    name: 'delete_scheduled_transaction',
    title: 'Delete a scheduled payment',
    description: 'Delete a schedule. Its past transactions stay. id is the schedule.',
    method: 'DELETE',
    path: '/recurring/:id',
    params: idParameter,
  },
  {
    name: 'reorder_scheduled_transactions',
    title: 'Reorder scheduled payments',
    description: 'Put schedules in the order of ids. Any left out go last.',
    method: 'PUT',
    path: '/recurring/order',
    body: reorderSchema,
  },
  {
    name: 'list_schedule_suggestions',
    title: 'Find payments worth scheduling',
    description: 'Payments that look regular but have no schedule. scope "all" looks through every transaction, not just recent ones.',
    method: 'GET',
    path: '/recurring/suggestions',
    query: scopeQuery,
  },
  {
    name: 'dismiss_schedule_suggestion',
    title: 'Dismiss a suggested schedule or a price rise',
    description:
      'Stop suggesting a schedule, by the suggestion’s key, or stop pointing out a price rise, by price:<schedule id>:<new amount in pence, negative>.',
    method: 'POST',
    path: '/recurring/suggestions/dismiss',
    body: dismissSchema,
  },
];

const PAYMENT_TOOLS: Tool[] = [
  {
    name: 'change_scheduled_payment',
    title: 'Change one scheduled payment',
    description: 'Change the date, amount or split of a single payment. id is the schedule and due the payment’s own date in it.',
    method: 'PUT',
    path: '/recurring/:id/changes/:due',
    params: changeParameter,
    body: paymentChangeSchema,
  },
  {
    name: 'undo_scheduled_payment_change',
    title: 'Undo a change to one scheduled payment',
    description: 'Put a single payment back to what its schedule says. id is the schedule and due the payment’s own date in it.',
    method: 'DELETE',
    path: '/recurring/:id/changes/:due',
    params: changeParameter,
  },
  {
    name: 'list_overdue_payment_options',
    title: 'Find what may have paid an overdue payment',
    description: 'Transactions that could have paid a scheduled payment. id is the schedule and date when it was due.',
    method: 'GET',
    path: '/recurring/:id/payments/:date/options',
    params: paymentParameter,
  },
  {
    name: 'settle_overdue_payment',
    title: 'Match or dismiss an overdue payment',
    description:
      'Say which transaction paid a scheduled payment, or dismiss it with transactionId null. id is the schedule and date when it was due.',
    method: 'POST',
    path: '/recurring/:id/payments/:date',
    params: paymentParameter,
    body: paidBySchema,
  },
  {
    name: 'unsettle_overdue_payment',
    title: 'Undo matching or dismissing a payment',
    description: 'Make a scheduled payment that was matched or dismissed due again. id is the schedule and date when it was due.',
    method: 'DELETE',
    path: '/recurring/:id/payments/:date',
    params: paymentParameter,
  },
];

export const SCHEDULE_TOOLS: Tool[] = [...SERIES_TOOLS, ...PAYMENT_TOOLS];
