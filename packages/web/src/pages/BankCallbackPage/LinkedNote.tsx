import { Notice } from '#src/components/core/Notice.tsx';

interface LinkedNoteProperties {
  readonly state: { readonly status: 'done'; readonly count: number };
}

export function LinkedNote({ state }: LinkedNoteProperties) {
  return (
    <Notice
      kind="news"
      type="success"
      title="Monzo linked"
      description={`Linked ${String(state.count)} account${state.count === 1 ? '' : 's'}. New transactions will sync every day. Give each one a category, and categorise income as “Ready to Assign”.`}
    />
  );
}
