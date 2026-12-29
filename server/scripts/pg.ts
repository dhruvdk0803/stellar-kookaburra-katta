// Starts or stops the portable PostgreSQL on this computer.
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const home = process.env.PG_HOME;
const action = process.argv[2];
if (!home || !['start', 'stop', 'status'].includes(action ?? '')) {
  console.error('Usage: npm run pg:start | pg:stop   (PG_HOME must be set in server/.env)');
  process.exit(1);
}
const run = (...args: string[]) =>
  spawnSync(path.join(home, 'pgsql/bin/pg_ctl'), ['-D', path.join(home, 'data'), ...args], { stdio: 'ignore', windowsHide: true }).status;

const running = run('status') === 0;
if (action === 'status' || (action === 'start') === running) console.log(running ? 'PostgreSQL is running.' : 'PostgreSQL is stopped.');
else if (action === 'start') {
  // After the computer was switched off, PostgreSQL first checks its files. On a
  // hard drive that takes a minute or two, and giving up early looks like a fault.
  console.log('Starting PostgreSQL. After a shutdown this can take a minute or two…');
  const ok = run('start', '-w', '-t', '240', '-l', path.join(home, 'data/startup.log')) === 0;
  console.log(ok ? 'PostgreSQL started.' : `PostgreSQL did not start. See ${path.join(home, 'data/startup.log')}`);
  process.exit(ok ? 0 : 1);
} else console.log(run('stop', '-m', 'fast', '-w') === 0 ? 'PostgreSQL stopped.' : 'PostgreSQL did not stop.');
