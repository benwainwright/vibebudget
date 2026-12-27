const APP_CODE = /(?:^|\/)(packages\/\w+\/src\/[^?]+\.tsx?)$/;
const SERVED_FROM_WEB_PACKAGE = /^\/src\//;
const NOT_APP_CODE = [
  /\.d\.ts$/,
  /\/src\/(?:main|server|vercel|mock-bank-server)\.tsx?$/,
  /\/mock-bank\//,
];

export const isMeasured = (file: string): boolean =>
  APP_CODE.test(file) && NOT_APP_CODE.every((pattern) => !pattern.test(file));

export function findSourceFile(url: string): string | undefined {
  const { pathname } = new URL(url);
  const path = SERVED_FROM_WEB_PACKAGE.test(pathname) ? `packages/web${pathname}` : pathname;
  const file = APP_CODE.exec(path)?.[1];
  return file !== undefined && isMeasured(file) ? file : undefined;
}
