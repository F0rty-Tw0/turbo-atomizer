import { writeFileSync } from 'node:fs';

export default class MarkerReporter {
  public onTestRunEnd(): void {
    writeFileSync('reporter-ran', '');
  }
}
