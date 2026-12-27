import { Flex, Radio } from 'antd';
import type { useConnectPage } from './useConnectPage.ts';

type ChooseAccessProperties = Readonly<
  Pick<ReturnType<typeof useConnectPage>, 'canChange' | 'setCanChange'>
>;

export function ChooseAccess({ canChange, setCanChange }: ChooseAccessProperties) {
  return (
    <Radio.Group
      aria-label="What it can do"
      value={canChange}
      onChange={(event) => {
        setCanChange(event.target.value === true);
      }}
    >
      <Flex vertical gap={8}>
        <Radio value>Look at my budget and change it</Radio>
        <Radio value={false}>Only look at my budget</Radio>
      </Flex>
    </Radio.Group>
  );
}
