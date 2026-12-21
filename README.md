<img src="assets/icon.svg" width="64" height="64" alt="">

# DataHandle

Created in [T3 Code](https://t3.codes).

A desktop chart editor. Paste a table or open an Excel file, click any part of the chart to change it, then export an image or put an interactive version on a website.

```sh
npm install
npm run dev     # http://localhost:5173
npm run check   # lint, types and unit tests
npm run e2e     # browser tests
npm run build
```

- `src/chart/render.ts` turns a chart document into SVG. The canvas, thumbnails and exports all use it.
- `src/chart/settings.ts` lists every setting. The settings panel and ⌘K search are built from it.
- `src/chart/checks.ts` holds the suggestions shown in the Suggestions panel.
- `src/chart/page.ts` builds the self-contained web page: several layouts, hover values and a table for screen readers.
- `src/chart/themes.ts` has the chart themes and `readSpec`, which checks saved and restored charts.
