import { notifySuccess } from '#src/notify/notify.ts';

export const sayRuleAdded = (name: string) => {
  notifySuccess(`Added the rule ${name}`);
};

export const sayScheduleAdded = (name: string) => {
  notifySuccess(`Added the scheduled payment ${name}`);
};
