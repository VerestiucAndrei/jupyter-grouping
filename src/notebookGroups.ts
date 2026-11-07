import * as vscode from 'vscode';
import { groupFromTags, withGroup } from './tags';
import { parseColor, hashColor, nextFreeColor } from './palette';

// The only module that knows where group data lives. VS Code >= 1.88 exposes the raw ipynb
// metadata at cell.metadata.metadata (cell) and notebook.metadata.metadata (top level).
export const NOTEBOOK_TYPE = 'jupyter-notebook';
const META_KEY = 'jupyter_grouping';

export type ColorMap = Readonly<Record<string, string>>;

// hasOwn, not `in`/indexing: a group named e.g. "constructor" must not hit Object.prototype.
function colorIn(colors: ColorMap, group: string): string | undefined {
  return Object.hasOwn(colors, group) ? colors[group] : undefined;
}

export function getCellGroup(cell: vscode.NotebookCell): string | undefined {
  return groupFromTags(cell.metadata?.metadata?.tags);
}

export function getColorMap(notebook: vscode.NotebookDocument): ColorMap {
  const raw = notebook.metadata?.metadata?.[META_KEY]?.colors;
  if (typeof raw !== 'object' || raw === null) return {};
  const colors: Record<string, string> = {};
  for (const [group, value] of Object.entries(raw)) {
    const color = parseColor(value);
    if (color !== undefined) colors[group] = color;
  }
  return colors;
}

export function listGroups(notebook: vscode.NotebookDocument): string[] {
  return [...groupsAfter(notebook, new Map())];
}

export function colorForGroup(notebook: vscode.NotebookDocument, group: string): string {
  return colorIn(getColorMap(notebook), group) ?? hashColor(group);
}

export function colorForCell(cell: vscode.NotebookCell): string | undefined {
  const group = getCellGroup(cell);
  return group === undefined ? undefined : colorForGroup(cell.notebook, group);
}

export interface GroupSummary {
  name: string;
  color: string;
  count: number;
}

// First-appearance order, for the visual picker.
export function groupSummaries(notebook: vscode.NotebookDocument): GroupSummary[] {
  const counts = new Map<string, number>();
  for (const cell of notebook.getCells()) {
    const group = getCellGroup(cell);
    if (group !== undefined) counts.set(group, (counts.get(group) ?? 0) + 1);
  }
  return [...counts].map(([name, count]) => ({ name, color: colorForGroup(notebook, name), count }));
}

export function cellsInGroup(notebook: vscode.NotebookDocument, group: string): vscode.NotebookCell[] {
  return notebook.getCells().filter(c => getCellGroup(c) === group);
}

// A group exists only while cells carry its tag, so deleting it means untagging all of them.
export function ungroupAll(notebook: vscode.NotebookDocument, group: string): Thenable<boolean> {
  return assignGroup(cellsInGroup(notebook, group), undefined);
}

// The name annotation goes on the first code cell of each run of a group. Markdown is skipped both ways:
// rendered markdown has no editor to annotate, so a group's header cell shouldn't hide its first code cell.
export function startsRun(cell: vscode.NotebookCell): boolean {
  const group = getCellGroup(cell);
  if (group === undefined || cell.kind !== vscode.NotebookCellKind.Code) return false;
  const cells = cell.notebook.getCells();
  for (let i = cell.index - 1; i >= 0; i--) {
    if (cells[i].kind === vscode.NotebookCellKind.Code) return getCellGroup(cells[i]) !== group;
  }
  return true;
}

// Group data is metadata, and cells only move on content changes. Output streaming and execution
// state fire this event constantly during runs, so listeners filter them out.
export function affectsGroups(e: vscode.NotebookDocumentChangeEvent): boolean {
  return e.metadata !== undefined || e.contentChanges.length > 0 || e.cellChanges.some(c => c.metadata !== undefined);
}

export function assignGroup(cells: readonly vscode.NotebookCell[], group: string | undefined): Thenable<boolean> {
  if (cells.length === 0) return Promise.resolve(true);
  const nb = cells[0].notebook;
  const changes = new Map(cells.map(c => [c.index, group]));
  const colors: Record<string, string> = { ...getColorMap(nb) };
  if (group !== undefined && colorIn(colors, group) === undefined) {
    if (listGroups(nb).includes(group)) {
      // Already on screen with its hash color (tagged outside the extension): pin that, don't recolor it.
      colors[group] = hashColor(group);
    } else {
      // Avoid every color currently shown, including hash colors of unrecorded groups.
      const used = new Set<string>();
      for (const g of groupsAfter(nb, changes)) if (g !== group) used.add(colorForGroup(nb, g));
      colors[group] = nextFreeColor(used, group);
    }
  }
  return applyGroups(nb, changes, colors);
}

export function renameGroup(notebook: vscode.NotebookDocument, from: string, to: string): Thenable<boolean> {
  if (from === to) return Promise.resolve(true);
  const changes = new Map(notebook.getCells().filter(c => getCellGroup(c) === from).map(c => [c.index, to]));
  const colors: Record<string, string> = { ...getColorMap(notebook) };
  // Merging into an existing group keeps the color the target is shown with.
  if (colorIn(colors, to) === undefined) {
    colors[to] = listGroups(notebook).includes(to) ? hashColor(to) : colorForGroup(notebook, from);
  }
  return applyGroups(notebook, changes, colors);
}

// Resolves false without editing for anything but a #RRGGBB color.
export function setGroupColor(notebook: vscode.NotebookDocument, group: string, color: string): Thenable<boolean> {
  const parsed = parseColor(color);
  if (parsed === undefined) return Promise.resolve(false);
  return applyGroups(notebook, new Map(), { ...getColorMap(notebook), [group]: parsed });
}

// Distinct groups, first-appearance order, as they would be after applying `changes` (cell index -> new group).
function groupsAfter(nb: vscode.NotebookDocument, changes: ReadonlyMap<number, string | undefined>): Set<string> {
  const groups = new Set<string>();
  for (const cell of nb.getCells()) {
    const group = changes.has(cell.index) ? changes.get(cell.index) : getCellGroup(cell);
    if (group !== undefined) groups.add(group);
  }
  return groups;
}

// The single write path. Only cells in `changes` are rewritten, so cells the user didn't target keep
// their metadata byte-for-byte. One WorkspaceEdit = one undo step.
function applyGroups(
  nb: vscode.NotebookDocument,
  changes: ReadonlyMap<number, string | undefined>,
  colors: ColorMap,
): Thenable<boolean> {
  const edits: vscode.NotebookEdit[] = [];
  for (const [index, group] of changes) {
    const meta = nb.cellAt(index).metadata;
    const inner = { ...meta.metadata, tags: withGroup(meta.metadata?.tags, group) };
    if (inner.tags.length === 0) delete (inner as { tags?: string[] }).tags;
    edits.push(vscode.NotebookEdit.updateCellMetadata(index, { ...meta, metadata: inner }));
  }

  const present = groupsAfter(nb, changes);
  const kept = Object.fromEntries(Object.entries(colors).filter(([g]) => present.has(g)));
  const nbInner = { ...nb.metadata.metadata };
  if (Object.keys(kept).length > 0) nbInner[META_KEY] = { colors: kept };
  else delete nbInner[META_KEY];
  edits.push(vscode.NotebookEdit.updateNotebookMetadata({ ...nb.metadata, metadata: nbInner }));

  const edit = new vscode.WorkspaceEdit();
  edit.set(nb.uri, edits);
  return vscode.workspace.applyEdit(edit);
}
