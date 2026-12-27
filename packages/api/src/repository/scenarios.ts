import { required } from '@budget/core';
import type { Scenario, ScenarioInput } from '@budget/core';
import { asc, eq } from 'drizzle-orm';
import { NotFoundError } from '#src/errors.ts';
import { id } from './shared.ts';
import * as schema from '#src/db/schema.ts';
import type { Database } from '#src/db/client.ts';

const { scenarios } = schema;

const COLUMNS = { id: scenarios.id, name: scenarios.name, overlay: scenarios.overlay };

export class ScenariosStore {
  public constructor(private readonly database: Database) {}

  public async listScenarios(): Promise<Scenario[]> {
    return this.database
      .select(COLUMNS)
      .from(scenarios)
      .orderBy(asc(scenarios.createdAt), asc(scenarios.name));
  }

  public async getScenario(scenarioId: string): Promise<Scenario> {
    const [row] = await this.database
      .select(COLUMNS)
      .from(scenarios)
      .where(eq(scenarios.id, scenarioId));
    if (!row) {
      throw new NotFoundError('Scenario', scenarioId);
    }
    return row;
  }

  public async createScenario(input: ScenarioInput): Promise<Scenario> {
    const [row] = await this.database
      .insert(scenarios)
      .values({ id: id(), ...input })
      .returning(COLUMNS);
    return required(row);
  }

  public async updateScenario(scenarioId: string, input: ScenarioInput): Promise<Scenario> {
    const [row] = await this.database
      .update(scenarios)
      .set(input)
      .where(eq(scenarios.id, scenarioId))
      .returning(COLUMNS);
    if (!row) {
      throw new NotFoundError('Scenario', scenarioId);
    }
    return row;
  }

  public async deleteScenario(scenarioId: string): Promise<void> {
    const deleted = await this.database
      .delete(scenarios)
      .where(eq(scenarios.id, scenarioId))
      .returning({ id: scenarios.id });
    if (deleted.length === 0) {
      throw new NotFoundError('Scenario', scenarioId);
    }
  }
}
