import { notifySuccess } from '#src/notify/notify.ts';

export const announceRuleAdded = (name: string) => {
  notifySuccess(`Added the rule ${name}`);
};

export const announceScheduleAdded = (name: string) => {
  notifySuccess(`Added the scheduled payment ${name}`);
};
