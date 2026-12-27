import styles from './EditorButtons.module.css';
import { Button } from 'antd';
import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
import type { useScenarioEditor } from '#src/pages/ForecastPage/ScenarioPanel/ScenarioEditor/useScenarioEditor.ts';
import type { ScenarioEditorProperties } from '#src/pages/ForecastPage/ScenarioPanel/ScenarioEditor/types.ts';

type EditorButtonsProperties = Readonly<
  Pick<ReturnType<typeof useScenarioEditor>, 'setDeleting' | 'save' | 'submit'> &
    Pick<ScenarioEditorProperties, 'scenario' | 'onClose'>
>;

export function EditorButtons({
  setDeleting,
  save,
  submit,
  scenario,
  onClose,
}: EditorButtonsProperties) {
  return (
    <div className={styles['scenarioActions']}>
      <FormButtons
        save={scenario ? 'Save' : 'Add'}
        isSaving={save.isPending}
        onCancel={onClose}
        onSave={submit}
        extra={
          scenario && (
            <Button
              danger
              onClick={() => {
                setDeleting(true);
              }}
            >
              Delete
            </Button>
          )
        }
      />
    </div>
  );
}
