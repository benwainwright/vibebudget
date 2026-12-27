const FOCUSABLE =
  'a[href], button:enabled, input:enabled, select:enabled, textarea:enabled, summary, [tabindex]';

const isReachable = (element: HTMLElement) =>
  element.tabIndex >= 0 &&
  element.closest('[inert]') === null &&
  element.checkVisibility({ visibilityProperty: true });

export const focusableIn = (place: ParentNode) =>
  [...place.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((element) => isReachable(element));

export const isFocusLost = () =>
  document.activeElement === null || document.activeElement === document.body;
