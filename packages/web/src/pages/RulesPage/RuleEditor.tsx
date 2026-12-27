import { RuleForm } from '#src/components/domain/rules/RuleForm/RuleForm.tsx';
import { SlideIn } from '#src/components/core/SlideIn/SlideIn.tsx';
import type { Rules } from './useRulesPage.ts';

type RuleEditorProperties = Readonly<Pick<Rules, 'editing' | 'setEditing' | 'remove'>>;

export function RuleEditor({ editing, setEditing, remove }: RuleEditorProperties) {
  const close = () => {
    setEditing(null);
  };
  return (
    <SlideIn
      open={editing !== null}
      onClose={close}
      title={editing === 'new' ? 'Add rule' : editing && `Edit ${editing.name}`}
      isWide
    >
      {editing === 'new' && <RuleForm rule={null} onDone={close} />}
      {editing !== null && editing !== 'new' && (
        <RuleForm
          rule={editing}
          onDone={close}
          onDelete={() => {
            close();
            remove(editing);
          }}
        />
      )}
    </SlideIn>
  );
}
