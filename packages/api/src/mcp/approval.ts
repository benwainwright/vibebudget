import { MS_PER_MINUTE, hasText } from '@budget/core';
import {
  type ClientCapabilities,
  CLIENT_CAPABILITIES_META_KEY,
  inputRequired,
  inputResponse,
  type ServerContext,
} from '@modelcontextprotocol/server';
import { createHash } from 'node:crypto';
import { Seal } from '#src/seal.ts';
import type { ToolArguments } from './tool-input.ts';

const ANSWER_KEY = 'approval';
const MINUTES_TO_ANSWER = 5;
export const TIME_TO_ANSWER_MS = MINUTES_TO_ANSWER * MS_PER_MINUTE;

const APPROVAL_FORM = {
  type: 'object' as const,
  properties: { yes: { type: 'boolean' as const, title: 'Go ahead', default: true } },
};

export interface AskedCall {
  personId: string;
  toolName: string;
  args: ToolArguments;
}

export type Answer = 'yes' | 'no' | 'not asked';

function callDigest({ personId, toolName, args }: AskedCall): string {
  const call = JSON.stringify([personId, toolName, args]);
  return createHash('sha256').update(call).digest('hex');
}

export const canAsk = ({ mcpReq: { envelope = {} } }: ServerContext): boolean =>
  new Map<string, ClientCapabilities>(Object.entries(envelope)).get(CLIENT_CAPABILITIES_META_KEY)?.elicitation !== undefined;

export class Approvals {
  private readonly seal: Seal;
  private readonly now: () => Date;

  public constructor({ authSecret, now }: { authSecret: string; now: () => Date }) {
    this.seal = new Seal('mcp-approval', authSecret);
    this.now = now;
  }

  public ask(call: AskedCall, message: string) {
    const until = this.now().getTime() + TIME_TO_ANSWER_MS;
    const asked = JSON.stringify({ call: callDigest(call), until });
    const question = inputRequired.elicit({ message, requestedSchema: APPROVAL_FORM });
    return inputRequired({ inputRequests: { [ANSWER_KEY]: question }, requestState: this.seal.close(asked) });
  }

  public answerTo(call: AskedCall, { mcpReq }: ServerContext): Answer {
    if (!this.wasAsked(call, mcpReq.requestState<string>())) {
      return 'not asked';
    }
    const answer = inputResponse(mcpReq.inputResponses, ANSWER_KEY);
    return answer.kind === 'elicit' && answer.action === 'accept' && answer.content?.['yes'] === true ? 'yes' : 'no';
  }

  private wasAsked(call: AskedCall, state: string | undefined): boolean {
    const opened = hasText(state) ? this.seal.open(state) : null;
    if (!hasText(opened)) {
      return false;
    }
    const asked = JSON.parse(opened) as { call: string; until: number };
    return asked.call === callDigest(call) && this.now().getTime() <= asked.until;
  }
}
