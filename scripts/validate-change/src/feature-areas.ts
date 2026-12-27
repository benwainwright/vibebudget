export interface FeatureArea {
  name: string;
  phrases: string[];
}

export const FEATURE_AREAS: FeatureArea[] = [
  {
    name: 'accounts',
    phrases: ['account', 'accounts page', 'link bank', 'bank callback', 'linking', 'monzo client form'],
  },
  {
    name: 'auto budget',
    phrases: ['auto budget', 'autobudget', 'auto budgeter'],
  },
  {
    name: 'budget',
    phrases: [
      'budget page',
      'src budget',
      'test budget',
      'routes budget',
      'repository budget',
      'move page',
      'assignment',
      'target',
      'snooze',
      'history',
    ],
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
  },
  {
    name: 'categorising',
    phrases: ['categorise', 'category picker', 'category choice', 'category select', 'recent', 'recent transaction'],
  },
  { name: 'covering', phrases: ['cover', 'cover page', 'warning'] },
  {
    name: 'data and access',
    phrases: ['data page', 'routes data', 'data transfer', 'access', 'access token'],
  },
  { name: 'database', phrases: ['drizzle', 'src db', 'test db', 'database', 'migration'] },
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
  },
  {
    name: 'home and reports',
    phrases: ['home', 'dashboard', 'forecast', 'report', 'payee report', 'money age', 'budget balance'],
  },
  {
    name: 'Monzo',
    phrases: ['monzo', 'mock bank', 'bank job', 'bank service', 'bank watch', 'webhook', 'cron', 'quick sync', 'pending', 'settle', 'push'],
  },
  { name: 'payees', phrases: ['payee', 'payees page', 'payee field', 'similar'] },
  {
    name: 'pots',
    phrases: ['pot', 'pot page', 'pots page', 'pots nav', 'pots panel', 'pot sync', 'pot sync notice', 'spent pot'],
  },
  {
    name: 'rules',
    phrases: ['rule', 'rules page', 'automation', 'explain', 'why category', 'condition', 'matching', 'match preview'],
  },
  { name: 'scenarios', phrases: ['scenario'] },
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
      'test payment',
      'repeat',
      'frequency',
      'detect',
    ],
  },
  {
    name: 'search',
    phrases: ['core src query', 'core test query', 'query input', 'query editor', 'query value', 'search', 'fuzzy'],
  },
  { name: 'statements', phrases: ['statement', 'statement form', 'import'] },
  { name: 'transactions', phrases: ['transaction', 'transfer', 'bulk', 'activity', 'ledger'] },
  { name: 'users', phrases: ['user', 'users page', 'people', 'auth', 'password', 'login', 'sign in'] },
];
