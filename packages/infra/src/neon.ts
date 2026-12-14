import * as pulumi from '@pulumi/pulumi';

export interface NeonDatabaseArgs {
  /** Neon API key (Account settings, API keys). */
  apiKey: pulumi.Input<string>;
  name: pulumi.Input<string>;
  /** e.g. aws-eu-west-2 (London). */
  regionId: pulumi.Input<string>;
  pgVersion?: pulumi.Input<number>;
}

interface Inputs {
  apiKey: string;
  name: string;
  regionId: string;
  pgVersion: number;
}

export interface Outputs extends Inputs {
  projectId: string;
  /** Connection string through Neon's connection pooler, best for serverless functions. */
  pooledUri: string;
}

interface CreateProjectResponse {
  project: { id: string };
  connection_uris: { connection_uri: string; connection_parameters: { pooler_host: string; host: string } }[];
}

/**
 * Creates a Neon serverless Postgres project through the Neon API. Neon has no
 * official Pulumi provider, so this is a small dynamic provider. Its methods
 * are serialised by Pulumi and must only use globals (fetch, URL), not imports.
 */
export const neonProjectProvider: pulumi.dynamic.ResourceProvider<Inputs, Outputs> = {
  async create(inputs) {
    const response = await fetch('https://console.neon.tech/api/v2/projects', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${inputs.apiKey}`,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify({ project: { name: inputs.name, region_id: inputs.regionId, pg_version: inputs.pgVersion } }),
    });
    if (!response.ok) {
      throw new Error(`Neon API refused to create the project (${response.status}): ${await response.text()}`);
    }
    const body = (await response.json()) as CreateProjectResponse;
    const connection = body.connection_uris[0];
    if (!connection) throw new Error('Neon API returned no connection details');
    const uri = new URL(connection.connection_uri);
    uri.hostname = connection.connection_parameters.pooler_host;
    return { id: body.project.id, outs: { ...inputs, projectId: body.project.id, pooledUri: uri.toString() } };
  },

  async diff(_id, olds, news) {
    const replaces = (['name', 'regionId', 'pgVersion'] as const).filter((key) => olds[key] !== news[key]);
    return { changes: replaces.length > 0 || olds.apiKey !== news.apiKey, replaces, deleteBeforeReplace: false };
  },

  async update(_id, olds, news) {
    // Only the API key can change without replacing the database.
    return { outs: { ...olds, apiKey: news.apiKey } };
  },

  async delete(id, props) {
    const response = await fetch(`https://console.neon.tech/api/v2/projects/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${props.apiKey}`, accept: 'application/json' },
    });
    if (!response.ok && response.status !== 404) {
      throw new Error(`Neon API refused to delete project ${id} (${response.status}): ${await response.text()}`);
    }
  },
};

export class NeonDatabase extends pulumi.dynamic.Resource {
  declare readonly projectId: pulumi.Output<string>;
  declare readonly pooledUri: pulumi.Output<string>;

  constructor(name: string, args: NeonDatabaseArgs, opts?: pulumi.CustomResourceOptions) {
    super(
      neonProjectProvider,
      name,
      {
        apiKey: pulumi.secret(args.apiKey),
        name: args.name,
        regionId: args.regionId,
        pgVersion: args.pgVersion ?? 17,
        projectId: undefined,
        pooledUri: undefined,
      },
      { ...opts, additionalSecretOutputs: ['pooledUri'] },
    );
  }
}
