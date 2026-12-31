# Developer's README

See [Hacking](http://temperature-machine.com/docs/hacking.html).

- The backend is built with sbt: `sbt test`. It doesn't need Node.
- The web UI is in [ui](ui/README.md), with its own build. It needs Node 22 or newer.
- `sbt debian:packageBin` and `sbt assembly` build the UI and include it in the package.
