import * as vscode from 'vscode';
import { shownColor } from './palette';
import { NOTEBOOK_TYPE, affectsGroups, cellsInGroup, colorForGroup, colorForCell, getCellGroup, setGroupColor } from './notebookGroups';
import { report } from './commands';

// VS Code's own color picker, borrowed for a group: while it's open, a color provider reports the first
// character of one cell as that group's color, so VS Code draws its swatch there and opens its picker.
// There is no API to open the picker on its own, and VS Code ignores zero-width colors.

const SETTLE_MS = 300; // the picker reports every drag step; write only once it stays still
const PAINT_MS = 300;

let open: string | undefined; // the cell document whose first character currently "is" a color
let timer: ReturnType<typeof setTimeout> | undefined;
// Registered only while a picker is open: VS Code drops its built-in color swatches for a document as soon
// as any extension provider answers for it, even with no colors.
let registration: vscode.Disposable | undefined;

// The first character of the first non-blank line.
export function colorAnchor(doc: vscode.TextDocument): vscode.Range | undefined {
  for (let i = 0; i < doc.lineCount; i++) {
    const line = doc.lineAt(i);
    if (!line.isEmptyOrWhitespace) {
      const at = line.firstNonWhitespaceCharacterIndex;
      // One code point, not one UTF-16 unit: the picker's edit rewrites this range, and half a surrogate
      // pair would corrupt the character.
      const width = line.text.codePointAt(at)! > 0xffff ? 2 : 1;
      return new vscode.Range(i, at, i, at + width);
    }
  }
  return undefined;
}

// A code cell of the group with text to anchor on, `preferred` first. Undefined when there's none or the
// user turned color decorators off (then VS Code would show no picker).
export function pickerCell(
  nb: vscode.NotebookDocument,
  group: string,
  preferred?: vscode.NotebookCell,
): vscode.NotebookCell | undefined {
  const candidates = [...(preferred ? [preferred] : []), ...cellsInGroup(nb, group)];
  const cell = candidates.find(
    c => getCellGroup(c) === group && c.kind === vscode.NotebookCellKind.Code && colorAnchor(c.document) !== undefined,
  );
  if (cell && vscode.workspace.getConfiguration('editor', cell.document).get('colorDecorators') === false) return undefined;
  return cell;
}

const hex2 = (v: number) => Math.round(v * 255).toString(16).padStart(2, '0');
const toHex = (c: vscode.Color) => `#${hex2(c.red)}${hex2(c.green)}${hex2(c.blue)}`.toUpperCase(); // alpha ignored
const toColor = (hex: string) => new vscode.Color(...([1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]), 1);

function cellOf(doc: vscode.TextDocument): vscode.NotebookCell | undefined {
  for (const nb of vscode.workspace.notebookDocuments) {
    const cell = nb.getCells().find(c => c.document === doc);
    if (cell) return cell;
  }
  return undefined;
}

const provider: vscode.DocumentColorProvider = {
  provideDocumentColors(doc) {
    const cell = doc.uri.toString() === open ? cellOf(doc) : undefined;
    const color = cell && colorForCell(cell);
    const range = colorAnchor(doc);
    return color && range ? [new vscode.ColorInformation(range, toColor(shownColor(color)))] : [];
  },
  provideColorPresentations(color, { document, range }) {
    const cell = cellOf(document);
    const group = cell && getCellGroup(cell);
    const hex = toHex(color);
    clearTimeout(timer);
    // The picker also asks when it opens, with the color already shown; writing that would dirty the notebook.
    if (cell && group !== undefined && hex !== shownColor(colorForGroup(cell.notebook, group))) {
      timer = setTimeout(async () => report(await setGroupColor(cell.notebook, group, hex)), SETTLE_MS);
    }
    const presentation = new vscode.ColorPresentation(`${group ?? ''} · ${hex}`);
    // Replacing the character with itself: the picker's edit must never change the code.
    presentation.textEdit = vscode.TextEdit.replace(range, document.getText(range));
    return [presentation];
  },
};

// The color detector re-queries only on text edits or when color providers change. An open picker keeps
// calling the provider it started with, so to make the swatch follow a written color the real one stays
// registered and a throwaway registration triggers the re-query.
function refresh(): void {
  vscode.languages
    .registerColorProvider({ notebookType: NOTEBOOK_TYPE }, { provideDocumentColors: () => [], provideColorPresentations: () => [] })
    .dispose();
}

function close(): void {
  if (open === undefined) return;
  open = undefined;
  registration?.dispose(); // also makes VS Code re-query, which removes the swatch
  registration = undefined;
}

// Callers get `cell` from pickerCell, so it has an anchor.
export async function openColorPicker(cell: vscode.NotebookCell): Promise<void> {
  await vscode.window.showNotebookDocument(cell.notebook, {
    selections: [new vscode.NotebookRange(cell.index, cell.index + 1)],
  });
  await vscode.commands.executeCommand('notebook.cell.edit');
  const editor = vscode.window.visibleTextEditors.find(e => e.document === cell.document);
  const anchor = colorAnchor(cell.document);
  if (!editor || !anchor) return;
  // Only now: the editor switches above would otherwise end it before it starts.
  open = cell.document.uri.toString();
  if (registration) refresh();
  else registration = vscode.languages.registerColorProvider({ notebookType: NOTEBOOK_TYPE }, provider);
  editor.selection = new vscode.Selection(anchor.start, anchor.start);
  // ponytail: fixed wait for the color detector to paint the swatch; on a very slow machine the hover can
  // open first and show nothing. Upgrade path: retry showHover once if the user reports it.
  await new Promise(resolve => setTimeout(resolve, PAINT_MS));
  // The hover card that led here is itself a hover on this editor, and showHover would only focus it.
  await Promise.resolve(vscode.commands.executeCommand('editor.action.hideHover')).catch(() => undefined);
  await vscode.commands.executeCommand('editor.action.showHover');
}

export function registerNativePicker(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    { dispose: () => (close(), clearTimeout(timer)) },
    // The user moving the cursor ends it. Not Command: selections set through the API, including the one
    // openColorPicker sets, report that kind.
    vscode.window.onDidChangeTextEditorSelection(e => {
      const byUser = e.kind === vscode.TextEditorSelectionChangeKind.Keyboard || e.kind === vscode.TextEditorSelectionChangeKind.Mouse;
      if (byUser && e.textEditor.document.uri.toString() === open) close();
    }),
    vscode.window.onDidChangeActiveTextEditor(e => {
      if (e?.document.uri.toString() !== open) close();
    }),
    vscode.workspace.onDidChangeNotebookDocument(e => {
      if (open !== undefined && affectsGroups(e)) refresh();
    }),
  );
}
