import { INCOME_CATEGORY_ID, TRANSFER_CATEGORY_ID, type Account, type Category, type CategoryGroup } from '@budget/core';
import { Select } from 'antd';
import { useId, useState } from 'react';
import { categoryName } from '../labels.ts';

interface Props {
  label: string;
  value: string | null;
  groups: CategoryGroup[];
  categories: Category[];
  onChange: (categoryId: string | null) => void;
  hideLabel?: boolean;
  /**
   * Accounts a transfer can go to or come from. Given these, the picker
   * offers "Transfer: <account>" choices, whose values `fromChoice` reads.
   * Without them it offers no transfer, which would have nowhere to go.
   */
  transferAccounts?: Account[];
}

const TRANSFER_PREFIX = `${TRANSFER_CATEGORY_ID}:`;

/**
 * The picker's value for a category, or for a transfer to or from an account.
 * Money spent by going into a pot has both, and shows its category.
 */
export function toChoice(categoryId: string | null, transferAccountId: string | null): string | null {
  return transferAccountId && categoryId === TRANSFER_CATEGORY_ID ? `${TRANSFER_PREFIX}${transferAccountId}` : categoryId;
}

/** What a picker's value means: a category, or a transfer and its other account. */
export function fromChoice(choice: string | null): { categoryId: string | null; transferAccountId: string | null } {
  return choice?.startsWith(TRANSFER_PREFIX)
    ? { categoryId: TRANSFER_CATEGORY_ID, transferAccountId: choice.slice(TRANSFER_PREFIX.length) }
    : { categoryId: choice, transferAccountId: null };
}

export function categoryOptions(groups: CategoryGroup[], categories: Category[], transferAccounts: Account[] = []) {
  return [
    { label: 'Income', title: 'Income', options: [{ value: INCOME_CATEGORY_ID, label: 'Ready to Assign' }] },
    ...(transferAccounts.length > 0
      ? [
          {
            label: 'Transfer to or from',
            title: 'Transfer to or from',
            options: transferAccounts.map((account) => ({ value: `${TRANSFER_PREFIX}${account.id}`, label: `Transfer: ${account.name}` })),
          },
        ]
      : []),
    ...groups
      .map((group) => ({
        label: group.name,
        title: group.name,
        options: categories
          .filter((category) => category.groupId === group.id)
          .map((category) => ({ value: category.id, label: category.name })),
      }))
      .filter((group) => group.options.length > 0),
  ];
}

const SPLIT_OPTION = '__split__';
const NONE_OPTION = '__none__';

export function CategorySelect({
  label,
  value,
  groups,
  categories,
  onChange,
  hideLabel = true,
  opened,
  onClose,
  onSplit,
  transferAccounts,
  offerNone,
}: Props & { opened?: boolean; onClose?: () => void; onSplit?: () => void; offerNone?: boolean }) {
  const options = [
    // A way back to no category, as the clear button only shows while pointing at the field.
    ...(offerNone && value !== null ? [{ label: 'None', title: 'None', options: [{ value: NONE_OPTION, label: 'Uncategorised' }] }] : []),
    ...categoryOptions(groups, categories, transferAccounts),
  ];
  const id = useId();
  const select = (
    <Select
      id={id}
      defaultOpen={opened}
      autoFocus={opened}
      onOpenChange={(open) => !open && onClose?.()}
      aria-label={hideLabel ? label : undefined}
      placeholder="Uncategorised"
      options={
        onSplit
          ? [...options, { label: 'More', title: 'More', options: [{ value: SPLIT_OPTION, label: 'Split across categories…' }] }]
          : options
      }
      value={value ?? undefined}
      onChange={(next: string | undefined) => {
        next === SPLIT_OPTION ? onSplit?.() : onChange(next === undefined || next === NONE_OPTION ? null : next);
      }}
      showSearch={{ optionFilterProp: 'label' }}
      allowClear
      size={hideLabel ? 'small' : 'middle'}
      status={hideLabel && value === null ? 'error' : undefined}
      style={{ width: '100%', minWidth: 160 }}
      popupMatchSelectWidth={false}
    />
  );
  if (hideLabel) return select;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      <label htmlFor={id} style={{ fontWeight: 500, fontSize: 14 }}>
        {label}
      </label>
      {select}
    </div>
  );
}

/**
 * Looks like a category picker but is a plain field until you use it. A list
 * of transactions has one per row, and full pickers for hundreds of rows
 * make the page slow to draw.
 */
export function LazyCategorySelect({
  accounts,
  ...props
}: Props & {
  /** Every account, to name a transfer's other one by, closed or not. */
  accounts: Account[] | undefined;
  onSplit?: () => void;
}) {
  const [active, setActive] = useState(false);
  if (active) {
    return (
      <CategorySelect
        {...props}
        onSplit={
          props.onSplit &&
          (() => {
            setActive(false);
            props.onSplit?.();
          })
        }
        opened
        offerNone
        onClose={() => {
          setActive(false);
        }}
        onChange={(categoryId) => {
          setActive(false);
          props.onChange(categoryId);
        }}
      />
    );
  }
  const name = props.value === null ? '' : categoryName(props.value, props.categories, accounts);
  // A plain input, as an Ant Design one costs too much to draw a hundred times.
  return (
    <input
      aria-label={props.label}
      placeholder="Uncategorised"
      value={name}
      readOnly
      className={props.value === null ? 'cell-field cell-field-error' : 'cell-field'}
      onFocus={() => {
        setActive(true);
      }}
    />
  );
}
