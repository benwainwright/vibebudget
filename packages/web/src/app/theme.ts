import { theme as antTheme, type ThemeConfig } from 'antd';

const FAINT_TEXT = 'rgba(0, 0, 0, 0.6)';

const DARK_GREEN = '#237804';
const DARK_ORANGE = '#ad4e00';
const DARK_GOLD = '#874d00';

const BLUE = '#0f63e6';
const BLUE_POINTED_AT = '#0958d9';
const RED = '#cf1322';

const PAGE_HEADING_SIZE = 30;
const PAGE_HEADING_LINE = 38;

const READABLE = {
  colorPrimary: BLUE,
  colorPrimaryHover: BLUE_POINTED_AT,
  colorPrimaryBorder: BLUE_POINTED_AT,
  colorLink: BLUE,
  colorLinkHover: BLUE_POINTED_AT,
  colorError: RED,
  colorErrorHover: '#d92d35',
  colorErrorBg: '#fff2f0',
  colorErrorBorder: '#ffccc7',
  colorSuccessText: DARK_GREEN,
  colorErrorText: RED,
  colorWarningText: DARK_ORANGE,
  colorTextDescription: FAINT_TEXT,
  colorTextTertiary: FAINT_TEXT,
  colorTextPlaceholder: 'rgba(0, 0, 0, 0.55)',
  fontSizeHeading1: PAGE_HEADING_SIZE,
  lineHeightHeading1: PAGE_HEADING_LINE / PAGE_HEADING_SIZE,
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
