import {
  HomeOutlined,
  WalletOutlined,
  BankOutlined,
  UnorderedListOutlined,
  LineChartOutlined,
  BarChartOutlined,
  HistoryOutlined,
  SettingOutlined,
} from '@ant-design/icons';

export const PAGES = [
  { to: '/', label: 'Home', icon: <HomeOutlined aria-hidden /> },
  { to: '/budget', label: 'Budget', icon: <WalletOutlined aria-hidden /> },
  { to: '/accounts', label: 'Accounts', icon: <BankOutlined aria-hidden /> },
  { to: '/transactions', label: 'Transactions', icon: <UnorderedListOutlined aria-hidden /> },
  { to: '/forecast', label: 'Forecast', icon: <LineChartOutlined aria-hidden /> },
  { to: '/reports', label: 'Reports', icon: <BarChartOutlined aria-hidden /> },
  { to: '/history', label: 'History', icon: <HistoryOutlined aria-hidden /> },
  { to: '/settings', label: 'Settings', icon: <SettingOutlined aria-hidden /> },
];

export const TABS = new Set(['/', '/budget', '/transactions', '/accounts']);
