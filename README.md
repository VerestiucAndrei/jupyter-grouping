# Jupyter Grouping

[![CI](https://github.com/VerestiucAndrei/jupyter-grouping/actions/workflows/ci.yml/badge.svg)](https://github.com/VerestiucAndrei/jupyter-grouping/actions/workflows/ci.yml)

Put Jupyter notebook cells into named groups and give each group its own color, so a long notebook reads as sections at a glance. Purely visual: nothing about execution changes.

![A notebook with three cell groups, load, clean and plot, each with its own color bar and name](images/groups.png)

## Install

Install [Jupyter Grouping](https://marketplace.visualstudio.com/items?itemName=VerestiucAndrei.jupyter-grouping) from the Visual Studio Marketplace, or run `ext install VerestiucAndrei.jupyter-grouping` in Quick Open (Ctrl+P). Requires VS Code 1.90 or later.

## What gets colored

VS Code doesn't let extensions restyle the notebook itself, so coloring is limited to what its API allows:

| Part of a grouped cell | What you see |
|---|---|
| Code cell editor | A colored bar at the left edge, the group name after the first line of each run of the group, and an optional tint (see Appearance) |
| Markdown cell while editing | Same bar and optional tint |
| Cell status bar (code cells, markdown while editing) | `● <group name>` label, click for group actions |
| Rendered markdown, outputs, cell frame | Nothing — VS Code exposes no way to style these |

## The Cell Group menu

Everything starts from one menu, **Cell Group…**, opened from:

- the palette icon in a cell's toolbar (acts on the whole selection when the cell is part of it),
- right-clicking a cell,
- clicking a cell's `● group` label (acts on that cell),
- the Command Palette.

For a grouped cell it offers Rename, Change color and Remove for that group, then **Move to** another group or **New group…**. For an ungrouped cell it offers **Add to** an existing group or **New group…**. When the selected cells belong to different groups, only Remove, Move to and New group are offered.

![The Cell Group menu for a cell in the clean group](images/menu.png)

## Commands

Also under **Jupyter Grouping:** in the Command Palette, active in Jupyter notebooks:

- **Remove from Group**
- **Rename Group…** — renaming onto an existing name merges the two groups.
- **Set Group Color…** — choose a color for a group (see Colors). New groups get the next unused preset automatically.

Every change is a single undo step.

## How it's stored

Everything lives in the `.ipynb`, so it travels with the file:

- Group membership is a standard Jupyter cell tag, `group:<name>`. JupyterLab, nbconvert and papermill keep tags, so other tools preserve groups. A cell tagged this way by hand or by another tool shows up as grouped too.
- Group colors are in the notebook metadata under `jupyter_grouping.colors` (`{ "<group>": "#RRGGBB" }`). A group without an entry gets a preset derived from its name. Files written by earlier versions store numbers 1–8; they still display correctly and are converted to hex on the next change.

Group names can't contain spaces or commas (Jupyter tag rules).

## Appearance

Three settings (Settings › Extensions › Jupyter Grouping) control how grouped cells look; changes apply immediately:

| Setting | Default | Effect |
|---|---|---|
| `jupyterGrouping.show.bar` | on | Colored bar at the left edge of the cell |
| `jupyterGrouping.show.name` | on | `● name` after the first line of the first code cell of each run of the group; hover it for the group card (see Colors) |
| `jupyterGrouping.show.tint` | off | Tint behind the code lines |

The `● group` label in the cell status bar is always shown, so a group stays visible with all three off.

The 8 preset colors are a categorical palette validated for color-vision deficiencies on VS Code's light and dark editor backgrounds, with a separate step for each. Beyond three groups, colors alone get hard to tell apart for some readers, which is why the name is on by default.

## Colors

Hover a group's `● name` label for its card: the 8 preset swatches (✓ on the current one), **Custom…** for VS Code's color picker on that cell, **Rename…** and **Ungroup**. The card comes with the name label (`jupyterGrouping.show.name`); without it, the Cell Group menu offers the same actions, except that **Remove** ungroups only the selected cells rather than the whole group.

![The hover card for the clean group: preset swatches, Custom, Rename and Ungroup](images/card.png)

**Change color…** in the Cell Group menu (or **Set Group Color…**) opens a list of the 8 preset swatches. Type any hex such as `#12AB34` to get a live swatch for it, or choose **More colors…** for VS Code's own color picker.

The color picker opens on a code cell of the group (for **Custom…**, the one you hovered). While it's open, a small swatch sits in front of the cell's first character; the code itself is never changed. A color is applied once the picker stays still for a moment, and each applied color is one undo step. Moving the cursor or clicking elsewhere closes it. It needs a code cell with text in the group and `editor.colorDecorators` turned on; without them **More colors…** isn't offered and **Custom…** opens the preset list instead.

## Contributing

Bug reports, ideas and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for building, testing and releasing.
