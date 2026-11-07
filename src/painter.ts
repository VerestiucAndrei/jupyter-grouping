import * as vscode from 'vscode';
import { themed } from './palette';
import { stripe, dot } from './icons';
import { NOTEBOOK_TYPE, affectsGroups, colorForCell, getCellGroup, startsRun } from './notebookGroups';

interface Look {
  bar: boolean;
  tint: boolean;
  name: boolean;
}

function readLook(): Look {
  const show = vscode.workspace.getConfiguration('jupyterGrouping.show');
  return { bar: show.get('bar', true), tint: show.get('tint', false), name: show.get('name', true) };
}

export function registerPainter(context: vscode.ExtensionContext): void {
  let look = readLook();
  // ponytail: types are created per color / group name on first use and kept until the look changes;
  // bounded by the colors and groups seen in a session.
  let types = new Map<string, vscode.TextEditorDecorationType>();
  const typeFor = (key: string, make: () => vscode.DecorationRenderOptions) => {
    let type = types.get(key);
    if (!type) {
      type = vscode.window.createTextEditorDecorationType(make());
      types.set(key, type);
    }
    return type;
  };

  // Bar and/or tint over every line of the cell. Tint alpha differs per theme kind to read the same.
  const lineType = (hex: string) =>
    typeFor(`line:${hex}`, () => {
      const { light, dark } = themed(hex);
      const side = (step: string, alpha: string): vscode.ThemableDecorationRenderOptions => ({
        gutterIconPath: look.bar ? stripe(step) : undefined,
        backgroundColor: look.tint ? step + alpha : undefined,
      });
      return { isWholeLine: true, gutterIconSize: 'cover', light: side(light, '14'), dark: side(dark, '1C') };
    });
  // " ● name" after the first line. An attachment shows an icon or text, not both, hence two types.
  const dotType = (hex: string) =>
    typeFor(`dot:${hex}`, () => {
      const { light, dark } = themed(hex);
      return {
        light: { after: { contentIconPath: dot(light), margin: '0 0 0 2.5em' } },
        dark: { after: { contentIconPath: dot(dark), margin: '0 0 0 2.5em' } },
      };
    });
  const nameType = (group: string) =>
    typeFor(`name:${group}`, () => ({
      after: {
        contentText: group,
        color: new vscode.ThemeColor('descriptionForeground'),
        margin: '0 0 0 0.4em',
        fontStyle: 'italic',
      },
    }));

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
      const wanted = new Map<vscode.TextEditorDecorationType, vscode.Range[]>();
      const color = colorForCell(cell);
      const group = getCellGroup(cell);
      if (color !== undefined && group !== undefined) {
        if (look.bar || look.tint) wanted.set(lineType(color), [new vscode.Range(0, 0, editor.document.lineCount - 1, 0)]);
        if (look.name && startsRun(cell)) {
          const end = editor.document.lineAt(0).range.end;
          wanted.set(dotType(color), [new vscode.Range(end, end)]);
          wanted.set(nameType(group), [new vscode.Range(end, end)]);
        }
      }
      // Clear the rest first: that's what makes recolor and ungroup take effect.
      for (const type of types.values()) if (!wanted.has(type)) editor.setDecorations(type, []);
      // ponytail: dot and name share a position; they render in the order set here (checked by screenshot).
      for (const [type, ranges] of wanted) editor.setDecorations(type, ranges);
    }
  };

  const disposeTypes = () => types.forEach(type => type.dispose());
  context.subscriptions.push(
    { dispose: disposeTypes },
    vscode.workspace.onDidChangeConfiguration(e => {
      if (!e.affectsConfiguration('jupyterGrouping.show')) return;
      disposeTypes(); // removes their decorations from every editor
      types = new Map();
      look = readLook();
      repaint();
    }),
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
