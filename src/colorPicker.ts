import * as vscode from 'vscode';
import { PRESETS } from './palette';
import {
  NOTEBOOK_TYPE,
  affectsGroups,
  cellsInGroup,
  groupSummaries,
  listGroups,
  setGroupColor,
  ungroupAll,
} from './notebookGroups';
import { COMMAND_IDS, renameFlow, report } from './commands';

export const VIEW_ID = 'jupyterGrouping.groups';

export type FromView =
  | { type: 'ready' }
  | { type: 'setColor'; group: string; color: string }
  | { type: 'rename' | 'ungroup' | 'select'; group: string };

// Shape check only: whether the group exists and the color is valid is checked against the live notebook.
export function parseMessage(msg: unknown): FromView | undefined {
  if (typeof msg !== 'object' || msg === null) return undefined;
  const { type, group, color } = msg as Record<string, unknown>;
  if (type === 'ready') return { type };
  if (typeof group !== 'string') return undefined;
  if (type === 'setColor') return typeof color === 'string' ? { type, group, color } : undefined;
  if (type === 'rename' || type === 'ungroup' || type === 'select') return { type, group };
  return undefined;
}

function jupyterEditor(editor: vscode.NotebookEditor | undefined): vscode.NotebookEditor | undefined {
  return editor?.notebook.notebookType === NOTEBOOK_TYPE ? editor : undefined;
}

// ponytail: two hosts for the same page (Explorer section + tab beside the notebook) while the user
// picks one; delete the other host's registration and contribution afterwards.
export function registerColorPicker(context: vscode.ExtensionContext): void {
  // The last Jupyter notebook the user was in: focusing the picker tab makes activeNotebookEditor undefined.
  let editor = jupyterEditor(vscode.window.activeNotebookEditor);
  const pages = new Set<vscode.Webview>();
  let pendingFocus: string | undefined;

  const state = () => ({
    type: 'state',
    notebook: editor ? editor.notebook.uri.path.split('/').pop() : undefined,
    presets: PRESETS,
    groups: editor ? groupSummaries(editor.notebook) : [],
  });
  const refresh = () => pages.forEach(page => void page.postMessage(state()));

  const handle = async (page: vscode.Webview, raw: unknown) => {
    const msg = parseMessage(raw);
    if (!msg) return;
    if (msg.type === 'ready') {
      await page.postMessage(state());
      if (pendingFocus !== undefined) void page.postMessage({ type: 'focus', group: pendingFocus });
      pendingFocus = undefined;
      return;
    }
    const nb = editor?.notebook;
    // The page may be stale (notebook changed or closed since it rendered); never act on a group that's gone.
    if (!editor || !nb || nb.isClosed || !listGroups(nb).includes(msg.group)) return;
    switch (msg.type) {
      case 'setColor':
        return report(await setGroupColor(nb, msg.group, msg.color));
      case 'rename':
        return renameFlow(nb, msg.group);
      case 'ungroup':
        return report(await ungroupAll(nb, msg.group));
      case 'select': {
        const selections = cellsInGroup(nb, msg.group).map(c => new vscode.NotebookRange(c.index, c.index + 1));
        const shown = await vscode.window.showNotebookDocument(nb, { viewColumn: editor.viewColumn, selections });
        shown.revealRange(selections[0], vscode.NotebookEditorRevealType.InCenterIfOutsideViewport);
        return;
      }
    }
  };

  const attach = (webview: vscode.Webview): vscode.Disposable => {
    webview.options = { enableScripts: true };
    webview.html = pickerHtml(webview);
    pages.add(webview);
    const sub = webview.onDidReceiveMessage(raw => handle(webview, raw));
    return { dispose: () => (pages.delete(webview), sub.dispose()) };
  };

  // Host A: section in the Explorer.
  const view = vscode.window.registerWebviewViewProvider(VIEW_ID, {
    resolveWebviewView(webviewView) {
      const page = attach(webviewView.webview);
      webviewView.onDidDispose(() => page.dispose());
    },
  });

  // Host B: a tab beside the notebook, opened on demand.
  let panel: vscode.WebviewPanel | undefined;
  const showPicker = vscode.commands.registerCommand(COMMAND_IDS.showPicker, (group?: unknown) => {
    pendingFocus = typeof group === 'string' ? group : undefined;
    if (panel) {
      panel.reveal(vscode.ViewColumn.Beside, true);
      if (pendingFocus !== undefined) void panel.webview.postMessage({ type: 'focus', group: pendingFocus });
      return;
    }
    panel = vscode.window.createWebviewPanel(
      'jupyterGrouping.picker',
      'Group Colors',
      { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true },
      { enableScripts: true },
    );
    const page = attach(panel.webview);
    panel.onDidDispose(() => {
      page.dispose();
      panel = undefined;
    });
  });

  context.subscriptions.push(
    view,
    showPicker,
    vscode.window.onDidChangeActiveNotebookEditor(e => {
      const next = jupyterEditor(e);
      if (next && next !== editor) {
        editor = next;
        refresh();
      }
    }),
    vscode.workspace.onDidCloseNotebookDocument(nb => {
      if (editor?.notebook === nb) {
        editor = undefined;
        refresh();
      }
    }),
    vscode.workspace.onDidChangeNotebookDocument(e => {
      if (e.notebook === editor?.notebook && affectsGroups(e)) refresh();
    }),
    { dispose: () => panel?.dispose() },
  );
}

function pickerHtml(webview: vscode.Webview): string {
  const nonce = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}';">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>
  body { padding: 8px 12px; color: var(--vscode-foreground); font-family: var(--vscode-font-family); font-size: var(--vscode-font-size); }
  main { max-width: 560px; }
  h2 { margin: 4px 0 10px; font-size: 11px; font-weight: 600; letter-spacing: .04em; text-transform: uppercase; color: var(--vscode-descriptionForeground); }
  p.empty { color: var(--vscode-descriptionForeground); }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
  li { display: grid; grid-template-columns: auto 1fr auto; gap: 6px 10px; align-items: center; padding: 10px;
       border: 1px solid var(--vscode-widget-border, var(--vscode-panel-border, transparent)); border-radius: 6px; }
  li.focused { outline: 2px solid var(--vscode-focusBorder); }
  .swatch { grid-row: 1 / 4; align-self: start; width: 34px; height: 34px; padding: 0; border: none; border-radius: 6px; background: none; cursor: pointer; }
  .name { all: unset; font-weight: 600; cursor: pointer; }
  .name:hover { text-decoration: underline; }
  .name:focus-visible, .preset:focus-visible, .swatch:focus-visible { outline: 1px solid var(--vscode-focusBorder); outline-offset: 2px; }
  .count { margin-left: 6px; font-size: 12px; color: var(--vscode-descriptionForeground); }
  .hex { width: 8ch; padding: 2px 5px; border-radius: 3px; font-family: var(--vscode-editor-font-family);
         color: var(--vscode-input-foreground); background: var(--vscode-input-background); border: 1px solid var(--vscode-input-border, transparent); }
  .hex:focus { outline: 1px solid var(--vscode-focusBorder); }
  .hex.bad { border-color: var(--vscode-inputValidation-errorBorder); }
  .presets, .actions { grid-column: 2 / 4; display: flex; flex-wrap: wrap; gap: 5px; }
  .preset { width: 18px; height: 18px; padding: 0; border: none; border-radius: 4px; cursor: pointer; }
  .preset.current { outline: 2px solid var(--vscode-foreground); outline-offset: 1px; }
  .action { padding: 3px 10px; border: none; border-radius: 3px; cursor: pointer;
            color: var(--vscode-button-secondaryForeground); background: var(--vscode-button-secondaryBackground); }
  .action:hover { background: var(--vscode-button-secondaryHoverBackground); }
</style>
</head>
<body>
<main>
  <h2 id="title"></h2>
  <p class="empty" id="empty"></p>
  <ul id="groups"></ul>
</main>
<template id="row">
  <li>
    <input type="color" class="swatch">
    <div><button class="name"></button><span class="count"></span></div>
    <input class="hex" maxlength="7" spellcheck="false">
    <div class="presets"></div>
    <div class="actions"><button class="action rename">Rename</button><button class="action ungroup">Ungroup</button></div>
  </li>
</template>
<script nonce="${nonce}">
  const vscode = acquireVsCodeApi();
  const HEX = /^#[0-9a-f]{6}$/i;
  let presets = [];
  const send = (type, group, color) => vscode.postMessage({ type, group, color });
  const isDark = () => document.body.classList.contains('vscode-dark') ||
    document.body.classList.contains('vscode-high-contrast') && !document.body.classList.contains('vscode-high-contrast-light');
  // Presets are stored by their light hex but painted with their dark step on dark themes; show what's painted.
  const painted = hex => { const p = presets.find(p => p.light === hex); return p ? (isDark() ? p.dark : p.light) : hex; };

  function row(g) {
    const li = document.getElementById('row').content.firstElementChild.cloneNode(true);
    li.dataset.group = g.name;
    const swatch = li.querySelector('.swatch');
    swatch.value = painted(g.color).toLowerCase();
    swatch.setAttribute('aria-label', 'Pick a color for ' + g.name);
    swatch.addEventListener('change', () => send('setColor', g.name, swatch.value)); // on close, not while dragging
    const name = li.querySelector('.name');
    name.textContent = g.name;
    name.title = 'Select the cells of ' + g.name;
    name.addEventListener('click', () => send('select', g.name));
    li.querySelector('.count').textContent = g.count + (g.count === 1 ? ' cell' : ' cells');
    const hex = li.querySelector('.hex');
    hex.value = g.color;
    hex.setAttribute('aria-label', 'Hex color of ' + g.name);
    const commit = () => {
      const ok = HEX.test(hex.value);
      hex.classList.toggle('bad', !ok);
      if (ok && hex.value.toUpperCase() !== g.color) send('setColor', g.name, hex.value);
    };
    hex.addEventListener('keydown', e => { if (e.key === 'Enter') commit(); });
    hex.addEventListener('blur', commit);
    const row = li.querySelector('.presets');
    for (const p of presets) {
      const b = document.createElement('button');
      b.className = 'preset' + (p.light === g.color ? ' current' : '');
      b.style.background = isDark() ? p.dark : p.light;
      b.title = p.name;
      b.setAttribute('aria-label', p.name + (p.light === g.color ? ' (current)' : ''));
      b.addEventListener('click', () => send('setColor', g.name, p.light));
      row.append(b);
    }
    li.querySelector('.rename').addEventListener('click', () => send('rename', g.name));
    li.querySelector('.ungroup').addEventListener('click', () => send('ungroup', g.name));
    return li;
  }

  window.addEventListener('message', ({ data }) => {
    if (data.type === 'state') {
      presets = data.presets;
      document.getElementById('title').textContent = data.notebook ? 'Groups in ' + data.notebook : '';
      document.getElementById('empty').textContent = !data.notebook
        ? 'Open a Jupyter notebook to see its cell groups.'
        : data.groups.length ? '' : 'No groups yet. Use Cell Group… on a cell.';
      document.getElementById('groups').replaceChildren(...data.groups.map(row));
    } else if (data.type === 'focus') {
      const li = [...document.querySelectorAll('li')].find(li => li.dataset.group === data.group);
      if (!li) return;
      document.querySelectorAll('li.focused').forEach(el => el.classList.remove('focused'));
      li.classList.add('focused');
      li.scrollIntoView({ block: 'nearest' });
      li.querySelector('.swatch').focus();
    }
  });
  send('ready');
</script>
</body>
</html>`;
}
