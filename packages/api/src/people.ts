import { z } from 'zod';
import { requirePresent, hasText, type Me, type User } from '@budget/core';
import { asc, eq, sql } from 'drizzle-orm';
import { OWNER_ID, areSecretsEqual } from './auth.ts';
import { getBudgetSchemaName, dropBudget } from './db/budget-schema.ts';
import type { Database } from './db/client.ts';
import { users } from './db/shared-schema.ts';
import { BadRequestError, NotFoundError } from './errors.ts';
import { KEY_BYTES, SALT_BYTES, hashPassword, isPasswordCorrect, formatSavedPassword } from './passwords.ts';
import { toIso } from './repository/shared.ts';
import { Seal } from './seal.ts';

export type Person = typeof users.$inferSelect;

const credentialsSchema = z.object({ clientId: z.string(), clientSecret: z.string() });

export type MonzoCredentials = z.infer<typeof credentialsSchema>;

const NOBODY = formatSavedPassword(Buffer.alloc(SALT_BYTES), Buffer.alloc(KEY_BYTES));

const isOwner = (person: Person) => person.id === OWNER_ID;

interface PeopleParts {
  db: Database;
  appPassword: string;
  authSecret: string;
}

export const findBudgetSchema = (person: Person): string | null => (isOwner(person) ? null : getBudgetSchemaName(person.id));

export const summariseUser = (person: Person): User => ({
  id: person.id,
  name: person.name,
  isAdmin: person.isAdmin,
  createdAt: toIso(person.createdAt),
});

export class People {
  private readonly seal: Seal;
  private readonly db: Database;
  private readonly appPassword: string;

  public constructor({ db, appPassword, authSecret }: PeopleParts) {
    this.db = db;
    this.appPassword = appPassword;
    this.seal = new Seal('monzo-client', authSecret);
  }

  public async ensureOwner(name: string): Promise<void> {
    await this.db.insert(users).values({ id: OWNER_ID, name, isAdmin: true }).onConflictDoNothing();
  }

  public list(): Promise<Person[]> {
    return this.db
      .select()
      .from(users)
      .orderBy(sql`${users.id} <> ${OWNER_ID}`, asc(users.createdAt), asc(users.name));
  }

  public async findPerson(id: string): Promise<Person | null> {
    const [person] = await this.db.select().from(users).where(eq(users.id, id));
    return person ?? null;
  }

  public async signIn(name: string | undefined, password: string): Promise<Person | null> {
    const [person] = await this.db
      .select()
      .from(users)
      .where(name === undefined ? eq(users.id, OWNER_ID) : eq(sql`lower(${users.name})`, name.toLowerCase()));
    if (!person) {
      await isPasswordCorrect(password, NOBODY);
      return null;
    }
    return (await this.hasPassword(person, password)) ? person : null;
  }

  public async hasPassword(person: Person, password: string): Promise<boolean> {
    return person.passwordHash === null
      ? isOwner(person) && areSecretsEqual(password, this.appPassword)
      : isPasswordCorrect(password, person.passwordHash);
  }

  public async add({ name, password, now }: { name: string; password: string; now: Date }): Promise<Person> {
    await this.nameIsFree(name);
    const [person] = await this.db
      .insert(users)
      .values({ id: crypto.randomUUID(), name, passwordHash: await hashPassword(password), createdAt: now.toISOString() })
      .returning();
    return requirePresent(person);
  }

  public async rename(id: string, name: string): Promise<Person> {
    await this.nameIsFree(name, id);
    const [person] = await this.db.update(users).set({ name }).where(eq(users.id, id)).returning();
    return requirePresent(person);
  }

  public async setPassword(id: string, password: string): Promise<Person> {
    const passwordHash = await hashPassword(password);
    const [person] = await this.db
      .update(users)
      .set({ passwordHash, sessionVersion: sql`${users.sessionVersion} + 1` })
      .where(eq(users.id, id))
      .returning();
    if (!person) {
      throw new NotFoundError('User', id);
    }
    return person;
  }

  public async remove(id: string): Promise<void> {
    const person = await this.findPerson(id);
    if (!person) {
      throw new NotFoundError('User', id);
    }
    if (person.isAdmin) {
      throw new BadRequestError('The admin can’t be removed');
    }
    await this.db.transaction(async (tx) => {
      await tx.delete(users).where(eq(users.id, id));
      await dropBudget(tx, getBudgetSchemaName(id));
    });
  }

  public async setMonzoClient(id: string, credentials: MonzoCredentials): Promise<Person> {
    const monzoClient = this.seal.close(JSON.stringify(credentials));
    const [person] = await this.db.update(users).set({ monzoClient }).where(eq(users.id, id)).returning();
    return requirePresent(person);
  }

  public findMonzoClient(person: Person): MonzoCredentials | null {
    const opened = hasText(person.monzoClient) ? this.seal.open(person.monzoClient) : null;
    return hasText(opened) ? credentialsSchema.parse(JSON.parse(opened)) : null;
  }

  public async listSummaries(): Promise<User[]> {
    const people = await this.list();
    return people.map((person) => summariseUser(person));
  }

  public describeMe(person: Person): Me {
    return {
      ...summariseUser(person),
      ownMonzoClient: isOwner(person) ? null : this.findMonzoClient(person) !== null,
    };
  }

  private async nameIsFree(name: string, id?: string): Promise<void> {
    const [taken] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(eq(sql`lower(${users.name})`, name.toLowerCase()));
    if (taken && taken.id !== id) {
      throw new BadRequestError(`Someone is already called ${name}`);
    }
  }
}
