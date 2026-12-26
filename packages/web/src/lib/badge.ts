export const canBadge = (): boolean => 'setAppBadge' in navigator;

export function showBadge(count: number): void {
  if (canBadge()) {
    void navigator.setAppBadge(count).catch(() => undefined);
  }
}

export const clearBadge = (): void => {
  showBadge(0);
};
