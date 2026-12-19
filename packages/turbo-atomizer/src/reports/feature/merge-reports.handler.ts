import type { RunnerEntries } from '../../shared/runner/common/runner.type.ts';
import { mergeReports } from '../domain-logic/merge-reports.ts';

const mergePackage = async (packageDir: string, entries: RunnerEntries): Promise<number> => {
  try {
    return await mergeReports(packageDir, entries);
  } catch (error) {
    process.stderr.write(`turbo-atomizer merge-reports: ${packageDir}: ${String(error)}\n`);

    return 1;
  }
};

/** Merges each package in turn, so one broken package still lets the others report; non-zero if any merge is. */
export const mergeReportsHandler = async (packageDirs: string[], entries: RunnerEntries): Promise<number> => {
  let exitCode = 0;

  for (const packageDir of packageDirs) {
    const packageExitCode = await mergePackage(packageDir, entries);

    if (packageExitCode !== 0) exitCode = packageExitCode;
  }

  return exitCode;
};
