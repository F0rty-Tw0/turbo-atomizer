import type { Runner } from './runner.type.ts';

export class RunnerMissingException extends Error {
  public readonly packageDir: string;
  public readonly packageName: Runner['packageName'];

  public constructor(packageName: Runner['packageName'], packageDir: string, options?: ErrorOptions) {
    super(`${packageName} is not installed in ${packageDir}; add it to the package's devDependencies.`, options);
    this.name = 'RunnerMissingException';
    this.packageDir = packageDir;
    this.packageName = packageName;
  }
}
