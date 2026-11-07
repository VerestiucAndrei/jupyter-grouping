import * as vscode from 'vscode';
import { registerPainter } from './painter';
import { registerCommands } from './commands';

export function activate(context: vscode.ExtensionContext): void {
  registerPainter(context);
  registerCommands(context);
}
