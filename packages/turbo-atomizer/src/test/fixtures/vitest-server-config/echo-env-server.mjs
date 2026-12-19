import { appendFileSync, mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: { port: { type: 'string', default: '0' } } });
const server = createServer((_request, response) => void response.end('ok'));

mkdirSync('.atomizer', { recursive: true });
appendFileSync('.atomizer/starts.log', `${process.pid}\n`);

server.listen(Number(values.port), '127.0.0.1', () => {
  console.log(`from=${process.env.ATOMIZER_FROM_CONFIG}`);
});
