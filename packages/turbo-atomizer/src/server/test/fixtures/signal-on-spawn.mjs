import childProcess from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';

// Preloaded with `--import`: SIGTERM arrives inside the `spawn()` of the web server, before the code after it runs.
const { spawn } = childProcess;

childProcess.spawn = (command, ...rest) => {
  const child = spawn(command, ...rest);

  if (command.includes('static-server')) {
    appendFileSync('.atomizer/starts.log', `${child.pid}\n`);
    process.kill(process.pid, 'SIGTERM');
  }

  return child;
};

syncBuiltinESMExports();
