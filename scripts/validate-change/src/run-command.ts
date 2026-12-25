import { spawn } from 'node:child_process';

export interface Command {
  name: string;
  command: string;
  options: string[];
}

export interface Outcome {
  name: string;
  isPassed: boolean;
  output: string;
}

export const runQuietly = async ({ name, command, options }: Command): Promise<Outcome> =>
  new Promise((resolve) => {
    const child = spawn(command, options, { stdio: ['ignore', 'pipe', 'pipe'] });
    const chunks: string[] = [];
    const keep = (chunk: string) => {
      chunks.push(chunk);
    };
    child.stdout.setEncoding('utf8').on('data', keep);
    child.stderr.setEncoding('utf8').on('data', keep);
    child.on('error', ({ message }) => {
      resolve({ name, isPassed: false, output: message });
    });
    child.on('close', (code) => {
      resolve({ name, isPassed: code === 0, output: chunks.join('') });
    });
  });

export const runLive = async ({ name, command, options }: Command): Promise<Outcome> =>
  new Promise((resolve) => {
    const child = spawn(command, options, { stdio: 'inherit' });
    child.on('error', ({ message }) => {
      resolve({ name, isPassed: false, output: message });
    });
    child.on('close', (code) => {
      resolve({ name, isPassed: code === 0, output: '' });
    });
  });

export const readOutput = async ({ name, command, options }: Command): Promise<string> =>
  new Promise((resolve, reject) => {
    const child = spawn(command, options, { stdio: ['ignore', 'pipe', 'inherit'] });
    const chunks: string[] = [];
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => {
      chunks.push(chunk);
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve(chunks.join(''));
      else reject(new Error(`${name} failed`));
    });
  });
