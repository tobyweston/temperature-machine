import {defineConfig} from 'cypress';

export default defineConfig({
  allowCypressEnv: false,
  screenshotOnRunFailure: false,
  e2e: {baseUrl: 'http://localhost:11911', supportFile: false}
});
