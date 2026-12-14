import * as pulumi from '@pulumi/pulumi';
import * as random from '@pulumi/random';
import * as vercel from '@pulumiverse/vercel';
import { NeonDatabase } from './neon.ts';

export interface StackConfig {
  /** Vercel project name; also the default *.vercel.app subdomain. */
  projectName: string;
  /** The repository root, containing the prebuilt .vercel/output directory. */
  root: string;
  appPassword: pulumi.Input<string>;
  /** Either an existing Postgres URL, or a Neon API key to create a database. */
  databaseUrl?: pulumi.Input<string>;
  neonApiKey?: pulumi.Input<string>;
  neonRegion: string;
  /** Vercel region for the API function, ideally next to the database. */
  functionRegion: string;
  enableBankingApplicationId?: pulumi.Input<string>;
  /** The Enable Banking application's private key (PEM). */
  enableBankingPrivateKey?: pulumi.Input<string>;
  gocardlessSecretId?: pulumi.Input<string>;
  gocardlessSecretKey?: pulumi.Input<string>;
  /** Stops `pulumi destroy` deleting the database (and your budget) by accident. */
  protectDatabase: boolean;
}

/** Reads the stack configuration set with `pulumi config set`. */
export function readConfig(config: pulumi.Config, root: string): StackConfig {
  return {
    projectName: config.get('projectName') ?? 'budget',
    root,
    appPassword: config.requireSecret('appPassword'),
    databaseUrl: config.getSecret('databaseUrl'),
    neonApiKey: config.getSecret('neonApiKey'),
    neonRegion: config.get('neonRegion') ?? 'aws-eu-west-2',
    functionRegion: config.get('functionRegion') ?? 'lhr1',
    enableBankingApplicationId: config.get('enableBankingApplicationId'),
    enableBankingPrivateKey: config.getSecret('enableBankingPrivateKey'),
    gocardlessSecretId: config.getSecret('gocardlessSecretId'),
    gocardlessSecretKey: config.getSecret('gocardlessSecretKey'),
    protectDatabase: config.getBoolean('protectDatabase') ?? true,
  };
}

/**
 * Everything the app needs, all serverless:
 *
 * - a Neon serverless Postgres database (scales to zero when idle),
 * - a Vercel project with its secrets as environment variables,
 * - a production deployment of the prebuilt app (static site, API function
 *   and the daily bank-sync cron job).
 */
export function createStack(config: StackConfig) {
  let databaseUrl: pulumi.Input<string>;
  let neonProjectId: pulumi.Output<string> | undefined;
  if (config.databaseUrl) {
    databaseUrl = config.databaseUrl;
  } else if (config.neonApiKey) {
    const database = new NeonDatabase(
      'database',
      { apiKey: config.neonApiKey, name: config.projectName, regionId: config.neonRegion },
      { protect: config.protectDatabase },
    );
    databaseUrl = database.pooledUri;
    neonProjectId = database.projectId;
  } else {
    throw new Error('Set either neonApiKey (to create a Neon database) or databaseUrl (to use an existing one).');
  }

  const authSecret = new random.RandomPassword('auth-secret', { length: 48, special: false });
  const cronSecret = new random.RandomPassword('cron-secret', { length: 48, special: false });

  const project = new vercel.Project('project', {
    name: config.projectName,
    serverlessFunctionRegion: config.functionRegion,
    // Production is public (the app has its own sign-in); previews need a Vercel login.
    vercelAuthentication: { deploymentType: 'standardProtectionNew' },
  });

  const secret = (key: string, value: pulumi.Input<string>) => ({
    key,
    value: pulumi.secret(value),
    targets: ['production', 'preview'],
    sensitive: true,
  });
  const variables = [
    secret('DATABASE_URL', databaseUrl),
    secret('APP_PASSWORD', config.appPassword),
    secret('AUTH_SECRET', authSecret.result),
    // Vercel sends this as a bearer token when it runs the cron job.
    secret('CRON_SECRET', cronSecret.result),
  ];
  if (config.enableBankingApplicationId && config.enableBankingPrivateKey) {
    variables.push(
      secret('ENABLE_BANKING_APPLICATION_ID', config.enableBankingApplicationId),
      secret('ENABLE_BANKING_PRIVATE_KEY', config.enableBankingPrivateKey),
    );
  }
  if (config.gocardlessSecretId && config.gocardlessSecretKey) {
    variables.push(
      secret('GOCARDLESS_SECRET_ID', config.gocardlessSecretId),
      secret('GOCARDLESS_SECRET_KEY', config.gocardlessSecretKey),
    );
  }
  const environment = new vercel.ProjectEnvironmentVariables('environment', { projectId: project.id, variables });

  const prebuilt = vercel.getPrebuiltProjectOutput({ path: config.root });
  const deployment = new vercel.Deployment(
    'production',
    { projectId: project.id, files: prebuilt.output, pathPrefix: prebuilt.path, production: true },
    { dependsOn: [environment] },
  );

  return {
    /** The production domains (for example budget-yourname.vercel.app). */
    urls: deployment.domains.apply((domains) => domains.map((domain) => `https://${domain}`)),
    deploymentUrl: pulumi.interpolate`https://${deployment.url}`,
    projectId: project.id,
    neonProjectId,
  };
}
