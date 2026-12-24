import type { Category, CategoryGroup } from '@budget/core';
import { HolderOutlined, PlusOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Flex, Input, Select, Switch, Tag } from 'antd';
import { useState, type FormEvent } from 'react';
import { isUnsaved } from '../cache.ts';
import { useCategoryEdits } from '../categoryEdits.ts';
import { DragHandle, SortableItem, SortableLane, SortableLanes, SortableRow, type Lane } from '../components/Sortable.tsx';
import { money } from '../format.ts';
import { DeleteButton } from '../components/DeleteButton.tsx';
import { PotSelect, potProblem, type PotStatus } from '../components/PotsPanel.tsx';
import { useCategories, usePots } from '../queries.ts';
import { Field, Muted, PageHeader } from '../ui.tsx';

/** A name that saves when you press Enter or leave the field. An empty name puts the old one back. */
function NameInput({ label, value, onSave }: { label: string; value: string; onSave: (name: string) => void }) {
  const [text, setText] = useState(value);
  const commit = () => {
    const name = text.trim();
    if (name === '' || name === value) {
      setText(value);
      return;
    }
    onSave(name);
  };
  return (
    <Input
      aria-label={label}
      value={text}
      variant="borderless"
      style={{ fontWeight: 500 }}
      onChange={(event) => setText(event.currentTarget.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
      }}
    />
  );
}

/** Where a deleted category's (or group's) transactions and money go: another category, or nowhere. */
function MoveToSelect({
  value,
  onChange,
  exclude,
  groups,
  categories,
}: {
  value: string | null;
  onChange: (id: string | null) => void;
  exclude: (category: Category) => boolean;
  groups: CategoryGroup[];
  categories: Category[];
}) {
  const data = groups
    .map((group) => ({
      label: group.name,
      title: group.name,
      options: categories
        .filter((category) => category.groupId === group.id && !exclude(category) && !isUnsaved(category.id))
        .map((category) => ({ value: category.id, label: category.name })),
    }))
    .filter((group) => group.options.length > 0);
  return (
    <Field label="Move its transactions and money to">
      {(id) => (
        <Select
          id={id}
          placeholder="Nowhere: leave them uncategorised"
          size="small"
          options={data}
          value={value ?? undefined}
          onChange={(next: string | undefined) => onChange(next ?? null)}
          allowClear
          showSearch={{ optionFilterProp: 'label' }}
          getPopupContainer={(node) => node.parentElement as HTMLElement}
        />
      )}
    </Field>
  );
}

/** Deletes a category or group, first asking where its transactions and money should go. */
function DeleteWithMove({
  label,
  warning,
  disabled,
  exclude,
  groups,
  categories,
  onConfirm,
}: {
  label: string;
  warning: string;
  disabled: boolean;
  exclude: (category: Category) => boolean;
  groups: CategoryGroup[];
  categories: Category[];
  onConfirm: (moveTo: string | null) => void;
}) {
  const [moveTo, setMoveTo] = useState<string | null>(null);
  return (
    <DeleteButton label={label} warning={warning} disabled={disabled} onConfirm={() => onConfirm(moveTo)}>
      <MoveToSelect value={moveTo} onChange={setMoveTo} exclude={exclude} groups={groups} categories={categories} />
    </DeleteButton>
  );
}

function AddForm({ label, onAdd }: { label: string; onAdd: (name: string) => void }) {
  const [name, setName] = useState('');
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (name.trim() === '') return;
    onAdd(name.trim());
    setName('');
  };
  return (
    <form onSubmit={submit} aria-label={label}>
      <Flex gap={8}>
        <Input
          aria-label={`${label} name`}
          placeholder={`New ${label.toLowerCase()}`}
          value={name}
          onChange={(event) => setName(event.currentTarget.value)}
          style={{ maxWidth: 280 }}
        />
        <Button htmlType="submit" icon={<PlusOutlined aria-hidden />}>
          Add
        </Button>
      </Flex>
    </form>
  );
}

export function CategoriesPage() {
  const categories = useCategories();
  const groups = [...(categories.data?.groups ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
  const all = [...(categories.data?.categories ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
  const byId = new Map(all.map((category) => [category.id, category]));
  const lanes: Lane[] = groups.map((group) => ({
    id: group.id,
    items: all.filter((category) => category.groupId === group.id).map((category) => category.id),
  }));
  const potStatus = usePots().data;
  // Pots can be chosen once there is an account that has them.
  const pots = potStatus?.settings.accountId ? potStatus.pots : null;
  const potName = (id: string | null) => pots?.find((pot) => pot.id === id)?.name;
  // Shown in every pot picker, so an empty list doesn't look like a bug. The Monzo pots settings say why.
  const problem = pots ? potProblem(potStatus as PotStatus) : null;
  // Money a pot keeps back, beyond what its categories have, because the bank won't let it go below a minimum.
  const held = (potId: string | null) => {
    const pot = potStatus?.plan?.pots.find((candidate) => candidate.potId === potId);
    return pot && pot.keptByMinimum > 0 ? (
      <Tag color="gold" title={`${pot.name} has to keep ${money(pot.minimum)}, so this stays in it rather than coming back out.`}>
        {money(pot.keptByMinimum)} held by minimum
      </Tag>
    ) : null;
  };

  const { addGroup, updateGroup, removeGroup, reorderGroups, addCategory, updateCategory, removeCategory, moveCategory } =
    useCategoryEdits();
  const onMoveCategory = (id: string, moved: Lane[]) => {
    const groupId = moved.find((lane) => lane.items.includes(id))!.id;
    moveCategory.mutate({
      id,
      groupId: groupId === byId.get(id)!.groupId ? null : groupId,
      ids: moved.flatMap((lane) => lane.items).filter((categoryId) => !isUnsaved(categoryId)),
    });
  };

  return (
    <Flex vertical gap={16}>
      <PageHeader title="Categories" />
      <Muted>
        The order here is the order of your budget, and the order auto budget fills targets in. Set targets on the budget, month by month.
      </Muted>
      {categories.error && <Alert type="error" title={categories.error.message} />}

      <SortableLanes
        lanes={lanes}
        onReorderLanes={(order) => reorderGroups.mutate(order)}
        onMoveItem={onMoveCategory}
        overlay={(id) => (
          <div className="drag-overlay">
            <HolderOutlined aria-hidden />
            {byId.get(id)!.name}
          </div>
        )}
      >
        {(shown) =>
          groups.map((group) => {
            const own = shown.find((lane) => lane.id === group.id)!.items.map((id) => byId.get(id)!);
            const unsavedGroup = isUnsaved(group.id);
            return (
              <SortableItem key={group.id} id={group.id} disabled={unsavedGroup}>
                <Card size="small" data-testid={`group-${group.name}`}>
                  <Flex justify="space-between" align="center" gap={8} wrap style={{ marginBottom: 8 }}>
                    <Flex gap={8} align="center">
                      <DragHandle name={group.name} disabled={unsavedGroup} />
                      <NameInput
                        key={group.name}
                        label={`Name of ${group.name}`}
                        value={group.name}
                        onSave={(name) => updateGroup.mutate({ id: group.id, name })}
                      />
                    </Flex>
                    <Flex gap={8} align="center">
                      {pots && !unsavedGroup && (
                        <PotSelect
                          label={`Pot for ${group.name}`}
                          placeholder="No pot"
                          value={group.potId}
                          pots={pots}
                          problem={problem}
                          onChange={(potId) => updateGroup.mutate({ id: group.id, potId })}
                        />
                      )}
                      {held(group.potId)}
                      <DeleteWithMove
                        label={`Delete ${group.name}`}
                        warning={`Delete ${group.name} and its ${own.length} categor${own.length === 1 ? 'y' : 'ies'}?`}
                        disabled={unsavedGroup}
                        exclude={(category) => category.groupId === group.id}
                        groups={groups}
                        categories={all}
                        onConfirm={(moveTo) => removeGroup.mutate({ id: group.id, moveTo })}
                      />
                    </Flex>
                  </Flex>
                  <table className="app-table cat-table" style={{ marginBottom: 8 }}>
                    <SortableLane id={group.id}>
                      <tbody>
                        {own.map((category) => {
                          const unsaved = isUnsaved(category.id);
                          return (
                            <SortableRow key={category.id} data-row-key={category.id} data-testid={`category-${category.name}`}>
                              <td className="c-move" style={{ width: 40 }}>
                                <DragHandle name={category.name} disabled={unsaved} />
                              </td>
                              <td className="c-name" style={{ minWidth: 160 }}>
                                <NameInput
                                  key={category.name}
                                  label={`Name of ${category.name}`}
                                  value={category.name}
                                  onSave={(name) => updateCategory.mutate({ id: category.id, name })}
                                />
                              </td>
                              {pots && (
                                <td className="c-pot" style={{ width: 170 }}>
                                  <PotSelect
                                    label={`Pot for ${category.name}`}
                                    placeholder={potName(group.potId) ? `${potName(group.potId)} (group’s pot)` : 'No pot'}
                                    value={category.potId}
                                    pots={pots}
                                    problem={problem}
                                    onChange={(potId) => updateCategory.mutate({ id: category.id, potId })}
                                  />
                                  {held(category.potId)}
                                </td>
                              )}
                              <td className="c-hide" style={{ width: 90, whiteSpace: 'nowrap' }}>
                                <Flex gap={6} align="center">
                                  <Switch
                                    size="small"
                                    aria-label={`Hide ${category.name}`}
                                    checked={category.hidden}
                                    disabled={unsaved}
                                    onChange={(hidden) => updateCategory.mutate({ id: category.id, hidden })}
                                  />
                                  <Muted small>Hide</Muted>
                                </Flex>
                              </td>
                              <td className="c-del" style={{ width: 40 }}>
                                <DeleteWithMove
                                  label={`Delete ${category.name}`}
                                  warning={`Delete ${category.name}? To keep its history but take it off the budget, hide it instead.`}
                                  disabled={unsaved}
                                  exclude={(candidate) => candidate.id === category.id}
                                  groups={groups}
                                  categories={all}
                                  onConfirm={(moveTo) => removeCategory.mutate({ id: category.id, moveTo })}
                                />
                              </td>
                            </SortableRow>
                          );
                        })}
                      </tbody>
                    </SortableLane>
                  </table>
                  {!unsavedGroup && (
                    <AddForm label={`Category in ${group.name}`} onAdd={(name) => addCategory.mutate({ groupId: group.id, name })} />
                  )}
                </Card>
              </SortableItem>
            );
          })
        }
      </SortableLanes>
      {categories.data?.groups.length === 0 && <Muted>Start by adding a category group, such as “Bills” or “Everyday spending”.</Muted>}
      <Card size="small">
        <AddForm label="Category group" onAdd={(name) => addGroup.mutate(name)} />
      </Card>
    </Flex>
  );
}
