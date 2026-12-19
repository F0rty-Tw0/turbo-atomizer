export const failExec = (message: string): number => {
  process.stderr.write(`turbo-atomizer exec: ${message}\n`);

  return 1;
};
