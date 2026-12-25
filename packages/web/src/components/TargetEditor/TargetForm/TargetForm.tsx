import { TargetButtons } from './TargetButtons/TargetButtons.tsx';
import { CustomDates } from './CustomDates/CustomDates.tsx';

import { MonthDayField } from './MonthDayField/MonthDayField.tsx';
import { WeekdayField } from './WeekdayField/WeekdayField.tsx';
import { TargetAmount } from './TargetAmount/TargetAmount.tsx';
import { KindChoice } from './KindChoice/KindChoice.tsx';
import { type Month, type TargetRule, formatMonth, isShortTarget } from '@budget/core';
import { type ReactNode } from 'react';

import { Flex, Typography } from 'antd';
import { Muted } from '../../Muted/Muted.tsx';

import { TextField } from '../../TextField/TextField.tsx';

import { ModeField } from '../ModeField/ModeField.tsx';

import { useTargetForm } from './useTargetForm.ts';

export interface TargetFormProperties {
  readonly month: Month;
  readonly rule: TargetRule | null;
  readonly setHere: boolean;
  readonly extra?: (isShort: boolean) => ReactNode;
  readonly onCancel: () => void;
  readonly onDelete?: (() => void) | undefined;
  readonly onSave: (rule: TargetRule) => void;
}

export function TargetForm({ month, rule, setHere, extra, onCancel, onDelete, onSave }: TargetFormProperties) {
  const {
    kind,
    setKind,
    mode,
    setMode,
    text,
    setText,
    day,
    setDay,
    dayOfMonth,
    setDayOfMonth,
    date,
    setDate,
    repeat,
    setRepeat,
    every,
    setEvery,
    unit,
    setUnit,
    problem,
    setProblem,
    modes,
    submit,
  } = useTargetForm({ month, rule, onSave });

  return (
    <form onSubmit={submit}>
      <Flex vertical gap={16}>
        <Muted small>
          {rule === null || setHere
            ? `Applies from ${formatMonth(month)} until a later month sets another.`
            : `Carried on from an earlier month. Saving applies from ${formatMonth(month)} on.`}
        </Muted>
        <KindChoice kind={kind} setKind={setKind} />
        <TargetAmount kind={kind} text={text} setText={setText} setProblem={setProblem} />
        <WeekdayField kind={kind} day={day} setDay={setDay} />
        <MonthDayField kind={kind} dayOfMonth={dayOfMonth} setDayOfMonth={setDayOfMonth} />
        {kind === 'yearly' && <TextField label="By" type="date" value={date} onChange={setDate} />}
        <ModeField
          label={kind === 'custom' ? 'I want to' : kind === 'yearly' ? 'Next year I want to' : 'Next month I want to'}
          value={mode}
          onChange={setMode}
          options={modes}
        />
        <CustomDates
          kind={kind}
          date={date}
          setDate={setDate}
          repeat={repeat}
          setRepeat={setRepeat}
          every={every}
          setEvery={setEvery}
          unit={unit}
          setUnit={setUnit}
        />
        {extra?.(kind === 'weekly' || kind === 'monthly' || (kind === 'custom' && isShortTarget({ repeat, every, unit })))}
        {problem && (
          <Typography.Text type="danger" style={{ fontSize: 12 }}>
            {problem}
          </Typography.Text>
        )}
        <TargetButtons onDelete={onDelete} onCancel={onCancel} />
      </Flex>
    </form>
  );
}
