import type { Properties } from './types.ts';
import { useState } from 'react';
import { type TargetRule, isShortTarget, formatMonth } from '@budget/core';
import { PlainButton } from '../PlainButton/PlainButton.tsx';
import { Typography, Flex, Button } from 'antd';
import { describeTarget } from '../../lib/describe-target.ts';
import { money } from '../../lib/format.ts';
import { SlideIn } from '../SlideIn/SlideIn.tsx';
import { Snooze } from './Snooze/Snooze.tsx';
import { Muted } from '../Muted/Muted.tsx';
import { TargetForm } from './TargetForm/TargetForm.tsx';

export function TargetEditor({
  name,
  month,
  rule,
  need,
  funded,
  setHere,
  before,
  snoozed,
  disabled,
  onSave,
  onReset,
  onSnooze,
}: Properties) {
  const toGo = need === null || snoozed ? 0 : Math.max(need - funded, 0);
  const [opened, setOpened] = useState(false);
  const [shown, setShown] = useState(false);

  const save = (next: TargetRule | null) => {
    setOpened(false);
    onSave(next);
  };

  return (
    <>
      <PlainButton
        aria-label={`Target for ${name}`}
        disabled={disabled}
        onClick={() => {
          setShown(true);
          setOpened(true);
        }}
      >
        <Typography.Text
          type={rule && toGo === 0 && !snoozed ? 'success' : 'secondary'}
          style={{ fontSize: 12, textDecoration: rule === null ? undefined : 'underline dotted' }}
        >
          {rule === null
            ? 'Set target'
            : snoozed
              ? `Target ${describeTarget(rule)} · snoozed this month`
              : toGo === 0
                ? `Target ${describeTarget(rule)}`
                : `Target ${describeTarget(rule)} · ${money(toGo)} ${isShortTarget(rule) ? 'to go' : 'to add this month'}`}
        </Typography.Text>
      </PlainButton>
      {shown && (
        <SlideIn
          open={opened}
          title={`Target for ${name}`}
          onClose={() => {
            setOpened(false);
          }}
          onClosed={() => {
            setShown(false);
          }}
        >
          {rule && (
            <Snooze
              month={month}
              rule={rule}
              snoozed={snoozed}
              onChange={(next) => {
                setOpened(false);
                onSnooze(next);
              }}
            />
          )}
          {before && (
            <Flex vertical gap={8} align="flex-start" className="target-action">
              <Button
                onClick={() => {
                  setOpened(false);
                  onReset(before);
                }}
              >
                Reset to earlier target
              </Button>
              <Muted small>
                Goes back to {describeTarget(before)}, as it was before you changed it in {formatMonth(month)}.
              </Muted>
            </Flex>
          )}
          <TargetForm
            month={month}
            rule={rule}
            setHere={setHere}
            onCancel={() => {
              setOpened(false);
            }}
            onDelete={
              rule
                ? () => {
                    save(null);
                  }
                : undefined
            }
            onSave={save}
          />
        </SlideIn>
      )}
    </>
  );
}
