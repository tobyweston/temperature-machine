# Modernisation plan (December 2026)

## Goals

1. Run on a current, supported stack.
2. Keep working on a resource-constrained Pi (Zero: ARMv6, 512MB).
3. **Keep the download and installed package small.** Proposed target: 10MB or less. Today it is about
   41MB; the last published release (2.2.1, shrunk with ProGuard) was 16MB.
4. **Seamless upgrade for existing customers.** Someone running the old version upgrades with the usual `apt-get`
   commands and carries on: same history, config, hosts and web address, with nothing to redo by hand.
   This applies to every phase below, and nothing is released until it holds.

## Plan

| Phase | Work | Done when |
|---|---|---|
| 1. Stack upgrade | Scala 3.3, Java 11, current libraries (details below) | **Done**, tested on macOS only |
| 2. Prove it on a Pi | Install on a Zero with Java 11; measure start-up, memory, graph rendering; confirm which Pi models are in use | Runs for a week with real sensors |
| 3. Security | Turn off unauthenticated JMX (`application.ini`, `start.sh`); decide whether the API needs any protection; fix `/log` with negative UTC offsets | No open management port |
| 4. Package size | See below | Package meets the target and passes a smoke test |
| 5. Tools rethink | Decide on storage and the web stack before spending long on shrinking them; see below | Decisions recorded here |
| 6. Build and release | Replace Travis; fix `start.sh`, `deploy.sh` and the release script; sort out how Java 11 gets onto the Pi | A release can be built and installed from scratch |
| 7. Upgrade path | See "Upgrading existing installs" below | A real 2.2.1 install upgrades cleanly, and can be rolled back |
| 8. Docs site | **Done:** live on `github.io`, describing 2.2.1. Left: update it for Java 11 when the new version is released, and replace the old domain elsewhere (see below) | Docs match the new release |
| 9. Web UI | **Done:** rewritten, moved into `ui/` with its history, and built when packaging. Left: archive the old `temperature-machine-ui` repository, and the recommendations in `ui/BACKEND.md` | Old repository archived |

Phases 3 and 4 don't depend on the Pi trial and can start now.

## Package size

Library jars are about 38MB of the total and our own jar 3MB. The largest are `cats-core` (6.8MB),
`scala-library` (5.7MB), `http4s-core` (3.4MB), `log4j-core` (1.9MB) and `circe-core` (1.8MB).

Try in this order, measuring the `.deb` after each:

1. Drop what ships but isn't needed. **Done** for the web app: the new one has no source map or fonts, which took our
   own jar from 3MB to 0.6MB.
2. ProGuard again, with a current version (see the note below). Likely the largest saving.
3. Lighter dependencies, for example a smaller logging library than log4j (`/log` parses its output).
4. If updates still cost too much, package the rarely changing libraries separately from the app.

The Java runtime is a separate, larger download that this target doesn't cover.

## Upgrading existing installs

Known obstacles, from the published package and the current build:

- **Package address:** fixed for now. Older installs use an address that was a 404 from 2019 until 31 December 2026.
  Every release has to publish to both addresses. See "The package repository" below.
- **Signing key (blocker):** a new release has to be signed with the key customers already trust. We have the key, but
  not its passphrase. Without that we need a new key, which everyone who added the old one has to add by hand.
- **Version number:** the build is still 2.2.1, the same as the published release, so `apt` won't offer it. Raise it.
- **Java (blocker):** 2.2.1 depends on `openjdk-8-jdk`; the new version needs Java 11, and no packaged one is known to
  suit a Pi Zero (ARMv6). Azul's Java 11 works: tried on a Zero on 31 December 2026. `packaging/java-runtime` is a
  start on shipping a cut-down copy as our own package. It has to be published alongside the app, and counts towards
  what customers download.
- **Held back by `apt-get upgrade`:** it never installs new packages, so a release that adds a Java package is skipped.
  `apt-get install --only-upgrade temperature-machine`, as our docs say, should be fine. Test both.
- **Raspbian Buster has left the main mirror** (404; still on `legacy.raspbian.org`), so `apt-get update` reports errors
  on those Pis whatever we do, and anything we depend on from Raspbian may not install.
- **The `pi` user:** the service runs as `pi`, which newer Raspberry Pi OS images don't create by default.
- **Edited settings:** check that customers' changes to `application.ini` survive, including old memory settings
  that are too large for a Pi Zero.
- **Mixed versions:** clients and servers won't all be upgraded at once. Old clients must work with a new server and
  the reverse.
- **Data:** the new version reads an old `.rrd` file (checked on macOS). Any move to SQLite must import it
  automatically and keep the original.
- **Scripts using the API:** the CSV date format has changed. Decide whether to restore the old one.
- **Web app:** browsers may hold the old UI for up to a year, as static files are cached that long.
- **Install instructions:** the key server they use needs checking, and links point at the lapsed domain.

### The package repository (robotooling.com)

Checked on 31 December 2026, using the `study` Pi (Buster, version 2.2) and Debian Trixie. The site is up, and the
domain is registered until January 2028. It's served by GitHub Pages from the `gh-pages` branch of `robotooling`.

| Set up with | Result |
|---|---|
| `deb http://robotooling.com/debian ./` (docs before September 2019) | Was a 404: commit `e899615` (1 September 2019) moved to a new layout and deleted the old `Packages` files. **Restored** 31 December 2026 (`0fcef0f`) |
| `deb http://robotooling.com/debian stable temperature-machine` (docs since) | Works on 32-bit, once the key is added |
| The same, on 64-bit Raspberry Pi OS | Nothing offered: only `armhf` is published. The new packages cover it, see below |

To do:

1. **Publish both addresses with every release.** The older one needs `Packages` and `Packages.gz` copied from the new
   layout into `debian/`. The release script doesn't do this and replaces the whole folder, so running it as it is
   breaks the older address again. The steps are in the README on `robotooling`'s `gh-pages` branch.
2. **Publish both packages:** `temperature-machine` and its Java, `temperature-machine-jre`. The release script's
   `temperature-machine_*.deb` pattern misses the second. Java has one `.deb` for 32-bit (`armhf`) and one for 64-bit
   (`arm64`); the app's `.deb` suits both.
3. Find the passphrase for key `00258F48226612AE` (created August 2019, no expiry), and back up the key. If it can't be
   found, create a new key, and tell people to add it in the release notes and install docs.
4. Sign the older address too (a `Release` file). Without one it only works for installs with `trusted=yes` in that line,
   like the `study` Pi, which was offered 2.2.1 and could download it.
5. Replace `apt-key` in the install docs: Trixie no longer has it.
6. **Publish for 64-bit as well as 32-bit.** We support both, so pass `-architectures=armhf,arm64` to `aptly`. `aptly`
   can't add an architecture to something already published, so publish afresh rather than with `publish update`. Keep
   `Origin` and `Label` as `. stable`, or `apt-get update` fails for existing customers. Tried on 31 December 2026 in
   64-bit Debian containers (Buster to Trixie) with fake sensors: it installs, runs and shows readings, using about
   210MB. Not tried on a real 64-bit Pi, or as a `systemd` service.

To test: install the published 2.2.1 on a Pi, record some data, upgrade with `apt-get`, then check history, config,
start on boot, mixed clients, and going back to 2.2.1.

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
- The `.deb` depends on our own Java package, `temperature-machine-jre` (see `packaging/java-runtime`).

## Checked on macOS (arm64)

- 136 tests pass on Java 11, 17 and 21 (the 11 and 21 runs use a JDK 17 build).
- Old and new servers compared side by side, including a database written by rrd4j 2.2.1.
- Packaged launcher with 8 hosts, 40 sensors and 24h of data in a 128MB heap: no memory errors over a few
  minutes, about 315MB resident.
- The bundled web UI shows live readings and the chart.
- Client mode: discovery and its log server, against a stand-in responder.

## Notes to come back to

### Docs site
Live at `tobyweston.github.io/temperature-machine`, built from `site/` (see its README). It describes the released
version, so don't document unreleased changes there until they ship. The `temperature-machine.com` domain was
allowed to lapse and now redirects to an unrelated site. Still to do:

- Replace the old domain in `DEVELOPERS.md`, the `--help` text, man page and `deploy.sh`.
- Change the maintainer email in `package.sbt`: it is on the old domain, so its new owner could receive that mail.

### ProGuard
Added in April 2018 (#57) to shrink the package from about 40MB to 10MB. Removed in the upgrade to simplify; a
newer version was not tried. It needed keep rules because it stripped classes that were only used at run time
(`TrieMap`, parts of http4s that left the live connections and log pages empty). Revisit if package size matters:
`release_debian_package.sh` pushes each release into the `robotooling` `gh-pages` branch. Any retry needs a smoke
test of the packaged jar, as the unit tests run against unshrunk classes.

### Misc TODOs

* Remove references to gitter for getting help
* Figure out if we can upgrade the Pi Zero to a newer Raspberry Pi OS (document the Ansible approach and/or blog about it like https://baddotrobot.com/blog/2019-08-29-upgrade-raspian-stretch-to-buster/)
* Fix https://github.com/tobyweston/temperature-machine/issues/113
* Fix https://github.com/tobyweston/temperature-machine/pull/78
* Add OS and machine telemetry to the UI when looking at the connected machines. It should show live status of the Pi, including CPU load, memory usage, disk space and network connectivity. This will help diagnose issues when a Pi is running headless and not responding to the web UI.
* Make logs smaller (don't repeat log messages or do something else fancy)
* Consider a peer to peer model rather than server/client. E.g. have nodes broadcast their readings to each other and have a single node aggregate them. This would remove the need for a central server and allow for more resilient operation in a distributed environment.