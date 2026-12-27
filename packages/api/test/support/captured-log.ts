import { vi } from 'vitest';
import { log } from '#src/log.ts';

interface Logged {
  [detail: string]: unknown;
  area: string;
}

const asLine = ({ area, ...details }: Logged, message: string): string =>
  [
    `[${area}] ${message}`,
    ...(Object.keys(details).length > 0 ? [JSON.stringify(details)] : []),
  ].join(' ');

export function captureLog(level: 'info' | 'warn' | 'error' = 'info'): string[] {
  const lines: string[] = [];
  const keepLine = (logged: Logged, message: string): void => {
    lines.push(asLine(logged, message));
  };
  vi.spyOn(log, level).mockImplementation(keepLine as typeof log.info);
  return lines;
}
