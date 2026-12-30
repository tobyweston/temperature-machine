# Modernisation plan (December 2026)

## Goals

1. Run on a current, supported stack.
2. Keep working on a resource-constrained Pi (Zero: ARMv6, 512MB).
3. **Keep the download and installed package small.** Proposed target: 10MB or less, which is what ProGuard
   achieved in 2018. Today it is about 41MB.
4. Keep existing data, config files and the HTTP API working.

## Plan

| Phase | Work | Done when |
|---|---|---|
| 1. Stack upgrade | Scala 3.3, Java 11, current libraries (details below) | **Done**, tested on macOS only |
| 2. Prove it on a Pi | Install on a Zero with Java 11; measure start-up, memory, graph rendering; confirm which Pi models are in use | Runs for a week with real sensors |
| 3. Security | Turn off unauthenticated JMX (`application.ini`, `start.sh`); decide whether the API needs any protection; fix `/log` with negative UTC offsets | No open management port |
| 4. Package size | See below | Package meets the target and passes a smoke test |
| 5. Tools rethink | Decide on storage and the web stack before spending long on shrinking them; see below | Decisions recorded here |
| 6. Build and release | Replace Travis; fix `start.sh`, `deploy.sh` and the release script; sort out how Java 11 gets onto the Pi | A release can be built and installed from scratch |
| 7. Docs site | GitHub Pages in place of the lapsed domain; update user docs for Java 11 | Site live on `github.io` |
| 8. Web UI | `temperature-machine-ui` (React 15, not yet reviewed), then rebuild the bundled app | Reviewed and planned separately |

Phases 3 and 4 don't depend on the Pi trial and can start now. The lapsed custom domain (phase 7) can be
removed from GitHub Pages settings at any time.

## Package size

Library jars are about 38MB of the total and our own jar 3MB. The largest are `cats-core` (6.8MB),
`scala-library` (5.7MB), `http4s-core` (3.4MB), `log4j-core` (1.9MB) and `circe-core` (1.8MB).

Try in this order, measuring the `.deb` after each:

1. Drop what ships but isn't needed. The web app's JavaScript source map alone is 7.1MB uncompressed, inside
   our own jar; the script it describes is 1.0MB.
2. ProGuard again, with a current version (see the note below). Likely the largest saving.
3. Lighter dependencies, for example a smaller logging library than log4j (`/log` parses its output).
4. If updates still cost too much, package the rarely changing libraries separately from the app.

The Java runtime is a separate, larger download that this target doesn't cover.

## Tools rethink

### Storage: keep the round robin database, or change?

Today readings go into one fixed-size rrd4j file. It never grows, but it keeps 30-second readings for a day, hourly
averages for a week and two-hourly averages for a month, then discards them. The list of hosts and the limit of five
sensors per host are fixed when the file is created.

Sizes and builds checked on 30 December 2026:

| Option | Fit for a Pi Zero (ARMv6, 512MB) | Adds | Gains | Costs |
|---|---|---|---|---|
| rrd4j (today) | Works | Nothing (0.8MB, already included) | Fixed size, no upkeep | A month of history, averaged; awkward to add hosts |
| SQLite, inside the app | Its Java library includes an ARMv6 build | 12MB as published; under 1MB if only the ARMv6 build is kept | Years of history, any number of hosts, ordinary queries | We write the averaging, clean-up and migration; more SD card writes unless batched |
| InfluxDB 2 or 3 on the Pi | No: InfluxData doesn't publish 32-bit builds of 2, and its Pi guide for 3 uses 64-bit | A separate service | Queries, retention rules, Grafana | Needs a newer Pi; another service to run |
| VictoriaMetrics on the Pi | Unproven: has a 32-bit ARM build, not confirmed for ARMv6 | 13MB service | As Influx, and accepts Influx's write format | Another service sharing 512MB |
| Influx or similar on another machine | Works: the Pi only sends readings | Little | Long history and Grafana without loading the Pi | Needs an always-on machine |

**Recommendation:** don't run a time series server on the Pi. Keep rrd4j if a month of history is enough. If longer
history is wanted, move to SQLite. For Grafana-style dashboards, add an optional export to a server elsewhere.
A home's worth of sensors is a small amount of data: one sensor every 30 seconds is about a million rows a year.

This was explored before: the `73_influx` branch (2018-2019) has notes and a spike. It relied on the old InfluxDB 1.0
package from the Raspberry Pi repositories.

**To decide:** is more than a month of history wanted, and is there an always-on machine other than the Pi?

### Everything else

The library jars split roughly as follows, so storage makes little difference to size and the web stack makes most of it:

| Part | Size | Alternative | View |
|---|---|---|---|
| Web and functional libraries (http4s, cats, fs2, circe) | 25MB | A small Java web server and a small JSON library | The biggest saving available, but it rewrites the server and client code. Try ProGuard first |
| Scala runtime | 7MB | Java or Kotlin | Not worth a rewrite; ProGuard should remove much of it |
| Logging (log4j) | 2.4MB | Java's built-in logging, or a smaller library | Worth doing; `/log` parses the output |
| Graph images (rrd4j) | 0.8MB | Draw charts only in the browser | Follows from the storage decision |
| Java itself | Separate download | A native program (Go or Rust) | Smallest and lightest on a Zero, but a complete rewrite. Only if the Pi trial shows Java is too heavy |

Order: Pi trial, then the storage decision, then ProGuard. Replace the web stack only if ProGuard misses the size target.

---

# Stack upgrade notes

## Toolchain

| | Before | After |
|---|---|---|
| Scala | 2.12.7 | 3.3.9 (LTS) |
| sbt | 1.1.1 | 1.13.2 |
| Java to run | 8 only | 11 or newer (bytecode targets 11) |
| http4s | 0.18 (Blaze) | 0.23 (Ember) |
| Effects / streams | cats-effect 0.x, fs2 0.10 | cats-effect 3, fs2 3 |
| Errors | scalaz `\/` | `Either` |
| Config | knobs | Typesafe Config (same `.cfg` format) |
| rrd4j | 2.2.1 | 3.10 (reads existing `.rrd` files) |

Build with JDK 17 and sbt 1.13.2: `sbt test`, `sbt assembly`, `sbt debian:packageBin`.

## Why Java 11

The Pi Zero is ARMv6. Raspberry Pi OS's newer OpenJDK packages don't appear to support it; Azul Zulu 11
is the best documented option. Not tested on a real Pi.

- Before adding or bumping a dependency, check it isn't compiled for a newer Java. `scala-xml` 2.5.0 needs
  17, so it's held at 2.4.0.
- Scala 3.8+ needs JDK 17, hence the 3.3 LTS line.
- To run the tests on Java 11: `sbt 'set Test / javaHome := Some(file("/path/to/jdk11"))' test`

## Behaviour changes

- Files outside `~/.temperature` can no longer be fetched over HTTP (`/../` used to work).
- CSV export dates come from the JDK's newer locale data, e.g. `11/10/2017, 08:13` instead of `11/10/17 08:13`.
- Hosts are listed in name order in `/temperatures`.
- Config error messages are Typesafe Config's.
- The server starts reading its own sensor once HTTP is listening.
- ProGuard is gone, so packages are about 40MB.
- Default JVM heap is 128MB with the serial collector (was 256-512MB).
- `-Xlint` and `-Xfatal-warnings` are off, and the scoverage and scalafix plugins are removed. The build has a
  few deprecation warnings (rrd4j graph API).
- The `.deb` depends on `java11-runtime-headless`. A Zulu tarball install won't satisfy that.

## Checked on macOS (arm64)

- 136 tests pass on Java 11, 17 and 21 (the 11 and 21 runs use a JDK 17 build).
- Old and new servers compared side by side, including a database written by rrd4j 2.2.1.
- Packaged launcher with 8 hosts, 40 sensors and 24h of data in a 128MB heap: no memory errors over a few
  minutes, about 315MB resident.
- The bundled web UI shows live readings and the chart.
- Client mode: discovery and its log server, against a stand-in responder.

## Notes to come back to

### Docs site (sbt-microsites)
A site will probably be needed at some point. `site.sbt` is renamed to `site.sbt.disabled`, so it can't currently
be rebuilt from this branch. The pages are still in `site/`, and the last built copy is on the `gh-pages` branch
(last updated November 2019). Still to decide: whether to upgrade sbt-microsites or move to another generator.

**Decided:** the `temperature-machine.com` domain was allowed to lapse and now redirects to an unrelated site.
Revisit, and look to host on GitHub Pages (`tobyweston.github.io/temperature-machine`) instead. When doing so:

- Remove the custom domain in the repository's Pages settings and the `CNAME` files (`gh-pages` branch and
  `site/src/main/tut/CNAME`), or the GitHub address keeps redirecting to the lapsed domain.
- Set the site's base URL for the `/temperature-machine` path.
- Replace the old domain in the README, `DEVELOPERS.md`, docs, `--help` text, man page, `deploy.sh` and the UI
  (then rebuild the bundled web app).
- Change the maintainer email in `package.sbt`: it is on the old domain, so its new owner could receive that mail.

### ProGuard
Added in April 2018 (#57) to shrink the package from about 40MB to 10MB. Removed in the upgrade to simplify; a
newer version was not tried. It needed keep rules because it stripped classes that were only used at run time
(`TrieMap`, parts of http4s that left the live connections and log pages empty). Revisit if package size matters:
`release_debian_package.sh` pushes each release into the `robotooling` `gh-pages` branch. Any retry needs a smoke
test of the packaged jar, as the unit tests run against unshrunk classes.

