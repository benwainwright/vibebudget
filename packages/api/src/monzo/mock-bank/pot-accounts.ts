export const buildPotAccountId = (potId: string): string => `acc_${potId}`;

export const buildPotMove = (potId: string) => ({ pot_id: potId, pot_account_id: buildPotAccountId(potId) });
