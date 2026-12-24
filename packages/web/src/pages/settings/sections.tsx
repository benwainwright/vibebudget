import {
  AppstoreOutlined,
  BellOutlined,
  FilterOutlined,
  KeyOutlined,
  ScheduleOutlined,
  SwapOutlined,
  TeamOutlined,
  WalletOutlined,
} from '@ant-design/icons';

/** The pages in Settings, in the order they're listed. */
export const SETTINGS = [
  {
    to: '/settings/categories',
    label: 'Categories',
    about: 'Name, order, hide and delete categories, and choose their pots',
    icon: <AppstoreOutlined aria-hidden />,
  },
  {
    to: '/settings/scheduled',
    label: 'Scheduled',
    about: 'Bills, pay and other payments the app expects',
    icon: <ScheduleOutlined aria-hidden />,
  },
  {
    to: '/settings/rules',
    label: 'Rules',
    about: 'Categorise, rename and note transactions as they arrive',
    icon: <FilterOutlined aria-hidden />,
  },
  { to: '/settings/payees', label: 'Payees', about: 'Tag payees, and merge ones that are the same', icon: <TeamOutlined aria-hidden /> },
  {
    to: '/settings/pots',
    label: 'Monzo pots',
    about: 'Keep pots in step with the budget, and let auto budget run by itself',
    icon: <WalletOutlined aria-hidden />,
  },
  {
    to: '/settings/notifications',
    label: 'Notifications',
    about: 'Be told on this device when something needs you',
    icon: <BellOutlined aria-hidden />,
  },
  {
    to: '/settings/data',
    label: 'Import and export',
    about: 'Move everything to another copy of the app',
    icon: <SwapOutlined aria-hidden />,
  },
  {
    to: '/settings/access',
    label: 'Access from other programs',
    about: 'Tokens that let a script use your budget',
    icon: <KeyOutlined aria-hidden />,
  },
];
