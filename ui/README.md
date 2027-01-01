# Temperature Machine UI

A reactive UI for the [temperature-machine](../README.md), to display temperatures from multiple sensors in multiple rooms. Built around the Raspberry Pi and [DS18B20](https://www.maximintegrated.com/en/products/analog/sensors-and-sensor-interface/DS18B20.html) temperature sensor.

It runs on whatever the temperature-machine runs on, often a Raspberry Pi Zero, so it's kept small: about 40 KB
compressed, no web fonts or other outside requests, and charts are drawn in the browser.

- **Overview**: each room's temperature now, over one chart of 24 hours, 7 days or 30 days
- **Dense**: everything in one table, with a row for every sensor
- **Room**: click any room, then any of its sensors
- **System**: connected machines and anything wrong with them, the timezone, and CSV export
- **Machine**: click any machine for its hardware, system, memory and disk, how often its sensors fail, and its log

Drag across a chart to zoom in and double-click to zoom out.

With an older server that doesn't export 7 and 30 days as data, those appear as images it has drawn.
[BACKEND.md](BACKEND.md) covers that, and what it would take to keep years of history.

## Browsers

Chrome 87, Edge 88, Firefox 78 and Safari 14.1 (iOS 14.5), or newer. `build.target` in `vite.config.js` sets this. The tests
run in a current Chromium only, so the older ones are a target, not something that's tested.

## Development

The UI has its own build and is separate from the backend's, so run everything here from the `ui` folder. You'll need
Node 22 or newer.

    npm install
    npm run mock
    npm start

Then go to [http://localhost:3000](http://localhost:3000). `npm run mock` is a stand-in server with invented
readings; run it in its own terminal. It has a few options:

    npm run mock -- --rooms 9 --long-history

To use a real temperature-machine instead:

    TEMPERATURE_MACHINE=http://192.168.1.10:11900 npm start

It's built with [Preact](https://preactjs.com), [uPlot](https://github.com/leeoniya/uPlot) and [Vite](https://vite.dev).

## Build

    npm run build

The result goes in `build`, which isn't committed. You don't need to run this for a release: the backend's
`sbt debian:packageBin` and `sbt assembly` build the UI and add it to the package (see `ui.sbt`).

## Testing

The first time, install the packages and the browser that [Playwright](https://playwright.dev) uses (about 190 MB, kept
outside the project). Install the browser again after updating Playwright. Packaging doesn't need it.

    npm ci
    npx playwright install --only-shell chromium

Then run everything:

    npm test

Or part of it:

    npm run test:unit                     # the calculations in src/model.js and src/format.js; no browser needed
    npm run test:e2e                      # build the UI, then run the browser tests in e2e
    npx playwright test -g "dense view"   # browser tests by name, against the last build

The browser tests start the mock server themselves, on port 11911, so a mock or real temperature-machine on 11900 isn't
in the way. To test against the real backend, in containers, run `sbt assembly` from the top folder and then, here:

    npm run test:system

When a browser test fails, it prints a command to open a recording of it, like this one:

    npx playwright show-trace test-results/<test>/trace.zip
