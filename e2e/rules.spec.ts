import { expect, test } from '@playwright/test';
import { prepare } from './prepare.ts';
import { signedIn } from './signed-in.ts';
import { Api } from './support.ts';

test.describe.configure({ mode: 'serial' });

const prepared = prepare(async ({ browser, playwright }) => {
  const api = await Api.fresh(playwright);
  const { id: current } = await api.account({ name: 'Current', startingBalance: 200 });
  const ids = await api.categories({ Everyday: ['Eating out', 'Fuel'] });
  await api.transaction({ accountId: current, payee: 'Costa Coffee', amount: -3 });
  await api.transaction({ accountId: current, payee: 'COSTA LTD', amount: -2.5 });
  await api.transaction({ accountId: current, payee: 'Shell', amount: -40 });
  const app = await signedIn({ browser, api });
  await app.rules.goto();
  return { app, api, current, ids };
});

test('previews what a new rule matches, then saves and applies it', async () => {
  const { app, current } = prepared();
  const { rules, transactions } = app;
  const form = await rules.add();
  await form.name.fill('Coffee');
  await form.statement.fill('set category = "Eating out" and payee = Costa and memo = "Flat white" where costa');
  await form.preview();
  await expect(form.matchCount).toHaveText('Matches 2 saved transactions');
  await form.saveAndApply();
  await expect(rules.notice('Categorised 2 transactions, renamed 2 and set the memo of 2')).toBeVisible();
  await expect(rules.rule('Coffee')).toContainText('set category = "Eating out" and payee = Costa and memo = "Flat white" where costa');

  await transactions.goto(current);
  await expect(transactions.transaction('Costa')).toHaveCount(2);
  await expect(transactions.transaction('Costa').first()).toContainText('Flat white');
  await expect(transactions.category('Costa').first()).toHaveText('Eating out');
  await rules.goto();
});

test('applies saved rules to transactions without a category', async () => {
  const { app, api, ids } = prepared();
  await api.call({
    method: 'POST',
    path: '/rules',
    data: {
      name: 'Fuel',
      query: 'payee ~ shell',
      categoryId: ids['Fuel'],
    },
  });
  await app.reload();
  await app.rules.applyRules();
  await expect(app.rules.notice('Categorised 1 transaction')).toBeVisible();
});

test('explains where a transaction’s category came from', async () => {
  const { app, current } = prepared();
  const { rules, transactions, page } = app;
  await transactions.goto(current);
  const why = await transactions.whyCategory('Shell');
  await expect(why).toContainText('From the rule “Fuel”.');
  await expect(why).toContainText('None match');
  await page.keyboard.press('Escape');
  await expect(why).toHaveCount(0);

  await transactions.categorise('Shell', 'Eating out');
  await expect(transactions.category('Shell')).toHaveText('Eating out');
  await expect(await transactions.whyCategory('Shell')).toContainText(
    'You chose this yourself, so scheduled payments and rules leave it alone.',
  );
  await page.keyboard.press('Escape');
  await rules.goto();
  await rules.applyRules();
  await expect(rules.notice(/transaction|renamed|memo|linked/i).first()).toBeVisible();
  await transactions.goto(current);
  await expect(transactions.category('Shell')).toHaveText('Eating out');
  await rules.goto();
});

test('reorders rules', async () => {
  const { app } = prepared();
  const { rules } = app;
  await expect.poll(() => rules.ruleNames()).toEqual(['Coffee', 'Fuel']);
  await rules.moveUp('Fuel');
  await expect.poll(() => rules.ruleNames()).toEqual(['Fuel', 'Coffee']);
});

test('turns a rule off, and edits it', async () => {
  const { app } = prepared();
  const { rules } = app;
  await rules.isOn('Coffee').click();
  await expect(rules.isOn('Coffee')).not.toBeChecked();
  const form = await rules.edit('Coffee');
  await expect(form.on).not.toBeChecked();
  await form.name.fill('Coffee shops');
  await form.save();
  await expect(rules.rule('Coffee shops')).toBeVisible();
});

test('puts a deleted rule back in its place', async () => {
  const { app } = prepared();
  const { rules } = app;
  await expect.poll(() => rules.ruleNames()).toEqual(['Fuel', 'Coffee shops']);
  await rules.delete('Fuel');
  await expect(rules.rule('Fuel')).toHaveCount(0);
  await rules.undo('Deleted Fuel');
  await expect.poll(() => rules.ruleNames()).toEqual(['Fuel', 'Coffee shops']);
  await expect(rules.isOn('Fuel')).toBeEnabled();
  await app.reload();
  await expect.poll(() => rules.ruleNames()).toEqual(['Fuel', 'Coffee shops']);
});

test('deletes a rule, leaving what it categorised', async () => {
  const { app, current } = prepared();
  const { rules, transactions } = app;
  await rules.delete('Coffee shops');
  await expect(rules.rule('Coffee shops')).toHaveCount(0);
  await transactions.goto(current);
  await expect(transactions.category('Costa').first()).toHaveText('Eating out');
});
