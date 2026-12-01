const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

console.log('Running Updater Semver & Version Formatting Tests...');

const updateJsPath = path.join(__dirname, '..', 'update', 'update.js');
const serviceWorkerJsPath = path.join(__dirname, '..', 'background', 'service-worker.js');
const contentIsolatedJsPath = path.join(__dirname, '..', 'content', 'content-isolated.js');

assert(fs.existsSync(updateJsPath), 'update.js must exist');
assert(fs.existsSync(serviceWorkerJsPath), 'service-worker.js must exist');
assert(fs.existsSync(contentIsolatedJsPath), 'content-isolated.js must exist');

const updateJs = fs.readFileSync(updateJsPath, 'utf8');
const serviceWorkerJs = fs.readFileSync(serviceWorkerJsPath, 'utf8');
const contentIsolatedJs = fs.readFileSync(contentIsolatedJsPath, 'utf8');

// 1. Verify compareSemver is defined in all updater/versioning contexts
assert(updateJs.includes('function compareSemver('), 'update.js must define compareSemver');
assert(serviceWorkerJs.includes('function compareSemver('), 'service-worker.js must define compareSemver');
assert(contentIsolatedJs.includes('function compareSemver('), 'content-isolated.js must define compareSemver');
assert(updateJs.includes('const compareVersions = compareSemver;'), 'update.js must alias compareVersions to compareSemver');
console.log('✓ compareSemver function definitions and aliases verified across all files');

// 2. Verify cleanVersion strips single or multiple leading 'v's
assert(updateJs.includes('.replace(/^v+/i, \'\')'), 'cleanVersion must strip multiple leading v characters');
console.log('✓ cleanVersion multi-v stripping verified');

// 3. Verify formatV prevents duplicate 'v' prefixes
assert(updateJs.includes('function formatV('), 'update.js must define formatV helper');
console.log('✓ formatV helper verified');

// 4. Test compareSemver logic in isolated VM
const sandbox = {
  console,
  Math,
  parseInt
};

vm.createContext(sandbox);

// Extract cleanVersion, formatV, and compareSemver from update.js
const extract = (pattern) => {
  const m = updateJs.match(pattern);
  assert(m, `Failed to extract pattern: ${pattern}`);
  return m[0];
};

const cleanVersionCode = extract(/function cleanVersion\([\s\S]*?\n  \}/);
const formatVCode = extract(/function formatV\([\s\S]*?\n  \}/);
const compareSemverCode = extract(/function compareSemver\([\s\S]*?\n  \}/);

vm.runInContext(`${cleanVersionCode}\n${formatVCode}\n${compareSemverCode}`, sandbox);

const { cleanVersion, formatV, compareSemver } = sandbox;

// Test cleanVersion
assert.strictEqual(cleanVersion('1.1.76'), '1.1.76');
assert.strictEqual(cleanVersion('v1.1.76'), '1.1.76');
assert.strictEqual(cleanVersion('vv1.1.76'), '1.1.76');
assert.strictEqual(cleanVersion('vv1.1.76-dev.dev-lat'), '1.1.76-dev.dev-lat');

// Test formatV
assert.strictEqual(formatV('1.1.76'), 'v1.1.76');
assert.strictEqual(formatV('v1.1.76'), 'v1.1.76');
assert.strictEqual(formatV('vv1.1.76'), 'vv1.1.76'); // formatV on raw vv will keep, but cleanVersion handles it:
assert.strictEqual(formatV(cleanVersion('vv1.1.76-dev.dev-lat')), 'v1.1.76-dev.dev-lat');

// Test compareSemver
assert.strictEqual(compareSemver('1.1.76', '1.1.77'), -1);
assert.strictEqual(compareSemver('1.1.77', '1.1.76'), 1);
assert.strictEqual(compareSemver('1.1.77', '1.1.77'), 0);
assert.strictEqual(compareSemver('v1.1.76', 'v1.1.77'), -1);
assert.strictEqual(compareSemver('vv1.1.76-dev.dev-lat', 'v1.1.77 Alpha'), -1);
assert.strictEqual(compareSemver('v1.1.77 Alpha', 'vv1.1.76-dev.dev-lat'), 1);
assert.strictEqual(compareSemver('1.2.0', '1.1.99'), 1);

console.log('✓ VM execution tests for compareSemver, cleanVersion, and formatV passed');

// 5. Verify usingRawFallback branch in update.js
assert(updateJs.includes('compareSemver(cleanInstalled, cleanDev) >= 0'), 'update.js must call compareSemver in usingRawFallback');
console.log('✓ usingRawFallback check verified');

// 6. Regression tests for duplicate post-update flash prevention (v1.1.179)
assert(serviceWorkerJs.includes('function resolveEffectiveInstalledVersion('), 'service-worker.js must define resolveEffectiveInstalledVersion');
assert(serviceWorkerJs.includes('function isRealGitSha('), 'service-worker.js must define isRealGitSha');
assert(serviceWorkerJs.includes('function isPlaceholderDevSha('), 'service-worker.js must define isPlaceholderDevSha');
assert(
  serviceWorkerJs.includes('resolveEffectiveInstalledVersion(manifestVer, stored.installedVersionOverride)'),
  'checkForUpdatesFastRaw must use resolveEffectiveInstalledVersion instead of blindly trusting stale installedVersionOverride'
);
assert(
  !serviceWorkerJs.includes('const installedVer = stored.installedVersionOverride ? cleanSemver(stored.installedVersionOverride) : manifestVer;'),
  'checkForUpdatesFastRaw must NOT blindly downgrade manifestVer with stale installedVersionOverride'
);
assert(
  updateJs.includes('downloadedManifestVersion'),
  'update.js Stage 03/04 must parse actual version from downloaded manifest.json instead of pre-update manifest.version'
);
assert(
  updateJs.includes('installedDevSha: persistedDevSha'),
  'update.js Stage 04 must only persist real git SHAs to installedDevSha (never placeholder dev-lat)'
);
assert(
  updateJs.includes('https://raw.githubusercontent.com/${DEFAULT_REPO}/${devGitRef}/${blobItem.path}'),
  'update.js dev Raw CDN streaming must pin downloads to the exact commit SHA when available'
);
assert(
  updateJs.includes('resolveEffectiveInstalledVersion(manifestVerClean, data.installedVersionOverride)'),
  'update.js init must not downgrade installedVersion using stale installedVersionOverride'
);

// Extract & execute service-worker.js version & SHA helpers in VM
const swSandbox = { console, Math, parseInt };
vm.createContext(swSandbox);
const extractSw = (pattern) => {
  const m = serviceWorkerJs.match(pattern);
  assert(m, `Failed to extract from service-worker.js: ${pattern}`);
  return m[0];
};
vm.runInContext(
  [
    extractSw(/function cleanSemver\([\s\S]*?\n\}/),
    extractSw(/function compareSemver\([\s\S]*?\n\}/),
    extractSw(/function isRealGitSha\([\s\S]*?\n\}/),
    extractSw(/function isPlaceholderDevSha\([\s\S]*?\n\}/),
    extractSw(/function resolveEffectiveInstalledVersion\([\s\S]*?\n\}/)
  ].join('\n'),
  swSandbox
);

// Stale override from prior release (v1.1.178-dev.576016f) must NEVER downgrade reloaded manifest (1.1.179)
assert.strictEqual(
  swSandbox.resolveEffectiveInstalledVersion('1.1.179', 'v1.1.178-dev.576016f'),
  '1.1.179',
  'Stale installedVersionOverride from pre-update manifest must not downgrade newer manifest version'
);
assert.strictEqual(
  swSandbox.compareSemver('1.1.179', swSandbox.resolveEffectiveInstalledVersion('1.1.179', 'v1.1.178-dev.576016f')),
  0,
  'Fast raw poll after reload must see 0 version diff (no second update flash!)'
);
// Newer override (before reload completes) still wins
assert.strictEqual(
  swSandbox.resolveEffectiveInstalledVersion('1.1.178', 'v1.1.179-dev.abc1234'),
  '1.1.179-dev.abc1234'
);
// Real git SHA vs placeholder detection
assert.strictEqual(swSandbox.isRealGitSha('576016f'), true);
assert.strictEqual(swSandbox.isRealGitSha('576016f1234567890abcdef1234567890abcdef0'), true);
assert.strictEqual(swSandbox.isRealGitSha('dev-lat'), false);
assert.strictEqual(swSandbox.isRealGitSha('dev-latest'), false);
assert.strictEqual(swSandbox.isRealGitSha('latest'), false);
assert.strictEqual(swSandbox.isRealGitSha(''), false);
assert.strictEqual(swSandbox.isPlaceholderDevSha('dev-lat'), true);
assert.strictEqual(swSandbox.isPlaceholderDevSha('dev-latest'), true);
assert.strictEqual(swSandbox.isPlaceholderDevSha('latest'), true);
assert.strictEqual(swSandbox.isPlaceholderDevSha('576016f'), false);

// Test update.js resolveEffectiveInstalledVersion in VM
const updateResolveCode = extract(/function resolveEffectiveInstalledVersion\([\s\S]*?\n  \}/);
vm.runInContext(updateResolveCode, sandbox);
assert.strictEqual(sandbox.resolveEffectiveInstalledVersion('1.1.179', 'v1.1.178-dev.576016f'), 'v1.1.179');
assert.strictEqual(sandbox.resolveEffectiveInstalledVersion('1.1.179', 'v1.1.179-dev.576016f'), 'v1.1.179-dev.576016f');
assert.strictEqual(sandbox.resolveEffectiveInstalledVersion('1.1.179', 'v1.1.179-dev.dev-lat'), 'v1.1.179');
assert.strictEqual(sandbox.resolveEffectiveInstalledVersion('1.1.178', 'v1.1.179-dev.abc1234'), 'v1.1.179-dev.abc1234');

console.log('✓ Duplicate post-update flash prevention regression tests passed');

console.log('All Updater Semver & Version Formatting Tests Passed Successfully!');
