import { theme as antTheme, type ThemeConfig } from 'antd';

const FAINT_TEXT = 'rgba(0, 0, 0, 0.6)';

const DARK_GREEN = '#237804';
const DARK_ORANGE = '#ad4e00';
const DARK_GOLD = '#874d00';
const DARK_CYAN = '#006d75';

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
  lineHeightHeading1: PAGE_HEADING_LINE / PAGE_HEADING_SIZE,
};

const READABLE_TAGS = {
  'green-7': DARK_GREEN,
  green7: DARK_GREEN,
  'cyan-7': DARK_CYAN,
  cyan7: DARK_CYAN,
  'gold-7': DARK_GOLD,
  gold7: DARK_GOLD,
  'orange-7': DARK_ORANGE,
  orange7: DARK_ORANGE,
};

const withReadableTags: typeof antTheme.defaultAlgorithm = (seed) => ({
  ...antTheme.defaultAlgorithm(seed),
  ...READABLE_TAGS,
});

const EDGED = { colorBorder: '#8c8c8c' };

const BOXES = { Input: EDGED, InputNumber: EDGED, Select: EDGED, DatePicker: EDGED, Checkbox: EDGED, Radio: EDGED };

const TEXT_SIZE = 14;
const CONTROL_HEIGHT = 32;

export interface ReadersChoices {
  readonly textScale: number;
  readonly isStill: boolean;
}

export const buildTheme = ({ textScale, isStill }: ReadersChoices): ThemeConfig => ({
  algorithm: withReadableTags,
  token: {
    ...READABLE,
    fontSize: TEXT_SIZE * textScale,
    controlHeight: CONTROL_HEIGHT * textScale,
    fontSizeHeading1: PAGE_HEADING_SIZE * textScale,
    ...(isStill && { motion: false }),
  },
  components: BOXES,
});
