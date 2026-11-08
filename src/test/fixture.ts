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
  kinds: ('code' | 'markdown')[] = ['code', 'markdown', 'code'],
  sources: (string | undefined)[] = [],
): Promise<{ nb: vscode.NotebookDocument; file: string }> {
  dir ??= fs.mkdtempSync(path.join(os.tmpdir(), 'jupyter-grouping-'));
  const file = path.join(dir, `sample-${counter++}.ipynb`);
  const cells = kinds.map((cell_type, i) => ({
    cell_type,
    id: `c${i}`,
    source: sources[i] === '' ? [] : [sources[i] ?? (cell_type === 'code' ? `v${i} = ${i}` : `# Heading ${i}`)],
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
