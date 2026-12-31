import { afterEach, describe, expect, it, vi } from 'bun:test';
import { PotSync } from '#src/pot-sync/pot-sync.ts';
import { NOW } from '#test/support/now.ts';
import { testApp } from '#test/support/people-fixtures.ts';
import { link, monzoApp, seeded } from '#test/support/webhooks-fixtures.ts';

const now = () => NOW;

afterEach(() => {
  vi.restoreAllMocks();
});

function pots(linked: string[]) {
  const { repository, bank } = testApp;
  vi.spyOn(bank, 'listPotAccountIds').mockResolvedValue(linked);
  return new PotSync({ repository, bank, now });
}

const choose = (accountId: string | null) => testApp.repository.settings.setSetting('pots', { accountId });

describe('the account whose pots hold the budget', () => {
  it('is the first one linked until another is chosen', async () => {
    expect(await pots(['first', 'second']).readSettings()).toHaveProperty('accountId', 'first');
    await choose('second');
    expect(await pots(['first', 'second']).readSettings()).toHaveProperty('accountId', 'second');
  });

  it('is the first one again when the one chosen is no longer linked', async () => {
    await choose('gone');
    expect(await pots(['first']).readSettings()).toHaveProperty('accountId', 'first');
    expect(await pots([]).readSettings()).toHaveProperty('accountId', null);
  });

  it('is left alone while none is linked', async () => {
    const potSync = pots([]);
    const reading = vi.spyOn(testApp.bank, 'syncPotPayments');
    expect(await potSync.run()).toEqual({ live: false, plan: null, made: [] });
    expect(reading).not.toHaveBeenCalled();
  });
});

describe('sorting out the pots', () => {
  it('reads what was paid from them first, unless that’s just been done', async () => {
    await link();
    const reading = vi.spyOn(monzoApp.bank, 'syncPotPayments');
    const potSync = new PotSync({ repository: monzoApp.repository, bank: monzoApp.bank, now });
    await potSync.run({ justSynced: true });
    expect(reading).not.toHaveBeenCalled();
    await potSync.run();
    expect(reading).toHaveBeenCalledOnce();
  });
});

describe('the webhooks’ log', () => {
  it('says there are no linked accounts only when there are none', async () => {
    await link();
    expect(seeded.logs.join('\n')).not.toContain('No linked accounts to have webhooks');
  });
});
