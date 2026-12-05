const vscode = require('vscode');

function scanDocument(doc, collection) {
  if (!doc) return;
  const text = doc.getText();
  const diags = [];
  const lang = doc.languageId;

  if (lang === 'html') {
    const imgRe = /<img\b(?![^>]*\balt=)[^>]*>/gi;
    let m;
    while ((m = imgRe.exec(text)) !== null) {
      const range = new vscode.Range(doc.positionAt(m.index), doc.positionAt(m.index + m[0].length));
      diags.push(new vscode.Diagnostic(range, '[DynoNode WCAG 1.1.1] <img> missing alt attribute.', vscode.DiagnosticSeverity.Warning));
    }
  } else if (lang === 'sql' || lang === 'postgresql') {
    const idxRe = /CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?!CONCURRENTLY\b)[A-Za-z0-9_.]+/gi;
    let m;
    while ((m = idxRe.exec(text)) !== null) {
      const range = new vscode.Range(doc.positionAt(m.index), doc.positionAt(m.index + m[0].length));
      diags.push(new vscode.Diagnostic(range, '[DynoNode SQLPulse] Use CREATE INDEX CONCURRENTLY to avoid blocking table writes.', vscode.DiagnosticSeverity.Error));
    }
  }
  collection.set(doc.uri, diags);
}

function activate(context) {
  const collection = vscode.languages.createDiagnosticCollection('dynonode-guard');
  context.subscriptions.push(collection);
  if (vscode.window.activeTextEditor) scanDocument(vscode.window.activeTextEditor.document, collection);
  context.subscriptions.push(vscode.workspace.onDidSaveTextDocument((doc) => scanDocument(doc, collection)));
  context.subscriptions.push(vscode.commands.registerCommand('dynonodeGuard.scanDocument', () => {
    if (vscode.window.activeTextEditor) scanDocument(vscode.window.activeTextEditor.document, collection);
  }));
}

function deactivate() {}
module.exports = { activate, deactivate };
