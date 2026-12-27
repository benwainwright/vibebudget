import { SuggestionPanel } from './SuggestionPanel.tsx';
import { SuggestionButtons } from './SuggestionButtons.tsx';
import { SuggestionText } from './SuggestionText.tsx';
import type { ScheduleSuggestion } from '@budget/core';

import { Flex } from 'antd';

import { useScheduleSuggestions } from './useScheduleSuggestions.ts';

interface ScheduleSuggestionsProperties {
  readonly suggestions: ScheduleSuggestion[];
}

export function ScheduleSuggestions({ suggestions }: ScheduleSuggestionsProperties) {
  const { creating, setCreating, dismiss } = useScheduleSuggestions();
  return (
    <>
      <Flex component="ul" className="plain-list" vertical gap={12}>
        {suggestions.map((suggestion) => (
          <Flex
            component="li"
            key={suggestion.key}
            justify="space-between"
            align="center"
            gap={8}
            wrap
            data-testid={`suggestion-${suggestion.name}`}
          >
            <SuggestionText suggestion={suggestion} />
            <SuggestionButtons
              setCreating={setCreating}
              dismiss={dismiss}
              suggestion={suggestion}
            />
          </Flex>
        ))}
      </Flex>
      <SuggestionPanel creating={creating} setCreating={setCreating} />
    </>
  );
}
