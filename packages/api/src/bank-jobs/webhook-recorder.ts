import { hasText, getMessage } from '@budget/core';
import { logEvent } from '#src/log.ts';
import { toTransaction } from '#src/monzo/mapping.ts';
import type { ImportedTransaction, LinkedAccount } from '#src/repository/shared.ts';
import type { SyncResult } from '#src/bank-service/types.ts';
import type { JobContext } from './context.ts';
import { repayFromPot } from './repay.ts';
import {
  isComplete,
  isLeftOut,
  buildLoggedDetails,
  findTransactionIn,
  type AccountMessage,
  type CompleteMessage,
  type MonzoWebhookMessage,
} from './webhook-message.ts';

export type WebhookOutcome = { ignored: true } | { imported: number } | { error: string };

type BeforeSync = Awaited<ReturnType<JobContext['autoBudgeter']['readBeforeSync']>>;

const IGNORED = { ignored: true } as const;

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
  public constructor(private readonly context: JobContext) {}

  public async record(message: MonzoWebhookMessage, address: string): Promise<WebhookOutcome> {
    const data = findTransactionIn(message);
    if (!data) {
      logEvent({
        area: 'webhook',
        message: 'Ignored: not about a transaction',
        details: { type: message.type, account: message.data?.account_id ?? null },
      });
      return IGNORED;
    }
    const account = await this.findAccountFor(data);
    if (!account) {
      logEvent({ area: 'webhook', message: 'Ignored: no linked account has that Monzo id', details: { monzoAccount: data.account_id } });
      return IGNORED;
    }
    if (isLeftOut(data)) {
      return this.leaveOut({ account, data, type: message.type });
    }
    if (!isComplete(data)) {
      const about = { type: message.type, ...buildLoggedDetails(data) };
      logEvent({
        area: 'webhook',
        message: 'Ignored: the transaction’s details are missing; the next sync will bring it in',
        details: about,
      });
      return IGNORED;
    }
    return this.recordOrExplain({ account, data, address });
  }

  private async findAccountFor(data: AccountMessage): Promise<LinkedAccount | undefined> {
    const linkedAccounts = await this.context.repository.bankLinks.listLinkedAccounts();
    return linkedAccounts.find((candidate) => candidate.externalId === data.account_id);
  }

  private async leaveOut({ account, data, type }: LeaveOutInput): Promise<WebhookOutcome> {
    if (hasText(data.id)) {
      await this.context.repository.pending.drop(account.id, data.id);
    }
    logEvent({ area: 'webhook', message: 'Ignored: a transaction the app leaves out', details: { type, ...buildLoggedDetails(data) } });
    return IGNORED;
  }

  private async recordOrExplain({ account, data, address }: RecordOrExplainInput): Promise<WebhookOutcome> {
    try {
      return await this.recordPayment({ account, data, origin: new URL(address).origin });
    } catch (error) {
      logEvent({
        area: 'webhook',
        message: 'Recording failed, so Monzo will try again',
        details: { ...buildLoggedDetails(data), error: getMessage(error) },
      });
      return { error: getMessage(error) };
    }
  }

  private async recordPayment({ account, data, origin }: RecordPaymentInput): Promise<WebhookOutcome> {
    const { bank, autoBudgeter } = this.context;
    const isSettled = Boolean(data.settled);
    const before = await autoBudgeter.readBeforeSync();
    const payment = toTransaction(data);
    const result = await bank.recordFromBank({ accountId: account.id, payment, settled: isSettled });
    if (!result) {
      const why = 'Ignored: money moved to or from a pot the app doesn’t have yet; the next sync will bring it in';
      logEvent({ area: 'webhook', message: why, details: buildLoggedDetails(data) });
      return IGNORED;
    }
    await this.actOn({ result, payment, origin, before });
    logEvent({
      area: 'webhook',
      message: isSettled ? 'Recorded in the ledger' : 'Recorded as pending',
      details: {
        account: account.id,
        ...buildLoggedDetails(data),
        imported: result.imported,
      },
    });
    return { imported: result.imported };
  }

  private async actOn({ result, payment, origin, before }: ActOnInput): Promise<void> {
    const { autoBudgeter, pots, warnings } = this.context;
    const budgeted = await autoBudgeter.runAfterSync({ results: [result], via: 'webhook', origin, before });
    if (!budgeted && payment.amount < 0) {
      await repayFromPot({ pots, accountId: result.accountId, importedTransaction: payment });
    }
    await warnings.check({ origin, paymentsStillArriving: true });
  }
}
