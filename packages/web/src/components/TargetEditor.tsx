import { formatMonth, toDecimalString, type Minor, type Month } from '@budget/core';
import { Button, Flex, Input, Popover, Typography } from 'antd';
import { useState, type FormEvent } from 'react';
import { money, parseMoneyInput } from '../format.ts';
import { Muted, PlainButton } from '../ui.tsx';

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
    <Popover
      open={opened}
      onOpenChange={setOpened}
      trigger="click"
      placement="bottomLeft"
      content={
        <form onSubmit={submit}>
          <Flex vertical gap={8} style={{ maxWidth: 260 }}>
            <Typography.Text strong>Target for {name}</Typography.Text>
            <Muted small>
              {target !== null && !setHere
                ? `Carried on from an earlier month. A new amount applies from ${formatMonth(month)} on.`
                : `Applies from ${formatMonth(month)} until a later month sets another.`}
            </Muted>
            <Input
              aria-label={`Target amount for ${name}`}
              placeholder="No target"
              size="small"
              inputMode="decimal"
              value={text}
              status={invalid ? 'error' : undefined}
              onChange={(event) => {
                setText(event.currentTarget.value);
                setInvalid(false);
              }}
            />
            {invalid && (
              <Typography.Text type="danger" style={{ fontSize: 12 }}>
                Enter an amount, such as 300 or 12.50
              </Typography.Text>
            )}
            <Flex gap={8} justify="end">
              {target !== null && (
                <Button size="small" onClick={() => save(null)}>
                  No target from here
                </Button>
              )}
              <Button size="small" type="primary" htmlType="submit">
                Save
              </Button>
            </Flex>
          </Flex>
        </form>
      }
    >
      <PlainButton aria-label={`Target for ${name}`} disabled={disabled} onClick={open}>
        <Typography.Text
          type={met ? 'success' : 'secondary'}
          style={{ fontSize: 12, textDecoration: target === null ? undefined : 'underline dotted' }}
        >
          {target === null ? 'Set target' : met ? `Target ${money(target)}` : `Target ${money(target)} · ${money(toGo)} to go`}
        </Typography.Text>
      </PlainButton>
    </Popover>
  );
}
