import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

// Deliberately limited to inline Markdown links; anchors and remote URLs are not verified.
export function checkDocs(root, files) {
  const issues = [];
  let checked = 0;
  for (const file of [...new Set(files)].sort()) {
    const source = resolve(root, file);
    if (!/\.md$/i.test(file) || !existsSync(source)) continue;
    const lines = readFileSync(source, 'utf8').split(/\r?\n/);
    let fence = '';
    for (const [index, line] of lines.entries()) {
      const marker = line.match(/^\s*(`{3,}|~{3,})/);
      if (marker) {
        if (!fence) fence = marker[1];
        else if (marker[1][0] === fence[0] && marker[1].length >= fence.length) fence = '';
        continue;
      }
      if (fence) continue;
      const prose = line.replace(/`+[^`]*`+/g, '');
      for (const match of prose.matchAll(/\]\(\s*(?:<([^>]+)>|([^\s)]+))(?:\s+[^)]*)?\)/g)) {
        const href = match[1] ?? match[2];
        if (href.startsWith('#') || href.startsWith('//') || /^[a-z][a-z0-9+.-]*:/i.test(href)) continue;
        checked += 1;
        let target;
        try {
          target = resolve(dirname(source), decodeURIComponent(href.split('#')[0].split('?')[0]));
        } catch {
          issues.push({ file, line: index + 1, href, reason: 'invalid URL encoding' });
          continue;
        }
        const rel = relative(root, target);
        if (isAbsolute(rel) || rel === '..' || rel.startsWith('..' + sep) || !existsSync(target)) {
          issues.push({ file, line: index + 1, href, reason: 'missing or outside repository' });
        }
      }
    }
  }
  return { checked, issues };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../', import.meta.url));
  try {
    const files = execFileSync('git', ['ls-files', '-c', '-o', '--exclude-standard', '-z'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
    const result = checkDocs(root, files);
    for (const issue of result.issues) console.error(`${issue.file}:${issue.line}: ${issue.href} (${issue.reason})`);
    if (!result.checked) {
      console.error('BLOCKED: no local inline Markdown links checked');
      process.exitCode = 2;
    } else {
      console.log(`${result.issues.length ? 'FAIL' : 'PASS'}: ${result.checked} local inline Markdown links; ${result.issues.length} broken.`);
      process.exitCode = result.issues.length ? 1 : 0;
    }
  } catch (error) {
    console.error(`BLOCKED: ${error.message}`);
    process.exitCode = 2;
  }
}
