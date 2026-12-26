import { Button, Flex } from 'antd';
import { useTrouble } from './useTrouble.ts';

interface TroubleButtonsProperties {
  readonly id: string;
  readonly isClash: boolean;
}

export function TroubleButtons({ id, isClash }: TroubleButtonsProperties) {
  const { sendAnyway, drop } = useTrouble(id);
  return (
    <Flex gap={8}>
      <Button size="small" type="primary" onClick={sendAnyway}>
        {isClash ? 'Use mine' : 'Try again'}
      </Button>
      <Button size="small" onClick={drop}>
        {isClash ? 'Keep the other' : 'Discard'}
      </Button>
    </Flex>
  );
}
