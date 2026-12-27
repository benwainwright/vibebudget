import { Flex } from 'antd';
import type { ReactNode } from 'react';
import { SpokenOnly } from '#src/components/core/SpokenOnly/SpokenOnly.tsx';
import type { Pausable } from '#src/lib/pausable.ts';
import { NOTICE_KEY } from '#src/notify/notice-place.ts';
import { useNoticeButtons } from './useNoticeButtons.ts';

interface NoticeButtonsProperties {
  readonly timer: Pausable;
  readonly children: ReactNode;
}

export function NoticeButtons({ timer, children }: NoticeButtonsProperties) {
  const { place, hasMouse } = useNoticeButtons(timer);
  return (
    <Flex ref={place} gap={8}>
      {hasMouse && <SpokenOnly>Press {NOTICE_KEY} to go to</SpokenOnly>}
      {children}
    </Flex>
  );
}
