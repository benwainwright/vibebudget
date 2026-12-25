import type { Category, CategoryGroup } from '@budget/core';
import { Button, Flex, Select, Typography } from 'antd';
import { useState, type ReactNode } from 'react';
import { isUnsaved } from '../cache.ts';
import { moveAmongShown, sorted, type CategoriesData, type CategoryEdits } from '../categoryEdits.ts';
import { money } from '../format.ts';
import { usePots } from '../queries.ts';
import { Field, SelectField, SwitchField, TextField } from '../ui.tsx';
import { DeleteButton } from './DeleteButton.tsx';
import { potProblem, PotSelect } from './PotsPanel.tsx';
import { FocusOnceOpen, SlideIn } from './SlideIn.tsx';

export type Editing =
  | { kind: 'category'; category: Category }
  | { kind: 'group'; group: CategoryGroup }
  | { kind: 'new-category'; group: CategoryGroup }
  | { kind: 'new-group' }
  | { kind: 'hidden' };

function NameForm({
  name,
  submit,
  onSubmit,
  onClose,
  remove,
  children,
}: {
  name: string;
  submit: string;
  onSubmit: (name: string) => void;
  onClose: () => void;
  remove?: ReactNode;
  children: ReactNode;
}) {
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onClose();
        onSubmit(name.trim());
      }}
    >
      <Flex vertical gap={16}>
        {children}
        <Flex gap={8} justify="end">
          {remove && <div style={{ marginInlineEnd: 'auto' }}>{remove}</div>}
          <Button onClick={onClose}>Cancel</Button>
          <Button type="primary" htmlType="submit" disabled={name.trim() === ''}>
            {submit}
          </Button>
        </Flex>
      </Flex>
    </form>
  );
}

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
  const options = sorted(groups)
    .map((group) => ({
      label: group.name,
      title: group.name,
      options: sorted(categories)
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
          options={options}
          value={value ?? undefined}
          onChange={(next: string | undefined) => {
            onChange(next ?? null);
          }}
          allowClear
          showSearch={{ optionFilterProp: 'label' }}
          getPopupContainer={(node) => node.parentElement as HTMLElement}
        />
      )}
    </Field>
  );
}

function DeleteWithMove({
  label,
  warning,
  exclude,
  groups,
  categories,
  onConfirm,
}: {
  label: string;
  warning: string;
  exclude: (category: Category) => boolean;
  groups: CategoryGroup[];
  categories: Category[];
  onConfirm: (moveTo: string | null) => void;
}) {
  const [moveTo, setMoveTo] = useState<string | null>(null);
  return (
    <DeleteButton
      label={label}
      warning={warning}
      onConfirm={() => {
        onConfirm(moveTo);
      }}
    >
      <MoveToSelect value={moveTo} onChange={setMoveTo} exclude={exclude} groups={groups} categories={categories} />
    </DeleteButton>
  );
}

function PotField({
  name,
  value,
  groupPotId = null,
  onChange,
}: {
  name: string;
  value: string | null;
  groupPotId?: string | null | undefined;
  onChange: (potId: string | null) => void;
}) {
  const status = usePots().data;
  if (!status?.settings.accountId) return null;
  const groupPot = status.pots.find((pot) => pot.id === groupPotId)?.name;
  const held = status.plan?.pots.find((pot) => pot.potId === value)?.keptByMinimum ?? 0;
  return (
    <Field
      label="Pot"
      description={`The Monzo pot its money is kept in.${held > 0 ? ` ${money(held)} more stays there, to keep the pot’s minimum.` : ''}`}
    >
      {(id) => (
        <PotSelect
          id={id}
          label={`Pot for ${name}`}
          placeholder={groupPot ? `${groupPot} (group’s pot)` : 'No pot'}
          value={value}
          pots={status.pots}
          problem={potProblem(status)}
          size="middle"
          onChange={onChange}
        />
      )}
    </Field>
  );
}

interface FormProperties {
  data: CategoriesData;
  edits: CategoryEdits;
  onClose: () => void;
}

function CategoryForm({ category, data, edits, onClose }: FormProperties & { category: Category }) {
  const [name, setName] = useState(category.name);
  const [groupId, setGroupId] = useState(category.groupId);
  const [potId, setPotId] = useState(category.potId);
  const [hidden, setHidden] = useState(category.hidden);
  const save = (newName: string) => {
    const changes = {
      ...(newName !== category.name && { name: newName }),
      ...(potId !== category.potId && { potId }),
      ...(hidden !== category.hidden && { hidden }),
    };
    if (Object.keys(changes).length > 0) edits.updateCategory.mutate({ id: category.id, ...changes });
    if (groupId !== category.groupId) {
      edits.moveCategory.mutate(moveAmongShown({ categoriesData: data, id: category.id, shown: [{ id: groupId, items: [category.id] }] }));
    }
  };
  const groups = sorted(data.groups).filter((group) => !isUnsaved(group.id));
  return (
    <NameForm
      name={name}
      submit="Save"
      onSubmit={save}
      onClose={onClose}
      remove={
        <DeleteWithMove
          label={`Delete ${category.name}`}
          warning={`Delete ${category.name}? To keep its history but take it off the budget, hide it instead.`}
          exclude={(candidate) => candidate.id === category.id}
          {...data}
          onConfirm={(moveTo) => {
            onClose();
            edits.removeCategory.mutate({ id: category.id, moveTo });
          }}
        />
      }
    >
      <TextField label="Name" value={name} onChange={setName} />
      <SelectField
        label="Group"
        value={groupId}
        options={groups.map((group) => ({ value: group.id, label: group.name }))}
        onChange={(next) => {
          setGroupId(next as string);
        }}
      />
      <PotField name={category.name} value={potId} groupPotId={groups.find((group) => group.id === groupId)?.potId} onChange={setPotId} />
      <SwitchField
        label="Hide from the budget"
        description="It keeps its money and history. Get it back from “Hidden categories” under the budget."
        checked={hidden}
        onChange={setHidden}
      />
    </NameForm>
  );
}

function GroupForm({ group, data, edits, onClose }: FormProperties & { group: CategoryGroup }) {
  const [name, setName] = useState(group.name);
  const [potId, setPotId] = useState(group.potId);
  const save = (newName: string) => {
    const changes = { ...(newName !== group.name && { name: newName }), ...(potId !== group.potId && { potId }) };
    if (Object.keys(changes).length > 0) edits.updateGroup.mutate({ id: group.id, ...changes });
  };
  const own = data.categories.filter((category) => category.groupId === group.id);
  const hidden = own.filter((category) => category.hidden).length;
  return (
    <NameForm
      name={name}
      submit="Save"
      onSubmit={save}
      onClose={onClose}
      remove={
        <DeleteWithMove
          label={`Delete ${group.name}`}
          warning={`Delete ${group.name} and its ${String(own.length)} categor${own.length === 1 ? 'y' : 'ies'}?${hidden > 0 ? ` That includes ${String(hidden)} hidden.` : ''}`}
          exclude={(category) => category.groupId === group.id}
          {...data}
          onConfirm={(moveTo) => {
            onClose();
            edits.removeGroup.mutate({ id: group.id, moveTo });
          }}
        />
      }
    >
      <TextField label="Name" value={name} onChange={setName} />
      <PotField name={group.name} value={potId} onChange={setPotId} />
    </NameForm>
  );
}

function NewForm({ onAdd, onClose }: { onAdd: (name: string) => void; onClose: () => void }) {
  const [name, setName] = useState('');
  return (
    <NameForm name={name} submit="Add" onSubmit={onAdd} onClose={onClose}>
      <FocusOnceOpen>
        <TextField label="Name" value={name} onChange={setName} />
      </FocusOnceOpen>
    </NameForm>
  );
}

function HiddenCategories({ data, edits }: Omit<FormProperties, 'onClose'>) {
  const hidden = (group: CategoryGroup) => sorted(data.categories.filter((category) => category.hidden && category.groupId === group.id));
  const groups = sorted(data.groups).filter((group) => hidden(group).length > 0);
  return (
    <Flex vertical gap={16}>
      {groups.length === 0 && <Typography.Text type="secondary">Nothing is hidden now.</Typography.Text>}
      {groups.map((group) => (
        <Flex key={group.id} vertical gap={4}>
          <Typography.Text strong>{group.name}</Typography.Text>
          {hidden(group).map((category) => (
            <Flex key={category.id} justify="space-between" align="center" gap={8}>
              {category.name}
              <Button
                size="small"
                aria-label={`Show ${category.name}`}
                onClick={() => {
                  edits.updateCategory.mutate({ id: category.id, hidden: false });
                }}
              >
                Show
              </Button>
            </Flex>
          ))}
        </Flex>
      ))}
    </Flex>
  );
}

const title = (editing: Editing) => {
  if (editing.kind === 'category') return `Edit ${editing.category.name}`;
  if (editing.kind === 'group') return `Edit ${editing.group.name}`;
  if (editing.kind === 'new-category') return `New category in ${editing.group.name}`;
  return editing.kind === 'new-group' ? 'New category group' : 'Hidden categories';
};

export function CategoryEditor({ editing, ...properties }: FormProperties & { editing: Editing | null }) {
  const { edits, onClose } = properties;
  return (
    <SlideIn open={editing !== null} title={editing && title(editing)} onClose={onClose}>
      {editing?.kind === 'category' && <CategoryForm {...properties} category={editing.category} />}
      {editing?.kind === 'group' && <GroupForm {...properties} group={editing.group} />}
      {editing?.kind === 'new-category' && (
        <NewForm
          onClose={onClose}
          onAdd={(name) => {
            edits.addCategory.mutate({ groupId: editing.group.id, name });
          }}
        />
      )}
      {editing?.kind === 'new-group' && (
        <NewForm
          onClose={onClose}
          onAdd={(name) => {
            edits.addGroup.mutate(name);
          }}
        />
      )}
      {editing?.kind === 'hidden' && <HiddenCategories {...properties} />}
    </SlideIn>
  );
}
