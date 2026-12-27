import { required, hasText } from '@budget/core';
import { Hono } from 'hono';
import { HttpStatus } from '#src/http-status.ts';
import { ACCOUNT_ID, inPence, type MockMonzo } from './mock-monzo.ts';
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
}

function payFromPot(monzo: MockMonzo, { potId, listMove, amount }: PaymentRequest): void {
  const pot = monzo.potWith(potId);
  if (!pot) {
    return;
  }
  pot.balance += inPence(amount);
  if (listMove === true) {
    monzo.addPotMove(pot, inPence(amount));
  } else {
    monzo.takeFromBalance(inPence(amount));
  }
}

function pay(monzo: MockMonzo, payment: PaymentRequest) {
  const { amount, name, date, potId, pending } = payment;
  payFromPot(monzo, payment);
  return monzo.add({
    created: hasText(date) ? `${date}T12:00:00.000Z` : monzo.daysFromNow(0),
    amount: inPence(amount),
    description: name.toUpperCase(),
    merchant: { name },
    ...(hasText(potId) && { scheme: 'bacs', metadata: { pot_id: potId } }),
    ...(pending === true && { settled: '' }),
  });
}

const potRoutes = (monzo: MockMonzo) =>
  new Hono()
    .post('/mock/pots/:id/minimum', async (context) => {
      const { minimum } = await context.req.json<{ minimum: string }>();
      monzo.setMinimum(context.req.param('id'), inPence(minimum));
      return context.json({ ok: true }, HttpStatus.Ok);
    })

    .post('/mock/pots/:id/payments', async (context) => {
      const {
        amount,
        name,
        created = monzo.now(),
        pending = false,
      } = await context.req.json<PotPaymentRequest>();
      const pot = required(monzo.potWith(context.req.param('id')));
      monzo.addPotPayment({ pot, amount: inPence(amount), name, created, pending });
      return context.json({ ok: true }, HttpStatus.Created);
    });

export function controlRoutes(monzo: MockMonzo, signIn: MockSignIn) {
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
      return context.json(
        { ok: true, transaction: { account_id: ACCOUNT_ID, ...transaction } },
        HttpStatus.Created,
      );
    })

    .get('/mock/webhooks', (context) => context.json({ webhooks: monzo.webhooks }, HttpStatus.Ok))

    .post('/mock/settle', (context) => {
      monzo.settleAll();
      return context.json({ ok: true }, HttpStatus.Ok);
    })

    .route('/', potRoutes(monzo));
}
