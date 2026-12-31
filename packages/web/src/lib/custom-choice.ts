export const CUSTOM = 'custom';

export function createPresetPicker<Preset extends string>(pick: (preset: Preset) => void) {
  return (value: Preset | typeof CUSTOM) => {
    if (value !== CUSTOM) {
      pick(value);
    }
  };
}
