# 3D print parametric modeler

Design Gridfinity-style storage bins and trays in your browser, then save them for your 3D printer.
Everything is in one HTML file that works offline.

![The flat tray modeler. A green tray with hexagon holes sits between two stacked bins, level with the front wall of the upper bin.](docs/flat-tray-on-stack-bin.png)

## Use it

1. Download or clone this project and open `3D-print-parametric-modeler.html` in a browser.
2. Pick a modeler in the sidebar and set the sizes. The preview updates as you go.
3. Save a 3MF or STL file and open it in your slicer. Print feet down, without supports.

In Chrome and Edge, files go to a folder that you pick on the first save. Other browsers use Downloads.

## Modelers

**Stack bin**: a bin with a low front. Each bin sits one cell back from the one below, so you can reach into
every bin in the stack.

**Flat tray**: a tray with four level walls. It sits on the rows of a stack bin that the bin above leaves open.
The bottom bin's first row is sloped, so a 4-deep bin under a 2-deep bin has room for one tray, 1 cell deep.
**Match my stack bin** gives the tray the same cell size, width and front wall height as your bin, so the
tops are level. **Show on a stack bin** shows it in place, as in the picture.

Both have:

- hexagon, round, diamond, square, slot and Voronoi wall holes, or solid walls
- any cell size from 25 to 100 mm (standard Gridfinity is 42 mm)
- optional feet, stacking lip, magnet pockets, floor texture and slide-in label holder
- outside sizes, and the largest box that fits inside, in mm and inches
- presets, kept in the browser or saved to a file

## Change it

The source is in [`modeler/`](modeler/README.md). With Node.js 18 or later:

```bash
cd modeler
npm ci --ignore-scripts
npm run build
npm test
```

`npm run build` writes `3D-print-parametric-modeler.html` again, so don't edit that file by hand.

## Credits and licences

- Behaviour and proportions follow the published description of the
  [ROOK Gridfinity Stack Bin Generator](https://makerworld.com/en/models/3942594) by 3D Mieks (Standard Digital
  File License). No code or mesh from it is used.
- The wall-pattern idea comes from [Gridfinity Extended](https://makerworld.com/en/models/481168) by ostat. No
  code from it is used.
- Gridfinity is by Zack Freedman.
- The HTML file embeds OpenSCAD (GPL-2.0-or-later, source: <https://github.com/lorenzowritescode/openscad-wasm>),
  three.js (MIT) and Liberation Sans ([licence](modeler/fonts/LICENSE_LIBERATION)). Keep the GPL terms if you
  pass the HTML file on.
