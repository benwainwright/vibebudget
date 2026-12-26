import { theme as antTheme, type ThemeConfig } from 'antd';

const FAINT_TEXT = 'rgba(0, 0, 0, 0.6)';

const DARK_GREEN = '#237804';
const DARK_ORANGE = '#ad4e00';
const DARK_GOLD = '#874d00';

const READABLE = {
  colorSuccessText: DARK_GREEN,
  colorErrorText: '#cf1322',
  colorWarningText: DARK_ORANGE,
  colorTextDescription: FAINT_TEXT,
  colorTextTertiary: FAINT_TEXT,
  colorTextPlaceholder: 'rgba(0, 0, 0, 0.45)',
};

const READABLE_TAGS = {
  'green-7': DARK_GREEN,
  green7: DARK_GREEN,
  'gold-7': DARK_GOLD,
  gold7: DARK_GOLD,
  'orange-7': DARK_ORANGE,
  orange7: DARK_ORANGE,
};

const withReadableTags: typeof antTheme.defaultAlgorithm = (seed) => ({
  ...antTheme.defaultAlgorithm(seed),
  ...READABLE_TAGS,
});

const theme: ThemeConfig = { algorithm: withReadableTags, token: READABLE };

const testTheme: ThemeConfig = { algorithm: withReadableTags, token: { ...READABLE, motion: false } };

export const THEMES = { default: theme, test: testTheme };
