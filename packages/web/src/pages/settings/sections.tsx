import {
  BankOutlined,
  ScheduleOutlined,
  FilterOutlined,
  ShopOutlined,
  ContainerOutlined,
  BellOutlined,
  SwapOutlined,
  ThunderboltOutlined,
  KeyOutlined,
  UserOutlined,
  UsergroupAddOutlined,
} from '@ant-design/icons';

export const SETTINGS_GROUPS = ['Money', 'Automation', 'Account'];

export const SETTINGS = [
  {
    to: '/settings/accounts',
    group: 'Money',
    label: 'Accounts',
    about: 'Link Monzo, add accounts, and check their balances',
    icon: <BankOutlined aria-hidden />,
  },
  {
    to: '/settings/scheduled',
    group: 'Money',
    label: 'Scheduled',
    about: 'Bills, pay and other payments the app expects',
    icon: <ScheduleOutlined aria-hidden />,
  },
  {
    to: '/settings/rules',
    group: 'Automation',
    label: 'Rules',
    about: 'Categorise, rename and note transactions as they arrive',
    icon: <FilterOutlined aria-hidden />,
  },
  {
    to: '/settings/payees',
    group: 'Automation',
    label: 'Payees',
    about: 'Tag payees, and merge ones that are the same',
    icon: <ShopOutlined aria-hidden />,
  },
  {
    to: '/settings/pots',
    group: 'Money',
    label: 'Monzo pots',
    about: 'Keep pots in step with the budget',
    icon: <ContainerOutlined aria-hidden />,
  },
  {
    to: '/settings/auto-budget',
    group: 'Automation',
    label: 'Auto budget',
    about: 'Let it run by itself when income arrives or a month starts',
    icon: <ThunderboltOutlined aria-hidden />,
  },
  {
    to: '/settings/notifications',
    group: 'Automation',
    label: 'Notifications',
    about: 'Choose what to be told about, and what the app’s icon counts',
    icon: <BellOutlined aria-hidden />,
  },
  {
    to: '/settings/data',
    group: 'Account',
    label: 'Import and export',
    about: 'Move everything to another copy of the app',
    icon: <SwapOutlined aria-hidden />,
  },
  {
    to: '/settings/access',
    group: 'Automation',
    label: 'Access from other programs',
    about: 'Connect Claude, or let a script use your budget',
    icon: <KeyOutlined aria-hidden />,
  },
  {
    to: '/settings/account',
    group: 'Account',
    label: 'Your account',
    about: 'Your name and password',
    icon: <UserOutlined aria-hidden />,
  },
];

export const USERS = {
  to: '/settings/users',
  group: 'Account',
  label: 'Users',
  about: 'Add and delete people, each with a budget of their own',
  icon: <UsergroupAddOutlined aria-hidden />,
};
