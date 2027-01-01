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

A real server and client together, from their sensors to the web page. It needs [Docker](https://www.docker.com) with
Compose, and takes about 2 minutes. From the top folder, then the `ui` folder:

    sbt assembly
    npm run test:system

Website, from the `site` folder:

    npm ci
    npm test

GitHub runs all of these when you push.

## Start-up time

Java spends most of a cold start on a Pi Zero loading our classes. So a few minutes after an install or upgrade, the
service saves that work to an archive in `~/.cache/temperature-machine` (as the `pi` user), and later starts use it. The
first start after an install or upgrade is still a slow one.

It's all in `packaging/class-archive.sh`, which becomes part of the launcher script. It only applies to the installed
service using our own Java, not to `sbt stage`. Pis with 256MB of memory go without. The archive is safe to delete: the next start makes a new one.

## Releasing

`release_debian_package.sh` builds and signs the packages, tags the release and publishes it to
[robotooling.com](https://robotooling.com), where people's Pis will be offered it straight away.

### Setup

- `brew install aptly gnupg`, plus sbt, Node and Docker (running).
- The private signing key, `00258F48226612AE`, in your `gpg` keyring, and its passphrase. Check both with:

      export GPG_TTY=$(tty); echo test | gpg --clearsign -u 00258F48226612AE

### Release

1. Set the new version in `version.sbt`, commit and push. It releases what's on GitHub's `master`, not your working folder.
2. Run it with the matching tag:

       ./release_debian_package.sh v2.3

3. It runs the tests and builds everything, then lists what it's about to release. Type the tag to go ahead. Nothing is
   pushed before that, so you can stop there, or run it again if something fails.
4. It waits for the release to appear on the site, for both [new and older
   installs](https://github.com/tobyweston/robotooling/tree/gh-pages#the-debian-repository-has-two-addresses-publish-both).
5. Run `git pull`, then write up the release on [GitHub](https://github.com/tobyweston/temperature-machine/releases).

There are two packages: `temperature-machine`, and the Java it runs on, `temperature-machine-jre` (see
`packaging/java-runtime`). The Java one is only built when its version is new. If you change how it's built, raise its
`PACKAGE_REVISION`.
