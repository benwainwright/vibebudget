import { FormPage } from '#src/components/core/FormPage.tsx';
import { Card } from 'antd';
import { CardTitle } from '#src/components/core/CardTitle.tsx';
import { PageHeader } from '#src/components/core/PageHeader/PageHeader.tsx';
import { useSettingsGroups } from '#src/pages/settings/useSettingsGroups.ts';
import { GuideRow } from './GuideRow.tsx';
import { SettingsRow } from './SettingsRow.tsx';

export function SettingsPage() {
  const groups = useSettingsGroups();
  return (
    <FormPage>
      <PageHeader title="Settings" />
      <nav aria-label="Settings" style={{ display: 'contents' }}>
        {groups.map(({ name, sections }) => (
          <Card key={name} title={<CardTitle>{name}</CardTitle>} styles={{ body: { padding: 0 } }}>
            {sections.map((section) => (
              <SettingsRow key={section.to} section={section} />
            ))}
          </Card>
        ))}
        <Card title={<CardTitle>Help</CardTitle>} styles={{ body: { padding: 0 } }}>
          <GuideRow />
        </Card>
      </nav>
    </FormPage>
  );
}
