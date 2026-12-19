export default class WrongReporter {
  public onTestRunEnd(): void {
    console.log('WRONG REPORTER');
  }
}
