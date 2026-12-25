import type { ThemeConfig } from 'antd';

const theme: ThemeConfig = {};

const testTheme: ThemeConfig = { token: { motion: false } };

export const THEMES = { default: theme, test: testTheme };
