import { Button } from 'antd';

interface ClearSelectionProperties {
  readonly onClear: () => void;
}

export function ClearSelection({ onClear }: ClearSelectionProperties) {
  return (
    <Button type="link" size="small" aria-label="Clear selection" onClick={onClear} style={{ paddingInline: 0 }}>
      Clear
    </Button>
  );
}
