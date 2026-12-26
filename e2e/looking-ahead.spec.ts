import { createECDH, randomBytes } from 'node:crypto';
import { required } from '@budget/core';
import { expect } from '@playwright/test';
import { daysFromToday } from './days.ts';
import { type Api, MONTH, pounds, TODAY } from './support.ts';
import { test } from './with-api.ts';

const monthsFromNow = (count: number): string => {
  const [year, month] = MONTH.split('-').map(Number);
  return new Date(Date.UTC(required(year), required(month) - 1 + count, 1)).toISOString().slice(0, 7);
};

const NEXT_MONTH = monthsFromNow(1);

interface Step {
  month: string;
  categoryId: string;
  amount: number;
  reason: { kind: string };
}

interface ForecastEvent {
  date: string;
  name: string;
  kind: string;
  amount: number;
  short: number;
  madeUp: { amount: number } | null;
}

const autoBudget = async (api: Api) => {
  const run = await api.call<{ outcome: { result: { steps: Step[] } } }>({ method: 'POST', path: '/budget/auto' });
  return run;
};

const forecast = async (api: Api, query: Record<string, string> = {}) =>
  api.call<{ from: string; events: ForecastEvent[]; firstEmptyDay: string | null }>({
    method: 'GET',
    path: `/reports/forecast?${new URLSearchParams(query).toString()}`,
  });

const wage = async (api: Api, fields: Record<string, unknown> = {}) =>
  api.schedule({ name: 'Wages', amount: pounds(2000), anchorDate: daysFromToday(10), categoryId: 'income', isSalary: true, ...fields });

const newDevice = () => {
  const keys = createECDH('prime256v1');
  return { p256dh: keys.generateKeys('base64url'), auth: randomBytes(16).toString('base64url') };
};

interface DailySync {
  warned: string[];
  autoBudget?: { steps: Step[] };
}

const dailySync = async (api: Api): Promise<DailySync> => {
  const answered = await api.schedulerCalls('sync');
  const { people } = (await answered.json()) as { people: DailySync[] };
  return required(people[0]);
};

test('sends warnings to every device once something goes wrong', async ({ api }) => {
  for (const endpoint of ['https://localhost:9/phone', 'https://localhost:9/laptop']) {
    await api.call({ method: 'POST', path: '/push/subscriptions', data: { endpoint, keys: newDevice() } });
  }
  await api.linkMonzo();
  await dailySync(api);
  const ids = await api.categories({ Everyday: ['Groceries', 'Fun', 'Rent', 'Phone'] });
  const { id: cash } = await api.account({ name: 'Cash', startingBalance: 10 });
  for (const name of ['Groceries', 'Fun']) {
    await api.transaction({ accountId: cash, payee: name, amount: -5000, fields: { categoryId: ids[name] } });
  }
  for (const name of ['Rent', 'Phone']) {
    await api.schedule({ name, amount: pounds(-900), anchorDate: daysFromToday(2), categoryId: ids[name] });
  }
  const { warned } = await dailySync(api);
  expect(warned).toEqual(expect.arrayContaining(['overspent', 'bills', 'forecast']));
});

test('auto budgets for weekly spending up to pay day, and for later months taken below nothing', async ({ api }) => {
  await api.account({ name: 'Current', startingBalance: 6000 });
  const ids = await api.categories({ Everyday: ['Food', 'Gym', 'Gifts', 'Holiday'] });
  const [food, gym, gifts, holiday] = ['Food', 'Gym', 'Gifts', 'Holiday'].map((name) => required(ids[name]));
  await wage(api);
  const weekly = { kind: 'weekly', mode: 'add', unit: 'week', dueDate: TODAY };
  await api.target({ categoryId: required(food), amount: 30, extra: weekly });
  await api.target({ categoryId: required(gym), amount: 40 });
  await api.target({
    categoryId: required(holiday),
    amount: 600,
    extra: { kind: 'yearly', unit: 'year', dueDate: `${monthsFromNow(6)}-15` },
  });
  for (const categoryId of [gym, gifts, holiday]) {
    await api.assign({ categoryId: required(categoryId), amount: -25, month: NEXT_MONTH });
  }
  const before = await api.call({ method: 'GET', path: `/budget/${NEXT_MONTH}` });
  expect(before).toBeTruthy();
  const run = await autoBudget(api);
  const { groups } = await api.call<{ groups: { categories: { id: string; assigned: number }[] }[] }>({
    method: 'GET',
    path: `/budget/${NEXT_MONTH}`,
  });
  const assigned = (id: string | undefined) =>
    required(groups.flatMap((group) => group.categories).find((category) => category.id === id)).assigned;
  expect(run).toBeTruthy();
  expect(assigned(food)).toBeGreaterThanOrEqual(pounds(120));
  expect(assigned(gym)).toBeGreaterThanOrEqual(0);
  expect(assigned(gifts)).toBe(0);
});

test('auto budgets when a salary arrives, or a refund leaves too much in a category', async ({ api }) => {
  const [monzo] = await api.linkMonzo();
  const ids = await api.categories({ Everyday: ['Clothes', 'Food'] });
  const clothes = required(ids['Clothes']);
  await api.target({ categoryId: required(ids['Food']), amount: 2500 });
  await api.call({ method: 'PATCH', path: `/categories/${String(ids['Food'])}`, data: { potId: 'pot_mock_holiday' } });
  await api.call({ method: 'PATCH', path: '/pots/settings', data: { autoBudgetOnIncome: true, enabled: true } });
  await api.call({ method: 'POST', path: '/rules', data: { name: 'Clothes', query: 'payee ~ tailor', categoryId: clothes } });
  await api.bankSends({ amount: '70.00', name: 'Tailor' });
  const { autoBudget: afterRefund } = await dailySync(api);
  expect(afterRefund?.steps.map((step) => step.reason.kind)).toContain('overfunded');
  const runs = async () => api.call<{ trigger: { kind: string } }[]>({ method: 'GET', path: '/budget/auto/runs' });

  await wage(api, { categoryId: null, query: 'payee ~ employer', anchorDate: TODAY });
  await api.bankSends({ amount: '900.00', name: 'Employer' });
  await api.sync(required(monzo));
  expect(JSON.stringify(await runs())).toContain('Employer');
});

test('forecasts from today or a later day, making up what a long target missed', async ({ api }) => {
  const { id: accountId } = await api.account({ name: 'Current', startingBalance: 60 });
  const ids = await api.categories({ Everyday: ['Food', 'Holiday', 'Car'] });
  const holiday = required(ids['Holiday']);
  const yearly = (day: string) => ({ kind: 'yearly', unit: 'year', dueDate: `${monthsFromNow(8)}-${day}` });
  await api.target({ categoryId: holiday, amount: 900, extra: yearly('02') });
  await api.target({ categoryId: required(ids['Car']), amount: 300, extra: yearly('28') });
  await api.assign({ categoryId: holiday, amount: 40 });
  await api.assign({ categoryId: holiday, amount: 25 });
  await api.assign({ categoryId: required(ids['Car']), amount: 20 });
  await api.transaction({ accountId, payee: 'Lunch', amount: -5, fields: { categoryId: ids['Food'] } });
  await wage(api, { amount: pounds(400), anchorDate: `${NEXT_MONTH}-20` });
  const whole = await forecast(api);
  expect(whole.from).toBe(TODAY);
  expect(whole.events.some((event) => event.madeUp !== null)).toBe(true);
  const later = await forecast(api, { from: `${monthsFromNow(2)}-01`, to: `${monthsFromNow(3)}-15` });
  expect(later.from).toBe(`${monthsFromNow(2)}-01`);
});

test('forecasts a scenario that snoozes, stops, replaces and adds', async ({ api }) => {
  await api.account({ name: 'Current', startingBalance: 3000 });
  const ids = await api.categories({ Everyday: ['Food', 'Gym', 'Fun'] });
  const [food, gym, fun] = ['Food', 'Gym', 'Fun'].map((name) => required(ids[name]));
  for (const categoryId of [food, gym, fun]) {
    await api.target({ categoryId: required(categoryId), amount: 100 });
    await api.assign({ categoryId: required(categoryId), amount: 100 });
  }
  await api.call({ method: 'PUT', path: `/budget/${MONTH}/categories/${String(fun)}/target/snooze`, data: { snoozed: true } });
  await api.call({ method: 'POST', path: `/budget/${MONTH}/move`, data: { fromCategoryId: food, toCategoryId: gym, amount: pounds(30) } });
  const schedules = [];
  for (const name of ['Rent', 'Club', 'Tax']) {
    const { id } = await api.schedule({
      name,
      amount: pounds(-50),
      anchorDate: daysFromToday(3),
      categoryId: fun,
      query: `payee = ${name}`,
    });
    schedules.push(id);
  }
  const [rent, club] = schedules;
  const payment = { frequency: 'monthly', date: daysFromToday(4), categoryId: fun };
  const overlay = {
    targets: [
      { categoryId: food, month: MONTH, amount: pounds(60) },
      { categoryId: food, month: NEXT_MONTH, amount: pounds(70), until: monthsFromNow(2) },
    ],
    snoozes: [
      { categoryId: fun, month: MONTH, snoozed: false },
      { categoryId: gym, month: NEXT_MONTH, snoozed: true },
    ],
    payments: [
      { ...payment, id: 'dearer', name: 'Dearer rent', amount: pounds(-80), recurringId: rent },
      { ...payment, id: 'extra', name: 'Lessons', amount: pounds(-20) },
      { ...payment, id: 'more', name: 'Bonus', amount: pounds(500), categoryId: 'income' },
    ],
    stopped: [
      { recurringId: rent, from: TODAY },
      { recurringId: club, from: NEXT_MONTH.concat('-01') },
    ],
  };
  const { id } = await api.call<{ id: string }>({ method: 'POST', path: '/scenarios', data: { name: 'What if', overlay } });
  const { events } = await forecast(api, { scenario: id, months: '4' });
  const names = events.map((event) => event.name);
  expect(names).toEqual(expect.arrayContaining(['Dearer rent', 'Lessons', 'Bonus', 'Tax']));
  expect(names).not.toContain('Rent');
});

test('shares money between several pots, and later months’ money into one of its own', async ({ api }) => {
  await api.linkMonzo();
  const ids = await api.categories({ Everyday: ['Food', 'Gym'] });
  const pots = ['pot_mock_bills', 'pot_mock_holiday'];
  for (const [index, name] of ['Food', 'Gym'].entries()) {
    await api.call({ method: 'PATCH', path: `/categories/${String(ids[name])}`, data: { potId: pots[index] } });
    await api.assign({ categoryId: required(ids[name]), amount: 20 + index });
    await api.assign({ categoryId: required(ids[name]), amount: 15, month: NEXT_MONTH });
  }
  await api.call({ method: 'PATCH', path: '/pots/settings', data: { enabled: true, laterPotId: 'pot_mock_later' } });
  await api.call({ method: 'POST', path: '/pots/sync' });
  const accounts = await api.call<{ name: string; pots: { name: string; balance: number }[] }[]>({ method: 'GET', path: '/pots/all' });
  expect(JSON.stringify(accounts)).toContain('Later');
  const bills = await api.accountNamed('Bills');
  expect(await api.refusal({ method: 'PUT', path: `/accounts/${bills}/spent-on`, data: { categoryId: ids['Gym'] } })).toContain('Food');
});
