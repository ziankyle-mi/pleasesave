import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const IGNORE_DIRS = new Set(['node_modules', 'dist', '.git', '.playwright-mcp']);
const CODE_EXTS = new Set(['.ts', '.js', '.mjs', '.svelte', '.html']);

const errors = [];
const passed = [];

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (IGNORE_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, out);
    } else if (CODE_EXTS.has(path.extname(entry.name))) {
      out.push(full);
    }
  }
  return out;
}

// 1. .gitignore protects env files
const gitignorePath = path.join(ROOT, '.gitignore');
const gitignore = fs.existsSync(gitignorePath) ? fs.readFileSync(gitignorePath, 'utf8') : '';
if (/^\.env$/m.test(gitignore)) {
  passed.push('.env excluded in .gitignore');
} else {
  errors.push('.env is not excluded in .gitignore');
}

// 2. Strict CSP without unsafe-inline in script-src
const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
if (/script-src\s+'self'(?!\s+'unsafe-inline')/.test(indexHtml)) {
  passed.push("CSP script-src enforces 'self' without 'unsafe-inline'");
} else {
  errors.push("index.html CSP script-src must enforce 'self' without 'unsafe-inline'");
}

const viteCfg = fs.readFileSync(path.join(ROOT, 'vite.config.ts'), 'utf8');
for (const header of [
  'Content-Security-Policy',
  'X-Content-Type-Options',
  'X-Frame-Options',
  'Referrer-Policy',
  'Permissions-Policy',
  'Cross-Origin-Opener-Policy',
  'Cross-Origin-Resource-Policy'
]) {
  if (!viteCfg.includes(header)) {
    errors.push(`vite.config.ts missing security header: ${header}`);
  }
}
if (!viteCfg.includes("script-src 'self' 'unsafe-inline'")) {
  passed.push('vite.config.ts security headers hardened');
} else {
  errors.push("vite.config.ts CSP script-src still allows 'unsafe-inline'");
}

// 3. Scan source files for dangerous sinks & secrets
const files = walk(path.join(ROOT, 'src'));
const dangerousPatterns = [
  { name: 'raw HTML injection ({@html})', re: /\{@html\b/ },
  { name: 'innerHTML assignment', re: /\.innerHTML\s*=/ },
  { name: 'outerHTML assignment', re: /\.outerHTML\s*=/ },
  { name: 'eval() call', re: /\beval\s*\(/ },
  { name: 'new Function()', re: /\bnew\s+Function\s*\(/ },
  { name: 'hardcoded secret token', re: /(?:sk_live_|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|AIza[0-9A-Za-z_-]{35})/ }
];

let sinkIssues = 0;
for (const file of files) {
  const rel = path.relative(ROOT, file);
  const content = fs.readFileSync(file, 'utf8');
  for (const pat of dangerousPatterns) {
    if (pat.re.test(content)) {
      errors.push(`${rel}: matched ${pat.name}`);
      sinkIssues += 1;
    }
  }
}
if (sinkIssues === 0) {
  passed.push(`Scanned ${files.length} source files: zero XSS sinks or hardcoded secrets`);
}

// 4. Verify Zod .strict() and magic-byte validation exist
const securityTs = fs.readFileSync(path.join(ROOT, 'src', 'lib', 'security.ts'), 'utf8');
if (securityTs.includes('.strict()') && securityTs.includes('validateImageMagicBytes') && securityTs.includes('isSafeImageDataUrl')) {
  passed.push('Strict Zod validation, magic-byte check, and safe image URI guard present');
} else {
  errors.push('src/lib/security.ts missing required validation guards');
}

console.log('\nSecurity Check Summary');
console.log('======================');
for (const ok of passed) console.log(`  PASS  ${ok}`);
for (const err of errors) console.error(`  FAIL  ${err}`);

if (errors.length > 0) {
  console.error(`\nSecurity check failed with ${errors.length} issue(s).`);
  process.exit(1);
}
console.log('\nSTATUS: PASSED');
