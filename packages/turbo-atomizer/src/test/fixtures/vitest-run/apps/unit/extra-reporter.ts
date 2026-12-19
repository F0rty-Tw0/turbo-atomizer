export default class ExtraReporter {
  public onTestRunEnd(): void {
    console.log('EXTRA');
  }
}
