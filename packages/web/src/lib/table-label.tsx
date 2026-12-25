import type { TableHTMLAttributes, ReactNode } from 'react';

const labelledTables = new Map<string, { table: (properties: TableHTMLAttributes<HTMLTableElement>) => ReactNode }>();

export function tableLabel(label: string) {
  let components = labelledTables.get(label);
  if (!components) {
    components = { table: (properties) => <table {...properties} aria-label={label} /> };
    labelledTables.set(label, components);
  }
  return components;
}
