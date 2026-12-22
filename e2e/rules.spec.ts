import { expect, test } from '@playwright/test';
import { App } from './pages/app.ts';
import { Api } from './support.ts';

// Rules: previewing what one matches, saving and applying it to what's
// already there, turning one off, editing, reordering and deleting.
test.describe.configure({ mode: 'serial' });

let app: App;
let api: Api;
let current: string;
let ids: Record<string, string>;

test.beforeAll(async ({ browser, playwright }) => {
  api = await Api.fresh(playwright);
  current = (await api.account('Current', 200)).id;
  ids = await api.categories({ Everyday: ['Eating out', 'Fuel'] });
  await api.transaction(current, 'Costa Coffee', -3);
  await api.transaction(current, 'COSTA LTD', -2.5);
  await api.transaction(current, 'Shell', -40);
  app = await App.signedIn(browser, api);
  await app.rules.goto();
});

test.afterAll(async () => {
  await app.close();
  await api.dispose();
});

test('previews what a new rule matches, then saves and applies it', async () => {
  const { rules, transactions } = app;
  const form = await rules.add();
  await form.name.fill('Coffee');
  await form.statement.fill('set category = "Eating out" and payee = Costa and memo = "Flat white" where costa');
  await form.preview();
  await expect(form.matchCount).toHaveText('Matches 2 saved transactions');
  await form.saveAndApply();
  await expect(rules.notice('Categorised 2 transactions, renamed 2, set the memo of 2')).toBeVisible();
  await expect(rules.rule('Coffee')).toContainText('set category = "Eating out" and payee = Costa and memo = "Flat white" where costa');

  await transactions.goto(current);
  await expect(transactions.transaction('Costa')).toHaveCount(2);
  await expect(transactions.transaction('Costa').first()).toContainText('Flat white');
  await expect(transactions.category('Costa').first()).toHaveValue('Eating out');
  await rules.goto();
});

test('applies saved rules to transactions without a category', async () => {
  await api.call('POST', '/rules', {
    name: 'Fuel',
    query: 'payee ~ shell',
    categoryId: ids.Fuel,
  });
  await app.reload();
  await app.rules.applyRules();
  await expect(app.rules.notice('Categorised 1 transaction')).toBeVisible();
});

test('explains where a transaction’s category came from', async () => {
  const { rules, transactions, page } = app;
  await transactions.goto(current);
  const why = await transactions.whyCategory('Shell');
  await expect(why).toContainText('The rule “Fuel” gave it Fuel.');
  await expect(why).toContainText('none match.');
  await page.keyboard.press('Escape');
  await expect(why).toHaveCount(0);

  // Chosen by hand, it's left alone, even when rules are applied again.
  await transactions.categorise('Shell', 'Eating out');
  await expect(transactions.category('Shell')).toHaveValue('Eating out');
  await expect(await transactions.whyCategory('Shell')).toContainText(
    'You chose Eating out yourself, so rules and schedules leave it alone.',
  );
  await page.keyboard.press('Escape');
  await rules.goto();
  await rules.applyRules();
  await expect(rules.notice(/./).first()).toBeVisible();
  await transactions.goto(current);
  await expect(transactions.category('Shell')).toHaveValue('Eating out');
  await rules.goto();
});

test('reorders rules', async () => {
  const { rules } = app;
  await expect.poll(() => rules.ruleNames()).toEqual(['Coffee', 'Fuel']);
  await rules.moveUp('Fuel');
  await expect.poll(() => rules.ruleNames()).toEqual(['Fuel', 'Coffee']);
});

test('turns a rule off, and edits it', async () => {
  const { rules } = app;
  await rules.isOn('Coffee').click();
  await expect(rules.isOn('Coffee')).not.toBeChecked();
  const form = await rules.edit('Coffee');
  await expect(form.on).not.toBeChecked();
  await form.name.fill('Coffee shops');
  await form.save();
  await expect(rules.rule('Coffee shops')).toBeVisible();
});

test('deletes a rule, leaving what it categorised', async () => {
  const { rules, transactions } = app;
  await rules.delete('Coffee shops');
  await expect(rules.rule('Coffee shops')).toHaveCount(0);
  await transactions.goto(current);
  await expect(transactions.category('Costa').first()).toHaveValue('Eating out');
});
