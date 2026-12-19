import type { Reporter, Vitest } from 'vitest/node';

/** Ends watch mode after the first run the way the `q` key does, which needs a terminal. */
export default class QuitReporter implements Reporter {
  private vitest: Vitest | undefined;

  public onInit(vitest: Vitest): void {
    this.vitest = vitest;
  }

  public onWatcherStart(): void {
    void this.vitest?.exit(true);
  }
}
