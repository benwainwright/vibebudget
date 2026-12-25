import type { Me, User } from '@budget/core';
import { asc, eq, sql } from 'drizzle-orm';
import { OWNER_ID, secretsMatch } from './auth.ts';
import { budgetSchemaName, dropBudget } from './db/budget-schema.ts';
import type { Database } from './db/client.ts';
import { users } from './db/shared-schema.ts';
import { BadRequestError, NotFoundError } from './errors.ts';
import { KEY_BYTES, SALT_BYTES, hashPassword, passwordMatches, savedPassword } from './passwords.ts';
import { toIso } from './repository/shared.ts';
import { Seal } from './seal.ts';

export type Person = typeof users.$inferSelect;

export interface MonzoCredentials {
  clientId: string;
  clientSecret: string;
}

/** No password's hash. Checked when nobody has the name given, so that takes as long as a wrong password. */
const NOBODY = savedPassword(Buffer.alloc(SALT_BYTES), Buffer.alloc(KEY_BYTES));

const isOwner = (person: Person) => person.id === OWNER_ID;

/** The people who can sign in, and which budget is whose. */
export class People {
  private readonly seal: Seal;

  constructor(
    private readonly db: Database,
    /** The first person's password until they choose one in the app. */
    private readonly appPassword: string,
    authSecret: string,
  ) {
    this.seal = new Seal('monzo-client', authSecret);
  }

  /** Makes sure the first person is there, as the admin. Their budget is the one the app already had. */
  async ensureOwner(name: string): Promise<void> {
    await this.db.insert(users).values({ id: OWNER_ID, name, isAdmin: true }).onConflictDoNothing();
  }

  /** Everyone, the first person first. */
  list(): Promise<Person[]> {
    return this.db
      .select()
      .from(users)
      .orderBy(sql`${users.id} <> ${OWNER_ID}`, asc(users.createdAt), asc(users.name));
  }

  async find(id: string): Promise<Person | null> {
    const [person] = await this.db.select().from(users).where(eq(users.id, id));
    return person ?? null;
  }

  /** Whose name and password these are, or null. Without a name it's the first person, as when they were the only one. */
  async signIn(name: string | undefined, password: string): Promise<Person | null> {
    const [person] = await this.db
      .select()
      .from(users)
      .where(name === undefined ? eq(users.id, OWNER_ID) : eq(sql`lower(${users.name})`, name.toLowerCase()));
    if (!person) {
      await passwordMatches(password, NOBODY);
      return null;
    }
    return (await this.hasPassword(person, password)) ? person : null;
  }

  /** Only the first person can be without a password of their own. */
  async hasPassword(person: Person, password: string): Promise<boolean> {
    if (person.passwordHash !== null) return passwordMatches(password, person.passwordHash);
    return isOwner(person) && secretsMatch(password, this.appPassword);
  }

  private async nameIsFree(name: string, id?: string): Promise<void> {
    const [taken] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(eq(sql`lower(${users.name})`, name.toLowerCase()));
    if (taken && taken.id !== id) throw new BadRequestError(`Someone is already called ${name}`);
  }

  /** Adds someone, whose budget starts empty. */
  async add(name: string, password: string, now: Date): Promise<Person> {
    await this.nameIsFree(name);
    const [person] = await this.db
      .insert(users)
      .values({ id: crypto.randomUUID(), name, passwordHash: await hashPassword(password), createdAt: now.toISOString() })
      .returning();
    return person as Person;
  }

  async rename(id: string, name: string): Promise<Person> {
    await this.nameIsFree(name, id);
    const [person] = await this.db.update(users).set({ name }).where(eq(users.id, id)).returning();
    return person as Person;
  }

  /** Changes someone's password, which signs them out everywhere. */
  async setPassword(id: string, password: string): Promise<Person> {
    const passwordHash = await hashPassword(password);
    const [person] = await this.db
      .update(users)
      .set({ passwordHash, sessionVersion: sql`${users.sessionVersion} + 1` })
      .where(eq(users.id, id))
      .returning();
    if (!person) throw new NotFoundError('User', id);
    return person;
  }

  /** Removes someone and everything in their budget, for good. */
  async remove(id: string): Promise<void> {
    const person = await this.find(id);
    if (!person) throw new NotFoundError('User', id);
    if (person.isAdmin) throw new BadRequestError('The admin can’t be removed');
    await this.db.transaction(async (tx) => {
      await tx.delete(users).where(eq(users.id, id));
      await dropBudget(tx, budgetSchemaName(id));
    });
  }

  async setMonzoClient(id: string, credentials: MonzoCredentials): Promise<Person> {
    const monzoClient = this.seal.close(JSON.stringify(credentials));
    const [person] = await this.db.update(users).set({ monzoClient }).where(eq(users.id, id)).returning();
    return person as Person;
  }

  /** Someone's own Monzo client; null if they have none, or it was kept with another AUTH_SECRET. */
  monzoClientOf(person: Person): MonzoCredentials | null {
    const opened = person.monzoClient && this.seal.open(person.monzoClient);
    return opened ? (JSON.parse(opened) as MonzoCredentials) : null;
  }

  /** The schema someone's budget is in; null for the first person, whose budget is where it always was. */
  budgetOf(person: Person): string | null {
    return isOwner(person) ? null : budgetSchemaName(person.id);
  }

  /** Someone as the admin sees them: nothing about their budget. */
  summary(person: Person): User {
    return { id: person.id, name: person.name, isAdmin: person.isAdmin, createdAt: toIso(person.createdAt) as string };
  }

  async summaries(): Promise<User[]> {
    return (await this.list()).map((person) => this.summary(person));
  }

  me(person: Person): Me {
    return {
      ...this.summary(person),
      // Monzo only lets a client reach the accounts of whoever made it, and the app's is the first person's.
      ownMonzoClient: isOwner(person) ? null : this.monzoClientOf(person) !== null,
    };
  }
}
