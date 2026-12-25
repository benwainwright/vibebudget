import type { Pot, PotPlan, PotSettings } from '@budget/core';
import type { PotTransferRecord } from '#src/repository/shared.ts';

export interface PotAccount {
  id: string;
  name: string;
}

export interface PotStatus {
  settings: PotSettings;
  accounts: PotAccount[];
  pots: Pot[];
  plan: PotPlan | null;
  error: string | null;
  recent: PotTransferRecord[];
}

export interface PotGroup {
  accountId: string;
  accountName: string;
  pots: Pot[];
  error: string | null;
}

export interface PotList {
  accounts: PotGroup[];
  hiddenPotIds: string[];
}

export interface PotSyncResult {
  live: boolean;
  busy?: boolean;
  plan: PotPlan | null;
  made: PotTransferRecord[];
}

export interface PaymentMade {
  accountId: string;
  importId: string;
  potId: string | null;
}
