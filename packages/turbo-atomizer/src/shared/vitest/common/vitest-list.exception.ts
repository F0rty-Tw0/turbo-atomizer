import { RunnerListException } from '../../runner/common/runner-list.exception.ts';

export class VitestListException extends RunnerListException {
  public constructor(details: string, stderrTail: string, options?: ErrorOptions) {
    super(`reading the vitest config failed: ${details}\n${stderrTail}`, stderrTail, options);
    this.name = 'VitestListException';
  }
}
