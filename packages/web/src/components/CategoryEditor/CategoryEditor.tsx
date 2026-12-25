import type { Editing, FormProperties } from './types.ts';
import { SlideIn } from '../SlideIn/SlideIn.tsx';
import { CategoryForm } from './CategoryForm/CategoryForm.tsx';
import { GroupForm } from './GroupForm/GroupForm.tsx';
import { NewForm } from './NewForm/NewForm.tsx';
import { HiddenCategories } from './HiddenCategories/HiddenCategories.tsx';

const title = (editing: Editing) => {
  if (editing.kind === 'category') return `Edit ${editing.category.name}`;
  if (editing.kind === 'group') return `Edit ${editing.group.name}`;
  if (editing.kind === 'new-category') return `New category in ${editing.group.name}`;
  return editing.kind === 'new-group' ? 'New category group' : 'Hidden categories';
};

interface CategoryEditorProperties extends FormProperties {
  readonly editing: Editing | null;
}

export function CategoryEditor({ editing, ...properties }: CategoryEditorProperties) {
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
