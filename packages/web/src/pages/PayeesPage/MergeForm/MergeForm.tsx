import type { PayeeSummary } from '@budget/core';
import { useState, type FormEvent } from 'react';
import { useQueryClient, useMutation } from '@tanstack/react-query';
import { unwrap } from '../../../api/unwrap.ts';
import { client } from '../../../api/client.ts';
import { notifySuccess, notifyError } from '../../../notify/notify.ts';
import { IMPORTED_DATA } from '../../../queries/imported-data.ts';
import { Flex, Typography, AutoComplete, Checkbox, Button } from 'antd';
import { Field } from '../../../components/Field/Field.tsx';

export function MergeForm({ payees, onDone }: { payees: PayeeSummary[]; onDone: () => void }) {
  const [name, setName] = useState((payees[0] as PayeeSummary).name);
  const [shouldAddRules, setAddRules] = useState(true);
  const queryClient = useQueryClient();
  const merge = useMutation({
    mutationFn: () =>
      unwrap(client.payees.merge.$post({ json: { payees: payees.map((payee) => payee.name), name, addRules: shouldAddRules } })),
    onSuccess: ({ renamed, rules }) => {
      notifySuccess(
        `Renamed ${String(renamed)} transaction${renamed === 1 ? '' : 's'} to ${name.trim()}` +
          (rules.length > 0 ? ' and added a rule' : ''),
      );
      onDone();
    },
    onError: notifyError,
    onSettled: () => Promise.all([...IMPORTED_DATA, ['rules']].map((queryKey) => queryClient.invalidateQueries({ queryKey }))),
  });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    merge.mutate();
  };

  return (
    <form onSubmit={submit} aria-label="Merge payees">
      <Flex vertical gap={16}>
        <Typography.Text>Merging {payees.map((payee) => payee.name).join(', ')}.</Typography.Text>
        <Field label="Name to keep" required>
          {(id) => (
            <AutoComplete
              id={id}
              options={payees.map((payee) => ({ value: payee.name }))}
              value={name}
              onChange={setName}
              showSearch={{ filterOption: true }}
              style={{ width: '100%' }}
            />
          )}
        </Field>
        <Checkbox
          checked={shouldAddRules}
          onChange={(event) => {
            setAddRules(event.target.checked);
          }}
        >
          Add a rule so future transactions with these payees get this name
        </Checkbox>
        <Button type="primary" htmlType="submit" loading={merge.isPending} disabled={name.trim() === ''}>
          Merge
        </Button>
      </Flex>
    </form>
  );
}
