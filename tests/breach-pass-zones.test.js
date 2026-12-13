const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const isoSrc = fs.readFileSync(path.join(ROOT, 'content', 'content-isolated.js'), 'utf8');
const mainSrc = fs.readFileSync(path.join(ROOT, 'content', 'content-main.js'), 'utf8');

function extractBetween(src, startMarker, endMarker) {
  const s = src.indexOf(startMarker);
  assert.ok(s !== -1, `Missing start marker: ${startMarker}`);
  const e = src.indexOf(endMarker, s);
  assert.ok(e !== -1, `Missing end marker: ${endMarker}`);
  return src.slice(s, e + endMarker.length);
}

const isoConfigBlock = extractBetween(
  isoSrc,
  'const DEFAULT_BREACH_PASS_ZONES = {',
  'const DEFAULT_PINE_SCRIPTS = {'
).replace('const DEFAULT_PINE_SCRIPTS = {', '');

const engineBlock = extractBetween(
  mainSrc,
  '// === CORTEX ANIMATED BREACH & PASS ZONES ENGINE ===',
  '// === END CORTEX ANIMATED BREACH & PASS ZONES ENGINE ==='
);

function makeFakeElement(tagName, isSvg = false) {
  const attrs = new Map();
  const children = [];
  const classSet = new Set();
  const el = {
    tagName: String(tagName || 'div').toUpperCase(),
    isSvg,
    children,
    parentElement: null,
    isConnected: true,
    id: '',
    offsetWidth: 215,
    offsetHeight: 26,
    style: {},
    textContent: '',
    _innerHTML: '',
    get innerHTML() { return this._innerHTML; },
    set innerHTML(val) {
      this._innerHTML = String(val || '');
      // Populate queryable pill child nodes when innerHTML sets the pill template
      if (this._innerHTML.includes('vest-cz-label')) {
        this._subEls = {
          '.vest-cz-icon': makeFakeElement('span'),
          '.vest-cz-off-arrow': makeFakeElement('span'),
          '.vest-cz-label': makeFakeElement('span'),
          '.vest-cz-sep': makeFakeElement('span'),
          '.vest-cz-price': makeFakeElement('span'),
          '.vest-cz-pct': makeFakeElement('span')
        };
      }
    },
    get className() { return Array.from(classSet).join(' '); },
    set className(val) {
      classSet.clear();
      String(val || '').split(/\s+/).filter(Boolean).forEach(c => classSet.add(c));
    },
    classList: {
      add: (c) => classSet.add(c),
      remove: (c) => classSet.delete(c),
      toggle: (c, force) => {
        if (force === undefined) {
          if (classSet.has(c)) { classSet.delete(c); return false; }
          classSet.add(c); return true;
        }
        if (force) classSet.add(c); else classSet.delete(c);
        return Boolean(force);
      },
      contains: (c) => classSet.has(c)
    },
    setAttribute(k, v) {
      attrs.set(k, String(v));
      if (k === 'class') this.className = String(v);
      if (k === 'id') this.id = String(v);
    },
    getAttribute(k) {
      if (k === 'class') return this.className;
      return attrs.has(k) ? attrs.get(k) : null;
    },
    appendChild(child) {
      child.parentElement = this;
      child.isConnected = true;
      children.push(child);
      return child;
    },
    remove() {
      if (this.parentElement) {
        const idx = this.parentElement.children.indexOf(this);
        if (idx >= 0) this.parentElement.children.splice(idx, 1);
      }
      this.parentElement = null;
      this.isConnected = false;
    },
    querySelector(sel) {
      return (this._subEls && this._subEls[sel]) || null;
    }
  };
  return el;
}

function createSandbox(overrides = {}) {
  const positionedFailButtons = [];
  const removedFailButtons = [];
  const docEl = makeFakeElement('html');
  const fakeDoc = {
    documentElement: docEl,
    defaultView: { getComputedStyle: () => ({ position: 'relative' }) },
    createElement: (tag) => makeFakeElement(tag, false),
    createElementNS: (_ns, tag) => makeFakeElement(tag, true),
    querySelector: () => null
  };
  const EMPTY_NATIVE_LINE_RENDERER = { draw: () => {}, hitTest: () => null };

  const sandbox = {
    console,
    Math,
    Map,
    Set,
    Array,
    Object,
    Number,
    String,
    Boolean,
    JSON,
    document: fakeDoc,
    currentSettings: overrides.currentSettings || { breachPassZones: { enabled: true, showZoneFill: true, animateMotion: true, showComputedLevels: true } },
    liveFailPrices: overrides.liveFailPrices || { long: null, short: null },
    livePropFirmAccountMetrics: overrides.livePropFirmAccountMetrics || null,
    liveHypernovaPositions: overrides.liveHypernovaPositions !== undefined ? overrides.liveHypernovaPositions : [],
    liveHypernovaOrderTicketBreach: overrides.liveHypernovaOrderTicketBreach !== undefined ? overrides.liveHypernovaOrderTicketBreach : null,
    liveEstimatedStopLoss: { side: null, price: null },
    liveOrderTicketTpSlPreview: null,
    latestResolvedActiveChartPos: overrides.latestResolvedActiveChartPos || null,
    lastPositionsDomAuthoritativeMain: Boolean(overrides.lastPositionsDomAuthoritativeMain),
    lastTradingAccountSwitchAt: overrides.lastTradingAccountSwitchAt || 0,
    activeHypernovaDrag: null,
    hypernovaManualTpSlBySymbol: overrides.hypernovaManualTpSlBySymbol || {},
    mfpCachedChartTpSlBySymbol: overrides.mfpCachedChartTpSlBySymbol || {},
    autoTrailStateBySymbol: overrides.autoTrailStateBySymbol || {},
    cachedSessionsChartModel: null,
    EMPTY_NATIVE_LINE_RENDERER,
    ensureHypernovaVisualStyles: () => {},
    removeHypernovaOverlayWidgets: () => {},
    removeSpikeGuardPill: () => {},
    removeStandaloneAutoTrailPill: () => {},
    clearIctPriceScaleBadges: () => {},
    scheduleIctSessionsRender: () => {},
    collectModelChartSources: overrides.collectModelChartSources || ((m) => (m && Array.isArray(m._sources) ? m._sources : [])),
    getSourceTradingAdapter: (src) => (src && src._adapter) || null,
    collectSourcePaneViews: (src) => (src && Array.isArray(src._paneViews) ? src._paneViews : []),
    inspectOrderOrPositionRendererData: () => ({ text: '', quantityText: '', colorStr: '', y: NaN }),
    resolveActiveHypernovaBreachPrice: overrides.resolveActiveHypernovaBreachPrice || (() => null),
    resolveActiveHypernovaBreachTradePrice: overrides.resolveActiveHypernovaBreachTradePrice || (() => null),
    formatHypernovaDisplayPrice: (p) => Number(p).toFixed(2),
    positionFailPriceLineButton: (side, x, y, w, h, fs) => { positionedFailButtons.push({ side, x, y, w, h, fs }); },
    removeFailPriceLineButton: (side) => { removedFailButtons.push(side); },
    _positionedFailButtons: positionedFailButtons,
    _removedFailButtons: removedFailButtons,
    _doc: fakeDoc
  };

  vm.createContext(sandbox);
  vm.runInContext(
    `${isoConfigBlock}\n${engineBlock}\n` +
    `this.__bp = {\n` +
    `  DEFAULT_BREACH_PASS_ZONES,\n` +
    `  normalizeBreachPassZonesConfig,\n` +
    `  getBreachPassZonesConfig,\n` +
    `  classifyNativeBreachPassLabel,\n` +
    `  formatBreachPassPillLabel,\n` +
    `  extractNativePropFirmBreachPassLines,\n` +
    `  syncNativeBreachPassLineSuppression,\n` +
    `  collectActiveBreachPassFlags,\n` +
    `  renderAnimatedBreachPassZones,\n` +
    `  removeAnimatedBreachPassZones,\n` +
    `  resetChartTradeStateForAccountSwitch,\n` +
    `  getZoneNodes: () => breachPassZoneSlotNodes,\n` +
    `  getPillNodes: () => breachPassPillSlotNodes,\n` +
    `  getZoneLayer: () => breachPassZoneLayerEl,\n` +
    `  getPillLayer: () => breachPassPillLayerEl\n` +
    `};`,
    sandbox
  );
  return sandbox;
}

function runTests() {
  let passed = 0;
  function test(name, fn) {
    fn();
    passed++;
    console.log(`  PASS: ${name}`);
  }

  console.log('Running Animated Breach & Pass Zones tests...');

  test('1. Config defaults are enabled across all prop firms and normalize cleanly', () => {
    const sb = createSandbox();
    const def = sb.__bp.normalizeBreachPassZonesConfig(null);
    assert.strictEqual(def.enabled, true);
    assert.strictEqual(def.showZoneFill, true);
    assert.strictEqual(def.animateMotion, true);
    assert.strictEqual(def.showComputedLevels, true);

    const custom = sb.__bp.normalizeBreachPassZonesConfig({ enabled: false, animateMotion: false });
    assert.strictEqual(custom.enabled, false);
    assert.strictEqual(custom.showZoneFill, true);
    assert.strictEqual(custom.animateMotion, false);
    assert.strictEqual(custom.showComputedLevels, true);
  });

  test('2. Native label classifier cleanly separates Breach/Fail/Liq & Pass/Target while ignoring Entry/TP/SL/Limit', () => {
    const sb = createSandbox();
    const cls = sb.__bp.classifyNativeBreachPassLabel;
    const fmt = sb.__bp.formatBreachPassPillLabel;

    assert.strictEqual(cls('Passing Target $134.76'), 'pass');
    assert.strictEqual(cls('Profit Target +$450'), 'pass');
    assert.strictEqual(cls('Pass Price $135.00'), 'pass');
    assert.strictEqual(cls('Eval Target'), 'pass');

    assert.strictEqual(cls('Account Breach $130.53'), 'breach');
    assert.strictEqual(cls('Breach Price $128.54'), 'breach');
    assert.strictEqual(cls('Short Fail Price $134.14'), 'breach');
    assert.strictEqual(cls('Long Fail Price $132.01'), 'breach');
    assert.strictEqual(cls('Daily Floor $4,850'), 'breach');
    assert.strictEqual(cls('Liq. Price $129.00'), 'breach');

    // Never touch Entry, TP, SL, or Limit orders!
    assert.strictEqual(cls('LONG 141.72 +$119.52'), null);
    assert.strictEqual(cls('TP +$120.00'), null);
    assert.strictEqual(cls('Take Profit $140.00'), null);
    assert.strictEqual(cls('SL -$50.00'), null);
    assert.strictEqual(cls('Stop Loss $131.47'), null);
    assert.strictEqual(cls('Buy Limit 10 @ $130.00'), null);

    assert.strictEqual(fmt('pass', 'Profit Target $134.76 +1.30%'), 'Passing Target');
    assert.strictEqual(fmt('breach', 'Account Breach $130.53 -1.89%'), 'Account Breach');
    assert.strictEqual(fmt('breach', 'Short Fail Price $134.14'), 'Short Fail Price');
    assert.strictEqual(fmt('breach', 'Daily Floor $4,850'), 'Daily Floor Breach');
  });

  test('3. Native TradingView Breach & Pass lines are extracted and suppressed reversibly', () => {
    const origPassRenderer = { id: 'native-pass' };
    const origBreachRenderer = { id: 'native-breach' };
    const passPv = { renderer: () => origPassRenderer };
    const breachPv = { renderer: () => origBreachRenderer };
    const tpPv = { renderer: () => ({ id: 'native-tp' }) };

    const model = {
      _sources: [
        { toolname: 'LineToolOrder', getPrice: () => 134.76, getText: () => 'Passing Target', _paneViews: [passPv] },
        { toolname: 'LineToolOrder', getPrice: () => 130.53, getText: () => 'Account Breach', _paneViews: [breachPv] },
        { toolname: 'LineToolOrder', getPrice: () => 136.00, getText: () => 'Take Profit', _paneViews: [tpPv] }
      ],
      panes: () => [],
      updateAllViews: () => {}
    };

    const sb = createSandbox();
    const extracted = sb.__bp.extractNativePropFirmBreachPassLines(model, 133.04);
    assert.strictEqual(extracted.length, 2);
    assert.strictEqual(extracted[0].kind, 'pass');
    assert.strictEqual(extracted[0].price, 134.76);
    assert.strictEqual(extracted[1].kind, 'breach');
    assert.strictEqual(extracted[1].price, 130.53);

    // Suppressing returns EMPTY_NATIVE_LINE_RENDERER for native Breach & Pass while leaving TP untouched
    sb.__bp.syncNativeBreachPassLineSuppression(model, extracted, true, sb._doc);
    assert.strictEqual(passPv.renderer(), sb.EMPTY_NATIVE_LINE_RENDERER);
    assert.strictEqual(breachPv.renderer(), sb.EMPTY_NATIVE_LINE_RENDERER);
    assert.strictEqual(tpPv.renderer().id, 'native-tp');

    // Disabling immediately restores the original native renderers!
    sb.__bp.syncNativeBreachPassLineSuppression(model, [], false, sb._doc);
    assert.strictEqual(passPv.renderer(), origPassRenderer);
    assert.strictEqual(breachPv.renderer(), origBreachRenderer);
  });

  test('4. Live computed Account Breach & Passing Target project accurately for LONG & SHORT (and flip zone fillDir)', () => {
    // LONG NVDA-PERP: 141.7278 shares @ market $133.04, target remaining $243.77 -> Pass ~$134.76 (up), Breach $130.53 (down)
    const sbLong = createSandbox({
      livePropFirmAccountMetrics: {
        firmId: 'hypernova',
        effectiveBreachBuffer: 355.74,
        profitTargetRemaining: 243.77
      }
    });
    const resLong = sbLong.__bp.collectActiveBreachPassFlags({
      model: { _sources: [] },
      symbolKey: 'NVDA-PERP',
      pos: { symbol: 'NVDA', side: 'long', entryPrice: 132.20, sizeQty: 141.7278, breachPrice: 130.53, priceDecimals: 2 },
      livePrice: 133.04,
      hnCfg: null,
      bpCfg: sbLong.__bp.getBreachPassZonesConfig(),
      failLinesEnabled: false
    });
    const longPass = resLong.flags.find(f => f.kind === 'pass');
    const longBreach = resLong.flags.find(f => f.kind === 'breach');
    assert.ok(longPass && longBreach);
    assert.strictEqual(longPass.fillDir, 'up');
    assert.strictEqual(longBreach.fillDir, 'down');
    assert.ok(Math.abs(longPass.price - 134.76) < 0.02, `Expected Pass ~$134.76, got ${longPass.price}`);
    assert.strictEqual(longBreach.price, 130.53);

    // SHORT ANT: 2.36 shares @ market $115.49, breach $128.54 (up!), target remaining $20 -> Pass ~$107.02 (down!)
    const sbShort = createSandbox({
      livePropFirmAccountMetrics: {
        firmId: 'hypernova',
        effectiveBreachBuffer: 30.90,
        profitTargetRemaining: 20.00
      }
    });
    const resShort = sbShort.__bp.collectActiveBreachPassFlags({
      model: { _sources: [] },
      symbolKey: 'ANT',
      pos: { symbol: 'ANT', side: 'short', entryPrice: 115.07, sizeQty: 2.36, breachPrice: 128.54, priceDecimals: 2 },
      livePrice: 115.49,
      hnCfg: null,
      bpCfg: sbShort.__bp.getBreachPassZonesConfig(),
      failLinesEnabled: false
    });
    const shortPass = resShort.flags.find(f => f.kind === 'pass');
    const shortBreach = resShort.flags.find(f => f.kind === 'breach');
    assert.ok(shortPass && shortBreach);
    assert.strictEqual(shortPass.fillDir, 'down', 'SHORT Passing Target must shade green BELOW the pass line');
    assert.strictEqual(shortBreach.fillDir, 'up', 'SHORT Account Breach must shade red ABOVE the breach line');
    assert.strictEqual(shortBreach.price, 128.54);
    assert.ok(shortPass.price < 115.49);

    // Deduplication: if native Pass line already sits at $134.76, computed Pass must NOT duplicate it!
    const modelWithNativePass = {
      _sources: [{ toolname: 'LineToolOrder', getPrice: () => 134.76, getText: () => 'Passing Target', _paneViews: [] }]
    };
    const resDedup = sbLong.__bp.collectActiveBreachPassFlags({
      model: modelWithNativePass,
      symbolKey: 'NVDA-PERP',
      pos: { symbol: 'NVDA', side: 'long', entryPrice: 132.20, sizeQty: 141.7278, breachPrice: 130.53, priceDecimals: 2 },
      livePrice: 133.04,
      hnCfg: null,
      bpCfg: sbLong.__bp.getBreachPassZonesConfig(),
      failLinesEnabled: false
    });
    assert.strictEqual(resDedup.flags.filter(f => f.kind === 'pass').length, 1, 'Must deduplicate computed Pass against native Pass line');
  });

  test('5. GPU DOM/SVG renderer mounts zones, marching-ants SVG, shimmer pills, Vest Add-SL buttons, right axis badges & reuses nodes', () => {
    const sb = createSandbox({
      liveFailPrices: { long: 130.53, short: 134.14 }
    });
    const parent = makeFakeElement('div');
    const targetCanvas = { parentElement: parent, ownerDocument: sb._doc };
    const priceToY = (p) => Math.round((137.0 - p) * 60); // 134.76 -> y=134, 130.53 -> y=388
    const badges = [];

    const flags = [
      { id: 'computed-pass', kind: 'pass', label: 'Passing Target', price: 134.76, decimals: 2, fillDir: 'up', showZone: true, showLabel: true, showPrice: true, align: 'right', isComputed: true, source: 'computed' },
      { id: 'vest-fail-long', kind: 'breach', label: 'Long Fail Price', price: 130.53, decimals: 2, fillDir: 'down', showZone: true, showLabel: true, showPrice: true, align: 'right', failButtonSide: 'long', isComputed: false, source: 'vest-fail' }
    ];

    const rects1 = sb.__bp.renderAnimatedBreachPassZones({
      targetCanvas,
      flags,
      bpCfg: { enabled: true, showZoneFill: true, animateMotion: true },
      priceToY,
      cssWidth: 1100,
      cssHeight: 540,
      livePrice: 133.04,
      priceScaleBadges: badges,
      occupiedPillRects: []
    });

    assert.strictEqual(rects1.length, 2);
    assert.strictEqual(badges.length, 2);
    assert.strictEqual(badges[0].color, '#10b981');
    assert.strictEqual(badges[1].color, '#f43f5e');
    assert.strictEqual(sb._positionedFailButtons.length, 1);
    assert.strictEqual(sb._positionedFailButtons[0].side, 'long');

    const passZoneEntry1 = sb.__bp.getZoneNodes().get('computed-pass');
    const passPillEntry1 = sb.__bp.getPillNodes().get('computed-pass');
    assert.ok(passZoneEntry1 && passZoneEntry1.zoneEl.classList.contains('is-pass'));
    assert.ok(passZoneEntry1.zoneEl.classList.contains('is-up'));
    assert.strictEqual(passPillEntry1.priceEl.textContent, '$134.76');
    assert.strictEqual(passPillEntry1.pctEl.textContent, '+1.29%');

    // Second render tick must reuse exact DOM nodes (zero animation restart!)
    sb.__bp.renderAnimatedBreachPassZones({
      targetCanvas,
      flags,
      bpCfg: { enabled: true, showZoneFill: true, animateMotion: false },
      priceToY,
      cssWidth: 1100,
      cssHeight: 540,
      livePrice: 133.05,
      priceScaleBadges: [],
      occupiedPillRects: []
    });
    assert.strictEqual(sb.__bp.getZoneNodes().get('computed-pass'), passZoneEntry1, 'Must reuse pooled zone DOM node');
    assert.strictEqual(sb.__bp.getPillNodes().get('computed-pass'), passPillEntry1, 'Must reuse pooled pill DOM node');
    assert.strictEqual(sb.__bp.getZoneLayer().classList.contains('vest-cz-no-motion'), true, 'animateMotion=false must set no-motion class');

    sb.__bp.removeAnimatedBreachPassZones();
    assert.strictEqual(sb.__bp.getZoneLayer(), null);
    assert.strictEqual(sb.__bp.getPillLayer(), null);
  });

  test('6. Structural CSS/SVG spec checks (all 5 motion keyframes, reduced-motion, and All-Prop-Firms settings UI)', () => {
    const requiredMainTokens = [
      '@keyframes cortexZoneLineFlowBreach',
      '@keyframes cortexZoneLineFlowPass',
      '@keyframes cortexZoneDrift',
      '@keyframes cortexZonePillSweep',
      '@keyframes cortexZoneBreachGlow',
      '@keyframes cortexZonePassGlow',
      '@keyframes cortexZoneBeaconRing',
      '@media (prefers-reduced-motion: reduce)',
      'repeating-linear-gradient(45deg,',
      'repeating-linear-gradient(-45deg,',
      'skewX(-24deg)',
      'scale(2.4)',
      'vest-cz-line-aura',
      'vest-cz-line-dash',
      'vest-cz-beacon'
    ];
    for (const tok of requiredMainTokens) {
      assert.ok(mainSrc.includes(tok), `Missing motion spec token in content-main.js: ${tok}`);
    }
    assert.ok(isoSrc.includes('id="vest-pf-bpz-enabled"'), 'Settings master toggle missing');
    assert.ok(isoSrc.includes('id="vest-pf-bpz-zone-fill"'), 'Settings zone fill toggle missing');
    assert.ok(isoSrc.includes('id="vest-pf-bpz-motion"'), 'Settings motion toggle missing');
    assert.ok(isoSrc.includes('id="vest-pf-bpz-computed"'), 'Settings computed levels toggle missing');
    assert.ok(isoSrc.includes('function scrapeBreachPassAccountMetrics()'), 'Account metrics scraper missing');
  });

  test('7. Account switch clears stale breach/pass zones, orphaned layers, fail prices & suppresses lingering native lines', () => {
    const orphanedLayer = makeFakeElement('div');
    orphanedLayer.id = 'vest-cortex-breach-pass-layer';
    const orphanParent = makeFakeElement('div');
    orphanParent.appendChild(orphanedLayer);

    const sb = createSandbox({
      liveFailPrices: { long: 130.53, short: 134.14 },
      liveHypernovaPositions: [{ symbol: 'NVDA', side: 'long', entryPrice: 132.2, breachPrice: 130.53 }],
      liveHypernovaOrderTicketBreach: { symbol: 'NVDA', price: 130.53, decimals: 2 },
      livePropFirmAccountMetrics: { firmId: 'hypernova', effectiveBreachBuffer: 150, profitTargetRemaining: 300 },
      latestResolvedActiveChartPos: { symbol: 'NVDA', side: 'long', entryPrice: 132.2 },
      hypernovaManualTpSlBySymbol: { NVDA: { slPrice: 131.0 } }
    });
    sb._doc.querySelectorAll = (sel) => {
      if (sel.includes('#vest-cortex-breach-pass-layer')) {
        return orphanedLayer.isConnected ? [orphanedLayer] : [];
      }
      return [];
    };

    const parent = makeFakeElement('div');
    const targetCanvas = { parentElement: parent, ownerDocument: sb._doc };
    sb.__bp.renderAnimatedBreachPassZones({
      targetCanvas,
      flags: [
        { id: 'computed-breach', kind: 'breach', label: 'Account Breach', price: 130.53, decimals: 2, fillDir: 'down', showZone: true, showLabel: true, showPrice: true, align: 'right', isComputed: true, source: 'computed' }
      ],
      bpCfg: { enabled: true, showZoneFill: true, animateMotion: true },
      priceToY: (p) => Math.round((137.0 - p) * 60),
      cssWidth: 1100,
      cssHeight: 540,
      livePrice: 133.04
    });
    assert.ok(sb.__bp.getZoneLayer(), 'Zone layer must exist before account switch');

    // Switch accounts -> MUST immediately wipe all stale state, active zones, orphaned layers, and Vest fail buttons!
    sb.__bp.resetChartTradeStateForAccountSwitch({ firmId: 'hypernova', accountId: 'acct-b', accountLabel: 'A24' });
    assert.strictEqual(sb.__bp.getZoneLayer(), null);
    assert.strictEqual(sb.__bp.getPillLayer(), null);
    assert.strictEqual(orphanedLayer.isConnected, false, 'Orphaned breach-pass layer on replaced canvas must be swept');
    assert.strictEqual(sb.liveFailPrices.long, null);
    assert.strictEqual(sb.liveFailPrices.short, null);
    assert.strictEqual(sb.liveHypernovaPositions.length, 0);
    assert.strictEqual(sb.liveHypernovaOrderTicketBreach, null);
    assert.strictEqual(sb.livePropFirmAccountMetrics, null);
    assert.strictEqual(sb.latestResolvedActiveChartPos, null);
    assert.strictEqual(Object.keys(sb.hypernovaManualTpSlBySymbol).length, 0);
    assert.ok(sb._removedFailButtons.includes('long') && sb._removedFailButtons.includes('short'));
    assert.ok(sb.lastTradingAccountSwitchAt > 0);

    // During post-switch settle window (<950ms), lingering native Breach/Pass lines from Account A MUST NOT render!
    const staleModel = {
      _sources: [
        { toolname: 'LineToolOrder', getPrice: () => 130.53, getText: () => 'Account Breach', _paneViews: [] },
        { toolname: 'LineToolOrder', getPrice: () => 134.76, getText: () => 'Passing Target', _paneViews: [] }
      ],
      panes: () => []
    };
    const duringSwitch = sb.__bp.collectActiveBreachPassFlags({
      model: staleModel,
      symbolKey: 'NVDA',
      pos: null,
      livePrice: 133.04,
      hnCfg: null,
      bpCfg: sb.__bp.getBreachPassZonesConfig(),
      failLinesEnabled: false
    });
    assert.strictEqual(duringSwitch.flags.length, 0, 'Must hold off stale breach/pass flags during account-switch settle window');

    // After settle window, if Account B is confirmed FLAT with no order-ticket breach, stale native Pass/Breach MUST stay suppressed!
    sb.lastTradingAccountSwitchAt = Date.now() - 5000;
    sb.lastPositionsDomAuthoritativeMain = true;
    sb.liveHypernovaPositions = [];
    const afterFlat = sb.__bp.collectActiveBreachPassFlags({
      model: staleModel,
      symbolKey: 'NVDA',
      pos: null,
      livePrice: 133.04,
      hnCfg: null,
      bpCfg: sb.__bp.getBreachPassZonesConfig(),
      failLinesEnabled: false
    });
    assert.strictEqual(afterFlat.flags.length, 0, 'Confirmed-flat account must not render stale native Account A breach/pass bars');
    assert.strictEqual(afterFlat.nativeBpItems.length, 2, 'Stale native sources remain tracked so native line suppression hides them');

    // Hidden or destroyed TradingView sources must be ignored by extractNativePropFirmBreachPassLines
    const hiddenDestroyedModel = {
      _sources: [
        { toolname: 'LineToolOrder', isVisible: () => false, getPrice: () => 130.53, getText: () => 'Account Breach', _paneViews: [] },
        { toolname: 'LineToolOrder', isDestroyed: true, getPrice: () => 134.76, getText: () => 'Passing Target', _paneViews: [] }
      ],
      panes: () => []
    };
    const extractedHidden = sb.__bp.extractNativePropFirmBreachPassLines(hiddenDestroyedModel, 133.04);
    assert.strictEqual(extractedHidden.length, 0, 'Hidden/destroyed native TradingView lines must never produce breach bars');

    // Verify isolated-world & main-world account-switch reset + fail-price clearing contracts
    assert.ok(
      isoSrc.includes('long: bestPrices ? bestPrices.long : null') && isoSrc.includes('accounts: []'),
      'readAndBroadcastFailPrices must clear fail prices when none are on page'
    );
    assert.ok(isoSrc.includes("type: 'VEST_TV_ACCOUNT_SWITCH_RESET'"), 'content-isolated.js must broadcast VEST_TV_ACCOUNT_SWITCH_RESET on switch');
    assert.ok(mainSrc.includes("case 'VEST_TV_ACCOUNT_SWITCH_RESET':"), 'content-main.js must handle VEST_TV_ACCOUNT_SWITCH_RESET');
    assert.ok(mainSrc.includes('removeAnimatedBreachPassZones();\n      removeHypernovaPriceAlertWidgets();'), 'handleInstrumentOrChartSwitch must clear animated breach/pass zones');
  });

  console.log(`\nAll ${passed} Animated Breach & Pass Zones tests passed!`);
}

runTests();
