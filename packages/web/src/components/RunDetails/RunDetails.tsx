import type { AutoBudgetRunRecord } from '../../auto-budget/useAutoBudgetRuns.ts';
import { Muted } from '../Muted/Muted.tsx';
import { Alert, Flex, Typography } from 'antd';
import { summary, periodsText } from '../../auto-budget/run-text.ts';
import { sections } from '../../auto-budget/sections.ts';
import { Amount } from '../Amount/Amount.tsx';
import { money } from '../../lib/format.ts';

const COLUMN = { overfunded: 'Why', overspend: 'Why', payment: 'Payment', target: 'Target' } as const;

export function RunDetails({ run }: { run: AutoBudgetRunRecord }) {
  const { outcome } = run;
  if (run.status === 'running') return <Muted>It’s sharing out your money now. This will fill in when it’s done.</Muted>;
  if (!outcome) return <Alert type="warning" title={`It stopped part of the way through: ${String(run.error)}`} />;
  return (
    <Flex vertical gap={16}>
      <Typography.Text>{summary(outcome)}</Typography.Text>
      {outcome.periods.length > 0 && (
        <Muted small>
          It planned one pay period at a time: {periodsText(outcome.periods)}. Each period’s scheduled payments come before its month’s
          targets, then any weekly or monthly ones due early the next month, before the next pay day.
        </Muted>
      )}
      {sections(outcome.steps).map((section) => (
        <section key={section.key} aria-label={section.title}>
          <Typography.Title level={4} style={{ fontSize: 15, marginBottom: 4 }}>
            {section.title}
          </Typography.Title>
          <Muted small>{section.why}</Muted>
          <div className="app-table-wrap" style={{ marginTop: 8 }}>
            <table className="app-table" aria-label={section.title}>
              <thead>
                <tr>
                  <th>Category</th>
                  <th>{COLUMN[section.kind]}</th>
                  <th className="num">{section.kind === 'overfunded' ? 'Taken back' : 'Assigned'}</th>
                </tr>
              </thead>
              <tbody>
                {section.rows.map(({ step, short, detail }, index) => (
                  <tr key={index}>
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
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
      {outcome.pots && (
        <section aria-label="Pots">
          <Typography.Title level={4} style={{ fontSize: 15 }}>
            Then it moved money between pots
          </Typography.Title>
          {outcome.pots.error && <Alert type="warning" title={`Couldn’t move money between pots: ${outcome.pots.error}`} />}
          {!outcome.pots.error && outcome.pots.moves.length === 0 && <Muted small>The pots already held the right amounts.</Muted>}
          {outcome.pots.moves.map((move, index) => {
            const what = `${money(Math.abs(move.amount))} ${move.amount > 0 ? 'into' : 'out of'} ${move.name}`;
            return <div key={index}>{move.error ? `Couldn’t move ${what}: ${move.error}` : what}</div>;
          })}
        </section>
      )}
    </Flex>
  );
}
