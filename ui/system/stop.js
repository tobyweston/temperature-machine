import {execFileSync} from 'node:child_process';

export default () => execFileSync('system/compose.sh', ['down', '--volumes', '--timeout', '2'], {stdio: 'ignore'});
