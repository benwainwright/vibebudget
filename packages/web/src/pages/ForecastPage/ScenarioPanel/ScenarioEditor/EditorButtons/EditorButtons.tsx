import styles from './EditorButtons.module.css';
import { Flex, Button } from 'antd';
import type { useScenarioEditor } from '#src/pages/ForecastPage/ScenarioPanel/ScenarioEditor/useScenarioEditor.ts';
import type { ScenarioEditorProperties } from '#src/pages/ForecastPage/ScenarioPanel/ScenarioEditor/types.ts';

type EditorButtonsProperties = Readonly<
  Pick<ReturnType<typeof useScenarioEditor>, 'setDeleting' | 'save' | 'submit'> & Pick<ScenarioEditorProperties, 'scenario' | 'onClose'>
>;

export function EditorButtons({ setDeleting, save, submit, scenario, onClose }: EditorButtonsProperties) {
  return (
    <Flex gap={8} justify="end" className={styles['scenarioActions']}>
      {scenario && (
        <Button
          danger
          onClick={() => {
            setDeleting(true);
          }}
          style={{ marginRight: 'auto' }}
        >
          Delete
        </Button>
      )}
      <Button onClick={onClose}>Cancel</Button>
      <Button type="primary" loading={save.isPending} onClick={submit}>
        {scenario ? 'Save' : 'Add'}
      </Button>
    </Flex>
  );
}
