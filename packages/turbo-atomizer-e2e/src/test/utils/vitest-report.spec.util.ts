import { existsSync } from 'node:fs';
import { readFile, readdir, realpath } from 'node:fs/promises';
import { join, relative } from 'node:path';

import { vitestJsonReportSchema } from '../common/vitest-report.schema.ts';

type ReportedFile = {
  readonly path: string;
  readonly testNames: string[];
};

const SLUGS_DIR = '.atomizer';

const REPORT_NAME = 'report.json';

/**
 * The path of `file` from `packageDir`, with `/`. Both sides are resolved first: macOS links its temp dir, Windows may give it
 * as a short name (`RUNNER~1`), and vitest reports the real path.
 */
const packagePathOf = async (file: string, packageDir: string): Promise<string> => {
  const realFile = await realpath(file);
  const realDir = await realpath(packageDir);

  return relative(realDir, realFile).replaceAll('\\', '/');
};

const readReport = async (reportPath: string, packageDir: string): Promise<ReportedFile[]> => {
  const text = await readFile(reportPath, 'utf8');
  const raw: unknown = JSON.parse(text);
  const report = vitestJsonReportSchema.parse(raw);
  const files: ReportedFile[] = [];

  for (const { assertionResults, name } of report.testResults) {
    const path = await packagePathOf(name, packageDir);
    const testNames = assertionResults.map((assertion): string => assertion.fullName);

    files.push({ path, testNames });
  }

  return files;
};

const testsOf = (file: ReportedFile): string[] => file.testNames.map((testName): string => `${file.path} > ${testName}`);

/** Tests of a vitest JSON report as `<path relative to the test package> > <full name>`, sorted; a test listed twice stays twice. */
export const reportedTests = async (reportPath: string, packageDir: string): Promise<string[]> => {
  const files = await readReport(reportPath, packageDir);

  return files.flatMap(testsOf).toSorted();
};

/** Spec files of a vitest JSON report, relative to the test package, sorted; a file listed twice stays twice. */
export const reportedFiles = async (reportPath: string, packageDir: string): Promise<string[]> => {
  const files = await readReport(reportPath, packageDir);

  return files.map((file): string => file.path).toSorted();
};

/** The spec files in the report of each file task: one entry per folder of `<packageDir>/.atomizer` that has a `report.json`. */
export const slugReportFiles = async (packageDir: string): Promise<string[][]> => {
  const slugsDir = join(packageDir, SLUGS_DIR);
  const slugs = await readdir(slugsDir);
  const reportPaths = slugs.map((slug): string => join(slugsDir, slug, REPORT_NAME)).filter(existsSync);

  return Promise.all(reportPaths.map(async (reportPath): Promise<string[]> => reportedFiles(reportPath, packageDir)));
};
