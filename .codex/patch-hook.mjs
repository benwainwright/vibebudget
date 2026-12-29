import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const { hook_event_name: event, session_id: session, tool_input: input } = JSON.parse(readFileSync(0, 'utf8'));
const isBeforeEdit = event === 'PreToolUse';
const script = isBeforeEdit ? 'protect.sh' : 'lint-edited-file.sh';
const paths = new Set();
for (const line of input.command.split(/\r?\n/)) {
  const match = /^\*\*\* (Add File|Update File|Delete File|Move to): (.+)$/.exec(line);
  if (match && (isBeforeEdit || match[1] !== 'Delete File')) {
    paths.add(path.resolve(match[2].trim()));
  }
}

const reasons = [];
for (const filename of paths) {
  if (!isBeforeEdit && !filename.startsWith(root + path.sep)) {
    continue;
  }
  const result = execFileSync(path.resolve(root, '.claude/hooks', script), {
    cwd: root,
    env: { ...process.env, LC_ALL: 'C', CLAUDE_PROJECT_DIR: root },
    input: JSON.stringify({ session_id: `codex-${session}`, tool_input: { file_path: filename } }),
    encoding: 'utf8',
  });
  if (result.trim()) {
    reasons.push(JSON.parse(result).reason);
  }
}

if (reasons.length > 0) {
  process.stderr.write(reasons.join('\n') + '\n');
  process.exitCode = 2;
}
