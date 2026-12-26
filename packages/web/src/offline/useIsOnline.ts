import { onlineManager } from '@tanstack/react-query';
import { useSyncExternalStore } from 'react';

const follow = (onChange: () => void) => onlineManager.subscribe(onChange);

const isOnlineNow = () => onlineManager.isOnline();

export const useIsOnline = () => useSyncExternalStore(follow, isOnlineNow);
