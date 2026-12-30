# What the UI needs from the backend

Recommendations for [temperature-machine](https://github.com/tobyweston/temperature-machine), from reading its
modernised code in December 2026. The UI works without any of it.

| | Change | What it gives | Effort |
|---|---|---|---|
| 1 | Export 7 and 30 days as JSON | Interactive charts for ranges that are images today | **Written**, not yet run on a Pi |
| 2 | Don't cache `index.html` for a year | New UI releases actually reach browsers | Small |
| 3 | Keep hourly and daily history for years | Year-on-year charts | Medium |
| 4 | Compact JSON | Less work and less Wi-Fi per page load | Small |

**Do 3 early.** Detail that isn't being kept now can't be recovered later.

## 1. Export 7 and 30 days

The database already holds this. `RrdFile` keeps three archives:

| Covers | One value per |
|---|---|
| 24 hours | 30 seconds |
| 7 days | hour |
| 30 days | 2 hours |

Only the first used to be exported as data. `IOs.exportJson` now also writes these, in the same format, and the UI
uses them as soon as they exist:

- `/temperature-7-days.json`, every hour
- `/temperature-30-days.json`, every 2 hours

Two other things changed with it:

- Exports are written to a temporary file and moved into place, so a browser never reads half of one.
- Exports include every sensor with recorded values. They used to include only sensors heard from since the server
  started, so after a restart the longer files would have been empty until the next run.

The UI no longer needs the images once these files exist, so `GenerateGraph` could go. That would also save drawing
the 24 hour image every 90 seconds, which this UI never shows.

## 2. Caching

`StaticResources` sends `Cache-Control: public, max-age=31536000` for everything, including `index.html`. A browser
that has seen the old UI may keep showing it for up to a year after an upgrade. Send `no-cache` for `index.html`.
Files under `/static` have a hash in their name, so a year is right for those.

People who already have the old page cached will need to force a refresh once.

## 3. Years of history

The round robin database is the limit, but only because of how it's set up. It's a fixed size and overwrites its
oldest values, and the longest archive is 30 days. Longer, coarser archives cost very little:

| Archive | Rows | Per sensor |
|---|---|---|
| Hourly average, 2 years | 17,520 | 140 KB |
| Daily average, minimum and maximum, 10 years | 3 x 3,650 | 88 KB |

That's about 1.1 MB for each host, as every host reserves five sensors. The file never grows after that. (Worked out at
8 bytes a value, not measured.) Daily minimum and maximum matter: an average hides the cold night you're looking for.

- **New installs:** add the archives in `RrdFile.create`. `archiveToArcDef` always uses `AVERAGE`, so it needs a
  way to ask for `MIN` and `MAX`.
- **Existing installs:** archives are fixed when the file is created. rrd4j's `RrdToolkit.addArchive` can add one
  to an existing file. Try it on a copy first. New archives start empty.
- **Hosts are fixed too.** The file is only created if it's missing, so adding a room today means starting again.
  That's tolerable with 30 days to lose, less so with years. `RrdToolkit.addDatasource` may be the way out.

Then export, say, `/temperature-365-days.json` from the daily archive once a day. In the UI that's one more line in
`RANGES` in `src/server.js`.

## 4. Compact JSON

`/temperature.json` is pretty-printed, repeats the timestamp for every sensor, and sends numbers as strings such as
`"+1.9625000000E01"`. For five sensors it's about 1.1 MB (55 KB compressed), and a Pi Zero has to compress it.

Easy win: use `noSpaces` and write plain numbers, with `null` for gaps. The UI already reads both forms, but check
`JsonToCsv`, which parses the strings.

## When the new UI is bundled

`HttpServerTest` asks for two files the new UI doesn't have: `/images/spinner.gif` and
`/static/media/glyphicons-halflings-regular.f4769f9b.eot`. Point the first at `/images/icon.svg` and drop the second.
