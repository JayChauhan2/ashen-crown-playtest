import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { models, root, setup } from './setup.mjs';
import path from 'node:path';
const children = new Set();
function stop() {
  for (const child of children) child.kill();
}
process.on('exit', stop);
process.on('SIGINT', () => process.exit(130));
process.on('SIGTERM', () => process.exit(143));
function launch(file, args) {
  const child = spawn(file, args, { cwd: root, stdio: 'inherit' });
  children.add(child);
  child.once('error', (error) => {
    console.error(error.message);
    process.exit(1);
  });
  child.once('exit', (code) => {
    children.delete(child);
    process.exit(code ?? 1);
  });
  return child;
}
const basePort = Number(process.env.ASHEN_PORT || 5180);
if (!Number.isInteger(basePort) || basePort < 1024 || basePort > 65533)
  throw Error('Invalid ASHEN_PORT');
const server = await setup();
for (const [i, model] of models.entries()) {
  const port = basePort + i + 1;
  const url = 'http://127.0.0.1:' + port;
  const modelId = path.basename(model);
  const props = await fetch(url + '/v1/models', { signal: AbortSignal.timeout(1500) })
    .then((r) => r.json())
    .catch(() => null);
  if (props?.data?.some((m) => m.id === modelId)) continue;
  launch(server, [
    '--host',
    '127.0.0.1',
    '--port',
    String(port),
    '-c',
    i ? '8192' : '4096',
    '--parallel',
    '1',
    '--alias',
    modelId,
    '-m',
    model,
  ]);
  const deadline = Date.now() + 300000;
  while (
    !(await fetch(url + '/health', { signal: AbortSignal.timeout(2000) })
      .then((r) => r.ok)
      .catch(() => false))
  ) {
    if (Date.now() > deadline) throw Error('Model startup timed out on port ' + port);
    await delay(500);
  }
}
console.log('Open http://127.0.0.1:' + basePort + ' and choose Learn to play.');
launch(process.execPath, [
  path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'),
  '--host',
  '127.0.0.1',
  '--port',
  String(basePort),
  '--strictPort',
]);
