import * as vscode from 'vscode';
import { registerPainter } from './painter';
import { registerCommands } from './commands';
import { registerStatusBar } from './statusBar';
import { registerNativePicker } from './nativePicker';

export function activate(context: vscode.ExtensionContext): void {
  registerPainter(context);
  registerCommands(context);
  registerStatusBar(context);
  registerNativePicker(context);
}
