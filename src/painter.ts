import * as vscode from 'vscode';
import { themed } from './palette';
import { NOTEBOOK_TYPE, affectsGroups, colorForCell } from './notebookGroups';

// A thin bar in the glyph margin. A left border on the line overlapped the first character, the margin
// can't. No intrinsic size + preserveAspectRatio=none lets 'cover' stretch it over the whole line height.
function stripe(hex: string): vscode.Uri {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" preserveAspectRatio="none"><rect x="6" width="3" height="10" fill="${hex}"/></svg>`;
  return vscode.Uri.parse('data:image/svg+xml;utf8,' + encodeURIComponent(svg));
}

export function registerPainter(context: vscode.ExtensionContext): void {
  // ponytail: one decoration type per distinct color, kept until deactivate; bounded by colors used in a session
  const types = new Map<string, vscode.TextEditorDecorationType>();
  const typeFor = (hex: string) => {
    let type = types.get(hex);
    if (!type) {
      const { light, dark } = themed(hex);
      type = vscode.window.createTextEditorDecorationType({
        isWholeLine: true,
        gutterIconSize: 'cover',
        light: { backgroundColor: light + '1A', gutterIconPath: stripe(light) },
        dark: { backgroundColor: dark + '24', gutterIconPath: stripe(dark) },
      });
      types.set(hex, type);
      context.subscriptions.push(type);
    }
    return type;
  };

  // ponytail: rebuilds the cell lookup and repaints every given editor; diff per editor if huge notebooks stutter
  const repaint = (editors: readonly vscode.TextEditor[] = vscode.window.visibleTextEditors) => {
    const cells = new Map<string, vscode.NotebookCell>();
    for (const nb of vscode.workspace.notebookDocuments) {
      if (nb.notebookType !== NOTEBOOK_TYPE) continue;
      for (const cell of nb.getCells()) cells.set(cell.document.uri.toString(), cell);
    }
    for (const editor of editors) {
      const cell = cells.get(editor.document.uri.toString());
      if (!cell) continue;
      const color = colorForCell(cell);
      if (color !== undefined) typeFor(color);
      const range = [new vscode.Range(0, 0, editor.document.lineCount - 1, 0)];
      // Clearing the other colors is what makes recolor and ungroup take effect.
      for (const [hex, type] of types) editor.setDecorations(type, hex === color ? range : []);
    }
  };

  context.subscriptions.push(
    // Cell editors are created and destroyed as the notebook scrolls.
    vscode.window.onDidChangeVisibleTextEditors(editors => repaint(editors)),
    vscode.workspace.onDidChangeNotebookDocument(e => {
      if (affectsGroups(e)) repaint();
    }),
    // Lines added at the end of a cell fall outside the old range; only that cell's editor needs it.
    vscode.workspace.onDidChangeTextDocument(e => {
      if (e.document.uri.scheme !== 'vscode-notebook-cell') return;
      repaint(vscode.window.visibleTextEditors.filter(ed => ed.document === e.document));
    }),
  );
  repaint();
}
