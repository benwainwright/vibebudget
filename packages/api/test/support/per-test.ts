import { beforeEach } from 'bun:test';

export function perTest<Values extends object>(prepare: () => Values | Promise<Values>): Values {
  const values = {} as Values;
  beforeEach(async () => {
    Object.assign(values, await prepare());
  });
  return values;
}
