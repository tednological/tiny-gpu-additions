import * as vscode from 'vscode';
import { GameLoop, HeuristicDungeonMaster } from './GameLoop';
import { TerminalDataListener } from './TerminalListener';

export function activate(context: vscode.ExtensionContext): void {
  const narrator = new HeuristicDungeonMaster();
  const gameLoop = new GameLoop(narrator);
  const terminalListener = new TerminalDataListener();

  context.subscriptions.push(terminalListener);

  let panel: vscode.WebviewPanel | undefined;

  const revealPanel = () => {
    if (panel) {
      panel.reveal(vscode.ViewColumn.Beside);
      return;
    }

    panel = vscode.window.createWebviewPanel(
      'cartographer.map',
      'The Cartographer',
      vscode.ViewColumn.Beside,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, 'dist')],
      },
    );

    panel.webview.html = getWebviewHtml(panel.webview, context);

    panel.onDidDispose(() => {
      panel = undefined;
    });

    panel.webview.onDidReceiveMessage((message) => {
      if (message?.type === 'ready') {
        panel?.webview.postMessage({
          type: 'graph-update',
          graph: gameLoop.getGraph(),
        });
      }
    });
  };

  context.subscriptions.push(
    vscode.commands.registerCommand('cartographer.openMap', () => {
      revealPanel();
    }),
  );

  terminalListener.onDidDetectBlock(async (block) => {
    const graph = await gameLoop.ingest(block);
    if (panel) {
      panel.webview.postMessage({ type: 'graph-update', graph });
    }
  });
}

export function deactivate(): void {
  return;
}

function getWebviewHtml(webview: vscode.Webview, context: vscode.ExtensionContext): string {
  const scriptUri = webview.asWebviewUri(
    vscode.Uri.joinPath(context.extensionUri, 'dist', 'webview.js'),
  );
  const styleUri = webview.asWebviewUri(
    vscode.Uri.joinPath(context.extensionUri, 'dist', 'webview.css'),
  );
  const nonce = getNonce();

  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${webview.cspSource} https: data:; style-src ${webview.cspSource} 'unsafe-inline'; script-src 'nonce-${nonce}';" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>The Cartographer</title>
    <link href="${styleUri}" rel="stylesheet" />
  </head>
  <body>
    <div id="root"></div>
    <script nonce="${nonce}" src="${scriptUri}"></script>
  </body>
</html>`;
}

function getNonce(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let nonce = '';
  for (let i = 0; i < 32; i += 1) {
    nonce += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return nonce;
}
