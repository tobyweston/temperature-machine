import {defineConfig} from 'vite';

// `npm start` proxies the API to a real temperature-machine, or to `npm run mock`
const server = process.env.TEMPERATURE_MACHINE || 'http://localhost:11900';

export default defineConfig({
  oxc: {jsx: {runtime: 'automatic', importSource: 'preact'}},
  build: {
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
      '^/(temperature|connections|log|version)': {target: server}
    }
  }
});
