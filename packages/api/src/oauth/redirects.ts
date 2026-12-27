const CLAUDE_REDIRECTS = new Set([
  'https://claude.ai/api/mcp/auth_callback',
  'https://claude.com/api/mcp/auth_callback',
]);

const THIS_DEVICE = new Set(['localhost', '127.0.0.1', '[::1]']);

const readAddress = (address: string): URL | null =>
  URL.canParse(address) ? new URL(address) : null;

const isOnThisDevice = ({ protocol, hostname }: URL): boolean =>
  protocol === 'http:' && THIS_DEVICE.has(hostname);

export function isAllowedRedirect(address: string): boolean {
  const url = readAddress(address);
  return CLAUDE_REDIRECTS.has(address) || (url !== null && isOnThisDevice(url));
}

function withoutPort(address: string): string {
  const url = new URL(address);
  if (isOnThisDevice(url)) {
    url.port = '';
  }
  return url.href;
}

export const isSameRedirect = (asked: string, registered: string): boolean =>
  isAllowedRedirect(asked) && withoutPort(asked) === withoutPort(registered);
