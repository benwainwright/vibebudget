type Construct = Parameters<typeof Reflect.construct>;

const TEST_DAY = '2026-12-27T12:00:00Z';

const realNow = Date.now;
const shift = Date.parse(TEST_DAY) - realNow();

Date.now = () => realNow() + shift;

const SteadyDate = new Proxy(Date, {
  construct: (...[target, given, newTarget]: Construct) =>
    Reflect.construct(target, given.length === 0 ? [Date.now()] : given, newTarget) as Date,
});

Object.defineProperty(globalThis, 'Date', {
  value: SteadyDate,
  writable: true,
  configurable: true,
});
