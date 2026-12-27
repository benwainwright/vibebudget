import { RuleForm } from '#src/components/RuleForm/RuleForm.tsx';
import { SlideIn } from '#src/components/SlideIn/SlideIn.tsx';
import type { Rules } from './useRulesPage.ts';

type RuleEditorProperties = Readonly<Pick<Rules, 'editing' | 'setEditing'>>;

export function RuleEditor({ editing, setEditing }: RuleEditorProperties) {
  const close = () => {
    setEditing(null);
  };
  return (
    <SlideIn open={editing !== null} onClose={close} title={editing === 'new' ? 'Add rule' : editing && `Edit ${editing.name}`} width={560}>
      {editing !== null && <RuleForm rule={editing === 'new' ? null : editing} onDone={close} />}
    </SlideIn>
  );
}
