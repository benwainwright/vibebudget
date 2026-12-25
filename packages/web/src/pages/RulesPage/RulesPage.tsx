import { Alert, Flex } from 'antd';
import { Muted } from '../../components/Muted.tsx';
import { RuleEditor } from './RuleEditor.tsx';
import { RulesHeader } from './RulesHeader.tsx';
import { RuleTable } from './RuleTable.tsx';
import { useRulesPage } from './useRulesPage.ts';

export function RulesPage() {
  const page = useRulesPage();
  return (
    <Flex vertical gap={16}>
      <RulesHeader {...page} />
      <Muted>
        New bank transactions are checked against each rule from the top down. The first rule that matches and renames the payee renames it.
        Then, going by the new name, the first that matches and sets a memo sets it, and the first that matches and sets a category sets it.
        Rules beat the category you last used for a payee. They never change a category you chose, or a memo you typed, yourself.
      </Muted>
      {page.rules.error && <Alert type="error" title={page.rules.error.message} />}
      <RuleTable page={page} />
      <RuleEditor {...page} />
    </Flex>
  );
}
