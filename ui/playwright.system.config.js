import {globSync, statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {defineConfig, devices} from '@playwright/test';

// Runs against a real server and client, from the last `sbt assembly`, in containers
const target = fileURLToPath(new URL('../target/', import.meta.url));
const [jar] = globSync(`${target}scala-*/temperature-machine-*.jar`).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs);
if (!jar) throw new Error('Nothing to test. Run `sbt assembly` first, from the top folder.');
process.env.JAR = jar;

const baseURL = 'http://localhost:11921';

export default defineConfig({
  testDir: 'system',
  timeout: 4 * 60_000, // history isn't exported until 100 seconds after the server starts
  forbidOnly: !!process.env.CI,
  use: {baseURL, trace: 'retain-on-failure'},
  projects: [{name: 'chromium', use: devices['Desktop Chrome']}],
  globalTeardown: './system/stop.js',
  webServer: {
    command: 'exec system/compose.sh up --force-recreate --renew-anon-volumes',
    url: 'http://localhost:11922/version', // the client, which starts last
    timeout: 3 * 60_000,
    gracefulShutdown: {signal: 'SIGTERM', timeout: 15_000}, // stops the containers, even if they never started properly
    stdout: process.env.CI ? 'pipe' : 'ignore'
  }
});
