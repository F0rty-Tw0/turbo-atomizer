/** A test tool that could not list its spec files or describe its config; each runner throws its own subclass. */
export class RunnerListException extends Error {
  public readonly stderrTail: string;

  public constructor(message: string, stderrTail: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'RunnerListException';
    this.stderrTail = stderrTail;
  }
}
