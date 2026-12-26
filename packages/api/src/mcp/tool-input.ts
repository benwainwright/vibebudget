import { fromJsonSchema, type JsonSchemaType } from '@modelcontextprotocol/server';
import { z } from 'zod';
import type { Tool } from './tool.ts';

export type ToolArguments = Record<string, unknown>;

interface Fields {
  properties: Record<string, JsonSchemaType>;
  required: string[];
}

const NO_FIELDS: Fields = { properties: {}, required: [] };

const TEXT: JsonSchemaType = { type: 'string', minLength: 1 };

const together = (parts: readonly Fields[]): Fields => ({
  properties: Object.assign({}, ...parts.map((part) => part.properties)) as Fields['properties'],
  required: parts.flatMap((part) => part.required),
});

function fieldsOf(schema: z.ZodType | undefined): Fields {
  const written: unknown = schema && z.toJSONSchema(schema, { io: 'input', unrepresentable: 'any' });
  return { ...NO_FIELDS, ...(written as Partial<Fields> | undefined) };
}

const uploadFields = (upload: string | undefined): Fields =>
  upload === undefined ? NO_FIELDS : { properties: { [upload]: TEXT }, required: [upload] };

export interface ToolInput {
  queryNames: string[];
  bodyNames: string[];
  inputSchema: ReturnType<typeof fromJsonSchema<ToolArguments>>;
}

export function toolInput({ params, query, body, upload }: Tool): ToolInput {
  const queryFields = fieldsOf(query);
  const bodyFields = fieldsOf(body);
  const { properties, required } = together([fieldsOf(params), queryFields, bodyFields, uploadFields(upload)]);
  return {
    queryNames: Object.keys(queryFields.properties),
    bodyNames: Object.keys(bodyFields.properties),
    inputSchema: fromJsonSchema<ToolArguments>({ type: 'object', properties, required, additionalProperties: false }),
  };
}
