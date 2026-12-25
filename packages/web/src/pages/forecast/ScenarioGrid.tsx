import { EMPTY_OVERLAY, formatMonth, scenarioMonth, type Minor, type Month, type ScenarioOverlay } from '@budget/core';
import { DownOutlined, RightOutlined } from '@ant-design/icons';
import { Fragment, useMemo, useState } from 'react';
import { money, shortMonth } from '../../format.ts';
import { Amount, PlainButton } from '../../ui.tsx';
import type { Base } from './scenario.ts';

/** An amount in as little room as it can: whole pounds without the pence. */
const brief = (amount: Minor) => money(amount).replace(/\.00$/, '');

/**
 * What every category needs each month in the scenario, a column a month. Press an amount to change what it's
 * made of. The ones that differ from the budget stand out. Hidden categories are here too, as they're funded like any other.
 */
export function ScenarioGrid({
  base,
  overlay,
  months,
  onOpen,
}: {
  base: Base;
  overlay: ScenarioOverlay;
  months: Month[];
  /** A null category is the payments that aren't in one. */
  onOpen: (categoryId: string | null, month: Month) => void;
}) {
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const real = useMemo(() => months.map((month) => scenarioMonth(base, EMPTY_OVERLAY, month, base.today)), [base, months]);
  const planned = useMemo(() => months.map((month) => scenarioMonth(base, overlay, month, base.today)), [base, overlay, months]);
  const inOrder = <T extends { sortOrder: number; name: string }>(items: readonly T[]) =>
    [...items].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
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

  /** A month's amount to press. Nothing asked for is a dash. */
  const cell = (id: string | null, name: string, index: number, need: Minor, was: Minor, asked: boolean) => {
    const month = months[index] as Month;
    const changed = need !== was;
    return (
      <td key={month} className={changed ? 'num scenario-changed' : 'num'}>
        <PlainButton
          aria-label={`${name}, ${formatMonth(month)}: ${money(need)}${changed ? `, ${money(was)} in your budget` : ''}`}
          title={changed ? `${money(was)} in your budget` : undefined}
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
        <td key={months[index]} className="num">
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
                      return cell(id, name, index, need, real[index]!.cells.get(id)!.need, target !== null);
                    })}
                  </tr>
                ))}
            </Fragment>
          ))}
          <tr>
            <td className="sticky-left" title="Payments without a category">
              <span className="scenario-name">No category</span>
            </td>
            {planned.map(({ other }, index) => cell(null, 'No category', index, other, real[index]!.other, false))}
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
