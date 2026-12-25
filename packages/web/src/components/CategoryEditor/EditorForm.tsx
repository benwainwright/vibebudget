import type { Editing, FormProperties } from './types.ts';
import { CategoryForm } from './CategoryForm/CategoryForm.tsx';
import { GroupForm } from './GroupForm/GroupForm.tsx';
import { HiddenCategories } from './HiddenCategories.tsx';
import { NewForm } from './NewForm/NewForm.tsx';

interface EditorFormProperties extends FormProperties {
  readonly editing: Editing;
}

export function EditorForm({ editing, ...properties }: EditorFormProperties) {
  const { edits, onClose } = properties;
  const addCategory = (groupId: string) => (name: string) => {
    edits.addCategory.mutate({ groupId, name });
  };
  const addGroup = (name: string) => {
    edits.addGroup.mutate(name);
  };
  switch (editing.kind) {
    case 'category': {
      return <CategoryForm {...properties} category={editing.category} />;
    }
    case 'group': {
      return <GroupForm {...properties} group={editing.group} />;
    }
    case 'new-category': {
      return <NewForm onClose={onClose} onAdd={addCategory(editing.group.id)} />;
    }
    case 'new-group': {
      return <NewForm onClose={onClose} onAdd={addGroup} />;
    }
    case 'hidden': {
      return <HiddenCategories {...properties} />;
    }
  }
}
