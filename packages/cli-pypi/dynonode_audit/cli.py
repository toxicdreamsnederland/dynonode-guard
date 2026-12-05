#!/usr/bin/env python3
"""dynonode-audit — Zero-dependency WCAG 2.2 AA & PostgreSQL Migration Lock CLI."""
import json
import os
import re
import sys
from html.parser import HTMLParser


class WcagDomParser(HTMLParser):
    def __init__(self, file_label: str):
        super().__init__()
        self.file_label = file_label
        self.findings = []
        self.saw_html = False
        self.has_lang = False

    def handle_starttag(self, tag, attrs):
        attr_map = {k.lower(): (v or "") for k, v in attrs}
        t = tag.lower()
        if t == "html":
            self.saw_html = True
            if attr_map.get("lang", "").strip():
                self.has_lang = True
        elif t == "img":
            if "alt" not in attr_map:
                self.findings.append({
                    "rule": "WCAG-1.1.1-IMG-ALT",
                    "severity": "error",
                    "file": self.file_label,
                    "message": "<img> element missing alt attribute (WCAG 2.2 SC 1.1.1)."
                })

    def finalize(self):
        if self.saw_html and not self.has_lang:
            self.findings.append({
                "rule": "WCAG-3.1.1-HTML-LANG",
                "severity": "error",
                "file": self.file_label,
                "message": "<html> element missing explicit lang attribute (WCAG 2.2 SC 3.1.1)."
            })
        return self.findings


def audit_html(content: str, label: str = "index.html"):
    parser = WcagDomParser(label)
    parser.feed(content)
    return parser.finalize()


def audit_sql(content: str, label: str = "migration.sql"):
    findings = []
    for m in re.finditer(r"CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?!CONCURRENTLY\b)[A-Za-z0-9_.]+", content, re.I):
        findings.append({
            "rule": "SQLPULSE-LOCK-001",
            "severity": "error",
            "file": label,
            "message": f"Blocking CREATE INDEX without CONCURRENTLY: {m.group(0)}"
        })
    return findings


def main():
    args = sys.argv[1:]
    if "--selftest" in args:
        bad_h = audit_html("<html><body><img src='a.jpg'></body></html>", "bad.html")
        good_h = audit_html("<html lang='en'><body><img src='a.jpg' alt='Hero'></body></html>", "good.html")
        bad_s = audit_sql("CREATE INDEX idx_a ON orders(id);", "01.sql")
        good_s = audit_sql("CREATE INDEX CONCURRENTLY idx_a ON orders(id);", "02.sql")
        ok = len(bad_h) == 2 and len(good_h) == 0 and len(bad_s) == 1 and len(good_s) == 0
        print(json.dumps({"ok": ok, "badHtml": len(bad_h), "goodHtml": len(good_h), "badSql": len(bad_s), "goodSql": len(good_s)}, indent=2))
        sys.exit(0 if ok else 1)

    target = next((a for a in args if not a.startswith("--")), ".")
    findings = []
    if os.path.isfile(target):
        files = [target]
    else:
        files = []
        for root, dirs, names in os.walk(target):
            dirs[:] = [d for d in dirs if d not in ("node_modules", ".git", "__pycache__")]
            for n in names:
                files.append(os.path.join(root, n))

    for fp in files:
        ext = os.path.splitext(fp)[1].lower()
        try:
            if ext in (".html", ".htm"):
                with open(fp, "r", encoding="utf-8", errors="ignore") as f:
                    findings.extend(audit_html(f.read(), fp))
            elif ext == ".sql":
                with open(fp, "r", encoding="utf-8", errors="ignore") as f:
                    findings.extend(audit_sql(f.read(), fp))
        except OSError:
            pass

    errors = [x for x in findings if x["severity"] == "error"]
    print(json.dumps({"ok": len(errors) == 0, "errorCount": len(errors), "findings": findings[:50]}, indent=2))
    sys.exit(0 if len(errors) == 0 else 1)


if __name__ == "__main__":
    main()
