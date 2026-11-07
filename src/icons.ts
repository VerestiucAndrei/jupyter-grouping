import * as vscode from 'vscode';

// SVG data URIs: decorations and QuickPick items take image URIs, not CSS, and SVG can't use theme
// colors, so every caller passes the already-themed hex.
export function svgUri(svg: string): vscode.Uri {
  return vscode.Uri.parse('data:image/svg+xml;utf8,' + encodeURIComponent(svg));
}

// Glyph-margin bar flush with the cell's left edge. No intrinsic size + preserveAspectRatio=none lets
// gutterIconSize 'cover' stretch it over the whole line height, so consecutive lines join up.
export function stripe(hex: string): vscode.Uri {
  return svgUri(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" preserveAspectRatio="none"><rect width="2.2" height="10" fill="${hex}"/></svg>`,
  );
}

export function dot(hex: string): vscode.Uri {
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><circle cx="5" cy="5" r="4" fill="${hex}"/></svg>`);
}

export function swatch(hex: string): vscode.Uri {
  return svgUri(
    `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect x="1" y="1" width="14" height="14" rx="3" fill="${hex}"/></svg>`,
  );
}
