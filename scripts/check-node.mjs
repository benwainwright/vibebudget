import { readFileSync } from 'node:fs';

const wanted = readFileSync('.nvmrc', 'utf8').trim();
const [running] = process.versions.node.split('.', 1);
if (Number(running) < Number(wanted)) {
  process.stderr.write(
    `This project needs Node ${wanted} or later, but this is Node ${process.versions.node}. Run "nvm use" (or "fnm use") first.\n`,
  );
  process.exitCode = 1;
}
