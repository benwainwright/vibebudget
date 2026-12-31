import styles from './EditorButtons.module.css';
import { DeleteButton } from '#src/components/core/DeleteButton/DeleteButton.tsx';
import { FormButtons } from '#src/components/core/FormButtons/FormButtons.tsx';
import { describeScenarioWarning } from '#src/pages/ForecastPage/scenario/scenario-warning.ts';
import type { useScenarioEditor } from '#src/pages/ForecastPage/ScenarioPanel/ScenarioEditor/useScenarioEditor.ts';
import type { ScenarioEditorProperties } from '#src/pages/ForecastPage/ScenarioPanel/ScenarioEditor/types.ts';

type EditorButtonsProperties = Readonly<
  Pick<ReturnType<typeof useScenarioEditor>, 'remove' | 'save' | 'submit' | 'name' | 'overlay'> &
    Pick<ScenarioEditorProperties, 'scenario' | 'onClose'>
>;

export function EditorButtons({ remove, save, submit, name, overlay, scenario, onClose }: EditorButtonsProperties) {
  return (
    <div className={styles['scenarioActions']}>
      <FormButtons
        needsConnection
        save={scenario ? 'Save' : 'Add'}
        entered={[name, overlay]}
        isSaving={save.isPending}
        onCancel={onClose}
        onSave={submit}
        extra={
          scenario && (
            <DeleteButton
              hasLabel
              label={`Delete ${scenario.name}`}
              warning={describeScenarioWarning(scenario)}
              onConfirm={() => {
                remove(scenario);
              }}
            />
          )
        }
      />
    </div>
  );
}
