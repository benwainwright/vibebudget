import type { Step } from '../../../auto-budget/types.ts';
import { Amount } from '../../Amount/Amount.tsx';
import { Typography } from 'antd';
import { money } from '../../../lib/format.ts';

interface StepRowProperties {
  readonly step: Step;
  readonly detail: string;
  readonly short: number;
}

export function StepRow({ step, detail, short }: StepRowProperties) {
  return (
    <tr>
      <td>{step.categoryName}</td>
      <td>{detail}</td>
      <td className="num">
        <Amount value={Math.abs(step.amount)} />
        {step.amount < short && (
          <div>
            <Typography.Text type="warning" style={{ fontSize: 12 }}>
              {money(short - step.amount)} still short
            </Typography.Text>
          </div>
        )}
      </td>
    </tr>
  );
}
