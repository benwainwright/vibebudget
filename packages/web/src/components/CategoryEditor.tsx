import type { Category, CategoryGroup } from '@budget/core';
import { Button, Flex, Typography } from 'antd';
import { useState, type ReactNode } from 'react';
import { isUnsaved } from '../cache.ts';
import { moveAmongShown, sorted, type CategoriesData, type CategoryEdits } from '../categoryEdits.ts';
import { usePots } from '../queries.ts';
import { Field, SelectField, SwitchField, TextField } from '../ui.tsx';
import { potProblem, PotSelect } from './PotsPanel.tsx';
import { FocusOnceOpen, SlideIn } from './SlideIn.tsx';

/** What's being changed from the budget: a category, a group, a new one of either, or which categories are hidden. */
export type Editing =
  | { kind: 'category'; category: Category }
  | { kind: 'group'; group: CategoryGroup }
  | { kind: 'new-category'; group: CategoryGroup }
  | { kind: 'new-group' }
  | { kind: 'hidden' };

/** A form that can't be saved without a name. Saving closes the panel it's in. */
function NameForm({
  name,
  submit,
  onSubmit,
  onClose,
  children,
}: {
  name: string;
  submit: string;
  onSubmit: (name: string) => void;
  onClose: () => void;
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
          <Button onClick={onClose}>Cancel</Button>
          <Button type="primary" htmlType="submit" disabled={name.trim() === ''}>
            {submit}
          </Button>
        </Flex>
      </Flex>
    </form>
  );
}

/** Which pot holds the money of a category, or of a group's categories. Shown once there's an account that has pots. */
function PotField({
  name,
  value,
  groupPotId = null,
  onChange,
}: {
  name: string;
  value: string | null;
  /** For a category, the pot it's in when it has none of its own. */
  groupPotId?: string | null;
  onChange: (potId: string | null) => void;
}) {
  const status = usePots().data;
  if (!status?.settings.accountId) return null;
  const groupPot = status.pots.find((pot) => pot.id === groupPotId)?.name;
  return (
    <Field label="Pot" description="The Monzo pot its money is kept in.">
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

interface FormProps {
  data: CategoriesData;
  edits: CategoryEdits;
  onClose: () => void;
}

function CategoryForm({ category, data, edits, onClose }: FormProps & { category: Category }) {
  const [name, setName] = useState(category.name);
  const [groupId, setGroupId] = useState(category.groupId);
  const [potId, setPotId] = useState(category.potId);
  const [hidden, setHidden] = useState(category.hidden);
  const save = (newName: string) => {
    const changes = {
      ...(newName === category.name ? {} : { name: newName }),
      ...(potId === category.potId ? {} : { potId }),
      ...(hidden === category.hidden ? {} : { hidden }),
    };
    if (Object.keys(changes).length > 0) edits.updateCategory.mutate({ id: category.id, ...changes });
    // It goes to the bottom of its new group.
    if (groupId !== category.groupId) {
      edits.moveCategory.mutate(moveAmongShown(data, category.id, [{ id: groupId, items: [category.id] }]));
    }
  };
  const groups = sorted(data.groups).filter((group) => !isUnsaved(group.id));
  return (
    <NameForm name={name} submit="Save" onSubmit={save} onClose={onClose}>
      <TextField label="Name" value={name} onChange={setName} />
      <SelectField
        label="Group"
        value={groupId}
        options={groups.map((group) => ({ value: group.id, label: group.name }))}
        onChange={(next) => setGroupId(next as string)}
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

function GroupForm({ group, edits, onClose }: Omit<FormProps, 'data'> & { group: CategoryGroup }) {
  const [name, setName] = useState(group.name);
  const [potId, setPotId] = useState(group.potId);
  const save = (newName: string) => {
    const changes = { ...(newName === group.name ? {} : { name: newName }), ...(potId === group.potId ? {} : { potId }) };
    if (Object.keys(changes).length > 0) edits.updateGroup.mutate({ id: group.id, ...changes });
  };
  return (
    <NameForm name={name} submit="Save" onSubmit={save} onClose={onClose}>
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

/** The categories the budget leaves out, by group, each with a button to put it back. */
function HiddenCategories({ data, edits }: Omit<FormProps, 'onClose'>) {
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
                onClick={() => edits.updateCategory.mutate({ id: category.id, hidden: false })}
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

/** The panel for changing categories without leaving the budget. */
export function CategoryEditor({ editing, ...props }: FormProps & { editing: Editing | null }) {
  const { edits, onClose } = props;
  return (
    <SlideIn open={editing !== null} title={editing && title(editing)} onClose={onClose}>
      {editing?.kind === 'category' && <CategoryForm {...props} category={editing.category} />}
      {editing?.kind === 'group' && <GroupForm {...props} group={editing.group} />}
      {editing?.kind === 'new-category' && (
        <NewForm onClose={onClose} onAdd={(name) => edits.addCategory.mutate({ groupId: editing.group.id, name })} />
      )}
      {editing?.kind === 'new-group' && <NewForm onClose={onClose} onAdd={(name) => edits.addGroup.mutate(name)} />}
      {editing?.kind === 'hidden' && <HiddenCategories {...props} />}
    </SlideIn>
  );
}
