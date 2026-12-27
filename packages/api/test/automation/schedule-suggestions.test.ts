import { describe, expect, it } from 'vitest';
import { seed, testApp } from '#test/support/automation-fixtures.ts';

describe('rules', () => {
  it('suggests schedules for repeating payments, until one is set up or dismissed', async () => {
    const { spend } = await seed();
    for (const date of ['2026-09-05', '2026-10-05', '2026-11-05', '2026-12-05']) {
      await spend('Netflix', -1099, date);
    }
    for (const date of ['2026-10-01', '2026-11-01', '2026-12-01']) {
      await spend('Gym', -3000, date);
    }
    const [netflix, gym] = await testApp.call.body('GET', '/recurring/suggestions');
    expect(netflix).toMatchObject({
      name: 'Netflix',
      frequency: 'monthly',
      amount: -1099,
      count: 4,
      nextDate: '2027-01-05',
    });
    expect(gym).toMatchObject({ name: 'Gym' });

    expect(
      await testApp.call.status('POST', '/recurring/suggestions/dismiss', { key: gym!.key }),
    ).toBe(200);
    await testApp.call('POST', '/recurring/suggestions/dismiss', { key: gym!.key });
    await testApp.call('POST', '/recurring', {
      name: 'Netflix',
      frequency: 'monthly',
      query: netflix!.query,
      amount: netflix!.amount,
      anchorDate: netflix!.lastDate,
    });
    expect(await testApp.call.body('GET', '/recurring/suggestions')).toEqual([]);
    expect(await testApp.call.status('POST', '/recurring/suggestions/dismiss', { key: '' })).toBe(
      400,
    );
  });

  it('keeps each scan for the day, and looks only at the last six months for the home page', async () => {
    const { spend } = await seed();
    for (const date of ['2024-11-20', '2025-11-20', '2026-11-20']) {
      await spend('Insurer', -30_000, date);
    }
    for (const date of ['2026-10-03', '2026-11-03', '2026-12-03']) {
      await spend('Spotify', -1199, date);
    }
    const names = async (scope: string) => {
      const suggestions = await testApp.call.body('GET', `/recurring/suggestions?scope=${scope}`);
      return suggestions.map((suggestion) => suggestion.name);
    };
    expect(await names('recent')).toEqual(['Spotify']);
    expect(await names('all')).toEqual(['Spotify', 'Insurer']);
    expect(await testApp.call.status('GET', '/recurring/suggestions?scope=soon')).toBe(400);

    for (const date of ['2026-10-10', '2026-11-10', '2026-12-10']) {
      await spend('Gym', -3000, date);
    }
    expect(await names('recent')).toEqual(['Spotify']);
    testApp.setNow(new Date(Date.parse('2026-12-16T09:00:00Z')));
    expect(await names('recent')).toEqual(['Gym', 'Spotify']);
    expect(await names('all')).toEqual(['Gym', 'Spotify', 'Insurer']);

    const [, spotify] = await testApp.call.body('GET', '/recurring/suggestions?scope=recent');
    for (const date of ['2026-10-12', '2026-11-12', '2026-12-12']) {
      await spend('Cinema', -1500, date);
    }
    await testApp.call('POST', '/recurring', {
      name: 'Spotify',
      frequency: 'monthly',
      anchorDate: '2026-12-03',
      query: spotify!.query,
      amount: spotify!.amount,
    });
    expect(await names('recent')).toEqual(['Gym']);
    expect(await names('all')).toEqual(['Gym', 'Insurer']);
  });
});
