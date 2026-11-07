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
  assign: 'jupyterGrouping.assignGroup',
  remove: 'jupyterGrouping.removeFromGroup',
  rename: 'jupyterGrouping.renameGroup',
  setColor: 'jupyterGrouping.setGroupColor',
} as const;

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

async function pickGroup(placeHolder: string): Promise<{ nb: vscode.NotebookDocument; group: string } | undefined> {
  const nb = vscode.window.activeNotebookEditor?.notebook;
  if (nb?.notebookType !== NOTEBOOK_TYPE) return info('Open a Jupyter notebook first.');
  const groups = listGroups(nb);
  if (groups.length === 0) return info('This notebook has no cell groups yet.');
  const group = await vscode.window.showQuickPick(groups, { placeHolder });
  return group === undefined ? undefined : { nb, group };
}

async function assign(arg?: unknown): Promise<void> {
  const cells = cellsOrHint(arg);
  if (!cells) return;
  const nb = cells[0].notebook;
  type Item = vscode.QuickPickItem & { action: 'existing' | 'new' | 'remove' };
  const items: Item[] = listGroups(nb).map(g => ({
    label: g,
    description: PALETTE_NAMES[slotForGroup(nb, g) - 1],
    action: 'existing',
  }));
  items.push({ label: '$(add) New group…', action: 'new' });
  if (cells.some(c => getCellGroup(c) !== undefined)) items.push({ label: '$(close) Remove from group', action: 'remove' });

  const pick = await vscode.window.showQuickPick(items, { placeHolder: `Assign ${cells.length} cell(s) to a group` });
  if (!pick) return;
  if (pick.action === 'remove') return report(await assignGroup(cells, undefined));
  const name =
    pick.action === 'existing'
      ? pick.label
      : await vscode.window.showInputBox({
          prompt: 'New group name',
          placeHolder: 'e.g. preprocessing',
          validateInput: validateGroupName,
        });
  if (name === undefined) return;
  report(await assignGroup(cells, name));
}

async function remove(arg?: unknown): Promise<void> {
  const cells = cellsOrHint(arg);
  if (cells) report(await assignGroup(cells, undefined));
}

async function rename(): Promise<void> {
  const picked = await pickGroup('Group to rename');
  if (!picked) return;
  const to = await vscode.window.showInputBox({
    prompt: `Rename group ${picked.group}`,
    value: picked.group,
    validateInput: validateGroupName,
  });
  if (to !== undefined) report(await renameGroup(picked.nb, picked.group, to));
}

async function setColor(): Promise<void> {
  const picked = await pickGroup('Group to recolor');
  if (!picked) return;
  const current = slotForGroup(picked.nb, picked.group);
  const items = PALETTE_NAMES.map((label, i) => ({
    label,
    description: i + 1 === current ? 'current' : undefined,
    slot: i + 1,
  }));
  const pick = await vscode.window.showQuickPick(items, { placeHolder: `Color for ${picked.group}` });
  if (pick) report(await setGroupColor(picked.nb, picked.group, pick.slot));
}

export function registerCommands(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand(COMMAND_IDS.assign, assign),
    vscode.commands.registerCommand(COMMAND_IDS.remove, remove),
    vscode.commands.registerCommand(COMMAND_IDS.rename, rename),
    vscode.commands.registerCommand(COMMAND_IDS.setColor, setColor),
  );
}
