# 3D print parametric modeler

- `../3D-print-parametric-modeler.html`: the finished tool. Open it in a browser; it needs no network.
- `stack_bin.scad`: the parametric source, with OpenSCAD customizer comments.
- `npm run build`: rebuilds the HTML after a change. `npm test`: geometry and stacking checks.

Presets are kept in the browser. A preset file is JSON: `{ "type": "stack-bin-presets", "version": 1,
"presets": [{ "name": ..., "values": { ... } }] }`, where `values` uses the parameter names in `stack_bin.scad`.

In Chrome and Edge, files are saved to a folder you pick once. Other browsers use Downloads.

Everything is installed in this folder's `node_modules`. Nothing is installed system-wide.

## Credits and licences

- Behaviour and proportions follow the published description of the ROOK Gridfinity Stack Bin
  Generator by 3D Mieks (Standard Digital File License). No code or mesh from it is used.
- The wall-pattern idea comes from Gridfinity Extended by ostat. No code from it is used.
- Gridfinity is by Zack Freedman.
- The HTML embeds OpenSCAD (GPL-2.0-or-later, source: github.com/lorenzowritescode/openscad-wasm),
  three.js (MIT) and Liberation Sans (licence in `fonts/`). Keep the GPL terms if you pass the HTML on.
