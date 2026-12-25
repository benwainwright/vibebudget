import type { Scenario } from '@budget/core';
import { useState } from 'react';
import { SlideIn } from '../../../components/SlideIn/SlideIn.tsx';
import { Loaded } from './Loaded/Loaded.tsx';
import { ConfirmPanel } from '../../../components/ConfirmPanel/ConfirmPanel.tsx';

export const DEFAULT_MONTHS = 12;

export function ScenarioPanel({
  editing,
  onClose,
  onSaved,
  onDeleted,
}: {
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
