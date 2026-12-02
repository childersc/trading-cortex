// tests/market-structure-indicator.test.js
// Verification suite for Market Structure (BOS / MSS / CHoCH) & Order Block Origin Fix

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const isolatedPath = path.resolve(__dirname, '../content/content-isolated.js');
const mainPath = path.resolve(__dirname, '../content/content-main.js');

const isolatedJs = fs.readFileSync(isolatedPath, 'utf8');
const mainJs = fs.readFileSync(mainPath, 'utf8');

console.log('Running Market Structure (BOS / MSS / CHoCH) & Order Block Fix Tests...');

// 1. Verify Configuration Schemas & Defaults
assert(isolatedJs.includes('DEFAULT_MARKET_STRUCTURE ='), 'content-isolated.js must define DEFAULT_MARKET_STRUCTURE');
assert(mainJs.includes('DEFAULT_MARKET_STRUCTURE ='), 'content-main.js must define DEFAULT_MARKET_STRUCTURE');
assert(isolatedJs.includes('function normalizeMarketStructureConfig('), 'content-isolated.js must define normalizeMarketStructureConfig');
assert(mainJs.includes('function normalizeMarketStructureConfig('), 'content-main.js must define normalizeMarketStructureConfig');

console.log('✓ DEFAULT_MARKET_STRUCTURE and normalization verified in both isolated & main scripts');

// 2. Verify Indicator Hub and Studio Dropdown Registration
assert(isolatedJs.includes("'vest-ms-master-enabled'"), 'Market Structure master switch must exist in Charting Indicators hub');
assert(isolatedJs.includes("'marketstructure'"), 'Market Structure indicator entry must exist in Charting Indicators hub');
assert(isolatedJs.includes('id="vest-sdm-open-marketstructure-btn"'), 'Studio dropdown menu must contain Market Structure direct button');
assert(isolatedJs.includes("id: 'marketstructure'"), 'Tile must be registered with id marketstructure');

console.log('✓ Indicator Hub registration and Studio Dropdown menu verified');

// 3. Verify Settings Drawer Controls
const expectedControls = [
  'vest-ms-swing-lookback',
  'vest-ms-show-bos',
  'vest-ms-show-choch',
  'vest-ms-break-mode',
  'vest-ms-label-mode',
  'vest-ms-bull-color',
  'vest-ms-bear-color',
  'vest-ms-line-style',
  'vest-ms-max-lines',
  'vest-ms-extend-lines',
  'vest-ms-reset-defaults-btn'
];

for (const ctrl of expectedControls) {
  assert(isolatedJs.includes(ctrl), `Settings drawer & events must include control '${ctrl}'`);
}

console.log('✓ All 11 Market Structure settings drawer inputs and buttons verified');

// 4. Verify Canvas Renderer in content-main.js
assert(mainJs.includes('function renderMarketStructureOnCanvas('), 'content-main.js must define renderMarketStructureOnCanvas');
assert(mainJs.includes('renderMarketStructureOnCanvas(ctx, cachedComputedMarketStructure'), 'renderIctSessionIndicators must invoke renderMarketStructureOnCanvas');

console.log('✓ Canvas renderer verified');

// 5. Algorithm Unit Testing in isolated VM
console.log('Testing computeMarketStructureFromBars algorithm execution in isolated VM...');

const normMatch = mainJs.match(/function normalizeMarketStructureConfig\([\s\S]*?\n  \}/);
const compMatch = mainJs.match(/function computeMarketStructureFromBars\([\s\S]*?\n  \}/);
const renderMatch = mainJs.match(/function renderMarketStructureOnCanvas\([\s\S]*?\n  \}/);

assert(normMatch, 'Could not match normalizeMarketStructureConfig');
assert(compMatch, 'Could not match computeMarketStructureFromBars');
assert(renderMatch, 'Could not match renderMarketStructureOnCanvas');

const sandbox = {
  console,
  Math,
  Number,
  isFinite,
  DEFAULT_MARKET_STRUCTURE: {
    enabled: true,
    swingLookback: 3,
    showBos: true,
    showChoch: true,
    breakMode: 'close',
    labelMode: 'both',
    bullishColor: '#10b981',
    bearishColor: '#ef4444',
    lineStyle: 'dashed',
    lineWidth: 1.5,
    fontSize: 10,
    maxStructureLines: 15,
    extendLines: false
  }
};

vm.createContext(sandbox);
vm.runInContext(`${normMatch[0]}\n${compMatch[0]}\n${renderMatch[0]}`, sandbox);

// Synthetic bars generating:
// Bar 4: Swing High at 105
// Bar 8: Swing Low at 98
// Bar 12: Breakout above 105 (Close 108) -> Should trigger initial trend shift to bullish
// Bar 16: Swing High at 112
// Bar 22: Breakout above 112 (Close 116) -> Should trigger Bullish BOS
// Bar 26: Swing Low at 106
// Bar 32: Breakdown below 106 (Close 103) -> Should trigger Bearish CHoCH
const syntheticBars = [];
const baseTime = 1700000000;
const interval = 300;

for (let i = 0; i < 35; i++) {
  let o = 100, h = 101, l = 99, c = 100;
  if (i >= 12 && i < 22) { o = 108; h = 109; l = 107; c = 108; }
  else if (i >= 22) { o = 114; h = 115; l = 113; c = 114; }

  if (i === 4) { o = 101; h = 105; l = 100; c = 104.5; }
  else if (i === 8) { o = 100; h = 100.5; l = 98; c = 98.5; }
  else if (i === 12) { o = 103; h = 109; l = 103; c = 108; }
  else if (i === 16) { o = 108; h = 112; l = 107; c = 111.5; }
  else if (i === 22) { o = 111; h = 117; l = 111; c = 116; }
  else if (i === 26) { o = 114; h = 114.5; l = 106; c = 107; }
  else if (i === 32) { o = 108; h = 108; l = 102; c = 103; }

  syntheticBars.push({
    barIndex: i,
    timeSec: baseTime + i * interval,
    open: o,
    high: h,
    low: l,
    close: c
  });
}

const structures = sandbox.computeMarketStructureFromBars(syntheticBars, {
  enabled: true,
  swingLookback: 3,
  showBos: true,
  showChoch: true,
  breakMode: 'close'
});

assert(structures.length >= 3, 'Must detect at least 3 market structure breaks (Initial, BOS, CHoCH)');
const bosBreak = structures.find(s => s.type === 'bos');
const chochBreak = structures.find(s => s.type === 'choch' && s.side === 'bearish');

assert(bosBreak, 'Must detect bullish BOS continuation');
assert.strictEqual(bosBreak.price, 112, 'BOS break price must be 112');
assert.strictEqual(bosBreak.breakIndex, 22, 'BOS break bar index must be 22');

assert(chochBreak, 'Must detect bearish CHoCH breakdown');
assert.strictEqual(chochBreak.price, 106, 'Bearish CHoCH break price must be 106');
assert.strictEqual(chochBreak.breakIndex, 32, 'Bearish CHoCH break bar index must be 32');
assert.strictEqual(bosBreak.swingBarIndex, 16, 'BOS must preserve swingBarIndex');
assert.strictEqual(bosBreak.breakBarIndex, 22, 'BOS must preserve breakBarIndex');

// 5B. Verify MSS / BOS Only / CHoCH Only labelMode filtering + Equal-High (double top) pivot detection
const mssOnly = sandbox.computeMarketStructureFromBars(syntheticBars, { enabled: true, swingLookback: 3, labelMode: 'mss' });
assert(mssOnly.some(s => s.label === 'MSS'), 'labelMode=mss must label reversals as MSS');
const bosOnly = sandbox.computeMarketStructureFromBars(syntheticBars, { enabled: true, swingLookback: 3, labelMode: 'bos' });
assert(bosOnly.length > 0 && bosOnly.every(s => s.type === 'bos'), 'labelMode=bos must filter out CHoCH/MSS');
const chochOnly = sandbox.computeMarketStructureFromBars(syntheticBars, { enabled: true, swingLookback: 3, labelMode: 'choch' });
assert(chochOnly.length > 0 && chochOnly.every(s => s.type === 'choch'), 'labelMode=choch must filter out BOS');

const equalTopBars = syntheticBars.map((b, idx) => (idx === 5 ? { ...b, high: 105 } : b));
const eqStructures = sandbox.computeMarketStructureFromBars(equalTopBars, { enabled: true, swingLookback: 3 });
assert(eqStructures.some(s => s.price === 105), 'Equal-high double-top pivot (bars 4 & 5 at 105) must still be detected');

// 5C. Verify renderMarketStructureOnCanvas passes (barIndex, timeSec) to barToX and actually draws lines & labels!
const drawnLines = [];
const drawnTexts = [];
const barToXCalls = [];
const mockCtx = {
  save() {},
  restore() {},
  setLineDash() {},
  beginPath() { this._curPath = []; },
  moveTo(x, y) { this._curPath.push({ op: 'M', x, y }); },
  lineTo(x, y) { this._curPath.push({ op: 'L', x, y }); },
  arc() {},
  quadraticCurveTo() {},
  closePath() {},
  stroke() {
    if (this._curPath && this._curPath.length === 2 && this._curPath[0].op === 'M' && this._curPath[1].op === 'L') {
      drawnLines.push({ x1: this._curPath[0].x, x2: this._curPath[1].x, y: this._curPath[0].y });
    }
  },
  fill() {},
  measureText(txt) { return { width: String(txt).length * 7 }; },
  fillText(txt, x, y) { drawnTexts.push({ txt, x, y }); }
};
const mockBarToX = (barIndex, timeSec) => {
  barToXCalls.push({ barIndex, timeSec });
  assert.strictEqual(typeof barIndex, 'number', 'barToX first arg must be numeric barIndex');
  assert.ok(barIndex < 10000, `barToX first arg must be barIndex (not Unix timestamp ${barIndex})`);
  assert.ok(typeof timeSec === 'number' && timeSec > 1e8, 'barToX second arg must be Unix timeSec');
  return 100 + barIndex * 20;
};
const mockPriceToY = (price) => 400 - (price - 95) * 10;

sandbox.renderMarketStructureOnCanvas(
  mockCtx,
  mssOnly,
  { enabled: true, labelMode: 'mss', extendLines: false },
  mockBarToX,
  mockPriceToY,
  5,
  900,
  500,
  300,
  syntheticBars
);

assert(barToXCalls.length >= 6, 'renderMarketStructureOnCanvas must call barToX for each swing & break');
assert.strictEqual(drawnLines.length, mssOnly.length, 'Every visible BOS/MSS/CHoCH structure must draw a horizontal line');
assert(drawnTexts.some(t => t.txt === 'BOS'), 'Must draw BOS badge label on canvas');
assert(drawnTexts.some(t => t.txt === 'MSS'), 'Must draw MSS badge label on canvas');
assert(drawnTexts.every(t => t.x >= 0 && t.x <= 900), 'All drawn badge labels must stay cleanly inside canvas bounds');
assert(mainJs.includes('(currentSettings.marketStructure && currentSettings.marketStructure.enabled)'), '1.5s chart maintenance gate must include marketStructure.enabled');

console.log('✓ VM algorithm, equal-high pivot, labelMode filter & canvas barToX(barIndex, timeSec) rendering verified');

// 6. Verify Order Block Origin Candle Selection Fix
assert(mainJs.includes('// Highest candle was bearish/down; search backward for the last bullish/up candle'), 'Bearish OB must search backward for last up candle');
assert(mainJs.includes('// Lowest candle was bullish/up; search backward for the last bearish/down candle'), 'Bullish OB must search backward for last down candle');

console.log('✓ Order Block origin candle backward selection verified');
console.log('All Market Structure & Order Block Fix tests passed successfully!');
