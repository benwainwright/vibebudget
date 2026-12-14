import {
  CONDITION_TYPES,
  DIRECTIONS,
  TEXT_FIELDS,
  TEXT_OPERATORS,
  toDecimalString,
  type Account,
  type Condition,
  type Minor,
} from '@budget/core';
import { ActionIcon, Button, Group, NumberInput, Select, Stack, Text, TextInput } from '@mantine/core';
import { IconPlus, IconX } from '@tabler/icons-react';
import { useState } from 'react';
import { blankCondition, CONDITION_LABELS, DIRECTION_LABELS, FIELD_LABELS, OPERATOR_LABELS } from '../conditions.ts';
import { parseMoneyInput } from '../format.ts';

const options = <T extends string>(values: readonly T[], labels: Record<T, string>) =>
  values.map((value) => ({ value, label: labels[value] }));

/** A money field for a bound that may be left empty. Keeps what you type until it parses. */
function BoundInput({ label, value, onChange }: { label: string; value: Minor | null; onChange: (value: Minor | null) => void }) {
  const [text, setText] = useState(value === null ? '' : toDecimalString(value));
  return (
    <TextInput
      label={label}
      placeholder="Any"
      value={text}
      inputMode="decimal"
      w={110}
      error={text.trim() !== '' && parseMoneyInput(text) === null ? 'Not a number' : undefined}
      onChange={(event) => {
        const typed = event.currentTarget.value;
        setText(typed);
        const parsed = typed.trim() === '' ? null : parseMoneyInput(typed);
        if (typed.trim() === '' || parsed !== null) onChange(parsed === null ? null : Math.abs(parsed));
      }}
    />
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
          <Select
            label="Field"
            data={options(TEXT_FIELDS, FIELD_LABELS)}
            value={condition.field}
            onChange={(field) => onChange({ ...condition, field: field as typeof condition.field })}
            allowDeselect={false}
            w={150}
          />
          <Select
            label="Match"
            data={options(TEXT_OPERATORS, OPERATOR_LABELS)}
            value={condition.operator}
            onChange={(operator) => onChange({ ...condition, operator: operator as typeof condition.operator })}
            allowDeselect={false}
            w={160}
          />
          <TextInput
            label="Text"
            value={condition.value}
            onChange={(event) => onChange({ ...condition, value: event.currentTarget.value })}
            w={180}
          />
        </>
      );
    case 'amount':
      return (
        <>
          <Select
            label="Direction"
            data={options(DIRECTIONS, DIRECTION_LABELS)}
            value={condition.direction}
            onChange={(direction) => onChange({ ...condition, direction: direction as typeof condition.direction })}
            allowDeselect={false}
            w={140}
          />
          <BoundInput label="From £" value={condition.min} onChange={(min) => onChange({ ...condition, min })} />
          <BoundInput label="To £" value={condition.max} onChange={(max) => onChange({ ...condition, max })} />
        </>
      );
    case 'date':
      return (
        <>
          <TextInput
            label="From"
            type="date"
            value={condition.from ?? ''}
            onChange={(event) => onChange({ ...condition, from: event.currentTarget.value || null })}
          />
          <TextInput
            label="To"
            type="date"
            value={condition.to ?? ''}
            onChange={(event) => onChange({ ...condition, to: event.currentTarget.value || null })}
          />
        </>
      );
    case 'day_of_month':
      return (
        <>
          <NumberInput
            label="From day"
            min={1}
            max={31}
            defaultValue={condition.from}
            onChange={(from) => typeof from === 'number' && onChange({ ...condition, from })}
            w={100}
          />
          <NumberInput
            label="To day"
            min={1}
            max={31}
            defaultValue={condition.to}
            onChange={(to) => typeof to === 'number' && onChange({ ...condition, to })}
            w={100}
          />
        </>
      );
    case 'account':
      return (
        <Select
          label="Account"
          data={accounts.map((account) => ({ value: account.id, label: account.name }))}
          value={condition.accountId || null}
          onChange={(accountId) => onChange({ ...condition, accountId: accountId as string })}
          allowDeselect={false}
          w={220}
        />
      );
  }
}

interface Props {
  value: Condition[];
  accounts: Account[];
  onChange: (conditions: Condition[]) => void;
}

/** Edits a list of conditions. A transaction must meet all of them to match. */
export function ConditionsEditor({ value, accounts, onChange }: Props) {
  const replace = (index: number, condition: Condition) =>
    onChange(value.map((existing, position) => (position === index ? condition : existing)));

  return (
    <Stack gap="xs">
      <Text size="sm" fw={500}>
        Conditions
      </Text>
      <Text size="xs" c="dimmed">
        A transaction must meet every condition. “Roughly matches” ignores case, spaces and punctuation and allows a typo or two.
      </Text>
      {value.map((condition, index) => (
        <Group key={index} align="end" gap="xs" data-testid={`condition-${index}`}>
          <Select
            label="Type"
            data={options(CONDITION_TYPES, CONDITION_LABELS)}
            value={condition.type}
            onChange={(type) => replace(index, blankCondition(type as Condition['type'], accounts))}
            allowDeselect={false}
            w={140}
          />
          {/* Remount when the type changes so local field state starts afresh. */}
          <ConditionFields key={condition.type} condition={condition} accounts={accounts} onChange={(next) => replace(index, next)} />
          <ActionIcon
            variant="subtle"
            color="gray"
            mb={4}
            aria-label={`Remove condition ${index + 1}`}
            onClick={() => onChange(value.filter((_, position) => position !== index))}
          >
            <IconX size={16} />
          </ActionIcon>
        </Group>
      ))}
      <Group>
        <Button
          variant="default"
          size="xs"
          leftSection={<IconPlus size={14} />}
          onClick={() => onChange([...value, blankCondition('text', accounts)])}
        >
          Add condition
        </Button>
      </Group>
    </Stack>
  );
}
