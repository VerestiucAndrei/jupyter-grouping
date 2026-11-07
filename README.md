# Jupyter Grouping

Put Jupyter notebook cells into named groups and give each group its own color, so a long notebook reads as sections at a glance. Purely visual: nothing about execution changes.

## What gets colored

VS Code doesn't let extensions restyle the notebook itself, so coloring is limited to what its API allows:

| Part of a grouped cell | What you see |
|---|---|
| Code cell editor | Background tint and a colored stripe in the left margin |
| Markdown cell while editing | Same tint and stripe |
| Cell status bar (code cells, markdown while editing) | `● <group name>` label, click to change the group |
| Rendered markdown, outputs, cell frame | Nothing — VS Code exposes no way to style these |

## Commands

All under **Jupyter Grouping:** in the Command Palette, active in Jupyter notebooks:

- **Assign to Group…** — selected cells into an existing or new group (also in each cell's `…` menu). Clicking a cell's `● group` label opens the same picker for that cell, or the whole selection if the cell is part of it.
- **Remove from Group**
- **Rename Group…** — renaming onto an existing name merges the two groups.
- **Set Group Color…** — choose from 8 colors. New groups get the next unused color automatically.

Every change is a single undo step.

## How it's stored

Everything lives in the `.ipynb`, so it travels with the file:

- Group membership is a standard Jupyter cell tag, `group:<name>`. JupyterLab, nbconvert and papermill keep tags, so other tools preserve groups. A cell tagged this way by hand or by another tool shows up as grouped too.
- Group colors are in the notebook metadata under `jupyter_grouping.colors` (`{ "<group>": <color 1–8> }`). A group without an entry gets a color derived from its name.

Group names can't contain spaces or commas (Jupyter tag rules).

## Custom colors

The tints are theme colors `jupyterGrouping.slot1.background` … `slot8.background`, so they adapt to light, dark and high-contrast themes and can be overridden in settings:

```json
"workbench.colorCustomizations": {
  "jupyterGrouping.slot1.background": "#0090FF40"
}
```

The margin stripe uses the fixed palette color and can't be overridden.

## Development

```sh
npm install
npm test          # compiles, then runs the suite inside a downloaded VS Code
```

Press F5 in VS Code to launch an Extension Development Host, then open `samples/demo.ipynb`. Requires VS Code 1.90 or later.
