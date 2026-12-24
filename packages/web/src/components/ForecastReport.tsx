import { toIsoDate, type Forecast, type ForecastEvent, type Scenario } from '@budget/core';
import { Alert, Flex, Grid, Spin, Tag, Typography } from 'antd';
import { lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router';
import { dayMonth, days, formatDate, money, shortMonth } from '../format.ts';
import { FORECAST_PRESETS, forecastRange, lastForecastDay, type ForecastPreset } from '../forecastRange.ts';
import { useForecast } from '../queries.ts';
import type { ReportRange } from '../reportRange.ts';
import { Amount, Muted } from '../ui.tsx';
import { BudgetBalance } from './BudgetBalance.tsx';
import { ErrorBoundary, Failed } from './ErrorBoundary.tsx';
import { DatesFields } from './ReportRangePicker.tsx';

const ForecastCharts = lazy(() => import('./ForecastCharts.tsx'));

/** A day in the ledger, saying the year when it isn't the one it starts in: "2 Jan 27". */
const ledgerDay = (date: string, from: string) =>
  date.slice(0, 4) === from.slice(0, 4) ? dayMonth(date) : `${dayMonth(date)} ${date.slice(2, 4)}`;

/** The least there'd be on hand, as a warning when it isn't enough. */
function LowestPoint({ forecast }: { forecast: Forecast }) {
  const { lowest, firstShortDay, firstEmptyDay } = forecast;
  if (firstShortDay === null) {
    return (
      <Muted>
        At its lowest in the days shown, on {formatDate(lowest.date)}, you’d have {money(lowest.balance)} on hand
        {lowest.setAside > 0 ? `, and ${money(lowest.setAside)} more set aside for longer targets` : ''}.
      </Muted>
    );
  }
  const empty = firstEmptyDay !== null;
  // Once the accounts are empty, the payments that matter are the ones nothing is left for.
  const payments = forecast.shortPayments.filter((event) => !empty || event.balance + event.setAside < 0);
  return (
    <Alert
      type={empty ? 'error' : 'warning'}
      showIcon
      title={
        empty
          ? `Money runs out on ${formatDate(firstEmptyDay)}`
          : `You’d need money set aside for longer targets on ${formatDate(firstShortDay)}`
      }
      description={
        <Flex vertical gap={4}>
          <span>
            At its lowest, on {formatDate(lowest.date)}, you’d be {money(-lowest.balance)} short
            {lowest.setAside > 0 ? `, with ${money(lowest.setAside)} set aside` : ''}.
          </span>
          {empty && firstShortDay < firstEmptyDay && (
            <span>You’d be using money set aside for longer targets from {formatDate(firstShortDay)}.</span>
          )}
          {payments.length > 0 && (
            <span>
              {empty ? 'Payments that couldn’t be covered' : 'Payments that would use it'}:{' '}
              {payments.map((event) => `${event.name} on ${dayMonth(event.date)} (${money(-event.amount)})`).join(', ')}.
            </span>
          )}
        </Flex>
      }
    />
  );
}

/** What's set aside, under what's on hand where there's no room for a column. */
const SetAside = ({ amount }: { amount: number }) => (
  <div>
    <Muted small>{money(amount)} aside</Muted>
  </div>
);

/** Says when a target is short because of spending, and how much of what's missing that explains. */
function SpentReason({ event }: { event: ForecastEvent }) {
  if (!(event.alreadySpent > 0)) return null;
  const missing = -(event.target as number) - (event.funded as number);
  return (
    <div>
      <Typography.Text style={{ fontSize: 12 }}>
        {event.alreadySpent === missing
          ? `Short because of spending: ${money(missing)} of it is already spent`
          : `Partly short because of spending: ${money(event.alreadySpent)} of the ${money(missing)} missing is already spent`}
      </Typography.Text>
    </div>
  );
}

/** Money on hand from today if the schedules and the budget play out, as they are or in a scenario, and whether the bills are covered. */
export function ForecastReport({ scenario }: { scenario: Scenario | null }) {
  const [params, setParams] = useSearchParams();
  const range = forecastRange(params);
  const narrow = Grid.useBreakpoint().sm === false;
  const report = useForecast({
    ...(range.preset ? { months: range.preset } : { from: range.from, to: range.to }),
    ...(scenario ? { scenario: scenario.id } : {}),
  });
  const data = report.data;
  const show = (next: { preset: ForecastPreset } | ReportRange) => {
    const updated = new URLSearchParams(params);
    for (const key of ['months', 'start', 'end']) updated.delete(key);
    if ('preset' in next) updated.set('months', next.preset);
    else {
      updated.set('start', next.from);
      updated.set('end', next.to);
    }
    setParams(updated, { replace: true });
  };
  return (
    <Flex vertical gap={16}>
      <Flex justify="space-between" align="center" gap={12} wrap>
        <Muted>
          What you’d have on hand each day if every scheduled payment in and out happens on time, each income is shared out with auto budget
          when it comes in, and each target spends as much as it has by the day it’s due. Longer targets put away their share each month,
          which counts as spent, so the target itself falling due isn’t listed.
        </Muted>
        <Flex gap={8} align="center" wrap>
          <DatesFields range={range} presets={FORECAST_PRESETS} onChange={show} first={toIsoDate(new Date())} last={lastForecastDay()} />
        </Flex>
      </Flex>
      {report.error && <Alert type="error" title={report.error.message} />}
      {report.isPending && (
        <Flex justify="center">
          <Spin size="small" />
        </Flex>
      )}
      {data && (
        <>
          <BudgetBalance funding={data.funding} subject={scenario ? `“${scenario.name}”` : undefined} />
          <LowestPoint forecast={data} />
          <ErrorBoundary fallback={<Failed title="The graphs couldn’t be shown" />}>
            <Suspense
              fallback={
                <Flex justify="center">
                  <Spin size="small" />
                </Flex>
              }
            >
              <ForecastCharts forecast={data} />
            </Suspense>
          </ErrorBoundary>
          <div className="app-table-wrap">
            <table className="app-table" style={{ minWidth: 720 }} aria-label="Forecast by month">
              <thead>
                <tr>
                  <th className="sticky-left">Month</th>
                  <th className="num">Start</th>
                  <th className="num">Coming in</th>
                  <th className="num">Going out</th>
                  <th className="num">Not funded</th>
                  <th className="num">End</th>
                  <th className="num">Set aside</th>
                  <th className="num">Lowest</th>
                  <th className="num">Buffer built</th>
                </tr>
              </thead>
              <tbody>
                {data.months.map((month) => (
                  <tr key={month.month} data-testid={`month-${month.month}`}>
                    <td className="sticky-left">{shortMonth(month.month)}</td>
                    <td className="num">
                      <Amount value={month.opening} />
                    </td>
                    <td className="num">{money(month.income)}</td>
                    <td className="num">{money(-month.bills)}</td>
                    <td className="num">
                      {month.unfunded > 0 ? money(month.unfunded) : '–'}
                      {month.alreadySpent > 0 && (
                        <>
                          {' '}
                          <Muted small>{money(month.alreadySpent)} already spent</Muted>
                        </>
                      )}
                    </td>
                    <td className="num">
                      <Amount value={month.closing} strong />
                    </td>
                    <td className="num">{month.setAside > 0 ? money(month.setAside) : '–'}</td>
                    <td className="num">
                      <Amount value={month.lowest.balance} /> <Muted small>{dayMonth(month.lowest.date)}</Muted>
                    </td>
                    <td className="num">{month.growth === null ? '–' : <Amount value={month.growth} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data.events.length === 0 ? (
            <Muted>Nothing is expected in or out in this time. Add schedules or targets to see them here.</Muted>
          ) : (
            <div className="app-table-wrap">
              <table className="app-table ledger" aria-label="Ledger">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Payment</th>
                    <th className="num">Amount</th>
                    {!narrow && <th className="num">Age of money</th>}
                    <th className="num">On hand</th>
                    {!narrow && <th className="num">Set aside</th>}
                  </tr>
                </thead>
                <tbody>
                  <tr data-testid="ledger-opening">
                    <td style={{ whiteSpace: 'nowrap' }}>{dayMonth(data.from)}</td>
                    <td>In your accounts</td>
                    <td className="num" />
                    {!narrow && <td />}
                    <td className="num">
                      <Amount value={data.opening} />
                    </td>
                    {!narrow && <td className="num">–</td>}
                  </tr>
                  {data.setAside > 0 && (
                    <tr data-testid="ledger-set-aside">
                      <td style={{ whiteSpace: 'nowrap' }}>{dayMonth(data.from)}</td>
                      <td>Already set aside for longer targets</td>
                      <td className="num">
                        <Amount value={-data.setAside} />
                      </td>
                      {!narrow && <td />}
                      <td className="num">
                        <Amount value={data.opening - data.setAside} />
                        {narrow && <SetAside amount={data.setAside} />}
                      </td>
                      {!narrow && <td className="num">{money(data.setAside)}</td>}
                    </tr>
                  )}
                  {data.events.map((event, index) => (
                    <tr
                      key={index}
                      data-testid={`event-${event.name}-${event.date}`}
                      style={
                        data.shortPayments.some((short) => short.date === event.date && short.name === event.name)
                          ? { background: '#fff1f0' }
                          : undefined
                      }
                    >
                      <td style={{ whiteSpace: 'nowrap' }}>{ledgerDay(event.date, data.from)}</td>
                      <td>
                        {event.name} {event.late && <Tag color="orange">Late</Tag>}
                        {event.kind === 'target' && <Tag>Target</Tag>}
                        {event.kind === 'saving' && <Tag color="blue">{event.amount > 0 ? 'Taken back from saving' : 'Saving'}</Tag>}
                        {event.fromSetAside > 0 && <Tag color="blue">{money(event.fromSetAside)} more from set aside</Tag>}
                        {event.target !== null && (event.funded as number) < -event.target && (
                          <Tag color="orange">
                            {money(event.funded as number)} of {money(-event.target)} funded
                          </Tag>
                        )}
                        {event.kind === 'scheduled' && event.short > 0 && <Tag color="orange">{money(event.short)} not funded</Tag>}
                        <SpentReason event={event} />
                        {narrow && event.age !== null && (
                          <div>
                            <Muted small>{days(event.age)} old</Muted>
                          </div>
                        )}
                      </td>
                      <td className="num">
                        <Amount value={event.amount} />
                      </td>
                      {!narrow && <td className="num">{event.age !== null && <Muted>{days(event.age)}</Muted>}</td>}
                      <td className="num">
                        <Amount value={event.balance} />
                        {narrow && event.setAside > 0 && <SetAside amount={event.setAside} />}
                      </td>
                      {!narrow && <td className="num">{event.setAside > 0 ? money(event.setAside) : '–'}</td>}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Muted small>
            The budget balances when every target and payment in the next 12 months is funded by the day it’s due, and the trend in the
            lowest on hand each month over those 12 months is flat or rising, to the nearest pound a month. That’s whichever dates are shown
            here. The trend and its graph start next month, as part of this one has gone, and the trend leaves out a last month that’s only
            partly shown. A longer target’s share still counts if it’s made up later the same month, and so does what a target has already
            spent. Starts from the balances of your accounts on the budget, less what’s already set aside for longer targets: those that
            come round less than monthly, or only once. Their share for each month goes on the day of the month they’re due. Once put away
            it’s never on hand again, so a payment made with it is listed only for what it doesn’t cover. What’s set aside drops when a
            longer target falls due, as that money is then spent. Scheduled payments that are overdue are expected today. A category with
            schedules spends only those, so its target isn’t counted twice. Ready to Assign is shared out today, as auto budget would. A
            target is short because of spending when its category has already spent money meant for that date. Money’s age counts from the
            day it was budgeted, or put away for longer targets. For money budgeted before those days were recorded, it counts from the 1st
            of the month it was for.
          </Muted>
        </>
      )}
    </Flex>
  );
}
