import {
  CONDITION_TYPES,
  DIRECTIONS,
  JOINS,
  TEXT_FIELDS,
  TEXT_OPERATORS,
  toDecimalString,
  type Account,
  type Condition,
  type Join,
  type Minor,
} from '@budget/core';
import { CloseOutlined, PlusOutlined } from '@ant-design/icons';
import { Button, Checkbox, Flex, InputNumber, Typography } from 'antd';
import { useState } from 'react';
import { Field, Muted, SelectField, TextField } from '../ui.tsx';
import { blankCondition, CONDITION_LABELS, DIRECTION_LABELS, FIELD_LABELS, OPERATOR_LABELS } from '../conditions.ts';
import { parseMoneyInput } from '../format.ts';

const options = <T extends string>(values: readonly T[], labels: Record<T, string>) =>
  values.map((value) => ({ value, label: labels[value] }));

/** A money field for a bound that may be left empty. Keeps what you type until it parses. */
function BoundInput({ label, value, onChange }: { label: string; value: Minor | null; onChange: (value: Minor | null) => void }) {
  const [text, setText] = useState(value === null ? '' : toDecimalString(value));
  return (
    <TextField
      label={label}
      placeholder="Any"
      value={text}
      inputMode="decimal"
      width={110}
      error={text.trim() !== '' && parseMoneyInput(text) === null ? 'Not a number' : undefined}
      onChange={(typed) => {
        setText(typed);
        const parsed = typed.trim() === '' ? null : parseMoneyInput(typed);
        if (typed.trim() === '' || parsed !== null) onChange(parsed === null ? null : Math.abs(parsed));
      }}
    />
  );
}

type AmountCondition = Extract<Condition, { type: 'amount' }>;

/** An amount of exactly so much, or anywhere in a range. Exactly is a range from and to the same amount. */
function AmountFields({ condition, onChange }: { condition: AmountCondition; onChange: (condition: Condition) => void }) {
  const [exact, setExact] = useState(condition.min !== null && condition.min === condition.max);
  return (
    <>
      <SelectField
        label="Direction"
        options={options(DIRECTIONS, DIRECTION_LABELS)}
        value={condition.direction}
        onChange={(direction) => onChange({ ...condition, direction: direction as typeof condition.direction })}
        width={140}
      />
      <SelectField
        label="Amount is"
        options={[
          { value: 'exact', label: 'Exactly' },
          { value: 'range', label: 'Between' },
        ]}
        value={exact ? 'exact' : 'range'}
        onChange={(mode) => {
          setExact(mode === 'exact');
          if (mode === 'exact') onChange({ ...condition, max: condition.min });
        }}
        width={120}
      />
      {exact ? (
        <BoundInput label="£" value={condition.min} onChange={(amount) => onChange({ ...condition, min: amount, max: amount })} />
      ) : (
        <>
          <BoundInput label="From £" value={condition.min} onChange={(min) => onChange({ ...condition, min })} />
          <BoundInput label="To £" value={condition.max} onChange={(max) => onChange({ ...condition, max })} />
        </>
      )}
    </>
  );
}

function ConditionFields({
  condition,
  accounts,
  onChange,
}: {
  condition: Condition;
  accounts: Account[];
  onChange: (condition: Condition) => void;
}) {
  switch (condition.type) {
    case 'text':
      return (
        <>
          <SelectField
            label="Field"
            options={options(TEXT_FIELDS, FIELD_LABELS)}
            value={condition.field}
            onChange={(field) => onChange({ ...condition, field: field as typeof condition.field })}
            width={150}
          />
          <SelectField
            label="Match"
            options={options(TEXT_OPERATORS, OPERATOR_LABELS)}
            value={condition.operator}
            onChange={(operator) => onChange({ ...condition, operator: operator as typeof condition.operator })}
            width={160}
          />
          <TextField label="Text" value={condition.value} onChange={(value) => onChange({ ...condition, value })} width={180} />
        </>
      );
    case 'amount':
      return <AmountFields condition={condition} onChange={onChange} />;
    case 'date':
      return (
        <>
          <TextField
            label="From"
            type="date"
            value={condition.from ?? ''}
            onChange={(from) => onChange({ ...condition, from: from || null })}
          />
          <TextField label="To" type="date" value={condition.to ?? ''} onChange={(to) => onChange({ ...condition, to: to || null })} />
        </>
      );
    case 'day_of_month':
      return (
        <>
          <Field label="From day" width={100}>
            {(id) => (
              <InputNumber
                id={id}
                min={1}
                max={31}
                defaultValue={condition.from}
                onChange={(from) => typeof from === 'number' && onChange({ ...condition, from })}
              />
            )}
          </Field>
          <Field label="To day" width={100}>
            {(id) => (
              <InputNumber
                id={id}
                min={1}
                max={31}
                defaultValue={condition.to}
                onChange={(to) => typeof to === 'number' && onChange({ ...condition, to })}
              />
            )}
          </Field>
        </>
      );
    case 'account':
      return (
        <SelectField
          label="Account"
          options={accounts.map((account) => ({ value: account.id, label: account.name }))}
          value={condition.accountId || null}
          onChange={(accountId) => onChange({ ...condition, accountId: accountId as string })}
          width={220}
        />
      );
  }
}

interface Props {
  value: Condition[];
  accounts: Account[];
  onChange: (conditions: Condition[]) => void;
}

const JOIN_LABELS = { and: 'And', or: 'Or' } as const;

/** Edits a list of conditions, each joined to the one before with AND or OR, and any of them turned around with NOT. */
export function ConditionsEditor({ value, accounts, onChange }: Props) {
  const replace = (index: number, condition: Condition) =>
    onChange(value.map((existing, position) => (position === index ? condition : existing)));

  return (
    <Flex vertical gap={8}>
      <Typography.Text strong>Conditions</Typography.Text>
      <Muted small>
        A transaction must meet every condition joined by “And”. “Or” starts another set of conditions it could meet instead. “Not” matches
        when a condition doesn’t. “Roughly matches” ignores case, spaces and punctuation and allows a typo or two.
      </Muted>
      {value.map((condition, index) => (
        <Flex key={index} align="flex-end" gap={8} wrap data-testid={`condition-${index}`}>
          {index > 0 && (
            <SelectField
              label="Join"
              options={options(JOINS, JOIN_LABELS)}
              value={condition.join ?? 'and'}
              onChange={(join) => replace(index, { ...condition, join: join as Join })}
              width={80}
            />
          )}
          <Checkbox
            checked={condition.not === true}
            onChange={(event) => replace(index, { ...condition, not: event.target.checked })}
            style={{ paddingBottom: 6 }}
          >
            Not
          </Checkbox>
          <SelectField
            label="Type"
            options={options(CONDITION_TYPES, CONDITION_LABELS)}
            value={condition.type}
            onChange={(type) =>
              replace(index, { ...blankCondition(type as Condition['type'], accounts), not: condition.not, join: condition.join })
            }
            width={140}
          />
          {/* Remount when the type changes so local field state starts afresh. */}
          <ConditionFields key={condition.type} condition={condition} accounts={accounts} onChange={(next) => replace(index, next)} />
          <Button
            type="text"
            icon={<CloseOutlined aria-hidden />}
            aria-label={`Remove condition ${index + 1}`}
            onClick={() => onChange(value.filter((_, position) => position !== index))}
          />
        </Flex>
      ))}
      <div>
        <Button size="small" icon={<PlusOutlined aria-hidden />} onClick={() => onChange([...value, blankCondition('text', accounts)])}>
          Add condition
        </Button>
      </div>
    </Flex>
  );
}
