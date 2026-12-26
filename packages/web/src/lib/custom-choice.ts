export const CUSTOM = 'custom';

export function presetPicker<Preset extends string>(pick: (preset: Preset) => void) {
  return (value: Preset | typeof CUSTOM) => {
    if (value !== CUSTOM) {
      pick(value);
    }
  };
}
