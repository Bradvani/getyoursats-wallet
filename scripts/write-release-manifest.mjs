import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { mkdtemp, rm, readFile, readdir, writeFile } from 'node:fs/promises';
import { resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const site = process.argv.includes('--site');
const output = resolve(root, site ? 'site' : 'dist');
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const read = (path) => readFile(resolve(root, path));
function git(...args) {
  try { return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); }
  catch { return null; }
}
const localRevision = git('rev-parse', 'HEAD');
const restoredConfigFormatting = [];
const restoredConfigProjections = [];
function sameJson(first, second) {
  try { return isDeepStrictEqual(JSON.parse(first.toString()), JSON.parse(second.toString())); }
  catch { return false; }
}
// Vercel reserializes its configuration before the build. Restore the committed
// bytes only when the parsed values are identical; changed settings still fail
// the clean-source gate. Do this before hashing the site's emitted files.
if (process.env.VERCEL === '1' && localRevision) {
  const configs = new Map();
  for (const path of ['vercel.json', 'site/vercel.json']) {
    let committed;
    try {
      committed = execFileSync('git', ['show', `HEAD:${path}`], { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] });
    } catch { continue; }
    let current;
    try { current = await read(path); } catch { continue; }
    const config = { committed, current };
    configs.set(path, config);
    if (committed.equals(current) || !sameJson(committed, current)) continue;
    await writeFile(resolve(root, path), committed);
    config.current = committed;
    restoredConfigFormatting.push(path);
  }
  // A Vercel site-root build copies the selected site configuration to the
  // repository root. Accept only that exact committed configuration, with the
  // selected site's own values intact. Wallet builds never allow this mapping.
  const repositoryConfig = configs.get('vercel.json');
  const projectConfig = configs.get('site/vercel.json');
  if (site && repositoryConfig && projectConfig
    && !repositoryConfig.committed.equals(repositoryConfig.current)
    && sameJson(repositoryConfig.current, projectConfig.committed)
    && sameJson(projectConfig.current, projectConfig.committed)) {
    await writeFile(resolve(root, 'vercel.json'), repositoryConfig.committed);
    restoredConfigProjections.push({ path: 'vercel.json', projectedFrom: 'site/vercel.json' });
  }
}
async function files(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const paths = [];
  for (const entry of entries) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === 'release-manifest.json') continue;
    const path = resolve(dir, entry.name);
    if (entry.isDirectory()) paths.push(...await files(path));
    else if (entry.isFile()) paths.push(path);
  }
  return paths.sort();
}
const artifactFiles = [];
for (const path of await files(output)) {
  if (relative(output, path) === 'sw.js') continue;
  const bytes = await readFile(path);
  artifactFiles.push({ path: relative(output, path), bytes: bytes.length, sha256: sha256(bytes) });
}
const workerTemplate = site ? '' : (await read('public/sw.js')).toString();
if (!site && workerTemplate.split('__GETYOURSATS_RELEASE__').length !== 2) throw new Error('Invalid worker release placeholder');
const releaseId = sha256(JSON.stringify(artifactFiles) + workerTemplate).slice(0, 20);
if (!site) {
  const worker = workerTemplate.replace('__GETYOURSATS_RELEASE__', releaseId);
  await writeFile(resolve(output, 'sw.js'), worker);
  artifactFiles.push({ path: 'sw.js', bytes: Buffer.byteLength(worker), sha256: sha256(worker) });
}
const suppliedRevision = process.env.VERCEL_GIT_COMMIT_SHA || process.env.GETYOURSATS_SOURCE_REVISION;
if (suppliedRevision && !/^[0-9a-f]{40}$/.test(suppliedRevision)) throw new Error('Invalid release source revision');
if (suppliedRevision && localRevision && suppliedRevision !== localRevision) throw new Error('Release source does not match checkout');
const revision = suppliedRevision || localRevision;
if (process.env.VERCEL_ENV === 'production' && !revision) throw new Error('A production build requires a source revision');
const sourceStatus = localRevision ? git('status', '--porcelain', '--untracked-files=normal') : null;
if (process.env.VERCEL_ENV === 'production' && localRevision && (sourceStatus === null || sourceStatus)) {
  console.error('Release source status:', JSON.stringify(sourceStatus === null ? null : sourceStatus.split('\n')));
  throw new Error('A production build requires a clean source checkout');
}
const sdkRevision = site ? null : (await read('vendor/SOURCE_COMMIT')).toString().trim();
if (!site && !/^[0-9a-f]{40}$/.test(sdkRevision)) throw new Error('Invalid SDK source revision');
async function sdkPackageHash() {
  const name = '@breeztech/breez-sdk-spark';
  const version = JSON.parse(await read('package.json')).dependencies[name];
  const packages = JSON.parse(await read('package-lock.json')).packages;
  const locked = packages['node_modules/' + name];
  if (!locked || packages[''].dependencies[name] !== version) throw new Error('SDK lock mismatch');
  let bytes;
  if (version === 'file:vendor/breeztech-breez-sdk-spark.tgz' && locked.resolved === version) {
    bytes = await read(version.slice(5));
  } else {
    const url = 'https://registry.npmjs.org/' + name + '/-/breez-sdk-spark-' + version + '.tgz';
    if (!/^\d+\.\d+\.\d+$/.test(version) || locked.version !== version || locked.resolved !== url ||
        JSON.parse(await read('node_modules/' + name + '/package.json')).version !== version) {
      throw new Error('SDK release mismatch');
    }
    // Hash the original npm archive, never a repack of the installed files.
    const dir = await mkdtemp(resolve(tmpdir(), 'gys-sdk-'));
    try {
      execFileSync('npm', ['pack', url, '--prefer-offline', '--ignore-scripts', '--silent'], { cwd: dir });
      bytes = await readFile(resolve(dir, 'breeztech-breez-sdk-spark-' + version + '.tgz'));
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
  if ('sha512-' + createHash('sha512').update(bytes).digest('base64') !== locked.integrity) {
    throw new Error('SDK archive integrity mismatch');
  }
  return sha256(bytes);
}
const manifest = {
  schemaVersion: 1,
  product: site ? 'getyoursats-site' : 'getyoursats-wallet',
  releaseId,
  sourceRevision: revision,
  sourceDirty: sourceStatus === null ? null : Boolean(sourceStatus),
  restoredConfigFormatting,
  restoredConfigProjections,
  sdk: site ? null : {
    sourceRevision: sdkRevision,
    packageSha256: await sdkPackageHash(),
  },
  dependencyLockSha256: sha256(await read('package-lock.json')),
  nodeVersion: process.version,
  artifacts: artifactFiles,
};
await writeFile(resolve(output, 'release-manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(`${manifest.product} release ${releaseId}: ${revision || 'uncommitted source'}`);
