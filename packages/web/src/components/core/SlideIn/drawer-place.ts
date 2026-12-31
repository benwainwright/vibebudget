import type { PanelProperties } from './Panel.tsx';

const FORM_WIDTH = '26.25rem';
const LIST_WIDTH = '35rem';

type Sizing = Pick<PanelProperties, 'isWide' | 'width' | 'short'> & { readonly isNarrow: boolean };

export function buildDrawerPlace({ isNarrow, isWide = false, width, short = false }: Sizing) {
  if (isNarrow) {
    return { placement: 'bottom', size: short ? 'auto' : '85%' } as const;
  }
  return { placement: 'right', size: width ?? (isWide ? LIST_WIDTH : FORM_WIDTH) } as const;
}
