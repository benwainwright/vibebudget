import { Button } from 'antd';
import { EmptyPage } from '#src/components/core/EmptyPage.tsx';
import { GuideLink } from '#src/components/domain/help/GuideLink.tsx';

interface NoGroupsProperties {
  readonly isReady: boolean;
  readonly onAdd: () => void;
}

export function NoGroups({ isReady, onAdd }: NoGroupsProperties) {
  return (
    <EmptyPage
      action={
        <Button disabled={!isReady} onClick={onAdd}>
          Add your first group
        </Button>
      }
    >
      Start by adding a category group, such as “Bills” or “Everyday spending”. <GuideLink />
    </EmptyPage>
  );
}
