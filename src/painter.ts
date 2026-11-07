import * as vscode from 'vscode';
import { SLOT_COUNT, PALETTE_HEX, colorId } from './palette';
import { NOTEBOOK_TYPE, affectsGroups, slotForCell } from './notebookGroups';

// A thin bar in the glyph margin. A left border on the line overlapped the first character, the margin
// can't. No intrinsic size + preserveAspectRatio=none lets 'cover' stretch it over the whole line height.
function stripe(hex: string): vscode.Uri {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" preserveAspectRatio="none"><rect x="6" width="3" height="10" fill="${hex}"/></svg>`;
  return vscode.Uri.parse('data:image/svg+xml;utf8,' + encodeURIComponent(svg));
}

export function registerPainter(context: vscode.ExtensionContext): void {
  // Index i paints slot i + 1. The tint is a theme color, so themes and user overrides come from VS Code.
  const types = Array.from({ length: SLOT_COUNT }, (_, i) =>
    vscode.window.createTextEditorDecorationType({
      isWholeLine: true,
      backgroundColor: new vscode.ThemeColor(colorId(i + 1)),
      gutterIconPath: stripe(PALETTE_HEX[i]),
      gutterIconSize: 'cover',
    }),
  );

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
      const slot = slotForCell(cell);
      const range = [new vscode.Range(0, 0, editor.document.lineCount - 1, 0)];
      // Clearing the other slots is what makes recolor and ungroup take effect.
      types.forEach((type, i) => editor.setDecorations(type, i + 1 === slot ? range : []));
    }
  };

  context.subscriptions.push(
    ...types,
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
