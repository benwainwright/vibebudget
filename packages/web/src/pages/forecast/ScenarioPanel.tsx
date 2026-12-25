import {
  addMonths,
  applyScenario,
  EMPTY_OVERLAY,
  formatMonth,
  MAX_FORECAST_MONTHS,
  monthOf,
  monthRange,
  type Month,
  type Scenario,
  type ScenarioInput,
  type ScenarioOverlay,
} from '@budget/core';
import { LeftOutlined, RightOutlined } from '@ant-design/icons';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Button, Flex, Grid, Spin } from 'antd';
import { useMemo, useState } from 'react';
import { client, unwrap } from '../../api.ts';
import { Failed } from '../../components/ErrorBoundary.tsx';
import { ConfirmPanel, SlideIn } from '../../components/SlideIn.tsx';
import { notifyError, notifySuccess } from '../../notify.ts';
import { queries, useScenarioBase } from '../../queries.ts';
import { Muted, NumberField, SelectField, TextField } from '../../ui.tsx';
import type { Base } from './scenario.ts';
import { ScenarioCell } from './ScenarioCell.tsx';
import { ScenarioGrid } from './ScenarioGrid.tsx';
import { ScenarioIncome } from './ScenarioIncome.tsx';

const DEFAULT_MONTHS = 12;

/** Slides in to make a scenario or change one. Nothing in it is kept until it's saved. */
export function ScenarioPanel({
  editing,
  onClose,
  onSaved,
  onDeleted,
}: {
  /** The scenario to change, or null for a new one. Closed when there's nothing here. */
  editing: { scenario: Scenario | null } | null;
  onClose: () => void;
  onSaved: (id: string) => void;
  onDeleted: () => void;
}) {
  const [changed, setChanged] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const close = () => {
    setChanged(false);
    onClose();
  };
  return (
    <>
      <SlideIn
        open={editing !== null}
        title={editing?.scenario ? 'Edit scenario' : 'Create scenario'}
        width="92%"
        bodyStyle={{ padding: 0 }}
        onClose={() => {
          changed ? setLeaving(true) : close();
        }}
      >
        <Loaded
          scenario={editing?.scenario ?? null}
          onChanged={() => {
            setChanged(true);
          }}
          onClose={() => {
            changed ? setLeaving(true) : close();
          }}
          onSaved={(id) => {
            close();
            onSaved(id);
          }}
          onDeleted={() => {
            close();
            onDeleted();
          }}
        />
      </SlideIn>
      <ConfirmPanel
        open={leaving}
        title="Leave without saving?"
        confirmText="Leave"
        cancelText="Keep editing"
        danger
        onConfirm={close}
        onClose={() => {
          setLeaving(false);
        }}
      >
        The changes you’ve made to this scenario will be lost.
      </ConfirmPanel>
    </>
  );
}

interface EditorProps {
  scenario: Scenario | null;
  onChanged: () => void;
  onClose: () => void;
  onSaved: (id: string) => void;
  onDeleted: () => void;
}

/** Waits for the budget the scenario is laid over. */
function Loaded(props: EditorProps) {
  const base = useScenarioBase();
  if (base.error) return <Failed title={`The budget couldn’t be read: ${base.error.message}`} />;
  // One read before isn't shown first: the scenario would then be drawn over a budget that has moved on.
  if (!base.data) {
    return (
      <Flex justify="center" style={{ padding: 24 }}>
        <Spin />
      </Flex>
    );
  }
  return <ScenarioEditor {...props} base={base.data} />;
}

function ScenarioEditor({ scenario, base, onChanged, onClose, onSaved, onDeleted }: EditorProps & { base: Base }) {
  const narrow = Grid.useBreakpoint().md === false;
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

  // On a phone there's room for a month at a time.
  const months = useMemo(
    () => (narrow ? [shown] : monthRange(thisMonth, addMonths(thisMonth, count - 1))),
    [narrow, shown, thisMonth, count],
  );
  const { recurring: applied } = useMemo(() => applyScenario({ ...base, matches: [] }, overlay, base.today), [base, overlay]);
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
    onSuccess: (_, id) => {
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
            style={{ flex: '1 1 240px', maxWidth: narrow ? undefined : 360 }}
          />
          {!narrow && (
            <NumberField label="Months" value={count} onChange={setCount} min={1} max={MAX_FORECAST_MONTHS + 1} precision={0} width={90} />
          )}
        </Flex>
        <ScenarioIncome base={base} overlay={overlay} applied={applied} onChange={change} />
        {narrow && <MonthPicker first={thisMonth} value={shown} onChange={setShown} />}
        <Muted small>
          What each category needs from each month. {narrow ? 'Tap' : 'Press'} an amount to change its target or payments. Anything that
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

/** Which month the grid shows on a phone. */
function MonthPicker({ first, value, onChange }: { first: Month; value: Month; onChange: (month: Month) => void }) {
  const last = addMonths(first, MAX_FORECAST_MONTHS);
  return (
    <Flex gap={8} align="flex-end">
      <Button
        icon={<LeftOutlined aria-hidden />}
        aria-label="Month before"
        disabled={value === first}
        onClick={() => {
          onChange(addMonths(value, -1));
        }}
      />
      <SelectField
        label="Month"
        value={value}
        onChange={(next) => {
          onChange(next as Month);
        }}
        options={monthRange(first, last).map((month) => ({ value: month, label: formatMonth(month) }))}
        style={{ flex: 1 }}
      />
      <Button
        icon={<RightOutlined aria-hidden />}
        aria-label="Month after"
        disabled={value === last}
        onClick={() => {
          onChange(addMonths(value, 1));
        }}
      />
    </Flex>
  );
}
