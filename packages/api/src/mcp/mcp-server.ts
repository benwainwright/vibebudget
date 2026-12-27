import { messageOf } from '@budget/core';
import { McpServer, type CallToolResult } from '@modelcontextprotocol/server';
import type { Access } from '#src/app/require-sign-in.ts';
import { apiRequest } from './api-request.ts';
import { instructionsFor } from './instructions.ts';
import { type Tool, isReading } from './tool.ts';
import { refuse, toolAnswer } from './tool-answer.ts';
import { type ToolArguments, type ToolInput, toolInput } from './tool-input.ts';
import { ALL_TOOLS } from './tools/all-tools.ts';

const READY_TOOLS = ALL_TOOLS.map((tool) => ({ tool, input: toolInput(tool) }));

export interface McpCaller {
  access: Access;
  token: string;
  origin: string;
  callApi: (request: Request) => Response | Promise<Response>;
}

interface ToolCall {
  caller: McpCaller;
  tool: Tool;
  input: ToolInput;
  args: ToolArguments;
}

async function makeCall({
  caller: { token, origin, callApi },
  tool,
  input,
  args,
}: ToolCall): Promise<CallToolResult> {
  return toolAnswer(await callApi(apiRequest({ tool, input, args, origin, token })));
}

async function answerCall(call: ToolCall) {
  try {
    return await makeCall(call);
  } catch (error) {
    return refuse(messageOf(error));
  }
}

const annotationsOf = (tool: Tool) => ({
  readOnlyHint: isReading(tool),
  destructiveHint:
    !isReading(tool) &&
    (tool.method === 'DELETE' || /delete|reset|merge|move_pots/.test(tool.name)),
  idempotentHint: tool.method !== 'POST',
  openWorldHint: false,
});

export function mcpServer(caller: McpCaller): McpServer {
  const { origin, access } = caller;
  const server = new McpServer(
    { name: 'budget', title: 'Budget', version: '1.0.0' },
    { instructions: instructionsFor(origin) },
  );
  const offered = READY_TOOLS.filter(({ tool }) => access.canChange || tool.method === 'GET');
  for (const { tool, input } of offered) {
    const { name, title, description } = tool;
    server.registerTool(
      name,
      { title, description, inputSchema: input.inputSchema, annotations: annotationsOf(tool) },
      (arguments_) => answerCall({ caller, tool, input, args: arguments_ }),
    );
  }
  return server;
}
