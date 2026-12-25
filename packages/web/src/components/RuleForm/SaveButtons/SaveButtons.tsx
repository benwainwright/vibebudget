import { Flex, Button } from 'antd';
import { PlayCircleOutlined } from '@ant-design/icons';

export function SaveButtons() {
  return (
    <Flex gap={8} wrap>
      <Button type="primary" htmlType="submit">
        Save rule
      </Button>
      <Button htmlType="submit" value="apply" icon={<PlayCircleOutlined aria-hidden />}>
        Save and apply
      </Button>
    </Flex>
  );
}
