export interface FeatureArea {
  name: string;
  phrases: string[];
  specs: string[];
}

export const WHOLE_APP_SPECS = ['e2e/journey.spec.ts'];

export const FEATURE_AREAS: FeatureArea[] = [
  {
    name: 'accounts',
    phrases: ['account', 'accounts page', 'link bank', 'bank callback', 'linking', 'monzo client form'],
    specs: ['e2e/accounts.spec.ts'],
  },
  {
    name: 'auto budget',
    phrases: ['auto budget', 'autobudget', 'auto budgeter'],
    specs: ['e2e/budget.spec.ts', 'e2e/monzo-live.spec.ts'],
  },
  {
    name: 'budget',
    phrases: ['budget page', 'src budget', 'routes budget', 'repository budget', 'move page', 'assignment', 'target', 'snooze', 'history'],
    specs: ['e2e/budget.spec.ts'],
  },
  {
    name: 'categories',
    phrases: [
      'routes category',
      'repository category',
      'budget category',
      'budget group',
      'category editor',
      'category edit',
      'category deletion',
      'sortable',
    ],
    specs: ['e2e/budget-categories.spec.ts'],
  },
  {
    name: 'categorising',
    phrases: ['categorise', 'category picker', 'category choice', 'category select', 'recent', 'recent transaction'],
    specs: ['e2e/phone.spec.ts', 'e2e/transactions.spec.ts'],
  },
  { name: 'covering', phrases: ['cover', 'cover page', 'warning'], specs: ['e2e/cover.spec.ts'] },
  {
    name: 'data and access',
    phrases: ['data page', 'routes data', 'data transfer', 'access', 'access token'],
    specs: ['e2e/data-and-pots.spec.ts'],
  },
  { name: 'database', phrases: ['drizzle', 'src db', 'database', 'migration'], specs: ['e2e/journey.spec.ts'] },
  {
    name: 'entering by hand',
    phrases: [
      'hand entry',
      'hand entered',
      'add transaction page',
      'typed in',
      'split',
      'split editor',
      'pairing',
      'pending pair',
      'pair order',
    ],
    specs: ['e2e/hand-entry.spec.ts'],
  },
  {
    name: 'home and reports',
    phrases: ['home', 'dashboard', 'forecast', 'report', 'payee report', 'money age', 'budget balance'],
    specs: ['e2e/home-and-reports.spec.ts'],
  },
  {
    name: 'Monzo',
    phrases: ['monzo', 'mock bank', 'bank job', 'bank service', 'bank watch', 'webhook', 'cron', 'quick sync', 'pending', 'settle', 'push'],
    specs: ['e2e/monzo-live.spec.ts'],
  },
  { name: 'payees', phrases: ['payee', 'payees page', 'payee field', 'similar'], specs: ['e2e/data-and-pots.spec.ts'] },
  {
    name: 'pots',
    phrases: ['pot', 'pot page', 'pots page', 'pots nav', 'pots panel', 'pot sync', 'pot sync notice', 'spent pot'],
    specs: ['e2e/data-and-pots.spec.ts', 'e2e/monzo-live.spec.ts'],
  },
  {
    name: 'rules',
    phrases: ['rule', 'rules page', 'automation', 'explain', 'why category', 'condition', 'matching', 'match preview'],
    specs: ['e2e/rules.spec.ts'],
  },
  { name: 'scenarios', phrases: ['scenario'], specs: ['e2e/scenarios.spec.ts'] },
  {
    name: 'schedules',
    phrases: [
      'schedule',
      'scheduled',
      'recurring',
      'coming up',
      'upcoming',
      'overdue',
      'change payment',
      'src payment',
      'repeat',
      'frequency',
      'detect',
    ],
    specs: ['e2e/scheduled.spec.ts'],
  },
  {
    name: 'search',
    phrases: ['core src query', 'query input', 'query editor', 'query value', 'search', 'fuzzy'],
    specs: ['e2e/search.spec.ts'],
  },
  { name: 'statements', phrases: ['statement', 'statement form', 'import'], specs: ['e2e/statement.spec.ts'] },
  { name: 'transactions', phrases: ['transaction', 'transfer', 'bulk', 'activity', 'ledger'], specs: ['e2e/transactions.spec.ts'] },
  { name: 'users', phrases: ['user', 'users page', 'people', 'auth', 'password', 'login', 'sign in'], specs: ['e2e/users.spec.ts'] },
];
