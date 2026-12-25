import type { EditorProperties } from './types.ts';
import type { Base } from '../../scenario/scenario.ts';
import { Grid, Flex, Button } from 'antd';
import { useQueryClient, useMutation } from '@tanstack/react-query';
import {
  monthOf,
  type ScenarioOverlay,
  EMPTY_OVERLAY,
  type Month,
  monthRange,
  addMonths,
  applyScenario,
  type ScenarioInput,
  MAX_FORECAST_MONTHS,
  formatMonth,
} from '@budget/core';
import { useState, useMemo } from 'react';
import { DEFAULT_MONTHS } from '../ScenarioPanel.tsx';
import { unwrap } from '../../../../api/unwrap.ts';
import { client } from '../../../../api/client.ts';
import { queries } from '../../../../queries/queries.ts';
import { notifySuccess, notifyError } from '../../../../notify/notify.ts';
import { TextField } from '../../../../components/TextField/TextField.tsx';
import { NumberField } from '../../../../components/NumberField/NumberField.tsx';
import { ScenarioIncome } from '../../ScenarioIncome/ScenarioIncome.tsx';
import { MonthPicker } from '../MonthPicker/MonthPicker.tsx';
import { Muted } from '../../../../components/Muted/Muted.tsx';
import { ScenarioGrid } from '../../ScenarioGrid/ScenarioGrid.tsx';
import { SlideIn } from '../../../../components/SlideIn/SlideIn.tsx';
import { ScenarioCell } from '../../ScenarioCell/ScenarioCell.tsx';
import { ConfirmPanel } from '../../../../components/ConfirmPanel/ConfirmPanel.tsx';

export function ScenarioEditor({ scenario, base, onChanged, onClose, onSaved, onDeleted }: EditorProperties & { base: Base }) {
  const isNarrow = Grid.useBreakpoint().md === false;
  const queryClient = useQueryClient();
  const thisMonth = monthOf(base.today);
  const [name, setName] = useState(scenario?.name ?? '');
  const [overlay, setOverlay] = useState<ScenarioOverlay>(scenario?.overlay ?? EMPTY_OVERLAY);
  const [count, setCount] = useState(DEFAULT_MONTHS);
  const [shown, setShown] = useState(thisMonth);
  const [cell, setCell] = useState<{ categoryId: string | null; month: Month } | null>(null);
  const [tried, setTried] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const change = (next: ScenarioOverlay) => {
    setOverlay(next);
    onChanged();
  };

  const months = useMemo(
    () => (isNarrow ? [shown] : monthRange(thisMonth, addMonths(thisMonth, count - 1))),
    [isNarrow, shown, thisMonth, count],
  );
  const { recurring: applied } = useMemo(
    () => applyScenario({ input: { ...base, matches: [] }, overlay, today: base.today }),
    [base, overlay],
  );
  const categoryName = (id: string | null) => base.budget.categories.find((category) => category.id === id)?.name ?? 'No category';

  const save = useMutation({
    mutationFn: (json: ScenarioInput) =>
      scenario ? unwrap(client.scenarios[':id'].$put({ param: { id: scenario.id }, json })) : unwrap(client.scenarios.$post({ json })),
    onSuccess: (saved) => {
      queryClient.setQueryData(queries.scenarios().queryKey, (list) => [...(list ?? []).filter((each) => each.id !== saved.id), saved]);
      void queryClient.invalidateQueries({ queryKey: ['scenarios'] });
      void queryClient.invalidateQueries({ queryKey: ['reports', 'forecast'] });
      notifySuccess(`Saved “${saved.name}”`);
      onSaved(saved.id);
    },
    onError: notifyError,
  });
  const remove = useMutation({
    mutationFn: (id: string) => unwrap(client.scenarios[':id'].$delete({ param: { id } })),
    onSuccess: (_item, id) => {
      queryClient.setQueryData(queries.scenarios().queryKey, (list) => list?.filter((each) => each.id !== id));
      onDeleted();
    },
    onError: notifyError,
  });
  const submit = () => {
    setTried(true);
    if (name.trim() !== '') save.mutate({ name: name.trim(), overlay });
  };

  return (
    <div className="scenario-editor">
      <div className="scenario-body">
        <Flex gap={16} align="flex-start" wrap>
          <TextField
            label="Name"
            placeholder="e.g. New job"
            maxLength={100}
            value={name}
            onChange={(next) => {
              setName(next);
              onChanged();
            }}
            error={tried && name.trim() === '' ? 'Give the scenario a name' : undefined}
            style={{ flex: '1 1 240px', maxWidth: isNarrow ? undefined : 360 }}
          />
          {!isNarrow && (
            <NumberField label="Months" value={count} onChange={setCount} min={1} max={MAX_FORECAST_MONTHS + 1} precision={0} width={90} />
          )}
        </Flex>
        <ScenarioIncome base={base} overlay={overlay} applied={applied} onChange={change} />
        {isNarrow && <MonthPicker first={thisMonth} value={shown} onChange={setShown} />}
        <Muted small>
          What each category needs from each month. {isNarrow ? 'Tap' : 'Press'} an amount to change its target or payments. Anything that
          differs from your real budget is highlighted, and nothing here changes it.
        </Muted>
        <ScenarioGrid
          base={base}
          overlay={overlay}
          months={months}
          onOpen={(categoryId, month) => {
            setCell({ categoryId, month });
          }}
        />
      </div>
      <Flex gap={8} justify="end" className="scenario-actions">
        {scenario && (
          <Button
            danger
            onClick={() => {
              setDeleting(true);
            }}
            style={{ marginRight: 'auto' }}
          >
            Delete
          </Button>
        )}
        <Button onClick={onClose}>Cancel</Button>
        <Button type="primary" loading={save.isPending} onClick={submit}>
          Save scenario
        </Button>
      </Flex>
      <SlideIn
        open={cell !== null}
        title={cell && `${categoryName(cell.categoryId)}, ${formatMonth(cell.month)}`}
        width={460}
        onClose={() => {
          setCell(null);
        }}
      >
        {cell && <ScenarioCell base={base} overlay={overlay} applied={applied} onChange={change} {...cell} />}
      </SlideIn>
      {scenario && (
        <ConfirmPanel
          open={deleting}
          title={`Delete “${scenario.name}”?`}
          confirmText="Delete"
          cancelText="Keep"
          danger
          onConfirm={() => {
            remove.mutate(scenario.id);
          }}
          onClose={() => {
            setDeleting(false);
          }}
        >
          Your real budget stays as it is.
        </ConfirmPanel>
      )}
    </div>
  );
}
