import type { ReactNode } from 'react';
import { Tag } from 'antd';
import { nameTip } from '#src/lib/tip.ts';
import { PlainButton } from '#src/components/core/PlainButton.tsx';

interface TagButtonProperties {
  readonly name: string;
  readonly label: string;
  readonly color: 'blue' | 'cyan';
  readonly icon?: ReactNode;
  readonly onPress: (name: string) => void;
}

export function TagButton({ name, label, color, icon, onPress }: TagButtonProperties) {
  return (
    <PlainButton
      {...nameTip(label)}
      onClick={() => {
        onPress(name);
      }}
    >
      <Tag color={color} icon={icon} style={{ cursor: 'pointer' }}>
        {name}
      </Tag>
    </PlainButton>
  );
}
