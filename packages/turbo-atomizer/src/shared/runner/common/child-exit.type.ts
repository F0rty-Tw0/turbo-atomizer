/** How a child process ended: with a code, or by a signal. */
export type ChildExit = {
  readonly code: number | null;
  readonly signal: NodeJS.Signals | null;
};
