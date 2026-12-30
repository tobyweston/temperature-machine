// Runs Cypress against the production build, served by the mock on its own port.
import {spawn} from 'node:child_process';
import {once} from 'node:events';

const mock = spawn(process.execPath, ['mock/server.js', '--port', '11911'], {stdio: ['ignore', 'pipe', 'inherit']});
await once(mock.stdout, 'data');
const cypress = spawn('cypress', ['run', ...process.argv.slice(2)], {stdio: 'inherit'});
const [code] = await once(cypress, 'exit');
mock.kill();
process.exit(code ?? 1);
