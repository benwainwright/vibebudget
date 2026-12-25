import { hasText } from '@budget/core';
import { messageOf } from '#src/errors.ts';
import { logEvent } from '#src/log.ts';
import { mapTransaction } from '#src/monzo/mapping.ts';
import type { MonzoTransaction } from '#src/monzo/types.ts';
import type { ImportedTransaction, LinkedAccount } from '#src/repository/shared.ts';
import type { SyncResult } from '#src/bank-service/types.ts';
import type { JobContext } from './context.ts';
import { repayFromPot } from './repay.ts';
import {
  isComplete,
  isLeftOut,
  loggedDetails,
  transactionIn,
  type AccountMessage,
  type CompleteMessage,
  type MonzoWebhookMessage,
} from './webhook-message.ts';
import type { WebhookStatuses } from './webhook-statuses.ts';

export type WebhookOutcome = { ignored: true } | { imported: number } | { error: string };

type BeforeSync = Awaited<ReturnType<JobContext['autoBudgeter']['beforeSync']>>;

const IGNORED = { ignored: true } as const;

interface HeardInput {
  account: LinkedAccount;
  accountMessage: AccountMessage;
  outcome: string;
}

interface LeaveOutInput {
  account: LinkedAccount;
  data: AccountMessage;
  type: string;
}

interface RecordOrExplainInput {
  account: LinkedAccount;
  data: CompleteMessage;
  address: string;
}

interface RecordPaymentInput {
  account: LinkedAccount;
  data: CompleteMessage;
  origin: string;
}

interface ActOnInput {
  result: SyncResult;
  payment: ImportedTransaction;
  origin: string;
  before: BeforeSync;
}

export class WebhookRecorder {
  public constructor(
    private readonly context: JobContext,
    private readonly statuses: WebhookStatuses,
  ) {}

  public async record(message: MonzoWebhookMessage, address: string): Promise<WebhookOutcome> {
    const data = transactionIn(message);
    if (!data) {
      logEvent({
        area: 'webhook',
        message: 'Ignored: not about a transaction',
        details: { type: message.type, account: message.data?.account_id ?? null },
      });
      return IGNORED;
    }
    const account = await this.accountFor(data);
    if (!account) {
      logEvent({ area: 'webhook', message: 'Ignored: no linked account has that Monzo id', details: { monzoAccount: data.account_id } });
      return IGNORED;
    }
    if (isLeftOut(data)) {
      return this.leaveOut({ account, data, type: message.type });
    }
    if (!isComplete(data)) {
      const about = { type: message.type, ...loggedDetails(data) };
      logEvent({
        area: 'webhook',
        message: 'Ignored: the transaction’s details are missing; the next sync will bring it in',
        details: about,
      });
      await this.heard({ account, accountMessage: data, outcome: 'Left out: details missing, so syncing brings it in' });
      return IGNORED;
    }
    return this.recordOrExplain({ account, data, address });
  }

  private async accountFor(data: AccountMessage): Promise<LinkedAccount | undefined> {
    const linkedAccounts = await this.context.repository.bankLinks.linkedAccounts();
    return linkedAccounts.find((candidate) => candidate.externalId === data.account_id);
  }

  private async heard({ account, accountMessage: { amount }, outcome }: HeardInput): Promise<void> {
    await this.statuses.note(account.id, { lastMessage: { at: this.context.now().toISOString(), outcome, amount: amount ?? null } });
  }

  private async leaveOut({ account, data, type }: LeaveOutInput): Promise<WebhookOutcome> {
    if (hasText(data.id)) {
      await this.context.repository.pending.removePending(account.id, data.id);
    }
    logEvent({ area: 'webhook', message: 'Ignored: a transaction the app leaves out', details: { type, ...loggedDetails(data) } });
    await this.heard({ account, accountMessage: data, outcome: 'Left out: declined, or a card check' });
    return IGNORED;
  }

  private async recordOrExplain({ account, data, address }: RecordOrExplainInput): Promise<WebhookOutcome> {
    try {
      return await this.recordPayment({ account, data, origin: new URL(address).origin });
    } catch (error) {
      logEvent({
        area: 'webhook',
        message: 'Recording failed, so Monzo will try again',
        details: { ...loggedDetails(data), error: messageOf(error) },
      });
      await this.heard({ account, accountMessage: data, outcome: 'Recording failed, so Monzo will send it again' });
      return { error: messageOf(error) };
    }
  }

  private async recordPayment({ account, data, origin }: RecordPaymentInput): Promise<WebhookOutcome> {
    const { bank, autoBudgeter } = this.context;
    const isSettled = Boolean(data.settled);
    const before = isSettled ? await autoBudgeter.beforeSync() : null;
    const payment = mapTransaction(data as unknown as MonzoTransaction);
    const result = await bank.recordFromBank({ accountId: account.id, payment, settled: isSettled });
    if (!result) {
      const why = 'Ignored: money moved to or from a pot the app doesn’t have yet; the next sync will bring it in';
      logEvent({ area: 'webhook', message: why, details: loggedDetails(data) });
      await this.heard({ account, accountMessage: data, outcome: 'Left for syncing: a pot the app doesn’t have yet' });
      return IGNORED;
    }
    await this.actOn({ result, payment, origin, before });
    logEvent({
      area: 'webhook',
      message: isSettled ? 'Recorded in the ledger' : 'Recorded as pending',
      details: {
        account: account.id,
        ...loggedDetails(data),
        imported: result.imported,
      },
    });
    await this.heard({ account, accountMessage: data, outcome: isSettled ? 'Recorded' : 'Recorded as pending' });
    return { imported: result.imported };
  }

  private async actOn({ result, payment, origin, before }: ActOnInput): Promise<void> {
    const { autoBudgeter, pots, warnings } = this.context;
    const budgeted = await autoBudgeter.afterSync({ results: [result], via: 'webhook', origin, before });
    if (!budgeted && payment.amount < 0) {
      await repayFromPot({ pots, accountId: result.accountId, importedTransaction: payment });
    }
    await warnings.check(origin);
  }
}
