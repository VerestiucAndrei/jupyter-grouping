# Changelog

## 0.1.1

- Hover card swatches now pick a dark or light check mark (`✓`) for readable contrast on every preset color.
- Clicking an open hover card after moving its cell to another group no longer acts on the new group.
- Picking a group's current stored color no longer marks the notebook unsaved or adds an empty Undo step.

## 0.1.0

First release.

- Put notebook cells into named groups, stored as standard `group:<name>` cell tags.
- Each group gets a color: a bar at the left edge, the group name after the first line, and an optional tint.
- One Cell Group menu from the cell toolbar, right-click, the status bar label and the Command Palette.
- Hover card on the group name with 8 preset colors, a custom color picker, rename and ungroup.
- Preset colors checked for color-vision deficiencies on light and dark themes.
