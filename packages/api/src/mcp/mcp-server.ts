import { formatMoney } from '@budget/core';
import { McpServer, type CallToolResult, type ServerContext } from '@modelcontextprotocol/server';
import type { OpenBudget } from '#src/app/open-budgets.ts';
import type { Access } from '#src/app/require-sign-in.ts';
import { messageOf } from '#src/errors.ts';
import type { PotStatus } from '#src/pot-sync/types.ts';
import { apiRequest } from './api-request.ts';
import { type Approvals, canAsk } from './approval.ts';
import { describeCall } from './describe-call.ts';
import { instructionsFor } from './instructions.ts';
import { ASKS, type Tool, askingOf, isReading } from './tool.ts';
import { refuse, say, toolAnswer } from './tool-answer.ts';
import { type ToolArguments, type ToolInput, toolInput } from './tool-input.ts';
import { ALL_TOOLS } from './tools/all-tools.ts';

const READY_TOOLS = ALL_TOOLS.map((tool) => ({ tool, input: toolInput(tool) }));

const MOVES_NOW = 'This can move real money between your Monzo pots straight away.';
const MOVES_LATER = 'Your Monzo pots follow the budget, so this can move real money between them when they next sync.';
const TURNED_DOWN = 'The person didn’t approve this, so nothing was changed.';

export interface McpCaller {
  access: Access;
  budget: OpenBudget;
  token: string;
  origin: string;
  approvals: Approvals;
  callApi: (request: Request) => Response | Promise<Response>;
}

interface ToolCall {
  caller: McpCaller;
  tool: Tool;
  input: ToolInput;
  args: ToolArguments;
}

async function requiresApproval({ caller: { budget }, tool }: ToolCall): Promise<boolean> {
  const asks = askingOf(tool);
  return asks === ASKS.always || (asks === ASKS.whenPotsMove && (await budget.isMovingPots()));
}

async function transfersDue({ callApi, token, origin }: McpCaller): Promise<string> {
  const response = await callApi(new Request(new URL('/api/pots', origin), { headers: { authorization: `Bearer ${token}` } }));
  const { plan } = (await response.json()) as PotStatus;
  if (!plan) {
    return 'What’s due now couldn’t be worked out.';
  }
  const moves = plan.transfers.map(
    ({ name, amount }) => `${formatMoney({ amount: Math.abs(amount) })} ${amount > 0 ? 'into' : 'out of'} ${name}`,
  );
  return `Due now: ${moves.length > 0 ? moves.join(', ') : 'nothing'}.`;
}

async function questionFor({ caller, tool, args }: ToolCall): Promise<string> {
  const about = await describeCall({ repository: caller.budget.repository, tool, args });
  const due = tool.showsTransfersDue === true ? [await transfersDue(caller)] : [];
  return [about, ...due, tool.movesMoneyNow === true ? MOVES_NOW : MOVES_LATER].join(' ');
}

const cannotAsk = (origin: string) =>
  refuse(
    `This needs the person’s approval, because it can move real money, and this app can’t ask them here. They can do it at ${origin}.`,
  );

async function makeCall({ caller: { token, origin, callApi }, tool, input, args }: ToolCall): Promise<CallToolResult> {
  return toolAnswer(await callApi(apiRequest({ tool, input, args, origin, token })));
}

async function callOnceApproved(call: ToolCall, context: ServerContext) {
  const { caller, tool, args } = call;
  if (!(await requiresApproval(call))) {
    return makeCall(call);
  }
  if (!canAsk(context)) {
    return cannotAsk(caller.origin);
  }
  const asked = { personId: caller.access.person.id, toolName: tool.name, args };
  const answer = caller.approvals.answerTo(asked, context);
  if (answer === 'not asked') {
    return caller.approvals.ask(asked, await questionFor(call));
  }
  return answer === 'yes' ? makeCall(call) : say(TURNED_DOWN);
}

async function answerCall(call: ToolCall, context: ServerContext) {
  try {
    return await callOnceApproved(call, context);
  } catch (error) {
    return refuse(messageOf(error));
  }
}

const annotationsOf = (tool: Tool) => ({
  readOnlyHint: isReading(tool),
  destructiveHint: !isReading(tool) && (tool.method === 'DELETE' || /delete|reset|merge|move_pots/.test(tool.name)),
  idempotentHint: tool.method !== 'POST',
  openWorldHint: false,
});

export function mcpServer(caller: McpCaller): McpServer {
  const { origin, access } = caller;
  const server = new McpServer({ name: 'budget', title: 'Budget', version: '1.0.0' }, { instructions: instructionsFor(origin) });
  const offered = READY_TOOLS.filter(({ tool }) => access.canChange || tool.method === 'GET');
  for (const { tool, input } of offered) {
    const { name, title, description } = tool;
    server.registerTool(
      name,
      { title, description, inputSchema: input.inputSchema, annotations: annotationsOf(tool) },
      (arguments_, context) => answerCall({ caller, tool, input, args: arguments_ }, context),
    );
  }
  return server;
}
