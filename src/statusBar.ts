import * as vscode from 'vscode';
import { NOTEBOOK_TYPE, affectsGroups, getCellGroup } from './notebookGroups';
import { COMMAND_IDS } from './commands';

// Shown on code cells and on markdown cells while editing; VS Code renders no status bar for rendered markdown.
export function statusBarItemFor(cell: vscode.NotebookCell): vscode.NotebookCellStatusBarItem | undefined {
  const group = getCellGroup(cell);
  if (group === undefined) return undefined;
  const item = new vscode.NotebookCellStatusBarItem(`● ${group}`, vscode.NotebookCellStatusBarAlignment.Right);
  item.tooltip = `Cell group: ${group} (click for group actions)`;
  // Otherwise screen readers announce "black circle".
  item.accessibilityInformation = { label: `Cell group ${group}` };
  item.command = { title: 'Cell group actions', command: COMMAND_IDS.menu, arguments: [cell] };
  return item;
}

export function registerStatusBar(context: vscode.ExtensionContext): void {
  const changed = new vscode.EventEmitter<void>();
  context.subscriptions.push(
    changed,
    vscode.workspace.onDidChangeNotebookDocument(e => {
      if (e.notebook.notebookType === NOTEBOOK_TYPE && affectsGroups(e)) changed.fire();
    }),
    vscode.notebooks.registerNotebookCellStatusBarItemProvider(NOTEBOOK_TYPE, {
      onDidChangeCellStatusBarItems: changed.event,
      provideCellStatusBarItems: statusBarItemFor,
    }),
  );
}
