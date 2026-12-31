export const addTip = (text: string | undefined) => (text === undefined ? {} : { 'data-tip': text, 'aria-description': text });

export const nameTip = (name: string) => ({ 'data-tip': name, 'aria-label': name });
