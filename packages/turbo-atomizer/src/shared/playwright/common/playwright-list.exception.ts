import { RunnerListException } from '../../runner/common/runner-list.exception.ts';

export class PlaywrightListException extends RunnerListException {
  public constructor(details: string, stderrTail: string, options?: ErrorOptions) {
    super(`playwright test --list failed: ${details}\n${stderrTail}`, stderrTail, options);
    this.name = 'PlaywrightListException';
  }
}
