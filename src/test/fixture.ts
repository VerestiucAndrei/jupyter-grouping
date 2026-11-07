import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';

let dir: string | undefined;
let counter = 0;

// Each call writes a new file: VS Code caches open notebooks by URI, so reusing a path would reuse state.
export async function openSample(
  notebookMeta: object = {},
  cellTags: (string[] | undefined)[] = [undefined, undefined, ['keep-me']],
): Promise<{ nb: vscode.NotebookDocument; file: string }> {
  dir ??= fs.mkdtempSync(path.join(os.tmpdir(), 'jupyter-grouping-'));
  const file = path.join(dir, `sample-${counter++}.ipynb`);
  const sources = [['code', 'a = 1'], ['markdown', '# Title'], ['code', 'b = 2']];
  const cells = sources.map(([cell_type, source], i) => ({
    cell_type,
    id: `c${i}`,
    source: [source],
    metadata: cellTags[i] ? { tags: cellTags[i] } : {},
    ...(cell_type === 'code' ? { execution_count: null, outputs: [] } : {}),
  }));
  fs.writeFileSync(file, JSON.stringify({ cells, metadata: notebookMeta, nbformat: 4, nbformat_minor: 5 }));
  return { nb: await vscode.workspace.openNotebookDocument(vscode.Uri.file(file)), file };
}

export function cleanupSamples(): void {
  if (dir) fs.rmSync(dir, { recursive: true, force: true });
  dir = undefined;
}
