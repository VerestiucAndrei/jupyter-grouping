import * as vscode from 'vscode';
import { registerPainter } from './painter';

export function activate(context: vscode.ExtensionContext): void {
  registerPainter(context);
}
