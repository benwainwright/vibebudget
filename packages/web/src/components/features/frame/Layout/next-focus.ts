import { focusableIn } from '#src/lib/focusable.ts';

interface Lost {
  readonly element: HTMLElement;
  readonly isRinged: boolean;
}

const TYPED_IN = 'input:not([type="checkbox"], [type="radio"]), textarea';

const tookAway = (element: HTMLElement) => (record: MutationRecord) =>
  [...record.removedNodes].some((node) => node.contains(element)) && record.target.isConnected;

const comesAfter = (place: Node) => (element: HTMLElement) => {
  const position = place.compareDocumentPosition(element);
  return (
    (position & Node.DOCUMENT_POSITION_FOLLOWING) !== 0 &&
    (position & Node.DOCUMENT_POSITION_CONTAINED_BY) === 0
  );
};

function nearestIn(place: Node | null, isWanted: (element: HTMLElement) => boolean): HTMLElement[] {
  if (place === null) {
    return [];
  }
  const found =
    place instanceof Element ? focusableIn(place).filter((element) => isWanted(element)) : [];
  return found.length > 0 ? found : nearestIn(place.parentNode, isWanted);
}

function twinOf(lost: HTMLElement): HTMLElement | undefined {
  const name = lost.getAttribute('aria-label');
  const twins = focusableIn(document).filter(
    (element) => name !== null && element.getAttribute('aria-label') === name,
  );
  return twins.length === 1 ? twins[0] : undefined;
}

export function nextFocus(
  { element, isRinged }: Lost,
  records: readonly MutationRecord[],
): HTMLElement | undefined {
  const record = records.findLast(tookAway(element));
  if (record === undefined) {
    return undefined;
  }
  if (element.isConnected) {
    return element;
  }
  const { previousSibling, target } = record;
  const near = nearestIn(target, (candidate) => isRinged || !candidate.matches(TYPED_IN));
  const after =
    previousSibling?.isConnected === true ? near.find(comesAfter(previousSibling)) : near[0];
  return twinOf(element) ?? after ?? near.at(-1);
}
