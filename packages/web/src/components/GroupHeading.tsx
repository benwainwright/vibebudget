interface GroupHeadingProperties {
  readonly before: string | undefined;
  readonly group: string;
}

export function GroupHeading({ before, group }: GroupHeadingProperties) {
  const isFirstUngrouped = before === undefined && group === '';
  return before === group || isFirstUngrouped ? null : <div className="picker-group">{group}</div>;
}
