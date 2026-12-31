import type { Editing, FormProperties } from './types.ts';
import { EditorForm } from './EditorForm.tsx';
import { SlideIn } from '#src/components/core/SlideIn/SlideIn.tsx';

const getTitle = (editing: Editing) => {
  if (editing.kind === 'category') {
    return `Edit ${editing.category.name}`;
  }
  if (editing.kind === 'group') {
    return `Edit ${editing.group.name}`;
  }
  if (editing.kind === 'new-category') {
    return `Add category to ${editing.group.name}`;
  }
  return editing.kind === 'new-group' ? 'Add group' : 'Hidden categories';
};

interface CategoryEditorProperties extends FormProperties {
  readonly editing: Editing | null;
}

export function CategoryEditor({ editing, ...properties }: CategoryEditorProperties) {
  return (
    <SlideIn open={editing !== null} title={editing && getTitle(editing)} onClose={properties.onClose}>
      {editing && <EditorForm {...properties} editing={editing} />}
    </SlideIn>
  );
}
