import { describe, expect, it } from 'bun:test';
import { hasLostRace, isPassingProblem, describeReason } from '#src/db/problems.ts';
import { Clients, registrationSchema } from '#src/oauth/clients.ts';
import { isAllowedRedirect, isSameRedirect } from '#src/oauth/redirects.ts';
import { readBearer, resolvePublicUrl } from '#src/routes/context.ts';

const CLAUDE = 'https://claude.ai/api/mcp/auth_callback';

describe('the address the app was asked at', () => {
  it.each([
    ['https', 'https://budget.test/x'],
    ['https, http', 'https://budget.test/x'],
    [' https ,http', 'https://budget.test/x'],
    ['gopher', 'http://budget.test/x'],
    [undefined, 'http://budget.test/x'],
  ])('goes by the proxy’s “%s”', (forwarded, address) => {
    expect(resolvePublicUrl('http://budget.test/x', forwarded)).toBe(address);
  });

  it('can become http again', () => {
    expect(resolvePublicUrl('https://budget.test/x', 'http')).toBe('http://budget.test/x');
  });

  it('has a token only after “Bearer”', () => {
    expect(readBearer('Bearer abc')).toBe('abc');
    expect(readBearer('Basic abc')).toBe('');
    expect(readBearer(undefined)).toBe('');
  });
});

const named = (name: string) => registrationSchema.parse({ redirect_uris: [CLAUDE], client_name: name }).client_name;

describe('an app that connects', () => {
  it('can go back to any of the addresses it gave', () => {
    const clients = new Clients('secret');
    const { clientId } = clients.register({ redirect_uris: ['http://localhost:1/back', CLAUDE], client_name: 'Claude' });
    expect(clients.findClient(clientId, CLAUDE)).toHaveProperty('name', 'Claude');
    expect(clients.findClient(clientId, 'http://localhost:2/back')).toHaveProperty('name', 'Claude');
    expect(clients.findClient(clientId, 'http://localhost:2/elsewhere')).toBeNull();
  });

  it('has its name tidied and shortened', () => {
    expect(named('  Claude  ')).toBe('Claude');
    expect(named('x'.repeat(61))).toBe('x'.repeat(60));
  });

  it('may use another port only on this device', () => {
    expect(isSameRedirect('http://127.0.0.1:5000/back', 'http://127.0.0.1:6000/back')).toBe(true);
    expect(isSameRedirect('https://claude.ai:444/api/mcp/auth_callback', CLAUDE)).toBe(false);
    expect(isAllowedRedirect('not an address')).toBe(false);
  });
});

describe('a database problem', () => {
  it('is told by its cause', () => {
    const lost = new Error('Failed query', { cause: { code: '23505', message: 'duplicate key' } });
    expect(hasLostRace(lost)).toBe(true);
    expect(hasLostRace(new Error('Failed query'))).toBe(false);
    expect(describeReason(lost)).toBe('duplicate key');
    expect(isPassingProblem(lost)).toBe(false);
    expect(describeReason(new Error('Failed query', { cause: { code: 42, message: 7 } }))).toBe('Failed query');
  });
});
