import * as vscode from 'vscode';
import { NOTEBOOK_TYPE, getCellGroup } from './notebookGroups';
import { COMMAND_IDS } from './commands';

// The label is the only group indicator rendered markdown cells get: they have no text editor to tint.
export function statusBarItemFor(cell: vscode.NotebookCell): vscode.NotebookCellStatusBarItem | undefined {
  const group = getCellGroup(cell);
  if (group === undefined) return undefined;
  const item = new vscode.NotebookCellStatusBarItem(`● ${group}`, vscode.NotebookCellStatusBarAlignment.Right);
  item.tooltip = `Cell group: ${group} (click to change)`;
  item.command = { title: 'Change cell group', command: COMMAND_IDS.assign, arguments: [cell] };
  return item;
}

export function registerStatusBar(context: vscode.ExtensionContext): void {
  const changed = new vscode.EventEmitter<void>();
  context.subscriptions.push(
    changed,
    vscode.workspace.onDidChangeNotebookDocument(e => {
      if (e.notebook.notebookType === NOTEBOOK_TYPE) changed.fire();
    }),
    vscode.notebooks.registerNotebookCellStatusBarItemProvider(NOTEBOOK_TYPE, {
      onDidChangeCellStatusBarItems: changed.event,
      provideCellStatusBarItems: statusBarItemFor,
    }),
  );
}
