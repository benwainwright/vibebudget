import { requireNarrowed } from '@budget/core';
import { fromJsonSchema, type JsonSchemaType } from '@modelcontextprotocol/server';
import { z } from 'zod';
import type { Tool } from './tool.ts';

export type ToolArguments = Record<string, unknown>;

interface Fields {
  properties: Record<string, JsonSchemaType>;
  required: string[];
}

const NO_FIELDS: Fields = { properties: {}, required: [] };

const TEXT = { type: 'string', minLength: 1 } as const;

const mergeFields = (parts: readonly Fields[]): Fields => ({
  properties: Object.fromEntries(parts.flatMap((part) => Object.entries(part.properties))),
  required: parts.flatMap((part) => part.required),
});

const areFields = (properties: Record<string, unknown>): properties is Fields['properties'] =>
  Object.values(properties).every((field) => typeof field === 'object');

function readFields(schema: z.ZodType | undefined): Fields {
  const written = schema && z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' });
  return { properties: requireNarrowed(written?.properties ?? {}, areFields), required: written?.required ?? [] };
}

const uploadFields = (upload: string | undefined): Fields =>
  upload === undefined ? NO_FIELDS : { properties: { [upload]: TEXT }, required: [upload] };

export interface ToolInput {
  queryNames: string[];
  bodyNames: string[];
  inputSchema: ReturnType<typeof fromJsonSchema<ToolArguments>>;
}

export function buildToolInput({ params, query, body, upload }: Tool): ToolInput {
  const queryFields = readFields(query);
  const bodyFields = readFields(body);
  const { properties, required } = mergeFields([readFields(params), queryFields, bodyFields, uploadFields(upload)]);
  return {
    queryNames: Object.keys(queryFields.properties),
    bodyNames: Object.keys(bodyFields.properties),
    inputSchema: fromJsonSchema<ToolArguments>({ type: 'object', properties, required, additionalProperties: false }),
  };
}
