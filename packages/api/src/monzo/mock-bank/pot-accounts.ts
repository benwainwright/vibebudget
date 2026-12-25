export const potAccountId = (potId: string): string => `acc_${potId}`;

export const potMove = (potId: string) => ({ pot_id: potId, pot_account_id: potAccountId(potId) });
