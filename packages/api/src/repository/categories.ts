import {
  type CategoryGroup,
  type UpdateGroupInput,
  type Category,
  type UpdateCategoryInput,
  RESERVED_CATEGORY_IDS,
  hasText,
  requirePresent,
  isAnyOf,
} from '@budget/core';
import * as schema from '#src/db/schema.ts';
import { asc, sql, eq } from 'drizzle-orm';
import { createId } from './shared.ts';
import { NotFoundError, BadRequestError } from '#src/errors.ts';
import { reorder } from './reorder.ts';
import type { Database } from '#src/db/client.ts';
import type { Repository } from './repository.ts';

export class CategoriesStore {
  public constructor(
    private readonly database: Database,
    private readonly repository: Repository,
  ) {}

  public async listGroups(): Promise<CategoryGroup[]> {
    return this.database.select().from(schema.categoryGroups).orderBy(asc(schema.categoryGroups.sortOrder));
  }

  public async createGroup(name: string): Promise<CategoryGroup> {
    const [last] = await this.database
      .select({ next: sql<number>`coalesce(max(${schema.categoryGroups.sortOrder}), 0) + 1` })
      .from(schema.categoryGroups);
    const group = { id: createId(), name, sortOrder: requirePresent(last).next, potId: null };
    await this.database.insert(schema.categoryGroups).values(group);
    return group;
  }

  public async updateGroup(groupId: string, changes: UpdateGroupInput): Promise<CategoryGroup> {
    await this.repository.pots.requirePotToHold(changes.potId);
    const [group] = await this.database.update(schema.categoryGroups).set(changes).where(eq(schema.categoryGroups.id, groupId)).returning();
    if (!group) {
      throw new NotFoundError('Category group', groupId);
    }
    return group;
  }

  public async deleteGroup(groupId: string, moveTo?: string): Promise<void> {
    await this.repository.runAtOnce((repository) => repository.categories.deleteGroupAndCategories(groupId, moveTo));
  }

  public async listCategories(): Promise<Category[]> {
    return this.database.select().from(schema.categories).orderBy(asc(schema.categories.sortOrder));
  }

  public async createCategory(groupId: string, name: string): Promise<Category> {
    await this.requireGroup(groupId);
    const [last] = await this.database
      .select({ next: sql<number>`coalesce(max(${schema.categories.sortOrder}), 0) + 1` })
      .from(schema.categories)
      .where(eq(schema.categories.groupId, groupId));
    const category = { id: createId(), groupId, name, sortOrder: requirePresent(last).next, hidden: false, potId: null };
    await this.database.insert(schema.categories).values(category);
    return category;
  }

  public async updateCategory(categoryId: string, changes: UpdateCategoryInput): Promise<Category> {
    if (hasText(changes.groupId)) {
      await this.requireGroup(changes.groupId);
    }
    await this.repository.pots.requirePotToHold(changes.potId);
    const [category] = await this.database.update(schema.categories).set(changes).where(eq(schema.categories.id, categoryId)).returning();
    if (!category) {
      throw new NotFoundError('Category', categoryId);
    }
    return category;
  }

  public async requireCategory(categoryId: string | null | undefined, canUseReserved: boolean): Promise<void> {
    if (categoryId === null || categoryId === undefined) {
      return;
    }
    if (isAnyOf(RESERVED_CATEGORY_IDS, categoryId)) {
      if (canUseReserved) {
        return;
      }
      throw new BadRequestError('Money can’t be assigned to that category');
    }
    const [category] = await this.database
      .select({ id: schema.categories.id })
      .from(schema.categories)
      .where(eq(schema.categories.id, categoryId));
    if (!category) {
      throw new NotFoundError('Category', categoryId);
    }
  }

  public async reorderGroups(ids: readonly string[]): Promise<CategoryGroup[]> {
    await reorder({ database: this.database, table: schema.categoryGroups, ids });
    return this.listGroups();
  }

  public async reorderCategories(ids: readonly string[]): Promise<Category[]> {
    await reorder({ database: this.database, table: schema.categories, ids });
    return this.listCategories();
  }

  private async deleteGroupAndCategories(groupId: string, moveTo?: string): Promise<void> {
    const categories = await this.database
      .select({ id: schema.categories.id })
      .from(schema.categories)
      .where(eq(schema.categories.groupId, groupId));
    if (hasText(moveTo) && categories.some((category) => category.id === moveTo)) {
      throw new BadRequestError('Move the money to a category outside the group you’re deleting');
    }
    for (const category of categories) {
      await this.repository.categoryDeletion.deleteCategory(category.id, moveTo);
    }
    const deleted = await this.database
      .delete(schema.categoryGroups)
      .where(eq(schema.categoryGroups.id, groupId))
      .returning({ id: schema.categoryGroups.id });
    if (deleted.length === 0) {
      throw new NotFoundError('Category group', groupId);
    }
  }

  private async requireGroup(groupId: string): Promise<void> {
    const [group] = await this.database
      .select({ id: schema.categoryGroups.id })
      .from(schema.categoryGroups)
      .where(eq(schema.categoryGroups.id, groupId));
    if (!group) {
      throw new NotFoundError('Category group', groupId);
    }
  }
}
