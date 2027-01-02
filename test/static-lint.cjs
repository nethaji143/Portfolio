'use strict';

const assert = require('node:assert/strict');
const {readdirSync} = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {test} = require('node:test');
const {ESLint} = require('eslint');

const root = path.resolve(__dirname, '..');
const staticRoot = path.join(root, 'backend/src/main/resources/static');

// Independent inventory: do not reuse the lint command's glob or config.
function scripts(dir) {
  return readdirSync(dir, {withFileTypes: true}).flatMap(entry => {
    const file = path.join(dir, entry.name);
    return entry.isDirectory() ? scripts(file) : entry.isFile() && file.endsWith('.js') ? [file] : [];
  });
}
const expected = scripts(staticRoot).sort();

test('the actual npm lint command covers every static JavaScript file', () => {
  assert.ok(expected.length >= 11, 'Static script inventory unexpectedly shrank');
  for (const name of ['privacy.js', 'portfolio-worker.js']) {
    assert.ok(expected.includes(path.join(staticRoot, name)), name);
  }
  // Invoke exactly the same script CI uses, with machine-readable output.
  const args = ['run', '--silent', 'lint', '--', '--format', 'json'];
  const run = process.env.npm_execpath
    ? spawnSync(process.execPath, [process.env.npm_execpath, ...args], {
      cwd: root, encoding: 'utf8', maxBuffer: 10 * 1024 * 1024
    })
    : spawnSync('npm', args, {
      cwd: root, encoding: 'utf8', maxBuffer: 10 * 1024 * 1024,
      shell: process.platform === 'win32'
    });
  assert.ifError(run.error);
  assert.equal(run.status, 0, run.stderr + run.stdout);
  const results = JSON.parse(run.stdout);
  assert.deepEqual(results.map(result => path.resolve(result.filePath)).sort(), expected,
    'Lint must report every static script exactly once');
  for (const result of results) {
    assert.equal(result.errorCount + result.warningCount, 0, result.filePath);
  }
});

test('undeclared identifiers fail lint in every static script', async () => {
  const eslint = new ESLint({cwd: root});
  for (const file of expected) {
    const [result] = await eslint.lintText('portfolioUniqueUndeclaredLintProbe();', {filePath: file});
    assert.equal(result.fatalErrorCount, 0, file);
    assert.equal(result.errorCount, 1, file);
    assert.equal(result.warningCount, 0, file);
    assert.equal(result.messages[0].ruleId, 'no-undef', file);
  }
});

test('shared classic-script globals and worker globals have the right scope', async () => {
  const eslint = new ESLint({cwd: root});
  const lint = async (name, code) => {
    const [result] = await eslint.lintText(code, {filePath: path.join(staticRoot, name)});
    return result.messages.map(message => message.ruleId);
  };
  assert.deepEqual(await lint('life-app.js', 'token = ""; console.log(Life.views);'), []);
  assert.deepEqual(await lint('privacy.js', 'console.log(Life.views);'), ['no-undef']);
  assert.deepEqual(await lint('portfolio-worker.js', 'self.addEventListener("fetch", () => {});'), []);
  assert.deepEqual(await lint('portfolio-worker.js', 'document.querySelector("body");'), ['no-undef']);
});
