import { useState } from 'react';
import { Grid } from 'antd';

export function useSlideIn() {
  const [settled, setSettled] = useState(false);
  const isNarrow = Grid.useBreakpoint().md === false;
  return { settled, setSettled, isNarrow };
}
