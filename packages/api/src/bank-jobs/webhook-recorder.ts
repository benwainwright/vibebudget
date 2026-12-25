import { messageOf } from '../errors.ts';
import { logEvent } from '../log.ts';
import { mapTransaction } from '../monzo/mapping.ts';
import type { MonzoTransaction } from '../monzo/client.ts';
import type { ImportedTransaction, LinkedAccount } from '../repository/index.ts';
import type { SyncResult } from '../bank-service/index.ts';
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

/**
 * Records a transaction Monzo's webhook sent, as pending until it settles
 * and then in the ledger, so it shows straight away without asking Monzo,
 * whose list can lag behind its webhooks. Repeats change nothing. Syncing
 * reconciles with Monzo's list, and catches anything a lost webhook missed.
 */
export class WebhookRecorder {
  constructor(
    private readonly context: JobContext,
    private readonly statuses: WebhookStatuses,
  ) {}

  async record(message: MonzoWebhookMessage, address: string): Promise<WebhookOutcome> {
    const data = transactionIn(message);
    if (!data) {
      logEvent('webhook', 'Ignored: not about a transaction', { type: message.type, account: message.data?.account_id ?? null });
      return IGNORED;
    }
    const account = await this.accountFor(data);
    if (!account) {
      logEvent('webhook', 'Ignored: no linked account has that Monzo id', { monzoAccount: data.account_id });
      return IGNORED;
    }
    if (isLeftOut(data)) return this.leaveOut(account, data, message.type);
    if (!isComplete(data)) {
      const about = { type: message.type, ...loggedDetails(data) };
      logEvent('webhook', 'Ignored: the transaction’s details are missing; the next sync will bring it in', about);
      await this.heard(account, data, 'Left out: details missing, so syncing brings it in');
      return IGNORED;
    }
    return this.recordOrExplain(account, data, address);
  }

  private async accountFor(data: AccountMessage): Promise<LinkedAccount | undefined> {
    return (await this.context.repository.bankLinks.linkedAccounts()).find((candidate) => candidate.externalId === data.account_id);
  }

  private async heard(account: LinkedAccount, { amount }: AccountMessage, outcome: string): Promise<void> {
    await this.statuses.note(account.id, { lastMessage: { at: this.context.now().toISOString(), outcome, amount: amount ?? null } });
  }

  private async leaveOut(account: LinkedAccount, data: AccountMessage, type: string): Promise<WebhookOutcome> {
    // One that was pending until now, such as a hold that was let go, isn't spent after all.
    if (data.id) await this.context.repository.pending.removePending(account.id, data.id);
    logEvent('webhook', 'Ignored: a transaction the app leaves out', { type, ...loggedDetails(data) });
    await this.heard(account, data, 'Left out: declined, or a card check');
    return IGNORED;
  }

  private async recordOrExplain(account: LinkedAccount, data: CompleteMessage, address: string): Promise<WebhookOutcome> {
    try {
      return await this.recordPayment(account, data, new URL(address).origin);
    } catch (error) {
      // An error makes Monzo send it again later, which is safe: recording it twice changes nothing.
      logEvent('webhook', 'Recording failed, so Monzo will try again', { ...loggedDetails(data), error: messageOf(error) });
      await this.heard(account, data, 'Recording failed, so Monzo will send it again');
      return { error: messageOf(error) };
    }
  }

  private async recordPayment(account: LinkedAccount, data: CompleteMessage, origin: string): Promise<WebhookOutcome> {
    const { bank, autoBudgeter } = this.context;
    const settled = Boolean(data.settled);
    // Only settled payments change the ledger, so nothing else can set auto budget off.
    const before = settled ? await autoBudgeter.beforeSync() : null;
    const payment = mapTransaction(data as unknown as MonzoTransaction);
    const result = await bank.recordFromBank(account.id, payment, settled);
    if (!result) {
      const why = 'Ignored: money moved to or from a pot the app doesn’t have yet; the next sync will bring it in';
      logEvent('webhook', why, loggedDetails(data));
      await this.heard(account, data, 'Left for syncing: a pot the app doesn’t have yet');
      return IGNORED;
    }
    await this.actOn(result, payment, origin, before);
    logEvent('webhook', settled ? 'Recorded in the ledger' : 'Recorded as pending', {
      account: account.id,
      ...loggedDetails(data),
      imported: result.imported,
    });
    await this.heard(account, data, settled ? 'Recorded' : 'Recorded as pending');
    return { imported: result.imported };
  }

  /** What a payment sets off: auto budget, or else repaying it from its category's pot, then any warnings. */
  private async actOn(result: SyncResult, payment: ImportedTransaction, origin: string, before: BeforeSync): Promise<void> {
    const { autoBudgeter, pots, warnings } = this.context;
    const budgeted = await autoBudgeter.afterSync([result], 'webhook', origin, before);
    // Auto budget has already brought every pot into line.
    // Money put in a pot counts too, when that's spending it; otherwise it has no category to repay from.
    if (!budgeted && payment.amount < 0) await repayFromPot(pots, result.accountId, payment);
    await warnings.check(origin);
  }
}
