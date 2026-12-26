import { Button, Flex } from 'antd';
import type { useConnectPage } from './useConnectPage.ts';

type AnswerButtonsProperties = Readonly<Pick<ReturnType<typeof useConnectPage>, 'answer'>>;

export function AnswerButtons({ answer }: AnswerButtonsProperties) {
  const isAnswered = answer.isPending || answer.isSuccess;
  return (
    <Flex gap={8}>
      <Button
        type="primary"
        disabled={isAnswered}
        onClick={() => {
          answer.mutate(true);
        }}
      >
        Allow
      </Button>
      <Button
        disabled={isAnswered}
        onClick={() => {
          answer.mutate(false);
        }}
      >
        Don’t allow
      </Button>
    </Flex>
  );
}
