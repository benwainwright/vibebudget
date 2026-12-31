const returnNothing = (): string | undefined => undefined;

export const DRAG_HELP = {
  screenReaderInstructions: { draggable: 'Press the up or down arrow key to move it.' },
  announcements: { onDragStart: returnNothing, onDragOver: returnNothing, onDragEnd: returnNothing, onDragCancel: returnNothing },
};
