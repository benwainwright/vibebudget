import { type Minor, type ScenarioOverlay, type Month, scenarioMonth, EMPTY_OVERLAY, formatMonth } from '@budget/core';
import { money, shortMonth } from '../../../lib/format.ts';
import type { Base } from '../scenario/scenario.ts';
import { useState, useMemo, Fragment } from 'react';
import { PlainButton } from '../../../components/PlainButton/PlainButton.tsx';
import { RightOutlined, DownOutlined } from '@ant-design/icons';
import { Amount } from '../../../components/Amount/Amount.tsx';

const brief = (amount: Minor) => money(amount).replace(/\.00$/, '');

interface CellInput {
  id: string | null;
  name: string;
  index: number;
  need: Minor;
  was: Minor;
  asked: boolean;
}

const inOrder = <T extends { sortOrder: number; name: string }>(items: readonly T[]) =>
  items.toSorted((first, second) => first.sortOrder - second.sortOrder || first.name.localeCompare(second.name));

export function ScenarioGrid({
  base,
  overlay,
  months,
  onOpen,
}: {
  base: Base;
  overlay: ScenarioOverlay;
  months: Month[];
  onOpen: (categoryId: string | null, month: Month) => void;
}) {
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const real = useMemo(
    () => months.map((month) => scenarioMonth({ base, overlay: EMPTY_OVERLAY, month, today: base.today })),
    [base, months],
  );
  const planned = useMemo(() => months.map((month) => scenarioMonth({ base, overlay, month, today: base.today })), [base, overlay, months]);
  const groups = inOrder(base.budget.groups)
    .map((group) => ({
      ...group,
      categories: inOrder(base.budget.categories.filter((category) => category.groupId === group.id)),
    }))
    .filter((group) => group.categories.length > 0);
  const toggle = (id: string) => {
    const next = new Set(closed);
    if (!next.delete(id)) next.add(id);
    setClosed(next);
  };

  const cell = ({ id, name, index, need, was, asked }: CellInput) => {
    const month = months.at(index) as Month;
    const isChanged = need !== was;
    return (
      <td key={month} className={isChanged ? 'num scenario-changed' : 'num'}>
        <PlainButton
          aria-label={`${name}, ${formatMonth(month)}: ${money(need)}${isChanged ? `, ${money(was)} in your budget` : ''}`}
          title={isChanged ? `${money(was)} in your budget` : undefined}
          onClick={() => {
            onOpen(id, month);
          }}
        >
          {need !== 0 || asked ? brief(need) : '–'}
        </PlainButton>
      </td>
    );
  };
  const total = (label: string, amounts: Minor[]) => (
    <tr>
      <th className="sticky-left">{label}</th>
      {amounts.map((amount, index) => (
        <td key={months.at(index)} className="num">
          {brief(amount)}
        </td>
      ))}
    </tr>
  );

  return (
    <div className="app-table-wrap scenario-grid">
      <table className="app-table" aria-label="What each category needs">
        <thead>
          <tr>
            <th className="sticky-left">Category</th>
            {months.map((month) => (
              <th key={month} className="num">
                {shortMonth(month)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {groups.map((group) => (
            <Fragment key={group.id}>
              <tr className="app-table-group">
                <td className="sticky-left">
                  <button
                    type="button"
                    className="group-toggle"
                    aria-expanded={!closed.has(group.id)}
                    onClick={() => {
                      toggle(group.id);
                    }}
                  >
                    {closed.has(group.id) ? <RightOutlined aria-hidden /> : <DownOutlined aria-hidden />}
                    <span className="scenario-name">{group.name}</span>
                  </button>
                </td>
                {planned.map(({ month, cells }) => (
                  <td key={month} className="num">
                    {brief(group.categories.reduce((sum, { id }) => sum + cells.get(id)!.need, 0))}
                  </td>
                ))}
              </tr>
              {!closed.has(group.id) &&
                group.categories.map(({ id, name }) => (
                  <tr key={id}>
                    <td className="sticky-left">
                      <span className="scenario-name">{name}</span>
                    </td>
                    {planned.map(({ cells }, index) => {
                      const { need, target } = cells.get(id)!;
                      return cell({ id, name, index, need, was: real.at(index)!.cells.get(id)!.need, asked: target !== null });
                    })}
                  </tr>
                ))}
            </Fragment>
          ))}
          <tr>
            <td className="sticky-left" title="Payments without a category">
              <span className="scenario-name">No category</span>
            </td>
            {planned.map(({ other }, index) =>
              cell({ id: null, name: 'No category', index, need: other, was: real.at(index)!.other, asked: false }),
            )}
          </tr>
        </tbody>
        <tfoot>
          {total(
            'Coming in',
            planned.map(({ income }) => income),
          )}
          {total(
            'Needed',
            planned.map(({ needed }) => needed),
          )}
          <tr>
            <th className="sticky-left">Left over</th>
            {planned.map(({ month, income, needed }) => (
              <td key={month} className="num">
                <Amount value={income - needed} strong />
              </td>
            ))}
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
