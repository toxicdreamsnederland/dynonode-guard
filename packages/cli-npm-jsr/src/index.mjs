/**
 * @dynonode/audit — Zero-dependency deterministic WCAG 2.2 AA, SQL Lock & /llms.txt Linter
 */

export function auditHtmlContent(html, fileLabel = 'index.html') {
  const findings = [];
  const str = String(html || '');

  if (!/<html[^>]*\blang=["'][a-zA-Z-]+["']/i.test(str) && /<html/i.test(str)) {
    findings.push({
      rule: 'WCAG-3.1.1-HTML-LANG',
      severity: 'error',
      file: fileLabel,
      message: 'Missing explicit lang attribute on <html> element (WCAG 2.2 SC 3.1.1 / EN 301 549 9.3.1.1).'
    });
  }

  const imgRegex = /<img\b(?![^>]*\balt=)[^>]*>/gi;
  let m;
  while ((m = imgRegex.exec(str)) !== null) {
    findings.push({
      rule: 'WCAG-1.1.1-IMG-ALT',
      severity: 'error',
      file: fileLabel,
      message: `<img> missing alt attribute (WCAG 2.2 SC 1.1.1): ${m[0].slice(0, 80)}`
    });
  }

  const emptyBtnRegex = /<button\b(?![^>]*\baria-label=)(?![^>]*\btitle=)[^>]*>\s*<\/button>/gi;
  while ((m = emptyBtnRegex.exec(str)) !== null) {
    findings.push({
      rule: 'WCAG-4.1.2-BUTTON-NAME',
      severity: 'error',
      file: fileLabel,
      message: 'Empty <button> without accessible text or aria-label (WCAG 2.2 SC 4.1.2).'
    });
  }

  if (/acsbapp\.com|accessibe|userway\.org/i.test(str)) {
    findings.push({
      rule: 'EAA-DOM-OVERLAY-RISK',
      severity: 'warning',
      file: fileLabel,
      message: 'Third-party JS accessibility overlay detected; static-DOM remediation is required for EN 301 549 / ADA compliance.'
    });
  }

  return findings;
}

export function auditSqlMigrationContent(sql, fileLabel = 'migration.sql') {
  const findings = [];
  const str = String(sql || '');

  const nonConcurrentIdx = /CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?!CONCURRENTLY\b)(?!IF\s+NOT\s+EXISTS\s+CONCURRENTLY\b)[a-zA-Z0-9_."]+/gi;
  let m;
  while ((m = nonConcurrentIdx.exec(str)) !== null) {
    findings.push({
      rule: 'SQLPULSE-LOCK-001',
      severity: 'error',
      file: fileLabel,
      message: `Blocking CREATE INDEX without CONCURRENTLY acquires SHARE lock on table: "${m[0]}"`
    });
  }

  if (/ALTER\s+TABLE\b/i.test(str) && !/SET\s+(?:LOCAL\s+)?lock_timeout/i.test(str)) {
    findings.push({
      rule: 'SQLPULSE-LOCK-002',
      severity: 'warning',
      file: fileLabel,
      message: 'ALTER TABLE executed without explicit SET lock_timeout guard; risks lock-queue amplification.'
    });
  }

  return findings;
}
