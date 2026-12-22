import { FORECAST_TARGETS, type Forecast, type ForecastDay, type ForecastEvent, type ForecastTargets } from '@budget/core';
import { Alert, Flex, Grid, Segmented, Spin, Tag, Typography } from 'antd';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { formatDate, money, shortMonth } from '../format.ts';
import { useForecast } from '../queries.ts';
import { Amount, Muted } from '../ui.tsx';

const TARGETS_KEY = 'forecast-targets';

/** How the forecast spends targets, as last chosen on this device, so the home page agrees with the report. */
export function useForecastTargets(): [ForecastTargets, (targets: ForecastTargets) => void] {
  const [targets, setTargets] = useState<ForecastTargets>(() => {
    const saved = localStorage.getItem(TARGETS_KEY);
    return FORECAST_TARGETS.find((value) => value === saved) ?? 'funded';
  });
  return [
    targets,
    (value) => {
      localStorage.setItem(TARGETS_KEY, value);
      setTargets(value);
    },
  ];
}

const RANGES = ['1', '3', '6', '12'] as const;
/** The chart is drawn this wide, so its text stays readable when it's scaled to a phone. */
const WIDE = 800;
const NARROW = 400;
const HEIGHT = 240;
const PAD = { left: 72, right: 8, top: 10, bottom: 24 };

/** A day as "17 Dec". */
const dayMonth = (date: string) =>
  new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));

/** A month on the chart: "Feb", with the year on January ("Jan 2027"). */
const monthLabel = (date: string) =>
  new Intl.DateTimeFormat('en-GB', { month: 'short', ...(date.slice(5, 7) === '01' ? { year: 'numeric' } : {}), timeZone: 'UTC' }).format(
    new Date(`${date}T00:00:00Z`),
  );

/** Where each day's balance would sit on the chart. */
export function chartScale(days: readonly ForecastDay[], WIDTH = WIDE) {
  const balances = days.map((day) => day.balance);
  const top = Math.max(0, ...balances);
  const bottom = Math.min(0, ...balances);
  const span = top - bottom || 1;
  const high = top + span * 0.05;
  const low = bottom - (bottom < 0 ? span * 0.05 : 0);
  const x = (index: number) => PAD.left + ((WIDTH - PAD.left - PAD.right) * index) / Math.max(1, days.length - 1);
  const y = (balance: number) => PAD.top + ((HEIGHT - PAD.top - PAD.bottom) * (high - balance)) / (high - low);
  return { x, y, top, bottom };
}

/** Money on hand each day, less what's set aside for longer targets, as a line, red where it's below zero. */
function BalanceChart({ days }: { days: ForecastDay[] }) {
  const WIDTH = Grid.useBreakpoint().sm === false ? NARROW : WIDE;
  const { x, y, top, bottom } = chartScale(days, WIDTH);
  const zero = y(0);
  const line = days.map((day, index) => `${index === 0 ? 'M' : 'L'}${x(index).toFixed(1)},${y(day.balance).toFixed(1)}`).join(' ');
  const width = x(1) - x(0);
  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} width="100%" role="img" aria-label="Money on hand each day" style={{ display: 'block' }}>
      <defs>
        <linearGradient id="forecast-line" gradientUnits="userSpaceOnUse" x1="0" y1={PAD.top} x2="0" y2={HEIGHT - PAD.bottom}>
          <stop offset={(zero - PAD.top) / (HEIGHT - PAD.top - PAD.bottom)} stopColor="#1677ff" />
          <stop offset={(zero - PAD.top) / (HEIGHT - PAD.top - PAD.bottom)} stopColor="#ff4d4f" />
        </linearGradient>
      </defs>
      {[top, 0, bottom]
        .filter((value, index, all) => all.indexOf(value) === index)
        .map((value) => (
          <g key={value}>
            <line
              x1={PAD.left}
              x2={WIDTH - PAD.right}
              y1={y(value)}
              y2={y(value)}
              stroke="rgba(0,0,0,0.15)"
              strokeDasharray={value === 0 ? undefined : '4 4'}
            />
            <text x={PAD.left - 6} y={y(value) + 4} textAnchor="end" fontSize="11" fill="rgba(0,0,0,0.55)">
              {money(value)}
            </text>
          </g>
        ))}
      {days.map((day, index) =>
        day.date.endsWith('-01') || index === 0 ? (
          <text key={day.date} x={x(index)} y={HEIGHT - 6} fontSize="11" fill="rgba(0,0,0,0.55)">
            {index === 0 ? 'Today' : monthLabel(day.date)}
          </text>
        ) : null,
      )}
      <path d={line} fill="none" stroke="url(#forecast-line)" strokeWidth="2" />
      {days.map((day, index) => (
        <rect key={day.date} x={x(index) - width / 2} y={PAD.top} width={width} height={HEIGHT - PAD.top - PAD.bottom} fill="transparent">
          <title>{`${dayMonth(day.date)}: ${money(day.balance)}${day.setAside > 0 ? `, and ${money(day.setAside)} set aside` : ''}`}</title>
        </rect>
      ))}
    </svg>
  );
}

/**
 * A bar a month for how far its lowest point is above the month before's:
 * how much buffer it builds, green, or loses, red.
 */
function BufferChart({ forecast }: { forecast: Forecast }) {
  const narrow = Grid.useBreakpoint().sm === false;
  const WIDTH = narrow ? NARROW : WIDE;
  // Whole pounds on a phone, so the amounts over narrow bars don't run together.
  const label = (value: number) => (narrow ? money(value).replace(/\.\d\d$/, '') : money(value));
  const months = forecast.months.filter((month) => month.growth !== null);
  if (months.length === 0) return null;
  const values = months.map((month) => month.growth as number);
  const top = Math.max(0, ...values);
  const bottom = Math.min(0, ...values);
  const span = top - bottom || 1;
  const inner = HEIGHT - PAD.top - PAD.bottom;
  // Room above and below for each bar's amount.
  const y = (value: number) => PAD.top + 14 + ((inner - 28) * (top - value)) / span;
  const slot = (WIDTH - PAD.left - PAD.right) / months.length;
  const bar = Math.min(48, slot * 0.6);
  return (
    <Flex vertical gap={4}>
      <Typography.Text strong>Buffer built each month</Typography.Text>
      <Muted small>
        How much higher each month’s lowest point is than the month before’s
        {forecast.lastMonthLowest
          ? `. Last month’s was ${money(forecast.lastMonthLowest.balance)}, on ${dayMonth(forecast.lastMonthLowest.date)}`
          : ''}
        . Money set aside for longer targets isn’t counted.
      </Muted>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} width="100%" role="img" aria-label="Buffer built each month" style={{ display: 'block' }}>
        <line x1={PAD.left} x2={WIDTH - PAD.right} y1={y(0)} y2={y(0)} stroke="rgba(0,0,0,0.25)" />
        <text x={PAD.left - 6} y={y(0) + 4} textAnchor="end" fontSize="11" fill="rgba(0,0,0,0.55)">
          {money(0)}
        </text>
        {months.map((month, index) => {
          const growth = month.growth as number;
          const centre = PAD.left + slot * index + slot / 2;
          const from = y(Math.max(growth, 0));
          const height = Math.abs(y(growth) - y(0));
          return (
            <g key={month.month} data-testid={`buffer-${month.month}`}>
              <rect x={centre - bar / 2} y={from} width={bar} height={Math.max(height, 1)} fill={growth < 0 ? '#ff4d4f' : '#52c41a'} rx={2}>
                <title>{`${shortMonth(month.month)}: buffer ${growth < 0 ? 'down' : 'up'} ${money(Math.abs(growth))}`}</title>
              </rect>
              <text x={centre} y={growth < 0 ? y(growth) + 12 : y(growth) - 4} textAnchor="middle" fontSize="11" fill="rgba(0,0,0,0.75)">
                {label(growth)}
              </text>
              <text x={centre} y={HEIGHT - 6} textAnchor="middle" fontSize="11" fill="rgba(0,0,0,0.55)">
                {monthLabel(`${month.month}-01`)}
              </text>
            </g>
          );
        })}
      </svg>
    </Flex>
  );
}

function Verdict({ forecast }: { forecast: Forecast }) {
  const { lowest, firstShortDay, firstEmptyDay } = forecast;
  if (firstShortDay === null) {
    return (
      <Alert
        type="success"
        showIcon
        title="There’s enough to pay every bill"
        description={`At its lowest, on ${formatDate(lowest.date)}, you’d have ${money(lowest.balance)}${
          lowest.setAside > 0 ? `, and ${money(lowest.setAside)} more set aside for longer targets` : ''
        }.`}
      />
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

/** Money on hand from today if the schedules (and, if chosen, the budget) play out, and whether the bills are covered. */
export function ForecastReport() {
  const [params, setParams] = useSearchParams();
  const range = RANGES.find((value) => value === params.get('months')) ?? '3';
  const [targets, setTargets] = useForecastTargets();
  const report = useForecast(Number(range), targets);
  const data = report.data;
  return (
    <Flex vertical gap={16}>
      <Flex justify="space-between" align="center" gap={12} wrap>
        <Muted>
          What you’d have on hand each day if every scheduled payment in and out happens on time, each income is shared out with auto budget
          when it comes in, and each target is spent when it’s due: {targets === 'funded' ? 'as much as it has by then' : 'all of it'}.
          Money set aside for longer targets is left out, as it isn’t there for your bills.
        </Muted>
        <Segmented
          aria-label="How far ahead"
          value={range}
          onChange={(value) =>
            setParams((current) => {
              current.set('months', value);
              return current;
            })
          }
          options={RANGES.map((value) => ({ value, label: value === '1' ? 'Next month' : `${value} months` }))}
        />
      </Flex>
      <Flex gap={12} align="center" wrap>
        <Typography.Text strong>Targets spend</Typography.Text>
        <Segmented<ForecastTargets>
          aria-label="Targets spend"
          value={targets}
          onChange={setTargets}
          options={[
            { value: 'funded', label: 'What’s funded' },
            { value: 'full', label: 'In full' },
          ]}
        />
        <Muted small>{targets === 'funded' ? 'Only what auto budget has given them by then' : 'All they ask for, funded or not'}</Muted>
      </Flex>
      {report.error && <Alert type="error" title={report.error.message} />}
      {report.isPending && (
        <Flex justify="center">
          <Spin size="small" />
        </Flex>
      )}
      {data && (
        <>
          <Verdict forecast={data} />
          <BalanceChart days={data.days} />
          <BufferChart forecast={data} />
          <div className="app-table-wrap">
            <table className="app-table" style={{ minWidth: 720 }} aria-label="Forecast by month">
              <thead>
                <tr>
                  <th className="sticky-left">Month</th>
                  <th className="num">Start</th>
                  <th className="num">Coming in</th>
                  <th className="num">Bills</th>
                  <th className="num">Targets not funded</th>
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
            <Muted>No scheduled payments in this time. Add schedules to see your bills here.</Muted>
          ) : (
            <div className="app-table-wrap">
              <table className="app-table" aria-label="Payments to come">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Payment</th>
                    <th className="num">Amount</th>
                    <th className="num">On hand after</th>
                  </tr>
                </thead>
                <tbody>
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
                      <td style={{ whiteSpace: 'nowrap' }}>{dayMonth(event.date)}</td>
                      <td>
                        {event.name} {event.late && <Tag color="orange">Late</Tag>}
                        {event.kind === 'target' && <Tag>Target</Tag>}
                        {event.fromSetAside > 0 && <Tag color="blue">{money(event.fromSetAside)} from set aside</Tag>}
                        {event.target !== null && (event.funded as number) < -event.target && (
                          <Tag color="orange">
                            {money(event.funded as number)} of {money(-event.target)} funded
                          </Tag>
                        )}
                        <SpentReason event={event} />
                      </td>
                      <td className="num">
                        <Amount value={event.amount} />
                      </td>
                      <td className="num">
                        <Amount value={event.balance} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Muted small>
            Starts from the balances of your accounts on the budget, less what’s set aside for longer targets: those that come round less
            than monthly, or only once. Each month’s end and what’s set aside then add up to everything in those accounts. Scheduled
            payments that are overdue are expected today. A category with schedules spends only those, so its target isn’t counted twice.
            Ready to Assign is shared out today, as auto budget would. A target is short because of spending when its category has already
            spent money meant for that date.
          </Muted>
        </>
      )}
    </Flex>
  );
}
