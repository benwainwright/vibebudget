import { listFocusableIn } from '#src/lib/focusable.ts';

interface Lost {
  readonly element: HTMLElement;
  readonly isRinged: boolean;
}

const TYPED_IN = 'input:not([type="checkbox"], [type="radio"]), textarea';

const createTookAway = (element: HTMLElement) => (record: MutationRecord) =>
  [...record.removedNodes].some((node) => node.contains(element)) && record.target.isConnected;

const createComesAfter = (place: Node) => (element: HTMLElement) => {
  const position = place.compareDocumentPosition(element);
  return (position & Node.DOCUMENT_POSITION_FOLLOWING) !== 0 && (position & Node.DOCUMENT_POSITION_CONTAINED_BY) === 0;
};

function listNearestIn(place: Node | null, isWanted: (element: HTMLElement) => boolean): HTMLElement[] {
  if (place === null) {
    return [];
  }
  const found = place instanceof Element ? listFocusableIn(place).filter((element) => isWanted(element)) : [];
  return found.length > 0 ? found : listNearestIn(place.parentNode, isWanted);
}

function findTwinOf(lost: HTMLElement): HTMLElement | undefined {
  const name = lost.getAttribute('aria-label');
  const twins = listFocusableIn(document).filter((element) => name !== null && element.getAttribute('aria-label') === name);
  return twins.length === 1 ? twins[0] : undefined;
}

export function findNextFocus({ element, isRinged }: Lost, records: readonly MutationRecord[]): HTMLElement | undefined {
  const record = records.findLast(createTookAway(element));
  if (record === undefined) {
    return undefined;
  }
  if (element.isConnected) {
    return element;
  }
  const { previousSibling, target } = record;
  const near = listNearestIn(target, (candidate) => isRinged || !candidate.matches(TYPED_IN));
  const after = previousSibling?.isConnected === true ? near.find(createComesAfter(previousSibling)) : near[0];
  return findTwinOf(element) ?? after ?? near.at(-1);
}
