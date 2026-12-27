import { readdirSync } from 'node:fs';
import path from 'node:path';

const CORE = 'components/core/';
const DOMAIN = 'components/domain/';
const FEATURES = 'components/features/';

const FEATURE_FOLDERS = readdirSync(
  path.join(import.meta.dirname, 'packages/web/src', FEATURES),
).map((name) => `${FEATURES}${name}/`);

export const COMPONENT_LAYERS = [
  {
    folder: CORE,
    refused: {
      regex: String.raw`^#src/(?!components/core/|lib/|api/api-error\.ts$|notify/(announce|useAnnounced)\.ts$)`,
      message:
        'Core components import only each other and #src/lib. Pass what is needed in as a prop, or move the component to components/domain.',
    },
  },
  {
    folder: DOMAIN,
    refused: {
      regex: `^#src/${FEATURES}`,
      message:
        'Several features share this component, so it can’t depend on one of them. Move what it needs to its subject in components/domain.',
    },
  },
  ...FEATURE_FOLDERS.map((folder) => ({
    folder,
    refused: {
      regex: `^#src/${FEATURES}(?!${folder.slice(FEATURES.length)})`,
      message:
        'A feature doesn’t import from another one. Move what both need to its subject in components/domain.',
    },
  })),
];

const GENERAL_HELPERS = {
  name: '@budget/core',
  allowImportNames: [
    'definedOnly',
    'hasText',
    'propertyOf',
    'required',
    'IsoDate',
    'MIN_PASSWORD_LENGTH',
  ],
  message:
    'Core components use only the general helpers from @budget/core. One that needs budgeting logic belongs in components/domain.',
};

export const SHARED_PIECES = [
  {
    names: ['Modal', 'Drawer'],
    use: 'SlideIn, or ConfirmPanel to ask first',
    homes: ['components/core/SlideIn/Panel.tsx'],
  },
  { names: ['Popconfirm'], use: 'DeleteButton, or ConfirmPanel for something bigger', homes: [] },
  { names: ['message', 'notification'], use: 'the notices in #src/notify/notify.ts', homes: [] },
  {
    names: ['Alert'],
    use: 'Notice, which interrupts a screen reader only for errors',
    homes: ['components/core/Notice.tsx'],
  },
  { names: ['Empty', 'Result'], use: 'EmptyPage, NoMatches or Failed', homes: [] },
  { names: ['Skeleton'], use: 'Loading', homes: ['components/core/Loading.tsx'] },
  {
    names: ['Spin'],
    use: 'Loading, or Working to say what is being done',
    homes: ['components/core/Working.tsx'],
  },
  { names: ['Form', 'Upload'], use: 'Field and FormButtons, or FileField', homes: [] },
  {
    names: ['InputNumber'],
    use: 'NumberField or MoneyField',
    homes: ['components/core/NumberField/NumberField.tsx'],
  },
  {
    names: ['Input'],
    use: 'TextField, MoneyField, PasswordField or SearchBox',
    homes: [
      'components/core/TextField.tsx',
      'components/domain/money/MoneyInput/MoneyInput.tsx',
      'components/core/PasswordField.tsx',
      'components/core/SearchBox.tsx',
      'components/domain/transactions/EditTransactionForm/NoteField.tsx',
      'pages/LoginPage/NameField.tsx',
      'pages/LoginPage/SignInPassword.tsx',
    ],
  },
  {
    names: ['Select'],
    use: 'SelectField, CategorySelect or PotSelect, or ChoiceList for another drop-down',
    homes: ['components/core/ChoiceList/ChoiceList.tsx'],
  },
  {
    names: ['AutoComplete'],
    use: 'PayeeField',
    homes: [
      'components/domain/transactions/PayeeField/PayeeField.tsx',
      'pages/PayeesPage/MergeForm/NameToKeep.tsx',
    ],
  },
  {
    names: ['Switch'],
    use: 'SwitchField',
    homes: [
      'components/core/SwitchField.tsx',
      'components/features/home/DashboardCustomiser/SectionRow/SectionRow.tsx',
      'pages/RulesPage/RuleSwitch.tsx',
      'pages/settings/NotificationsPage/NotificationChoices/ChoiceCell.tsx',
    ],
  },
  {
    names: ['Dropdown'],
    use: 'MoreMenu or RowMenu, or DropMenu for another menu',
    homes: ['components/core/DropMenu.tsx'],
  },
  {
    names: ['Popover'],
    use: 'ButtonWithPopover, PopUp, or SlideIn for a form',
    homes: ['components/core/PopUp/PopUp.tsx'],
  },
  {
    names: ['Tooltip'],
    use: 'tip from #src/lib/tip.ts on a control, or Explained for words, so that it opens from the keyboard and by touch',
    homes: [],
  },
  {
    names: ['Table'],
    use: 'DataTable, which asks for a name and can speak its headings',
    homes: ['components/core/DataTable/DataTable.tsx'],
  },
  {
    names: ['DatePicker', 'Calendar', 'TimePicker'],
    use: 'DateField or RangePicker',
    homes: [
      'components/core/DateField/DateField.tsx',
      'components/core/RangePicker/DatesFields.tsx',
      'components/core/DatePanel/DatePanel.tsx',
    ],
  },
  {
    from: 'dayjs',
    use: 'DateField to choose a date and #src/lib/format.ts to write one',
    homes: [
      'components/core/DateField/DateField.tsx',
      'components/core/DateField/useDateField.ts',
      'components/core/DatePanel/MonthHeading.tsx',
      'components/core/DatePanel/useDatePanel.ts',
      'components/core/RangePicker/DatesFields.tsx',
      'lib/picked-range.ts',
    ],
  },
];

export const refusedIn = (home) =>
  COMPONENT_LAYERS.filter(({ folder }) => home.startsWith(folder)).map(({ refused }) => refused);

export const namesOnlyFor = (home) => (home.startsWith(CORE) ? [GENERAL_HELPERS] : []);
