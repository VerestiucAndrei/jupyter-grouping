import * as vscode from 'vscode';
import { PALETTE_NAMES } from './palette';
import { validateGroupName } from './tags';
import {
  NOTEBOOK_TYPE,
  getCellGroup,
  listGroups,
  slotForGroup,
  assignGroup,
  renameGroup,
  setGroupColor,
} from './notebookGroups';

export const COMMAND_IDS = {
  menu: 'jupyterGrouping.cellMenu',
  remove: 'jupyterGrouping.removeFromGroup',
  rename: 'jupyterGrouping.renameGroup',
  setColor: 'jupyterGrouping.setGroupColor',
} as const;

export type MenuAction =
  | { kind: 'join'; group: string }
  | { kind: 'new' }
  | { kind: 'remove' }
  | { kind: 'rename'; group: string }
  | { kind: 'color'; group: string };

type MenuItem = vscode.QuickPickItem & { action?: MenuAction };

function isCell(arg: unknown): arg is vscode.NotebookCell {
  return typeof arg === 'object' && arg !== null && 'notebook' in arg && 'document' in arg && 'index' in arg;
}

// A cell arg comes from the cell toolbar or the status bar label. Clicking a cell inside the
// multi-selection acts on the whole selection, outside it on that cell only, like VS Code's own cell actions.
export function targetCells(arg: unknown): vscode.NotebookCell[] {
  const editor = vscode.window.activeNotebookEditor;
  const selected =
    editor?.notebook.notebookType === NOTEBOOK_TYPE ? editor.selections.flatMap(r => editor.notebook.getCells(r)) : [];
  if (!isCell(arg)) return selected;
  if (arg.notebook.notebookType !== NOTEBOOK_TYPE) return [];
  return selected.some(c => c.notebook === arg.notebook && c.index === arg.index) ? selected : [arg];
}

// Returns undefined so callers can `return info(...)` from functions with an optional result.
function info(message: string): undefined {
  void vscode.window.showInformationMessage(message);
  return undefined;
}

function report(ok: boolean): void {
  if (!ok) void vscode.window.showErrorMessage('Could not update the notebook.');
}

function cellsOrHint(arg: unknown): vscode.NotebookCell[] | undefined {
  const cells = targetCells(arg);
  return cells.length > 0 ? cells : info('Select one or more Jupyter notebook cells first.');
}

function colorLabel(nb: vscode.NotebookDocument, group: string): string {
  return PALETTE_NAMES[slotForGroup(nb, group) - 1];
}

// The one menu behind the cell toolbar icon, right-click and the status label. `cells` is non-empty.
export function cellMenuItems(cells: readonly vscode.NotebookCell[]): MenuItem[] {
  const nb = cells[0].notebook;
  const groups = cells.map(getCellGroup);
  const shared = groups.every(g => g === groups[0]) ? groups[0] : undefined;
  const anyGrouped = groups.some(g => g !== undefined);
  const items: MenuItem[] = [];
  if (shared !== undefined) {
    items.push(
      { label: `Group: ${shared}`, kind: vscode.QuickPickItemKind.Separator },
      { label: `$(edit) Rename ${shared}…`, action: { kind: 'rename', group: shared } },
      {
        label: `$(symbol-color) Change color of ${shared}…`,
        description: colorLabel(nb, shared),
        action: { kind: 'color', group: shared },
      },
      { label: `$(close) Remove from ${shared}`, action: { kind: 'remove' } },
    );
  } else if (anyGrouped) {
    // Rename/recolor would be ambiguous across several groups.
    items.push({ label: '$(close) Remove from group', action: { kind: 'remove' } });
  }
  items.push({ label: anyGrouped ? 'Move to' : 'Add to', kind: vscode.QuickPickItemKind.Separator });
  for (const g of listGroups(nb)) {
    if (g !== shared) items.push({ label: g, description: colorLabel(nb, g), action: { kind: 'join', group: g } });
  }
  items.push({ label: '$(add) New group…', action: { kind: 'new' } });
  return items;
}

export async function renameFlow(nb: vscode.NotebookDocument, group: string): Promise<void> {
  const to = await vscode.window.showInputBox({
    prompt: `Rename group ${group}`,
    value: group,
    validateInput: validateGroupName,
  });
  if (to !== undefined) report(await renameGroup(nb, group, to));
}

export async function colorFlow(nb: vscode.NotebookDocument, group: string): Promise<void> {
  const current = slotForGroup(nb, group);
  const items = PALETTE_NAMES.map((label, i) => ({
    label,
    description: i + 1 === current ? 'current' : undefined,
    slot: i + 1,
  }));
  const pick = await vscode.window.showQuickPick(items, { placeHolder: `Color for ${group}` });
  if (pick) report(await setGroupColor(nb, group, pick.slot));
}

async function cellMenu(arg?: unknown): Promise<void> {
  const cells = cellsOrHint(arg);
  if (!cells) return;
  const nb = cells[0].notebook;
  const pick = await vscode.window.showQuickPick(cellMenuItems(cells), {
    placeHolder: `Cell group (${cells.length} cell(s))`,
  });
  const action = pick?.action;
  if (!action) return;
  switch (action.kind) {
    case 'join':
      return report(await assignGroup(cells, action.group));
    case 'remove':
      return report(await assignGroup(cells, undefined));
    case 'rename':
      return renameFlow(nb, action.group);
    case 'color':
      return colorFlow(nb, action.group);
    case 'new': {
      const name = await vscode.window.showInputBox({
        prompt: 'New group name',
        placeHolder: 'e.g. preprocessing',
        validateInput: validateGroupName,
      });
      if (name !== undefined) report(await assignGroup(cells, name));
      return;
    }
  }
}

async function pickGroup(placeHolder: string): Promise<{ nb: vscode.NotebookDocument; group: string } | undefined> {
  const nb = vscode.window.activeNotebookEditor?.notebook;
  if (nb?.notebookType !== NOTEBOOK_TYPE) return info('Open a Jupyter notebook first.');
  const groups = listGroups(nb);
  if (groups.length === 0) return info('This notebook has no cell groups yet.');
  const group = await vscode.window.showQuickPick(groups, { placeHolder });
  return group === undefined ? undefined : { nb, group };
}

async function remove(arg?: unknown): Promise<void> {
  const cells = cellsOrHint(arg);
  if (cells) report(await assignGroup(cells, undefined));
}

async function rename(): Promise<void> {
  const picked = await pickGroup('Group to rename');
  if (picked) await renameFlow(picked.nb, picked.group);
}

async function setColor(): Promise<void> {
  const picked = await pickGroup('Group to recolor');
  if (picked) await colorFlow(picked.nb, picked.group);
}

export function registerCommands(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand(COMMAND_IDS.menu, cellMenu),
    vscode.commands.registerCommand(COMMAND_IDS.remove, remove),
    vscode.commands.registerCommand(COMMAND_IDS.rename, rename),
    vscode.commands.registerCommand(COMMAND_IDS.setColor, setColor),
  );
}
