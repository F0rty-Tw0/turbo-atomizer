/** A file task's hold on the shared servers: `env` for its Playwright run, and `release` to let them go idle. */
export type ServerLease = {
  readonly env: Record<string, string>;
  readonly release: () => void;
};
