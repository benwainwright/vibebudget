import type { Step } from '#src/auto-budget/types.ts';
import { Amount } from '#src/components/domain/money/Amount.tsx';
import { Typography } from 'antd';
import { money } from '#src/lib/format.ts';

interface StepRowProperties {
  readonly step: Step;
  readonly detail: string;
  readonly short: number;
}

export function StepRow({ step, detail, short }: StepRowProperties) {
  return (
    <tr>
      <th scope="row">{step.categoryName}</th>
      <td>{detail}</td>
      <td className="num">
        <Amount value={Math.abs(step.amount)} />
        {step.amount < short && (
          <div>
            <Typography.Text type="warning" style={{ fontSize: '0.75rem' }}>
              {money(short - step.amount)} still short
            </Typography.Text>
          </div>
        )}
      </td>
    </tr>
  );
}
