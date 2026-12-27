interface GroupHeadingProperties {
  readonly before: string | undefined;
  readonly group: string;
}

export function GroupHeading({ before, group }: GroupHeadingProperties) {
  const isFirstUngrouped = before === undefined && group === '';
  if (before === group || isFirstUngrouped) {
    return null;
  }
  return group === '' ? (
    <div className="picker-break" />
  ) : (
    <div className="picker-group">{group}</div>
  );
}
