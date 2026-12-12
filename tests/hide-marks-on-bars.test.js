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

console.log('=== Per-Perp Hide Marks on Bars Regression Tests ===');

// 1. Verify isolated world settings, UI, and wiring
{
  assert.ok(
    isolatedSrc.includes('id="vest-pf-hn-hide-marks-on-bars"'),
    'Settings UI must include #vest-pf-hn-hide-marks-on-bars toggle'
  );
  assert.ok(
    isolatedSrc.includes("'vest-pf-hn-hide-marks-on-bars'"),
    'WORKSPACE_TOGGLE_IDS must include vest-pf-hn-hide-marks-on-bars'
  );
  const defaultMatches = isolatedSrc.match(/hideMarksOnBars:\s*false/g) || [];
  assert.ok(
    defaultMatches.length >= 4,
    `Expected hideMarksOnBars: false in all 4 built-in DEFAULT_PERP_FIRMS (found ${defaultMatches.length})`
  );
  assert.ok(
    /hideMarksOnBars:\s*(Boolean\(|typeof\s+\w+\.hideMarksOnBars\s*===\s*'boolean')/.test(isolatedSrc),
    'normalizePerpFirmsConfig must normalize hideMarksOnBars as boolean'
  );
  console.log('  [PASS] Isolated world defaults, normalization, and Settings UI wiring');
}

// 2. Verify main world per-perp lookup, source filter, and reversible sync
{
  const fnGetFirm = extractFunction(mainSrc, 'getActivePerpFirmConfigMainWorld');
  const fnIsEnabled = extractFunction(mainSrc, 'isHideMarksOnBarsEnabledMainWorld');
  const fnIsMarksSrc = extractFunction(mainSrc, 'isTradingViewMarksSource');
  const fnHookPv = extractFunction(mainSrc, 'hookTradingViewMarksPaneView');
  const fnSync = extractFunction(mainSrc, 'syncHideMarksOnBarsMainWorld');

  const EMPTY_NATIVE_LINE_RENDERER = { __empty: true };
  let clearMarksCalls = 0;
  let refreshMarksCalls = 0;
  let updateAllViewsCalls = 0;
  let lightUpdateCalls = 0;
  const classSet = new Set();
  let appendedStyle = null;

  const mockDoc = {
    documentElement: {
      classList: {
        toggle(cls, force) {
          if (force) classSet.add(cls);
          else classSet.delete(cls);
        },
        contains(cls) {
          return classSet.has(cls);
        }
      }
    },
    head: {
      appendChild(el) {
        appendedStyle = el;
      }
    },
    getElementById(id) {
      return appendedStyle && appendedStyle.id === id ? appendedStyle : null;
    },
    createElement(tag) {
      return { tagName: tag.toUpperCase(), id: '', textContent: '' };
    },
    querySelectorAll() {
      return [];
    }
  };

  const origMarkRenderer = { __origMark: true };
  const origOrderRenderer = { __origOrder: true };
  const markPv = { renderer: () => origMarkRenderer };
  const orderPv = { renderer: () => origOrderRenderer };

  class LineToolExecution {
    paneViews() { return [markPv]; }
  }
  class LineToolOrder {
    paneViews() { return [orderPv]; }
  }
  const mockSources = [new LineToolExecution(), new LineToolOrder()];

  const sandbox = {
    EMPTY_NATIVE_LINE_RENDERER,
    hideMarksOnBarsActive: false,
    currentSettings: {
      perpFirms: [
        { id: 'hypernova', enabled: true, hideMarksOnBars: true, url: 'https://app.hypernova.xyz' },
        { id: 'vestmarkets', enabled: true, hideMarksOnBars: false, url: 'https://trade.vestmarkets.com' },
        { id: 'custom-perp', enabled: true, hideMarksOnBars: true, matchPatterns: ['*://*.mycustomperp.io/*'] }
      ]
    },
    activeFirmId: 'hypernova',
    getWorkspacePanelsMainWorldFirmId() {
      return sandbox.activeFirmId;
    },
    window: { location: { hostname: 'app.hypernova.xyz' } },
    document: mockDoc,
    URL,
    activeChart: {
      clearMarks() { clearMarksCalls++; },
      refreshMarks() { refreshMarksCalls++; }
    },
    activeChartApi: null,
    getActiveModel() {
      return {
        updateAllViews() { updateAllViewsCalls++; },
        lightUpdate() { lightUpdateCalls++; }
      };
    },
    collectModelChartSources() {
      return mockSources;
    }
  };

  vm.createContext(sandbox);
  vm.runInContext([fnGetFirm, fnIsEnabled, fnIsMarksSrc, fnHookPv, fnSync].join('\n\n'), sandbox);

  // Per-perp isolation checks
  assert.strictEqual(sandbox.isHideMarksOnBarsEnabledMainWorld(), true, 'Hypernova should have hideMarksOnBars enabled');
  sandbox.activeFirmId = 'vestmarkets';
  assert.strictEqual(sandbox.isHideMarksOnBarsEnabledMainWorld(), false, 'Vest Markets should have hideMarksOnBars disabled');

  // Custom perp firm hostname fallback check
  sandbox.activeFirmId = '';
  sandbox.window.location.hostname = 'trade.mycustomperp.io';
  assert.strictEqual(sandbox.isHideMarksOnBarsEnabledMainWorld(), true, 'Custom perp firm matched by matchPatterns should work');

  // Disabled firm should not hide marks
  sandbox.currentSettings.perpFirms[2].enabled = false;
  assert.strictEqual(sandbox.isHideMarksOnBarsEnabledMainWorld(), false, 'Disabled firm must not hide marks');

  // Source filter checks
  assert.strictEqual(sandbox.isTradingViewMarksSource(new LineToolExecution()), true, 'LineToolExecution must match');
  assert.strictEqual(sandbox.isTradingViewMarksSource({ _toolname: 'BarMarks' }), true, 'BarMarks must match');
  assert.strictEqual(sandbox.isTradingViewMarksSource({ _toolname: 'MarksOnBars' }), true, 'MarksOnBars must match');
  assert.strictEqual(sandbox.isTradingViewMarksSource(new LineToolOrder()), false, 'LineToolOrder must NOT match');
  assert.strictEqual(sandbox.isTradingViewMarksSource({ _toolname: 'LineToolPosition' }), false, 'LineToolPosition must NOT match');
  assert.strictEqual(sandbox.isTradingViewMarksSource({ _toolname: 'LineToolHorzLine' }), false, 'LineToolHorzLine must NOT match');
  assert.strictEqual(sandbox.isTradingViewMarksSource({ _title: 'VWAP Study' }), false, 'Study must NOT match');

  // Sync ON (Hypernova)
  sandbox.activeFirmId = 'hypernova';
  sandbox.syncHideMarksOnBarsMainWorld();
  assert.strictEqual(clearMarksCalls, 1, 'clearMarks() must be called when hiding');
  assert.strictEqual(markPv.renderer(), EMPTY_NATIVE_LINE_RENDERER, 'Marks paneView renderer must return empty renderer when active');
  assert.strictEqual(orderPv.renderer(), origOrderRenderer, 'Order line paneView renderer must remain untouched');
  assert.strictEqual(classSet.has('vest-cortex-hide-marks-on-bars'), true, 'DOM marks hide class must be added');
  assert.ok(updateAllViewsCalls >= 1 && lightUpdateCalls >= 1, 'Model views must be updated');

  // Sync OFF (toggle Hypernova back to false)
  sandbox.currentSettings.perpFirms[0].hideMarksOnBars = false;
  sandbox.syncHideMarksOnBarsMainWorld();
  assert.strictEqual(refreshMarksCalls, 1, 'refreshMarks() must be called when restoring marks');
  assert.strictEqual(markPv.renderer(), origMarkRenderer, 'Marks paneView renderer must restore original renderer when disabled');
  assert.strictEqual(classSet.has('vest-cortex-hide-marks-on-bars'), false, 'DOM marks hide class must be removed');

  console.log('  [PASS] Main world per-perp lookup, source filter, and reversible suppression');
}

console.log('ALL HIDE MARKS ON BARS TESTS PASSED!');
