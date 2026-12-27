import { Button } from 'antd';
import { EmptyPage } from '#src/components/core/EmptyPage.tsx';
import type { Rules } from './useRulesPage.ts';

type NoRulesProperties = Readonly<Pick<Rules, 'setEditing'>>;

export function NoRules({ setEditing }: NoRulesProperties) {
  return (
    <EmptyPage
      action={
        <Button
          onClick={() => {
            setEditing('new');
          }}
        >
          Add your first rule
        </Button>
      }
    >
      Rules name and categorise payments as your bank sends them.
    </EmptyPage>
  );
}
