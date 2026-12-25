import { currentMonth, INCOME_CATEGORY_ID, type Minor } from '@budget/core';
import { RightOutlined } from '@ant-design/icons';
import { Empty, Input, Typography } from 'antd';
import { useId, useMemo, useState } from 'react';
import { useBudget, useCategories } from '../queries.ts';
import { Amount, Muted } from '../ui.tsx';
import { FocusOnceOpen, SlideIn } from './SlideIn.tsx';

interface Choice {
  id: string;
  name: string;
  group: string;
  available: Minor | null;
}

export function useCategoryChoices(canPickIncome: boolean): Choice[] {
  const categories = useCategories();
  const budget = useBudget(currentMonth());
  return useMemo(() => {
    const left = new Map(budget.data?.groups.flatMap((group) => group.categories).map((line) => [line.id, line.available]));
    const groups = (categories.data?.groups ?? []).toSorted((first, second) => first.sortOrder - second.sortOrder);
    const all = categories.data?.categories ?? [];
    const choices: Choice[] = canPickIncome ? [{ id: INCOME_CATEGORY_ID, name: 'Ready to Assign', group: 'Income', available: null }] : [];
    for (const group of groups) {
      const inGroup = all
        .filter((category) => category.groupId === group.id)
        .toSorted((first, second) => first.sortOrder - second.sortOrder);
      choices.push(
        ...inGroup.map((category) => ({ id: category.id, name: category.name, group: group.name, available: left.get(category.id) ?? 0 })),
      );
    }
    return choices;
  }, [categories.data, budget.data, canPickIncome]);
}

export function CategoryPicker({
  label,
  value,
  onChange,
  income = false,
  error,
}: {
  label: string;
  value: string | null;
  onChange: (categoryId: string) => void;
  income?: boolean;
  error?: string | undefined;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const choices = useCategoryChoices(income);
  const chosen = choices.find((choice) => choice.id === value);
  const id = useId();
  const typed = search.trim().toLowerCase();
  const shown = choices.filter(
    (choice) => !typed || choice.name.toLowerCase().includes(typed) || choice.group.toLowerCase().includes(typed),
  );
  const pick = (choice: Choice) => {
    onChange(choice.id);
    setOpen(false);
    setSearch('');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <span id={id} style={{ fontWeight: 500, fontSize: 14 }}>
        {label}
      </span>
      <button
        type="button"
        className={`picker-button${error ? ' picker-button-error' : ''}`}
        aria-labelledby={id}
        aria-haspopup="dialog"
        onClick={() => {
          setOpen(true);
        }}
      >
        <span style={{ flex: 1, textAlign: 'left' }}>
          {chosen ? chosen.name : <Muted>Choose a category</Muted>}
          {chosen && chosen.available !== null && (
            <Muted small>
              {' '}
              · <Amount value={chosen.available} /> left
            </Muted>
          )}
        </span>
        <RightOutlined aria-hidden />
      </button>
      {error && (
        <Typography.Text type="danger" style={{ fontSize: 12 }}>
          {error}
        </Typography.Text>
      )}
      <SlideIn
        open={open}
        onClose={() => {
          setOpen(false);
        }}
        title={label}
        bodyStyle={{ padding: 0, display: 'flex', flexDirection: 'column' }}
      >
        <div style={{ padding: '12px 16px' }}>
          <FocusOnceOpen>
            <Input
              aria-label="Search categories"
              placeholder="Search categories"
              value={search}
              onChange={(event) => {
                setSearch(event.currentTarget.value);
              }}
              allowClear
            />
          </FocusOnceOpen>
        </div>
        <div role="listbox" aria-label="Categories" style={{ overflowY: 'auto', flex: 1, overscrollBehavior: 'contain' }}>
          {shown.length === 0 && <Empty description="No category matches" />}
          {shown.map((choice, index) => (
            <div key={choice.id}>
              {(index === 0 || shown[index - 1]?.group !== choice.group) && <div className="picker-group">{choice.group}</div>}
              <button
                type="button"
                role="option"
                aria-selected={choice.id === value}
                className="picker-option"
                onClick={() => {
                  pick(choice);
                }}
              >
                <span>{choice.name}</span>
                {choice.available !== null && <Amount value={choice.available} />}
              </button>
            </div>
          ))}
        </div>
      </SlideIn>
    </div>
  );
}
