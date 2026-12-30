const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');

async function runBundle(status, generateArtifact = 'true') {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'relnotes-bundle-'));
  const repo = path.join(temp, 'repo');
  const bundle = path.join(temp, 'action', 'index.js');
  fs.mkdirSync(repo);
  fs.mkdirSync(path.dirname(bundle));
  fs.copyFileSync(path.join(__dirname, '..', 'dist', 'index.js'), bundle);
  const git = (...args) => execFileSync('git', args, { cwd: repo, stdio: 'pipe' });
  const commit = (message) => git('-c', 'user.name=Test', '-c', 'user.email=test@example.com',
    '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=.no-hooks', 'commit', '-qm', message);
  const requests = [];
  const server = http.createServer((req, res) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => {
      requests.push({ method: req.method, url: req.url, body: JSON.parse(body) });
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(status === 201
        ? { name: 'v2', html_url: 'https://example.com/v2' }
        : { message: 'Release creation failed' }));
    });
  });

  try {
    git('init', '-q');
    fs.writeFileSync(path.join(repo, 'example.txt'), 'first');
    git('add', 'example.txt');
    commit('initial');
    git('tag', 'v1');
    fs.writeFileSync(path.join(repo, 'example.txt'), 'second');
    git('add', 'example.txt');
    commit('add feature');
    const output = path.join(temp, 'github-output');
    fs.writeFileSync(output, '');
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    const env = {
      ...process.env,
      NODE_PATH: '',
      GITHUB_REPOSITORY: 'example/repo',
      GITHUB_API_URL: `http://127.0.0.1:${server.address().port}`,
      GITHUB_OUTPUT: output,
      INPUT_GITHUBTOKEN: 'test-token',
      INPUT_NEWTAG: 'v2',
      INPUT_GENERATEARTIFACT: generateArtifact
    };
    const result = await new Promise((resolve, reject) => {
      const child = spawn(process.execPath, [bundle], { cwd: repo, env });
      let logs = '';
      child.stdout.on('data', data => { logs += data; });
      child.stderr.on('data', data => { logs += data; });
      child.on('error', reject);
      child.on('close', code => resolve({ code, logs }));
    });
    return {
      ...result,
      requests,
      output: fs.readFileSync(output, 'utf8'),
      changelog: fs.existsSync(path.join(repo, 'changelog.txt'))
        ? fs.readFileSync(path.join(repo, 'changelog.txt'), 'utf8')
        : null
    };
  } finally {
    if (server.listening) await new Promise(resolve => server.close(resolve));
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

test('isolated bundle creates a release and publishes its output', async () => {
  const result = await runBundle(201);
  assert.equal(result.code, 0, result.logs);
  assert.equal(result.requests.length, 1);
  assert.equal(result.requests[0].method, 'POST');
  assert.equal(result.requests[0].url, '/repos/example/repo/releases');
  assert.equal(result.requests[0].body.tag_name, 'v2');
  assert.match(result.requests[0].body.body, /add feature/);
  assert.match(result.changelog, /add feature/);
  assert.match(result.output, /relnotes<<|relnotes=/);
  assert.match(result.output, /add feature/);
});

test('isolated bundle writes no changelog when generateArtifact is false', async () => {
  const result = await runBundle(201, 'false');
  assert.equal(result.code, 0, result.logs);
  assert.equal(result.requests.length, 1);
  assert.equal(result.changelog, null);
});

test('isolated bundle fails when release creation fails', async () => {
  const result = await runBundle(400);
  assert.notEqual(result.code, 0, result.logs);
  assert.match(result.logs, /Release creation failed/);
  assert.equal(result.changelog, null);
  assert.equal(result.output, '');
});
