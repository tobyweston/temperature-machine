# Temperature Machine UI

A reactive UI for the [temperature-machine](../README.md), to display temperatures from multiple sensors in multiple rooms. Built around the Raspberry Pi and [DS18B20](https://www.maximintegrated.com/en/products/analog/sensors-and-sensor-interface/DS18B20.html) temperature sensor.

It runs on whatever the temperature-machine runs on, often a Raspberry Pi Zero, so it's kept small: about 40 KB
compressed, no web fonts or other outside requests, and charts are drawn in the browser.

- **Overview**: each room's temperature now, over one chart of 24 hours, 7 days or 30 days
- **Dense**: everything in one table, with a row for every sensor
- **Room**: click any room, then any of its sensors
- **System**: connected machines, their versions and logs, the timezone, and CSV export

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

    npm test

This runs the unit tests, then builds the UI and runs the [Playwright](https://playwright.dev) tests in `e2e` against it
and the mock server. The first time, and after updating Playwright, download the browser it uses (about 190 MB):

    npx playwright install --only-shell chromium

Packaging doesn't need that browser.
