import type { Runner } from '../../shared/runner/common/runner.type.ts';
import type { ServerLease } from '../../shared/server/common/server-lease.type.ts';

export type ExecDeps = {
  /** Raw `TURBO_ATOMIZER_ARGS`; `undefined` when unset. */
  readonly atomizerArgs: string | undefined;
  readonly ensureServer: (packageDir: string, configFile: string) => Promise<ServerLease>;
  readonly runner: Runner;
};
