const state = { isSending: false };
const listeners = new Set<() => void>();

export const sending = {
  isSending: () => state.isSending,
  set: (isSending: boolean) => {
    state.isSending = isSending;
    for (const handleChange of listeners) {
      handleChange();
    }
  },
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};
