import {
  HomeOutlined,
  WalletOutlined,
  UnorderedListOutlined,
  LineChartOutlined,
  BarChartOutlined,
  HistoryOutlined,
  SettingOutlined,
} from '@ant-design/icons';

export const PAGES = [
  { to: '/', label: 'Home', Icon: HomeOutlined },
  { to: '/budget', label: 'Budget', Icon: WalletOutlined },
  { to: '/transactions', label: 'Transactions', Icon: UnorderedListOutlined },
  { to: '/forecast', label: 'Forecast', Icon: LineChartOutlined },
  { to: '/reports', label: 'Reports', Icon: BarChartOutlined },
  { to: '/history', label: 'History', Icon: HistoryOutlined },
  { to: '/settings', label: 'Settings', Icon: SettingOutlined },
];

export const FULL_WIDTH = new Set(['/forecast', '/reports']);

export const TABS = new Set(['/', '/budget', '/transactions', '/forecast']);
