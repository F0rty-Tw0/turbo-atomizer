import { appendFileSync } from 'node:fs';

export default (): void => {
  const logFile = process.env.ATOMIZER_FIXTURE_SETUP_LOG;

  if (logFile !== undefined) appendFileSync(logFile, 'setup\n');
};
