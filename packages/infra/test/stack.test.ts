import * as pulumi from '@pulumi/pulumi';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

interface Created {
  type: string;
  name: string;
  inputs: Record<string, any>;
}
let created: Created[] = [];

beforeAll(() => {
  pulumi.runtime.setMocks(
    {
      newResource: (args) => {
        created.push({ type: args.type, name: args.name, inputs: args.inputs });
        const state: Record<string, unknown> = { ...args.inputs };
        if (args.type === 'pulumi-nodejs:dynamic:Resource') {
          Object.assign(state, { projectId: 'neon-project', pooledUri: 'postgresql://pooled/neondb' });
        }
        if (args.type.startsWith('random:')) state.result = `${args.name}-value`;
        if (args.type === 'vercel:index/deployment:Deployment') {
          Object.assign(state, { url: 'budget-abc123.vercel.app', domains: ['budget-ben.vercel.app'] });
        }
        return { id: `${args.name}-id`, state };
      },
      call: (args) =>
        args.token === 'vercel:index/getPrebuiltProject:getPrebuiltProject'
          ? { id: 'prebuilt', path: args.inputs.path, output: { '.vercel/output/config.json': '10~abc' } }
          : {},
    },
    'budget',
    'dev',
  );
});

beforeEach(() => {
  created = [];
});

/** Mocked resource inputs keep secrets wrapped; this unwraps them. */
function plain(input: unknown): any {
  if (Array.isArray(input)) return input.map(plain);
  if (input && typeof input === 'object') {
    const record = input as Record<string, unknown>;
    if ('4dabf18193072939515e22adb298388d' in record) return plain(record.value);
    return Object.fromEntries(Object.entries(record).map(([key, item]) => [key, plain(item)]));
  }
  return input;
}

const value = <T>(output: pulumi.Output<T> | undefined) =>
  new Promise<T | undefined>((resolve) => (output ? output.apply(resolve) : resolve(undefined)));

const base = {
  projectName: 'budget',
  root: '/repo',
  appPassword: 'password',
  neonRegion: 'aws-eu-west-2',
  functionRegion: 'lhr1',
  protectDatabase: true,
};

async function settle() {
  // Let Pulumi register every resource before we look at them.
  await new Promise((resolve) => setTimeout(resolve, 50));
}

describe('createStack', () => {
  it('creates a Neon database, a Vercel project with secrets and a production deployment', async () => {
    const { createStack } = await import('../src/stack.ts');
    const outputs = createStack({
      ...base,
      neonApiKey: 'neon-key',
      enableBankingApplicationId: 'eb-app',
      enableBankingPrivateKey: 'eb-key',
      gocardlessSecretId: 'gc-id',
      gocardlessSecretKey: 'gc-key',
    });

    expect(await value(outputs.urls)).toEqual(['https://budget-ben.vercel.app']);
    expect(await value(outputs.deploymentUrl)).toBe('https://budget-abc123.vercel.app');
    expect(await value(outputs.neonProjectId)).toBe('neon-project');
    await settle();

    const database = created.find((resource) => resource.type === 'pulumi-nodejs:dynamic:Resource');
    expect(database?.inputs).toMatchObject({ name: 'budget', regionId: 'aws-eu-west-2', pgVersion: 17 });

    const project = created.find((resource) => resource.type === 'vercel:index/project:Project');
    expect(project?.inputs).toMatchObject({ name: 'budget', serverlessFunctionRegion: 'lhr1' });

    const environment = created.find((resource) => resource.type === 'vercel:index/projectEnvironmentVariables:ProjectEnvironmentVariables');
    const variables = plain(environment?.inputs.variables) as { key: string; value: string; sensitive: boolean }[];
    expect(Object.fromEntries(variables.map((variable) => [variable.key, variable.value]))).toEqual({
      DATABASE_URL: 'postgresql://pooled/neondb',
      APP_PASSWORD: 'password',
      AUTH_SECRET: 'auth-secret-value',
      CRON_SECRET: 'cron-secret-value',
      ENABLE_BANKING_APPLICATION_ID: 'eb-app',
      ENABLE_BANKING_PRIVATE_KEY: 'eb-key',
      GOCARDLESS_SECRET_ID: 'gc-id',
      GOCARDLESS_SECRET_KEY: 'gc-key',
    });
    expect(variables.every((variable) => variable.sensitive)).toBe(true);

    const deployment = created.find((resource) => resource.type === 'vercel:index/deployment:Deployment');
    expect(deployment?.inputs).toMatchObject({
      production: true,
      pathPrefix: '/repo',
      files: { '.vercel/output/config.json': '10~abc' },
    });
  });

  it('uses an existing database and leaves out bank providers that are not configured', async () => {
    const { createStack } = await import('../src/stack.ts');
    const outputs = createStack({ ...base, databaseUrl: 'postgres://existing/db' });
    expect(outputs.neonProjectId).toBeUndefined();
    await value(outputs.urls);
    await settle();
    expect(created.some((resource) => resource.type === 'pulumi-nodejs:dynamic:Resource')).toBe(false);
    const environment = created.find((resource) => resource.type === 'vercel:index/projectEnvironmentVariables:ProjectEnvironmentVariables');
    const keys = (plain(environment?.inputs.variables) as { key: string }[]).map((variable) => variable.key);
    expect(keys).toEqual(['DATABASE_URL', 'APP_PASSWORD', 'AUTH_SECRET', 'CRON_SECRET']);
  });

  it('needs somewhere to keep the data', async () => {
    const { createStack } = await import('../src/stack.ts');
    expect(() => createStack(base)).toThrow(/neonApiKey/);
  });
});

describe('readConfig', () => {
  it('reads settings, with defaults', async () => {
    const { readConfig } = await import('../src/stack.ts');
    pulumi.runtime.setAllConfig({ 'budget:appPassword': 'pw', 'budget:neonApiKey': 'nk' }, ['budget:appPassword', 'budget:neonApiKey']);
    const config = readConfig(new pulumi.Config('budget'), '/repo');
    expect(config).toMatchObject({
      projectName: 'budget',
      root: '/repo',
      neonRegion: 'aws-eu-west-2',
      functionRegion: 'lhr1',
      protectDatabase: true,
    });
    expect(await value(config.appPassword as pulumi.Output<string>)).toBe('pw');

    pulumi.runtime.setAllConfig({
      'budget:appPassword': 'pw',
      'budget:projectName': 'my-budget',
      'budget:neonRegion': 'aws-us-east-2',
      'budget:functionRegion': 'iad1',
      'budget:protectDatabase': 'false',
    });
    expect(readConfig(new pulumi.Config('budget'), '/repo')).toMatchObject({
      projectName: 'my-budget',
      neonRegion: 'aws-us-east-2',
      functionRegion: 'iad1',
      protectDatabase: false,
      neonApiKey: undefined,
    });
  });
});
