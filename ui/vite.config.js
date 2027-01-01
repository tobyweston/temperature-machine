import {defineConfig} from 'vite';

// `npm start` proxies the API to a real temperature-machine, or to `npm run mock`
const server = process.env.TEMPERATURE_MACHINE || 'http://localhost:11900';

export default defineConfig({
  oxc: {jsx: {runtime: 'automatic', importSource: 'preact'}},
  build: {
    // The oldest browsers we support, from 2020-21. This only converts syntax: check anything newer in the browser's
    // own API or CSS (these are the first with `gap` in flex layouts, which the UI relies on).
    target: ['chrome87', 'edge88', 'firefox78', 'safari14.1'],
    // the backend's packaging (ui.sbt) adds everything in `build` to the jar
    outDir: 'build',
    assetsDir: 'static',
    manifest: 'asset-manifest.json',
    rolldownOptions: {output: {
      entryFileNames: 'static/js/main.[hash].js',
      assetFileNames: ({names}) => names[0]?.endsWith('.css') ? 'static/css/main.[hash][extname]' : 'static/media/[name].[hash][extname]'
    }},
    sourcemap: false
  },
  server: {
    port: 3000,
    proxy: {
      '^/temperatures/live': {target: server.replace(/^http/, 'ws'), ws: true},
      '^/(temperature|connections|log|version|machine)': {target: server}
    }
  }
});
