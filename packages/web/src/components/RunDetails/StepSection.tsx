import type { Section } from '#src/auto-budget/sections.ts';
import { Typography } from 'antd';
import { Muted } from '#src/components/Muted.tsx';
import { StepTable } from './StepTable.tsx';

interface StepSectionProperties {
  readonly section: Section;
}

export function StepSection({ section }: StepSectionProperties) {
  return (
    <section aria-label={section.title}>
      <Typography.Title level={4} style={{ fontSize: 15, marginBottom: 4 }}>
        {section.title}
      </Typography.Title>
      <Muted small>{section.why}</Muted>
      <StepTable section={section} />
    </section>
  );
}
