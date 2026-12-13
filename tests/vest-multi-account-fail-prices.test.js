const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const rootDir = path.resolve(__dirname, '..');
const isolatedSrc = fs.readFileSync(path.join(rootDir, 'content', 'content-isolated.js'), 'utf8');
const mainSrc = fs.readFileSync(path.join(rootDir, 'content', 'content-main.js'), 'utf8');

function extractFunction(src, fnName) {
  const sig = `function ${fnName}(`;
  const start = src.indexOf(sig);
  assert.notStrictEqual(start, -1, `Could not find ${sig}`);
  let i = src.indexOf('{', start);
  let depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error(`Unterminated function ${fnName}`);
}

console.log('=== Vest Multi-Account Fail Prices Tests ===');

// 1. Test isolated-world multi-account parser (Desktop inline + Mobile stacked)
{
  const fnShort = extractFunction(isolatedSrc, 'formatVestFailAccountShortLabel');
  const fnParse = extractFunction(isolatedSrc, 'parseMultiAccountFailPricesFromText');
  const sandbox = {};
  vm.createContext(sandbox);
  vm.runInContext([fnShort, fnParse].join('\n\n'), sandbox);

  const desktopText = `
    Order Value $97.11
    Est. Fail Price Show Prices
    Est. Fail / Liq. Prices
    Account 130 $48,468.5 / $48,638.7
    Account 128 $48,463.7 / $48,644.0
    Leader $48,341.8 / $48,765.9
    Buy/Long
  `;
  const parsed = JSON.parse(JSON.stringify(sandbox.parseMultiAccountFailPricesFromText(desktopText)));
  assert.strictEqual(parsed.length, 3, 'Should parse all 3 accounts from desktop text');
  assert.deepStrictEqual(parsed[0], { account: 'Account 130', shortLabel: '130', long: 48468.5, short: 48638.7 });
  assert.deepStrictEqual(parsed[1], { account: 'Account 128', shortLabel: '128', long: 48463.7, short: 48644.0 });
  assert.deepStrictEqual(parsed[2], { account: 'Leader', shortLabel: 'Leader', long: 48341.8, short: 48765.9 });

  const mobileText = `
    Est. Fail / Liq. Prices
    Account 130
    $48,468.5 / $48,638.7
    Account 128
    $48,468.5 / -
    Sell/Short
  `;
  const parsedMobile = sandbox.parseMultiAccountFailPricesFromText(mobileText);
  assert.strictEqual(parsedMobile.length, 2, 'Should parse stacked mobile layout');
  assert.strictEqual(parsedMobile[1].long, 48468.5);
  assert.strictEqual(parsedMobile[1].short, null);
  console.log('  [PASS] Desktop & Mobile Est. Fail / Liq. Prices text parsing');

  // Verify Show Prices auto-keep-open helper is present and wired
  assert.ok(isolatedSrc.includes('function keepVestShowPricesOpen('), 'keepVestShowPricesOpen helper must be defined');
  assert.ok(isolatedSrc.includes('keepVestShowPricesOpen(parsedMulti.length > 0)'), 'readAndBroadcastFailPrices must keep Show Prices open');
  console.log('  [PASS] Show Prices auto-keep-open wiring verified');
}

// 2. Test main-world deduplication, Red/Blue close-line offsetting, and no-warzone cover
{
  const fnBuild = extractFunction(mainSrc, 'buildVestMultiAccountFailFlags');
  const sandbox = {};
  vm.createContext(sandbox);
  vm.runInContext(fnBuild, sandbox);

  const accounts = [
    { account: 'Account 130', shortLabel: '130', long: 48468.5, short: 48638.7 },
    { account: 'Account 128', shortLabel: '128', long: 48468.5, short: 48644.0 }, // Identical Long, very close Short!
    { account: 'Leader', shortLabel: 'Leader', long: 48341.8, short: 48765.9 }     // Farther Long & Short
  ];

  // Mock priceToY: 1 dollar = 1px (so 48638.7 vs 48644.0 is 5.3px -> close! 48644.0 vs 48765.9 is 121.9px -> far!)
  const priceToY = (px) => 50000 - px;
  const flags = sandbox.buildVestMultiAccountFailFlags(accounts, () => true, (_, d) => d, priceToY);

  // Every multi-account flag must have showZone: false (no warzone cover) and failButtonSide: null (no Add Stop Loss)
  for (const f of flags) {
    assert.strictEqual(f.showZone, false, `Flag ${f.label} must have showZone: false`);
    assert.strictEqual(f.failButtonSide, null, `Flag ${f.label} must NOT render Add Stop Loss button`);
  }

  // Long side: Account 130 and 128 share identical 48468.5 -> combined into 1 line!
  const longFlags = flags.filter(f => f.multiFailSide === 'long');
  assert.strictEqual(longFlags.length, 2, 'Identical Long fail prices must combine into 1 line (2 total long lines)');
  assert.strictEqual(longFlags[0].label, 'Long Fail (Leader)');
  assert.strictEqual(longFlags[1].label, 'Long Fail (130, 128)');

  // Short side: 48638.7 (Red), 48644.0 (close -> Blue!), 48765.9 (far -> Red)
  const shortFlags = flags.filter(f => f.multiFailSide === 'short');
  assert.strictEqual(shortFlags.length, 3, '3 distinct Short fail prices');
  assert.strictEqual(shortFlags[0].label, 'Short Fail (130)');
  assert.strictEqual(shortFlags[0].kind, 'breach', 'First Short line should be Red (breach)');
  assert.strictEqual(shortFlags[1].label, 'Short Fail (128)');
  assert.strictEqual(shortFlags[1].kind, 'breach-trade', 'Close adjacent Short line should alternate to Blue (breach-trade)');
  assert.strictEqual(shortFlags[2].label, 'Short Fail (Leader)');
  assert.strictEqual(shortFlags[2].kind, 'breach', 'Farther Short line resets to Red (breach)');

  console.log('  [PASS] Identical price deduplication, Red/Blue close-line offsetting & showZone: false');

  // Open position side filtering: LONG shows only Long fail prices; SHORT shows only Short fail prices
  const longOnlyFlags = sandbox.buildVestMultiAccountFailFlags(accounts, () => true, (_, d) => d, priceToY, 'long');
  assert.ok(longOnlyFlags.length === 2 && longOnlyFlags.every(f => f.multiFailSide === 'long'), 'Open LONG position must only show Long fail prices');
  const shortOnlyFlags = sandbox.buildVestMultiAccountFailFlags(accounts, () => true, (_, d) => d, priceToY, 'short');
  assert.ok(shortOnlyFlags.length === 3 && shortOnlyFlags.every(f => f.multiFailSide === 'short'), 'Open SHORT position must only show Short fail prices');
  console.log('  [PASS] Open position side filtering (LONG -> Long fail only, SHORT -> Short fail only)');
}

console.log('ALL VEST MULTI-ACCOUNT FAIL PRICE TESTS PASSED!');
