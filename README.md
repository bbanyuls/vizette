<p align="center"><img src="assets/icon.svg" width="72" height="72" alt=""></p>

<h1 align="center">Vizette</h1>

<p align="center">Turn a table into a chart you can publish.</p>

<p align="center">
  <a href="https://vizette.bbanyuls.com"><strong>Try it in your browser</strong></a> ·
  <a href="#run-it">Run it</a> ·
  <a href="https://github.com/bbanyuls/vizette/issues">Report a problem</a>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/editor-dark.webp">
    <img src="assets/editor-light.webp" width="100%" alt="The Vizette editor with a line chart of bike trips, its settings on the right and more charts below">
  </picture>
</p>

Vizette is an open source chart editor. Paste a table or open an Excel file, click any part of the chart to change it, then export an image or put an interactive version on a website.

There is no account. Your charts and their tables stay in your browser, so download a backup of the ones you want to keep.

## What you can do

- **Start from your own table.** Paste it, open an Excel, CSV or text file, or link a CSV that is online.
- **Pick from 28 kinds of chart.** Lines, bars, tables, four kinds of map and more. The gallery has 39 finished examples to start from.
- **Change what you click.** Titles, colors, axes and notes open their own settings, and ⌘K finds any other.
- **Keep one look.** Use one of eight, or make your own with your logo and colors.
- **Go back.** Earlier versions of each chart are kept.
- **Take it anywhere.** Export PNG, SVG or CSV, in sizes for posts and slides, or a web page with values on hover and a table for screen readers.

## It tells you when a chart misleads

Bars that don't start at zero, a total counted twice, shares that don't add up to a whole. Vizette points them out and often fixes them in one click.

![Three charts with a warning under each: bars that do not start at zero, a total counted twice, and a ring of rates that do not add up to a whole](assets/checks.webp)

## One look for every chart

![Three charts in the Condensed look, beside the list of eight looks](assets/looks.webp)

The figures in these pictures are made up.

## Run it

You need [Node.js](https://nodejs.org) 20.19 or newer. The editor needs a computer screen: it is too wide for a phone.

```sh
git clone https://github.com/bbanyuls/vizette.git
cd vizette
npm install
npm run dev     # http://localhost:5173, the editor is at /app/
npm run check   # lint, types and unit tests
npm run e2e     # browser tests
npm run build
```

## In the code

- `index.html` and `src/landing` are the landing page at `/`. Its charts are drawn by the same code as the editor, which is at `/app/`.
- `src/chart/render.ts` turns a chart document into SVG. The canvas, thumbnails and exports all use it.
- `src/chart/settings.ts` lists every setting. The settings card and ⌘K search are built from it.
- `src/chart/checks.ts` holds the suggestions shown in the Suggestions panel.
- `src/chart/page.ts` builds the self-contained web page: several layouts, hover values and a table for screen readers.
- `src/chart/themes.ts` has the chart themes and `readSpec`, which checks saved and restored charts.
- `src/chart/reuse.ts` puts new data into a finished chart. Replace data, templates and sets all use it.
- `src/chart/places.ts` matches names, codes and coordinates to places and cities. `src/chart/maps.ts` draws them.
- `src/examples.ts` holds the charts of the gallery. Their figures are made up, and each chart says so.
- `src/ui/kept.ts` keeps earlier versions and deleted charts in the browser's database.

## Maps

`npm run atlas` builds the files in `src/chart/atlas` and needs a connection. Regions of single countries, Spanish municipalities and the list of cities, in `atlas/regions`, load only when a chart shows them. The maps come from [world-atlas](https://github.com/topojson/world-atlas) and [us-atlas](https://github.com/topojson/us-atlas) (Natural Earth and the US Census Bureau, public domain), [Natural Earth](https://github.com/nvkelso/natural-earth-vector) for the regions of countries and the cities (public domain), and [es-atlas](https://github.com/martgnz/es-atlas) (IGN España, CC BY 4.0). Charts of Spain name IGN under the chart, as its license asks. Flags come from [country-flag-icons](https://gitlab.com/catamphetamine/country-flag-icons) (MIT), and the drawings in markers from [Lucide](https://lucide.dev) (ISC).

## License

Copyright (C) 2026 Bernard Banyuls. Vizette is free software under the [GNU Affero General Public License, version 3](LICENSE). If you run a changed version as a website, offer its visitors your source code too.

The charts you make are yours. [An extra permission](LICENSE-EXPORTS.md) lets you use exported files under any terms, including the parts of Vizette in them.

Maps, flags and drawings by others are listed in [public/third-party.md](public/third-party.md). The license does not cover the name Vizette or its logo.
