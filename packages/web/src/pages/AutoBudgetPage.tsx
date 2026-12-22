import { Alert, Card, Collapse, Flex, Spin, Tag, Typography } from 'antd';
import { useEffect } from 'react';
import { useSearchParams } from 'react-router';
import { formatRunTime, headline, periodsText, sections, summary, triggerText } from '../autoBudgetText.ts';
import { money } from '../format.ts';
import { useAutoBudgetRuns, useMarkAutoBudgetSeen, type AutoBudgetRunRecord } from '../queries.ts';
import { Amount, Muted, PageHeader } from '../ui.tsx';

/** What the middle column says each category got money for. */
const COLUMN = { overfunded: 'Why', overspend: 'Why', payment: 'Payment', target: 'Target' } as const;

const STATUS = {
  running: <Tag color="processing">Running</Tag>,
  failed: <Tag color="warning">Didn’t finish</Tag>,
};

/** What one run did: overall, each amount it took back or gave and why, then the pots it moved money between. */
function RunDetails({ run }: { run: AutoBudgetRunRecord }) {
  const { outcome } = run;
  if (run.status === 'running') return <Muted>It’s sharing out your money now. This will fill in when it’s done.</Muted>;
  if (!outcome) return <Alert type="warning" title={`It stopped part of the way through: ${run.error}`} />;
  return (
    <Flex vertical gap={16}>
      <Typography.Text>{summary(outcome)}</Typography.Text>
      {outcome.periods.length > 0 && (
        <Muted small>
          It planned one pay period at a time: {periodsText(outcome.periods)}. Each period’s scheduled payments come before its month’s
          targets.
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

/**
 * Every recent run of auto budget, newest first: what set it off, and each
 * amount it gave a category or took back, and why. Opening it notes you've seen them.
 */
export function AutoBudgetPage() {
  const runs = useAutoBudgetRuns();
  const { mutate: markSeen } = useMarkAutoBudgetSeen();
  const [params] = useSearchParams();
  const latest = runs.data?.runs.find((run) => run.status !== 'running')?.startedAt;
  const unseen = runs.data?.unseen ?? 0;

  useEffect(() => {
    if (latest && unseen > 0) markSeen(latest);
  }, [latest, unseen, markSeen]);

  return (
    <Flex vertical gap={16}>
      <PageHeader title="What auto budget did" />
      <Typography.Paragraph style={{ margin: 0 }}>
        Auto budget runs when you press it on the budget, and, if that’s switched on in the pot settings, when income comes in or a synced
        transaction leaves a category overfunded. It first takes back what overfunded categories can spare, then covers overspending. Then,
        one pay period at a time, it funds each scheduled payment before it’s due, and then that month’s targets, until the money runs out.
      </Typography.Paragraph>
      {runs.isPending && <Spin />}
      {runs.error && <Alert type="error" title={runs.error.message} />}
      {runs.data?.runs.length === 0 && <Muted>Auto budget hasn’t run yet.</Muted>}
      {runs.data && runs.data.runs.length > 0 && (
        <Card styles={{ body: { padding: 0 } }}>
          <Collapse
            bordered={false}
            defaultActiveKey={[params.get('run') ?? (runs.data.runs[0] as AutoBudgetRunRecord).id]}
            items={runs.data.runs.map((run) => ({
              key: run.id,
              label: (
                <Flex vertical>
                  <Typography.Text strong>{headline(run)}</Typography.Text>
                  <Muted small>
                    {formatRunTime(run.startedAt)}. {triggerText(run.trigger)}.
                  </Muted>
                </Flex>
              ),
              extra: run.status === 'done' ? null : STATUS[run.status],
              children: <RunDetails run={run} />,
            }))}
          />
        </Card>
      )}
    </Flex>
  );
}
