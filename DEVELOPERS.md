# Developer's README

See also [Hacking](https://tobyweston.github.io/temperature-machine/docs/hacking.html).

| | Folder | Needs |
|---|---|---|
| Backend | `src` | JDK 17 and sbt |
| Web UI | [ui](ui/README.md) | Node 22 or newer |
| Website | [site](site/README.md) | Node 22 or newer |

Each has its own build. The backend compiles, runs and tests without Node, but packaging it needs Node too:
`sbt debian:packageBin` and `sbt assembly` build the UI and include it.

## Testing

Backend, from the top folder:

    sbt test

Web UI, from the `ui` folder. The browser tests use [Playwright](https://playwright.dev), which needs its own browser
(about 190 MB), so the first time:

    npm ci
    npx playwright install --only-shell chromium

Then:

    npm test

See the [UI's README](ui/README.md#testing) for running part of it, and what to do when a test fails.

Website, from the `site` folder:

    npm ci
    npm test

Nothing runs these automatically yet, so run them before pushing.
