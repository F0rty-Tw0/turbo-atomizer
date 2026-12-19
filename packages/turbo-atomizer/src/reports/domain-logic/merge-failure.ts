export const failMerge = (packageDir: string, message: string): number => {
  process.stderr.write(`turbo-atomizer merge-reports: ${packageDir}: ${message}\n`);

  return 1;
};
