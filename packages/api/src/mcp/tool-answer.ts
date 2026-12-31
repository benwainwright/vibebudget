import { z } from 'zod';
import type { CallToolResult } from '@modelcontextprotocol/server';
import { HttpStatus } from '#src/http-status.ts';

export const LONGEST_ANSWER = 140_000;

const TOO_LONG = 'That answer is too long to send. Ask for less: a shorter time, a smaller limit, or a narrower search.';

const buildAnswer = (text: string): CallToolResult => ({ content: [{ type: 'text', text }] });

export const refuse = (text: string): CallToolResult => ({ ...buildAnswer(text), isError: true });

const explainedSchema = z.object({ message: z.string() });

const refusalSchema = z.object({ error: z.string().or(explainedSchema) });

function readReason(text: string): string {
  const { error } = refusalSchema.parse(JSON.parse(text));
  return typeof error === 'string' ? error : error.message;
}

export async function readToolAnswer(response: Response): Promise<CallToolResult> {
  const text = await response.text();
  if (response.status >= HttpStatus.BadRequest) {
    return refuse(readReason(text));
  }
  return text.length > LONGEST_ANSWER ? refuse(TOO_LONG) : buildAnswer(text);
}
