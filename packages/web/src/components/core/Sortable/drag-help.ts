const nothing = (): string | undefined => undefined;

export const DRAG_HELP = {
  screenReaderInstructions: { draggable: 'Press the up or down arrow key to move it.' },
  announcements: {
    onDragStart: nothing,
    onDragOver: nothing,
    onDragEnd: nothing,
    onDragCancel: nothing,
  },
};
