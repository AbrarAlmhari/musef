// Looks for secrets in every file Git could commit, and in the built files.
// Prints where a secret is, never the secret itself.
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const PATTERNS = {
  'Google key': /AIza[\w-]{30,}/,
  'Google key (new style)': /\bAQ\.[\w-]{20,}/,
  'Gemini token': /auth_tokens\/[\w-]{16,}/,
  'Twilio ID': /\b(?:AC|SK)[0-9a-fA-F]{32}\b/,
  'Long hex value': /\b[0-9a-f]{32}\b/,
  'Phone number': /\+\d{10,15}\b/,
  'GitHub token': /\bgh[pousr]_\w{30,}/,
  'Private key': /-----BEGIN [A-Z ]*PRIVATE KEY/,
};

// The real values from the local env files, so a secret is caught whatever it looks like.
const real = {};
for (const name of readdirSync('.').filter((f) => f.startsWith('.env') && f !== '.env.example')) {
  for (const line of readFileSync(name, 'utf8').split(/\r?\n/)) {
    const [, key, raw] = line.match(/^\s*(\w+)\s*=\s*(.+?)\s*$/) ?? [];
    const value = raw?.replace(/^(["'])(.*)\1$/, '$2');
    if (value && value.length >= 6 && !/^(true|false|\d{1,5})$/.test(value)) real[key] = value;
  }
}

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).split('\0').filter(Boolean);
const walk = (dir) =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]))
    : [];

const sources = git('ls-files', '-z', '--cached', '--others', '--exclude-standard').filter(existsSync);
const built = walk('dist');
const found = [];

for (const file of sources) if (/(^|\/)\.env(?!\.example$)/.test(file)) found.push(`${file}: env file must not be committed`);

const check = (label, text, isLockfile = false) => {
  for (const [name, value] of Object.entries(real)) if (text.includes(value)) found.push(`${label}: contains the value of ${name}`);
  if (isLockfile) return; // its checksums look like secrets
  text.split('\n').forEach((line, i) => {
    for (const [name, pattern] of Object.entries(PATTERNS)) if (pattern.test(line)) found.push(`${label}:${i + 1}: ${name}`);
  });
};
for (const file of [...sources, ...built]) check(file, readFileSync(file, 'utf8'), file.endsWith('package-lock.json'));
// What is staged can differ from the file on disk.
for (const file of git('diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z'))
  check(`staged ${file}`, execFileSync('git', ['show', `:${file}`], { encoding: 'utf8', maxBuffer: 5e7 }), file.endsWith('package-lock.json'));

if (found.length) {
  console.error(`Possible secrets found:\n${found.map((f) => `  ${f}`).join('\n')}`);
  process.exit(1);
}
console.log(`No secrets found. Checked ${sources.length} project files, ${built.length} built files and ${Object.keys(real).length} real values.`);
