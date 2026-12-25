import type { EditorProperties } from '../ScenarioEditor/types.ts';
import { useScenarioBase } from '../../../../queries/use-queries.ts';
import { Failed } from '../../../../components/Failed/Failed.tsx';
import { Flex, Spin } from 'antd';
import { ScenarioEditor } from '../ScenarioEditor/ScenarioEditor.tsx';

export function Loaded(properties: EditorProperties) {
  const base = useScenarioBase();
  if (base.error) return <Failed title={`The budget couldn’t be read: ${base.error.message}`} />;
  if (!base.data) {
    return (
      <Flex justify="center" style={{ padding: 24 }}>
        <Spin />
      </Flex>
    );
  }
  return <ScenarioEditor {...properties} base={base.data} />;
}
