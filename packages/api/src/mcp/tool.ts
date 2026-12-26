import type { z } from 'zod';

export const ASKS = { never: 'never', whenPotsMove: 'when pots follow the budget', always: 'always' } as const;
export type Asks = (typeof ASKS)[keyof typeof ASKS];

export interface Tool {
  name: string;
  title: string;
  description: string;
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: `/${string}`;
  params?: z.ZodType;
  query?: z.ZodType;
  body?: z.ZodType;
  upload?: string;
  asks?: Asks;
  readsOnly?: boolean;
  movesMoneyNow?: boolean;
  showsTransfersDue?: boolean;
}

export const isReading = ({ method, readsOnly = false }: Tool): boolean => method === 'GET' || readsOnly;

export const askingOf = (tool: Tool): Asks => tool.asks ?? (isReading(tool) ? ASKS.never : ASKS.whenPotsMove);
