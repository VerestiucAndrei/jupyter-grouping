import * as vscode from 'vscode';
import { PRESETS, colorName, onColor, shownColor } from './palette';
import { cellsInGroup, colorForGroup, getCellGroup, setGroupColor, ungroupAll } from './notebookGroups';
import { colorFlow, renameFlow, report } from './commands';
import { openColorPicker, pickerCell } from './nativePicker';

// The card shown when hovering a group's name label. Its links all go through one internal command,
// which is the only one the card's markdown is trusted to run.
export const CARD_COMMAND = 'jupyterGrouping.card';

export type CardAction = { kind: 'color'; color: string } | { kind: 'custom' | 'rename' | 'ungroup' };

// Links carry integer IDs for their cell and group instead of raw URIs, indices, or group names:
// VS Code percent-decodes command-link args twice (mangling URIs and `%XX` in group names),
// a cell index shifts when cells above move, and carrying the group stops a stale card from
// acting on a cell's new group after reassignment.
const ids = new WeakMap<vscode.NotebookCell, number>();
let nextId = 0;
function idOf(cell: vscode.NotebookCell): number {
  let id = ids.get(cell);
  if (id === undefined) ids.set(cell, (id = nextId++));
  return id;
}

// Undefined once the cell is deleted or its notebook closed.
function cellById(id: number): vscode.NotebookCell | undefined {
  for (const nb of vscode.workspace.notebookDocuments) {
    const cell = nb.getCells().find(c => ids.get(c) === id);
    if (cell) return cell;
  }
  return undefined;
}

const groupIds = new Map<string, number>();
const groupsById: string[] = [];
function idOfGroup(group: string): number {
  let id = groupIds.get(group);
  if (id === undefined) {
    id = groupsById.length;
    groupIds.set(group, id);
    groupsById.push(group);
  }
  return id;
}

function groupById(id: number): string | undefined {
  return id >= 0 ? groupsById[id] : undefined;
}

function link(cell: vscode.NotebookCell, group: string, action: CardAction): string {
  // A raw ')' would end the markdown link early; encodeURIComponent leaves parentheses alone.
  const args = encodeURIComponent(JSON.stringify([idOf(cell), idOfGroup(group), action]))
    .replace(/\(/g, '%28')
    .replace(/\)/g, '%29');
  return `command:${CARD_COMMAND}?${args}`;
}

// Group names may hold any non-space character, including markdown and HTML syntax.
const escapeMarkdown = (text: string) => text.replace(/[\\`*_{}[\]()#+\-.!|~<>&]/g, c => `&#${c.charCodeAt(0)};`);

export function groupCard(cell: vscode.NotebookCell): vscode.MarkdownString {
  const nb = cell.notebook;
  const group = getCellGroup(cell)!;
  const current = colorForGroup(nb, group);
  const count = cellsInGroup(nb, group).length;
  const header = `**${escapeMarkdown(group)}** · ${escapeMarkdown(colorName(current))} · ${count} ${count === 1 ? 'cell' : 'cells'}`;
  // VS Code 1.90 keeps a span's style only if it is exactly color and background-color, and drops it
  // whole otherwise (later versions allow more), so no rounded corners.
  const swatches = PRESETS.map(p => {
    const mark = p.light === current ? '✓' : '&nbsp;&nbsp;';
    const bg = shownColor(p.light);
    const style = `color:${onColor(bg)};background-color:${bg};`;
    return `[<span style="${style}">&nbsp;&nbsp;${mark}&nbsp;&nbsp;</span>](${link(cell, group, { kind: 'color', color: p.light })} "${p.name}")`;
  }).join(' ');
  const actions = [
    `[$(symbol-color) Custom…](${link(cell, group, { kind: 'custom' })})`,
    `[$(edit) Rename…](${link(cell, group, { kind: 'rename' })})`,
    `[$(close) Ungroup](${link(cell, group, { kind: 'ungroup' })})`,
  ].join(' &nbsp;&nbsp; ');

  const md = new vscode.MarkdownString([header, swatches, actions].join('\n\n'), true);
  md.supportHtml = true;
  md.isTrusted = { enabledCommands: [CARD_COMMAND] };
  return md;
}

// Shape check only: whether the notebook, cell, and group still match is checked against the live state.
export function parseCardArgs(args: unknown[]): { cell: number; group: number; action: CardAction } | undefined {
  if (args.length !== 3) return undefined;
  const [cell, group, action] = args;
  if (!Number.isInteger(cell) || !Number.isInteger(group) || typeof action !== 'object' || action === null) return undefined;
  const { kind, color } = action as Record<string, unknown>;
  if (kind === 'color') {
    return typeof color === 'string' ? { cell: cell as number, group: group as number, action: { kind, color } } : undefined;
  }
  if (kind === 'custom' || kind === 'rename' || kind === 'ungroup') {
    return { cell: cell as number, group: group as number, action: { kind } };
  }
  return undefined;
}

async function onCard(...args: unknown[]): Promise<void> {
  const parsed = parseCardArgs(args);
  const cell = parsed && cellById(parsed.cell);
  const expected = parsed && groupById(parsed.group);
  // A card can outlive its cell, its notebook, or its cell's group; a click on it then does nothing.
  if (!parsed || !cell || expected === undefined || getCellGroup(cell) !== expected) return;
  const nb = cell.notebook;
  switch (parsed.action.kind) {
    case 'color':
      return report(await setGroupColor(nb, expected, parsed.action.color));
    case 'custom': {
      const target = pickerCell(nb, expected, cell);
      return target ? openColorPicker(target) : colorFlow(nb, expected);
    }
    case 'rename':
      return renameFlow(nb, expected);
    case 'ungroup':
      return report(await ungroupAll(nb, expected));
  }
}

export function registerHoverCard(context: vscode.ExtensionContext): void {
  context.subscriptions.push(vscode.commands.registerCommand(CARD_COMMAND, onCard));
}
