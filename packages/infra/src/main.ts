import * as pulumi from '@pulumi/pulumi';
import { resolve } from 'node:path';
import { createStack, readConfig } from './stack.ts';

// The Pulumi program. `npm run up` bundles this to dist/index.cjs and runs it
// from packages/infra, so the repository root is two levels up.
const outputs = createStack(readConfig(new pulumi.Config(), resolve(process.cwd(), '..', '..')));

export const urls = outputs.urls;
export const deploymentUrl = outputs.deploymentUrl;
export const neonProjectId = outputs.neonProjectId;
