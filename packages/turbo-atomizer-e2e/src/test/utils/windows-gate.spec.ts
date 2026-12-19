import { describe, expect, it } from 'vitest';

import { onlyExitedProcesses } from './windows-gate.spec.util.ts';

const EXITED_CHILD =
  'ERROR: The process with PID 10540 (child process of PID 9776) could not be terminated.\r\nReason: There is no running instance of the task.\r\n';

const UNSUPPORTED_CHILD =
  'ERROR: The process with PID 10542 (child process of PID 9776) could not be terminated.\r\nReason: The operation attempted is not supported.\r\n';

const DENIED_CHILD =
  'ERROR: The process with PID 10541 (child process of PID 9776) could not be terminated.\r\nReason: Access is denied.\r\n';

describe('FEATURE: Windows gate utils', (): void => {
  describe('GIVEN the stderr of a failed taskkill /T', (): void => {
    it('WHEN a child exited before taskkill reached it THEN only exited processes failed', (): void => {
      const isOnlyExited = onlyExitedProcesses(EXITED_CHILD);

      expect(isOnlyExited).toBe(true);
    });

    it('WHEN taskkill calls an exited child an unsupported operation THEN only exited processes failed', (): void => {
      const isOnlyExited = onlyExitedProcesses(`${EXITED_CHILD}${UNSUPPORTED_CHILD}`);

      expect(isOnlyExited).toBe(true);
    });

    it('WHEN one child was an unsupported operation and another could not be killed THEN the failure is real', (): void => {
      const isOnlyExited = onlyExitedProcesses(`${UNSUPPORTED_CHILD}${DENIED_CHILD}`);

      expect(isOnlyExited).toBe(false);
    });

    it('WHEN another child could not be killed THEN the failure is real', (): void => {
      const isOnlyExited = onlyExitedProcesses(`${EXITED_CHILD}${DENIED_CHILD}`);

      expect(isOnlyExited).toBe(false);
    });

    it('WHEN the root pid was not found THEN the failure is real', (): void => {
      const isOnlyExited = onlyExitedProcesses('ERROR: The process "9776" not found.\r\n');

      expect(isOnlyExited).toBe(false);
    });

    it('WHEN stderr is empty THEN the failure is real', (): void => {
      const isOnlyExited = onlyExitedProcesses('');

      expect(isOnlyExited).toBe(false);
    });
  });
});
