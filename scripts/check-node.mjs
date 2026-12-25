import { readFileSync } from 'node:fs';

const wanted = Number(readFileSync(new URL('../.nvmrc', import.meta.url), 'utf8').trim());
const running = Number(process.versions.node.split('.', 1)[0]);
if (running < wanted) {
  console.error(
    `This project needs Node ${wanted} or later, but this is Node ${process.versions.node}. Run "nvm use" (or "fnm use") first.`,
  );
  process.exit(1);
}
