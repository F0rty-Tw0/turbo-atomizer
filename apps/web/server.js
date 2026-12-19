const fs = require('node:fs');
const http = require('node:http');
const page = fs.readFileSync(`${__dirname}/dist/index.html`);

http
  .createServer((_request, response) => {
    response.setHeader('content-type', 'text/html');
    response.end(page);
  })
  .listen(4173, () => console.log('ready'));
