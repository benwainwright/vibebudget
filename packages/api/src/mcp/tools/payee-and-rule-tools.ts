import { mergePayeesSchema, notSamePayeesSchema, payeeTagsSchema, previewMatchSchema, reorderSchema, updateRuleSchema } from '@budget/core';
import type { Tool } from '#src/mcp/tool.ts';
import { idParameter } from '#src/routes/context.ts';
import { newRuleSchema } from '#src/routes/rules.ts';

const [allDifferent, differentFromOthers] = notSamePayeesSchema.options;

const PAYEE_TOOLS: Tool[] = [
  {
    name: 'list_tags',
    title: 'List tags',
    description: 'Every tag used on transactions.',
    method: 'GET',
    path: '/tags',
  },
  {
    name: 'list_payees',
    title: 'List payees',
    description: 'Every payee except the one that all transfers share, with how many transactions it has, the latest date and its tags.',
    method: 'GET',
    path: '/payees',
  },
  {
    name: 'list_similar_payees',
    title: 'Find payees that may be the same',
    description: 'Groups of payees with similar names that could be merged.',
    method: 'GET',
    path: '/payees/similar',
  },
  {
    name: 'mark_payees_different',
    title: 'Say that payees are all different',
    description: 'Stop suggesting that any of these payees are the same as each other.',
    method: 'POST',
    path: '/payees/not-same',
    body: allDifferent,
  },
  {
    name: 'mark_payee_different_from_others',
    title: 'Say that one payee is different from others',
    description: 'Stop suggesting that payee is the same as any of others.',
    method: 'POST',
    path: '/payees/not-same',
    body: differentFromOthers,
  },
  {
    name: 'set_payee_tags',
    title: 'Set a payee’s tags',
    description: 'Set the tags a payee has, in place of any before.',
    method: 'PUT',
    path: '/payees/tags',
    body: payeeTagsSchema,
  },
  {
    name: 'merge_payees',
    title: 'Merge payees',
    description: 'Rename every transaction of the payees listed to one name. addRules also renames future ones.',
    method: 'POST',
    path: '/payees/merge',
    body: mergePayeesSchema,
  },
];

const RULE_TOOLS: Tool[] = [
  {
    name: 'list_rules',
    title: 'List rules',
    description: 'The rules that categorise, rename or set memos on imported transactions, in the order they apply.',
    method: 'GET',
    path: '/rules',
  },
  {
    name: 'create_rule',
    title: 'Add a rule',
    description:
      'Add a rule for the transactions a query matches. It sets a category, a payee or a memo. It goes last, or before the rule whose id is before.',
    method: 'POST',
    path: '/rules',
    body: newRuleSchema,
  },
  {
    name: 'update_rule',
    title: 'Change a rule',
    description: 'Change a rule; only what you pass changes. id is the rule.',
    method: 'PATCH',
    path: '/rules/:id',
    params: idParameter,
    body: updateRuleSchema,
  },
  {
    name: 'delete_rule',
    title: 'Delete a rule',
    description: 'Delete a rule. Transactions it changed stay as they are. id is the rule.',
    method: 'DELETE',
    path: '/rules/:id',
    params: idParameter,
  },
  {
    name: 'reorder_rules',
    title: 'Reorder rules',
    description: 'Put rules in the order of ids. Any left out go last.',
    method: 'PUT',
    path: '/rules/order',
    body: reorderSchema,
  },
  {
    name: 'preview_query',
    title: 'See what a query matches',
    description: 'The transactions a rule or schedule with this query would match. Changes nothing.',
    method: 'POST',
    path: '/rules/preview',
    body: previewMatchSchema,
    readsOnly: true,
  },
  {
    name: 'apply_rules',
    title: 'Apply every rule and schedule',
    description: 'Categorise existing transactions again by every rule and schedule. Categories chosen by hand stay.',
    method: 'POST',
    path: '/rules/apply',
  },
  {
    name: 'recategorise_by_rule',
    title: 'Apply one rule to existing transactions',
    description: 'Give one rule’s category to the existing transactions it matches. id is the rule.',
    method: 'POST',
    path: '/rules/:id/recategorise',
    params: idParameter,
  },
];

export const PAYEE_AND_RULE_TOOLS: Tool[] = [...PAYEE_TOOLS, ...RULE_TOOLS];
