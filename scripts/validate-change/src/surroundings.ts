export const describeSurroundings = (now: Date, installedPackages: string): string =>
  JSON.stringify([
    process.version,
    process.platform,
    process.arch,
    new Intl.DateTimeFormat().resolvedOptions().timeZone,
    now.toDateString(),
    installedPackages,
  ]);
