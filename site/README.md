# The temperature-machine website

The source of [tobyweston.github.io/temperature-machine](https://tobyweston.github.io/temperature-machine/).
You'll need Node 22 or newer.

    npm install
    npm start

Then go to <http://localhost:4000/temperature-machine/>. It's served from that sub-folder, as it is on GitHub Pages, so
keep every link relative. Run `npm run build` again after an edit.

- `index.html`: the landing page
- `docs`: the documentation, in Markdown. `menu.json` sets the sidebar
- `assets`: styles, scripts, fonts and images. Strip the location from photos before adding them
- `illustrations`: the briefs for the Gemini illustrations, and `generate.py` to draw them. `scenes.py` makes the
  sketches for the four examples. Copy the drawing you pick to `assets/img`
- `build.mjs`: turns all that into `target/site`, and fails if a link between pages is broken

`npm test` checks the sensor decoder on the landing page and the interactive external display in the docs. The display
copies the layout in `esp32-dashboard`, so change them together.

## Publishing

Push a change in this folder to `master`, and the "Publish site" action (`.github/workflows/site.yml`) tests it, builds it
and puts it live. You can also run the action by hand from the repository's Actions tab.
