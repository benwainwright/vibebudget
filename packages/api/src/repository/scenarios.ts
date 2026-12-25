import type { Scenario, ScenarioInput } from '@budget/core';
import { asc, eq } from 'drizzle-orm';
import { NotFoundError } from '../errors.ts';
import { id } from './shared.ts';
import * as schema from '../db/schema.ts';
import type { Database } from '../db/client.ts';

const { scenarios } = schema;

const COLUMNS = { id: scenarios.id, name: scenarios.name, overlay: scenarios.overlay };

/** "What ifs" to forecast with. Nothing here touches the budget. */
export class ScenariosStore {
  constructor(private readonly db: Database) {}

  async listScenarios(): Promise<Scenario[]> {
    return this.db.select(COLUMNS).from(scenarios).orderBy(asc(scenarios.createdAt), asc(scenarios.name));
  }

  async getScenario(scenarioId: string): Promise<Scenario> {
    const [row] = await this.db.select(COLUMNS).from(scenarios).where(eq(scenarios.id, scenarioId));
    if (!row) throw new NotFoundError('Scenario', scenarioId);
    return row;
  }

  async createScenario(input: ScenarioInput): Promise<Scenario> {
    const [row] = await this.db
      .insert(scenarios)
      .values({ id: id(), ...input })
      .returning(COLUMNS);
    return row as Scenario;
  }

  async updateScenario(scenarioId: string, input: ScenarioInput): Promise<Scenario> {
    const [row] = await this.db.update(scenarios).set(input).where(eq(scenarios.id, scenarioId)).returning(COLUMNS);
    if (!row) throw new NotFoundError('Scenario', scenarioId);
    return row;
  }

  async deleteScenario(scenarioId: string): Promise<void> {
    const deleted = await this.db.delete(scenarios).where(eq(scenarios.id, scenarioId)).returning({ id: scenarios.id });
    if (deleted.length === 0) throw new NotFoundError('Scenario', scenarioId);
  }
}
