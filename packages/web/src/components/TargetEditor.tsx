import { formatMonth, toDecimalString, type Minor, type Month } from '@budget/core';
import { Button, Group, Popover, Stack, Text, TextInput, UnstyledButton } from '@mantine/core';
import { useState, type FormEvent } from 'react';
import { money, parseMoneyInput } from '../format.ts';

interface Props {
  name: string;
  month: Month;
  target: Minor | null;
  /** Whether this month sets the target, rather than carrying on an earlier month's. */
  setHere: boolean;
  /**
   * What the category has been given for the month: last month's leftover
   * plus what's assigned. Spending doesn't count against it, so a target
   * stays met once its bill has gone out.
   */
  funded: Minor;
  disabled?: boolean;
  onSave: (target: Minor | null) => void;
}

/**
 * A category's target for a month, under its name on the budget. A target
 * carries on into later months until a later month sets another, so saving
 * one here changes this month and those after it.
 */
export function TargetEditor({ name, month, target, setHere, funded, disabled, onSave }: Props) {
  const toGo = target === null ? 0 : Math.max(target - funded, 0);
  const met = target !== null && toGo === 0;
  const [opened, setOpened] = useState(false);
  const [text, setText] = useState('');
  const [invalid, setInvalid] = useState(false);

  const open = () => {
    setText(target === null ? '' : toDecimalString(target));
    setInvalid(false);
    setOpened(true);
  };
  const save = (value: Minor | null) => {
    setOpened(false);
    if (value !== target) onSave(value);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (text.trim() === '') return save(null);
    const parsed = parseMoneyInput(text);
    if (parsed === null) return setInvalid(true);
    save(Math.abs(parsed));
  };

  return (
    <Popover opened={opened} onChange={setOpened} position="bottom-start" withArrow trapFocus>
      <Popover.Target>
        <UnstyledButton aria-label={`Target for ${name}`} disabled={disabled} onClick={open}>
          <Text size="xs" c={target === null ? 'dimmed' : met ? 'teal' : 'dimmed'} td={target === null ? undefined : 'underline dotted'}>
            {target === null ? 'Set target' : met ? `Target ${money(target)}` : `Target ${money(target)} · ${money(toGo)} to go`}
          </Text>
        </UnstyledButton>
      </Popover.Target>
      <Popover.Dropdown>
        <form onSubmit={submit}>
          <Stack gap="xs" maw={260}>
            <Text size="sm" fw={500}>
              Target for {name}
            </Text>
            <Text size="xs" c="dimmed">
              {target !== null && !setHere
                ? `Carried on from an earlier month. A new amount applies from ${formatMonth(month)} on.`
                : `Applies from ${formatMonth(month)} until a later month sets another.`}
            </Text>
            <TextInput
              aria-label={`Target amount for ${name}`}
              placeholder="No target"
              size="xs"
              inputMode="decimal"
              value={text}
              error={invalid ? 'Enter an amount, such as 300 or 12.50' : undefined}
              onChange={(event) => {
                setText(event.currentTarget.value);
                setInvalid(false);
              }}
            />
            <Group gap="xs" justify="end">
              {target !== null && (
                <Button size="xs" variant="default" onClick={() => save(null)}>
                  No target from here
                </Button>
              )}
              <Button size="xs" type="submit">
                Save
              </Button>
            </Group>
          </Stack>
        </form>
      </Popover.Dropdown>
    </Popover>
  );
}
