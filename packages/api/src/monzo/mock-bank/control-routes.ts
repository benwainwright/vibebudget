import { requirePresent, hasText } from '@budget/core';
import { Hono } from 'hono';
import { HttpStatus } from '#src/http-status.ts';
import { ACCOUNT_ID, toPence, type MockMonzo } from './mock-monzo.ts';
import type { MockSignIn } from './mock-sign-in.ts';

interface PaymentRequest {
  amount: string;
  name: string;
  date?: string;
  potId?: string;
  listMove?: boolean;
  pending?: boolean;
}

interface PotPaymentRequest {
  amount: string;
  name: string;
  created?: string;
  pending?: boolean;
  scheme?: string;
}

function payFromPot(monzo: MockMonzo, { potId, listMove, amount }: PaymentRequest): void {
  const pot = monzo.findPot(potId);
  if (!pot) {
    return;
  }
  pot.balance += toPence(amount);
  if (listMove === true) {
    monzo.addPotMove(pot, toPence(amount));
  } else {
    monzo.takeFromBalance(toPence(amount));
  }
}

function pay(monzo: MockMonzo, payment: PaymentRequest) {
  const { amount, name, date, potId, pending } = payment;
  payFromPot(monzo, payment);
  return monzo.add({
    created: hasText(date) ? `${date}T12:00:00.000Z` : monzo.addDaysToNow(0),
    amount: toPence(amount),
    description: name.toUpperCase(),
    merchant: { name },
    ...(hasText(potId) && { scheme: 'bacs', metadata: { pot_id: potId } }),
    ...(pending === true && { settled: '' }),
  });
}

const createPotRoutes = (monzo: MockMonzo) =>
  new Hono()
    .post('/mock/pots/:id/minimum', async (context) => {
      const { minimum } = await context.req.json<{ minimum: string }>();
      monzo.setMinimum(context.req.param('id'), toPence(minimum));
      return context.json({ ok: true }, HttpStatus.Ok);
    })

    .post('/mock/pots/:id/payments', async (context) => {
      const request = await context.req.json<PotPaymentRequest>();
      const { amount, name, created = monzo.readNow(), pending = false, scheme = 'mastercard' } = request;
      const pot = requirePresent(monzo.findPot(context.req.param('id')));
      monzo.addPotPayment({ pot, amount: toPence(amount), name, created, pending, scheme });
      return context.json({ ok: true }, HttpStatus.Created);
    });

export function createControlRoutes(monzo: MockMonzo, signIn: MockSignIn) {
  return new Hono()
    .post('/mock/expire', (context) => {
      signIn.expireAll();
      return context.json({ ok: true }, HttpStatus.Ok);
    })

    .post('/mock/wear-out', (context) => {
      signIn.wearOutAll();
      return context.json({ ok: true }, HttpStatus.Ok);
    })

    .post('/mock/transactions', async (context) => {
      const transaction = pay(monzo, await context.req.json<PaymentRequest>());
      return context.json({ ok: true, transaction: { account_id: ACCOUNT_ID, ...transaction } }, HttpStatus.Created);
    })

    .get('/mock/webhooks', (context) => context.json({ webhooks: monzo.webhooks }, HttpStatus.Ok))

    .post('/mock/settle', (context) => {
      monzo.settleAll();
      return context.json({ ok: true }, HttpStatus.Ok);
    })

    .route('/', createPotRoutes(monzo));
}
