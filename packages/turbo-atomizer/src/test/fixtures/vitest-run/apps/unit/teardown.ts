export default (): (() => void) => {
  return () => console.log('TEARDOWN');
};
