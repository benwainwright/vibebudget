import type { z } from 'zod';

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
  readsOnly?: boolean;
}

export const isReading = ({ method, readsOnly = false }: Tool): boolean =>
  method === 'GET' || readsOnly;
