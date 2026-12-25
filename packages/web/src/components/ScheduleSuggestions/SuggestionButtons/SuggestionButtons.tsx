import type { ScheduleSuggestion } from '@budget/core';
import { Flex, Button } from 'antd';
import type { useScheduleSuggestions } from '../useScheduleSuggestions.ts';

interface SuggestionButtonsProperties extends Pick<ReturnType<typeof useScheduleSuggestions>, 'setCreating' | 'dismiss'> {
  readonly suggestion: ScheduleSuggestion;
}

export function SuggestionButtons({ setCreating, dismiss, suggestion }: Readonly<SuggestionButtonsProperties>) {
  return (
    <Flex gap={4}>
      <Button
        size="small"
        type="primary"
        onClick={() => {
          setCreating(suggestion);
        }}
      >
        Schedule it
      </Button>
      <Button
        size="small"
        aria-label={`Dismiss ${suggestion.name}`}
        onClick={() => {
          dismiss.mutate(suggestion.key);
        }}
      >
        Not a schedule
      </Button>
    </Flex>
  );
}
