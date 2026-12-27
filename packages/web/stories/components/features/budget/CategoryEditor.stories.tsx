import type { Meta, StoryObj } from '@storybook/react-vite';
import { fn } from 'storybook/test';
import type { ComponentProps } from 'react';
import { required } from '@budget/core';
import { CategoryEditor } from '#src/components/features/budget/CategoryEditor/CategoryEditor.tsx';
import { useCategoryEdits } from '#src/budget/useCategoryEdits.ts';
import { Opened } from '#stories/support/Opened.tsx';
import { GROUPS, CATEGORIES } from '#stories/support/sample-money.ts';

function SampleEditor(properties: Readonly<Omit<ComponentProps<typeof CategoryEditor>, 'edits'>>) {
  const edits = useCategoryEdits();
  return (
    <Opened by="Open the editor">
      {(isOpen, close) => (
        <CategoryEditor
          {...properties}
          editing={isOpen ? properties.editing : null}
          edits={edits}
          onClose={close}
        />
      )}
    </Opened>
  );
}

const meta = {
  component: SampleEditor,
  args: { editing: null, data: { groups: GROUPS, categories: CATEGORIES }, onClose: fn() },
} satisfies Meta<typeof SampleEditor>;

export default meta;

type Story = StoryObj<typeof meta>;

export const EditCategory: Story = {
  args: { editing: { kind: 'category', category: required(CATEGORIES[2]) } },
};

export const EditGroup: Story = {
  args: { editing: { kind: 'group', group: required(GROUPS[1]) } },
};

export const AddCategory: Story = {
  args: { editing: { kind: 'new-category', group: required(GROUPS[1]) } },
};

export const AddGroup: Story = { args: { editing: { kind: 'new-group' } } };

export const Hidden: Story = { args: { editing: { kind: 'hidden' } } };
