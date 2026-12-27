import type { HTMLAttributes, ReactNode, TableHTMLAttributes } from 'react';
import styles from '#src/components/core/SpokenHead/SpokenHead.module.css';

interface LabelledTable {
  readonly table: (properties: TableHTMLAttributes<HTMLTableElement>) => ReactNode;
}

const labelledTables = new Map<string, LabelledTable>();

export function tableLabel(label: string) {
  let components = labelledTables.get(label);
  if (!components) {
    components = { table: (properties) => <table {...properties} aria-label={label} /> };
    labelledTables.set(label, components);
  }
  return components;
}

export const SPOKEN_HEAD = {
  wrapper: (properties: HTMLAttributes<HTMLTableSectionElement>) => (
    <thead {...properties} className={styles['spokenHead']} />
  ),
};
