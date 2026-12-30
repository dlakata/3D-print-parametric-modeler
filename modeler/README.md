# Developer notes

What the tool does, how to build it and the credits are in the [project README](../README.md).

- `stack_bin.scad`: the parametric source for every modeler, with OpenSCAD customizer comments. `shape` picks the model.
- `src/app.js`: the page. `MODELERS` lists the entries in the sidebar with their controls and defaults.
- `src/worker.js`: runs OpenSCAD in the browser. `src/export3mf.js`: writes 3MF files.
- `build.mjs`: bundles everything into `../3D-print-parametric-modeler.html`.
- `test.mjs`: geometry and fit checks. `node test.mjs geometry`, `stack`, `tray` or `inside` runs one suite.

A preset file is JSON: `{ "type": "stack-bin-presets", "version": 1, "presets": [{ "name": ..., "values": { ... } }] }`,
where `values` uses the parameter names in `stack_bin.scad`. The type is `flat-tray-presets` for trays. Opening a
file switches to the modeler it belongs to.

Everything is installed in this folder's `node_modules`. Nothing is installed system-wide.
