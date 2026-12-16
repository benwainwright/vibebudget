import type { Minor } from '@budget/core';
import { ArrowDownOutlined, ArrowUpOutlined } from '@ant-design/icons';
import { Button, Input, InputNumber, Select, Switch, Typography } from 'antd';
import { useId, type ButtonHTMLAttributes, type CSSProperties, type HTMLAttributes, type ReactNode, type TableHTMLAttributes } from 'react';
import { amountType, money } from './format.ts';

/** An amount of money, red when negative and green when positive. */
export function Amount({ value, currency, strong }: { value: Minor; currency?: string; strong?: boolean }) {
  return (
    <Typography.Text type={amountType(value)} strong={strong} style={{ whiteSpace: 'nowrap' }}>
      {money(value, currency)}
    </Typography.Text>
  );
}

/** Quieter text, for help and details. */
export function Muted({ children, small }: { children: ReactNode; small?: boolean }) {
  return (
    <Typography.Text type="secondary" style={small ? { fontSize: 12 } : undefined}>
      {children}
    </Typography.Text>
  );
}

export interface FieldProps {
  label: ReactNode;
  /** Help shown under the field. */
  description?: ReactNode;
  /** A problem with what's in it, shown under the field. */
  error?: ReactNode;
  required?: boolean;
  width?: number | string;
  style?: CSSProperties;
}

/** A field with its label above and help or a problem below. */
export function Field({
  label,
  description,
  error,
  required,
  width,
  style,
  children,
}: FieldProps & { children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, width, ...style }}>
      <label htmlFor={id} style={{ fontWeight: 500, fontSize: 14 }}>
        {label}
        {required && <span aria-hidden> *</span>}
      </label>
      {children(id)}
      {description && <Muted small>{description}</Muted>}
      {error && (
        <Typography.Text type="danger" style={{ fontSize: 12 }}>
          {error}
        </Typography.Text>
      )}
    </div>
  );
}

/** A labelled text field. */
export function TextField({
  value,
  onChange,
  type,
  placeholder,
  disabled,
  inputMode,
  maxLength,
  autoFocus,
  ...field
}: FieldProps & {
  value: string;
  onChange: (value: string) => void;
  type?: string;
  placeholder?: string;
  disabled?: boolean;
  inputMode?: 'decimal' | 'text';
  maxLength?: number;
  autoFocus?: boolean;
}) {
  return (
    <Field {...field}>
      {(id) => (
        <Input
          id={id}
          type={type}
          value={value}
          placeholder={placeholder}
          disabled={disabled}
          inputMode={inputMode}
          maxLength={maxLength}
          autoFocus={autoFocus}
          required={field.required}
          status={field.error ? 'error' : undefined}
          onChange={(event) => onChange(event.currentTarget.value)}
        />
      )}
    </Field>
  );
}

export interface Option<T extends string = string> {
  value: T;
  label: ReactNode;
}

/** A labelled drop-down list. */
export function SelectField<T extends string>({
  value,
  onChange,
  options,
  placeholder,
  disabled,
  allowClear,
  showSearch,
  ...field
}: FieldProps & {
  value: T | null;
  onChange: (value: T | null) => void;
  options: (Option<T> | { label: ReactNode; options: Option<T>[] })[];
  placeholder?: string;
  disabled?: boolean;
  allowClear?: boolean;
  showSearch?: boolean;
}) {
  return (
    <Field {...field}>
      {(id) => (
        <Select<T>
          id={id}
          value={value ?? undefined}
          options={options}
          placeholder={placeholder}
          disabled={disabled}
          allowClear={allowClear}
          showSearch={showSearch ? { optionFilterProp: 'label' } : undefined}
          onChange={(next) => onChange((next as T | undefined) ?? null)}
          style={{ width: '100%' }}
        />
      )}
    </Field>
  );
}

/** A button that looks like what it holds, such as an amount you can press. */
export function PlainButton(props: ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" className="plain-button" {...props} />;
}

/** A labelled on/off switch, with help under it. */
export function SwitchField({
  label,
  description,
  checked,
  onChange,
  disabled,
}: {
  label: ReactNode;
  description?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();
  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
      <Switch id={id} checked={checked} disabled={disabled} onChange={onChange} style={{ marginTop: 2 }} />
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <label htmlFor={id}>{label}</label>
        {description && <Muted small>{description}</Muted>}
      </div>
    </div>
  );
}

/** A labelled number field. */
export function NumberField({
  value,
  onChange,
  min,
  max,
  precision,
  prefix,
  ...field
}: FieldProps & {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  precision?: number;
  prefix?: string;
}) {
  return (
    <Field {...field}>
      {(id) => (
        <InputNumber
          id={id}
          value={value}
          min={min}
          max={max}
          precision={precision}
          prefix={prefix}
          style={{ width: '100%' }}
          onChange={(next) => typeof next === 'number' && onChange(next)}
        />
      )}
    </Field>
  );
}

const labelledTables = new Map<string, { table: (props: TableHTMLAttributes<HTMLTableElement>) => ReactNode }>();

/** Gives an Ant Design table an accessible name: pass as its `components`. */
export function tableLabel(label: string) {
  let components = labelledTables.get(label);
  if (!components) {
    components = { table: (props) => <table {...props} aria-label={label} /> };
    labelledTables.set(label, components);
  }
  return components;
}

/** A page's heading, with anything that goes on its right. */
export function PageHeader({ title, extra }: { title: ReactNode; extra?: ReactNode }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
      <Typography.Title level={2} style={{ margin: 0 }}>
        {title}
      </Typography.Title>
      {extra && <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{extra}</div>}
    </div>
  );
}

/** Up and down buttons that move an item in a list. */
export function MoveButtons({
  name,
  first,
  last,
  disabled,
  onMove,
}: {
  name: string;
  first: boolean;
  last: boolean;
  disabled?: boolean;
  onMove: (by: -1 | 1) => void;
}) {
  return (
    <span style={{ display: 'inline-flex', gap: 2 }}>
      <Button
        type="text"
        size="small"
        icon={<ArrowUpOutlined aria-hidden />}
        aria-label={`Move ${name} up`}
        disabled={first || disabled}
        onClick={() => onMove(-1)}
      />
      <Button
        type="text"
        size="small"
        icon={<ArrowDownOutlined aria-hidden />}
        aria-label={`Move ${name} down`}
        disabled={last || disabled}
        onClick={() => onMove(1)}
      />
    </span>
  );
}

/** Gives each row of an Ant Design table a test id: pass as its `onRow`. */
export const rowTestId =
  <T,>(id: (record: T) => string) =>
  (record: T) =>
    ({ 'data-testid': id(record) }) as HTMLAttributes<HTMLElement>;

/** A card's title, as a heading so it can be found and jumped to. */
export function CardTitle({ children }: { children: ReactNode }) {
  return (
    <Typography.Title level={3} style={{ margin: 0, fontSize: 16 }}>
      {children}
    </Typography.Title>
  );
}
