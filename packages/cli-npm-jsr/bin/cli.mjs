#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { auditHtmlContent, auditSqlMigrationContent } from '../src/index.mjs';

const args = process.argv.slice(2);

if (args.includes('--selftest')) {
  const badHtml = auditHtmlContent('<html><body><img src="hero.jpg"><button></button></body></html>', 'bad.html');
  const goodHtml = auditHtmlContent('<html lang="en"><body><img src="hero.jpg" alt="Product UI"><button aria-label="Close">X</button></body></html>', 'good.html');
  const badSql = auditSqlMigrationContent('CREATE INDEX idx_users_email ON users(email);', '01.sql');
  const goodSql = auditSqlMigrationContent('SET lock_timeout = \'2s\'; CREATE INDEX CONCURRENTLY idx_users_email ON users(email);', '02.sql');
  const ok = badHtml.length >= 3 && goodHtml.length === 0 && badSql.length === 1 && goodSql.length === 0;
  console.log(JSON.stringify({ ok, badHtmlFindings: badHtml.length, goodHtmlFindings: goodHtml.length, badSqlFindings: badSql.length, goodSqlFindings: goodSql.length }, null, 2));
  process.exit(ok ? 0 : 1);
}

const target = args.find((a) => !a.startsWith('--')) || '.';
const resolved = path.resolve(target);
const findings = [];

function walk(p) {
  if (!fs.existsSync(p)) return;
  const st = fs.statSync(p);
  if (st.isDirectory()) {
    for (const entry of fs.readdirSync(p)) {
      if (['node_modules', '.git', 'dist_com'].includes(entry)) continue;
      walk(path.join(p, entry));
    }
    return;
  }
  const ext = path.extname(p).toLowerCase();
  if (ext === '.html' || ext === '.htm') {
    findings.push(...auditHtmlContent(fs.readFileSync(p, 'utf8'), path.relative(process.cwd(), p)));
  } else if (ext === '.sql') {
    findings.push(...auditSqlMigrationContent(fs.readFileSync(p, 'utf8'), path.relative(process.cwd(), p)));
  }
}

walk(resolved);
const errors = findings.filter((f) => f.severity === 'error');
console.log(JSON.stringify({
  ok: errors.length === 0,
  scanned: resolved,
  errorCount: errors.length,
  warningCount: findings.length - errors.length,
  findings: findings.slice(0, 50),
  cloudBatchUpgrade: 'https://wcag.dynonode.com (50-URL Batch Audit · €29 / US$35)'
}, null, 2));
process.exit(errors.length === 0 ? 0 : 1);
