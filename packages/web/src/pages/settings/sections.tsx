import {
  BellOutlined,
  FilterOutlined,
  KeyOutlined,
  ScheduleOutlined,
  SwapOutlined,
  TeamOutlined,
  UserOutlined,
  UsergroupAddOutlined,
  WalletOutlined,
} from '@ant-design/icons';
import { useMe } from '../../queries.ts';

/** The pages in Settings, in the order they're listed. */
const SETTINGS = [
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
  { to: '/settings/account', label: 'Your account', about: 'Your name and password', icon: <UserOutlined aria-hidden /> },
];

/** Only for the admin. */
const USERS = {
  to: '/settings/users',
  label: 'Users',
  about: 'Add and remove people, each with a budget of their own',
  icon: <UsergroupAddOutlined aria-hidden />,
};

/** The settings pages that whoever's signed in can use. */
export function useSettingsSections() {
  return useMe().data?.isAdmin ? [...SETTINGS, USERS] : SETTINGS;
}
