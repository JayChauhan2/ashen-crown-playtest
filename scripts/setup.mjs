// Install pinned upstream binaries and weights in this checkout only.
import { createHash } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { mkdir, readdir, rename, rm } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../', import.meta.url));
const release = 'b13034';
const runtimes = {
  'darwin-arm64': [
    'macos-arm64.tar.gz',
    '495d4fc50cd3f0c7e55f87edd4e42cc456f593355f7364f8d3869224b3322f45',
  ],
  'darwin-x64': [
    'macos-x64.tar.gz',
    'fce51a8d1b396cde52a710d061c163fb81c8d61f182e31879265ced17ed49076',
  ],
  'linux-arm64': [
    'ubuntu-arm64.tar.gz',
    '7cd02527bed491627b70c815f1c0f636fbaee752ae8700e5f2b62c87773cb086',
  ],
  'linux-x64': [
    'ubuntu-x64.tar.gz',
    '481b8b0411d9a0e0147b159ebcd3eab20a23cc602d9615f97e748b73266e3c39',
  ],
  'win32-arm64': [
    'win-cpu-arm64.zip',
    'b7583ef66bec9355aa5730270ea99f04d0f3d0693ed2c705ec73946faf109113',
  ],
  'win32-x64': [
    'win-cpu-x64.zip',
    '63b7306efe1bdafedb0915c3f1f2f0d5c001da19f560b52b3ce2f5662a79af93',
  ],
};
const small = 'qwen2.5-1.5b-instruct-q4_k_m.gguf';
const large = 'qwen2.5-7b-instruct-q4_k_m-00001-of-00002.gguf';
export const models = [small, large].map((name) => path.join(root, 'models', name));
const weights = [
  [
    small,
    '1.5',
    '91cad51170dc346986eccefdc2dd33a9da36ead9',
    '6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e',
  ],
  [
    large,
    '7',
    'bb5d59e06d9551d752d08b292a50eb208b07ab1f',
    'dfce12e3862a5283ccfb88221b48480e58745165de856439950d0f22590580db',
  ],
  [
    large.replace('00001', '00002'),
    '7',
    'bb5d59e06d9551d752d08b292a50eb208b07ab1f',
    '539cf93f78e887edea1c04e2d7d8cdaca9d01dae9c9025bcb8accbe29df3d72a',
  ],
];
async function digest(file) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  return hash.digest('hex');
}
async function download(url, file, expected) {
  if (existsSync(file) && (await digest(file)) === expected) return;
  const partial = file + '.part';
  console.log('Downloading ' + path.basename(file));
  execFileSync('curl', ['--fail', '--location', '--retry', '3', '--output', partial, url], {
    stdio: 'inherit',
  });
  if ((await digest(partial)) !== expected)
    throw Error('Checksum mismatch for ' + file + '. Run setup again.');
  await rename(partial, file);
}
export async function setup() {
  const build = runtimes[process.platform + '-' + process.arch];
  if (!build)
    throw Error('Supported runtime builds are macOS, Ubuntu and Windows on x64 or ARM64.');
  const runtime = path.join(
    root,
    '.local',
    'playtest',
    release,
    process.platform + '-' + process.arch,
  );
  await mkdir(runtime, { recursive: true });
  const [suffix, hash] = build;
  const archive = 'llama-' + release + '-bin-' + suffix;
  const packed = path.join(runtime, archive);
  await download(
    'https://github.com/ggml-org/llama.cpp/releases/download/' + release + '/' + archive,
    packed,
    hash,
  );
  const binary = process.platform === 'win32' ? 'llama-server.exe' : 'llama-server';
  const ready = path.join(runtime, 'installed');
  if (!existsSync(ready)) {
    const staging = path.join(runtime, 'extracting');
    await rm(staging, { recursive: true, force: true });
    await mkdir(staging);
    execFileSync('tar', ['-xf', packed, '-C', staging], { stdio: 'inherit' });
    await rename(staging, ready);
  }
  const entries = await readdir(ready, { recursive: true });
  const server = entries.find((file) => path.basename(file) === binary);
  if (!server) throw Error('Runtime archive omitted ' + binary);
  await mkdir(path.join(root, 'models'), { recursive: true });
  for (const [name, size, revision, hash] of weights) {
    await download(
      'https://huggingface.co/Qwen/Qwen2.5-' +
        size +
        'B-Instruct-GGUF/resolve/' +
        revision +
        '/' +
        name,
      path.join(root, 'models', name),
      hash,
    );
  }
  return path.join(ready, server);
}
if (path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await setup();
  console.log('Local models and runtime verified.');
}
