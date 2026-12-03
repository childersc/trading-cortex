const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const rootDir = path.join(__dirname, '..');
const isolatedSrc = fs.readFileSync(path.join(rootDir, 'content', 'content-isolated.js'), 'utf8');
const mainSrc = fs.readFileSync(path.join(rootDir, 'content', 'content-main.js'), 'utf8');
const cssSrc = fs.readFileSync(path.join(rootDir, 'content', 'template-bar.css'), 'utf8');

function extractBlock(src, startMarker, endMarker) {
  const start = src.indexOf(startMarker);
  assert.notStrictEqual(start, -1, `Could not find start marker: ${startMarker}`);
  const end = src.indexOf(endMarker, start + startMarker.length);
  assert.notStrictEqual(end, -1, `Could not find end marker: ${endMarker}`);
  return src.slice(start, end);
}

function makeBaselineBars(count = 14, avgRange = 1.0, basePrice = 100, startTimeSec = 1700000000) {
  const bars = [];
  for (let i = 0; i < count; i++) {
    bars.push({
      timeSec: startTimeSec + i * 60,
      open: basePrice,
      high: basePrice + avgRange * 0.5,
      low: basePrice - avgRange * 0.5,
      close: basePrice + 0.1
    });
  }
  return bars;
}

function createMainWorldEngineContext(initialSpikeGuardCfg = {}) {
  const engineBlock = extractBlock(
    mainSrc,
    '// === CORTEX SPIKE FLATTEN GUARD ENGINE ===',
    '// === END CORTEX SPIKE FLATTEN GUARD ENGINE ==='
  );
  const postedMessages = [];
  let renderScheduled = 0;
  const ctx = {
    Date,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    JSON,
    Infinity,
    isFinite,
    console,
    currentSettings: {
      spikeGuard: {
        enabled: true,
        autoArmOnOpenTrade: true,
        direction: 'in_favor',
        sizeMultiplier: 2.0,
        lookbackBars: 14,
        speedWindowSec: 15,
        pullbackPct: 10,
        onlyWhenInProfit: false,
        showChartPill: true,
        showTriggerLine: true,
        voiceAlert: true,
        ...initialSpikeGuardCfg
      }
    },
    activeTradingAccount: { accountId: 'acc-1' },
    latestHypernovaSymbolKey: 'NVDA',
    isAutoTrailSupportedMainWorldHost: () => true,
    getAutoTrailMainWorldFirmId: () => 'hypernova',
    getChartVisualsMainWorldFirmId: () => 'hypernova',
    normalizeHypernovaMainSymbol: (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''),
    makeAutoTrailPositionKey: (pos) => `${String(pos.symbol || '').toUpperCase()}:${pos.side}:${pos.entryPrice}`,
    formatHypernovaDisplayPrice: (p) => Number(p).toFixed(2),
    ensureHypernovaVisualStyles: () => {},
    scheduleIctSessionsRender: () => { renderScheduled++; },
    window: {
      top: {
        postMessage: (msg) => postedMessages.push(msg)
      }
    }
  };
  vm.runInNewContext(
    `${engineBlock}
     this.getSpikeGuardConfig = getSpikeGuardConfig;
     this.isSpikeGuardActiveMainWorldHost = isSpikeGuardActiveMainWorldHost;
     this.computeRecentAverageBarRange = computeRecentAverageBarRange;
     this.evaluateSpikeGuardTick = evaluateSpikeGuardTick;
     this.getOrInitSpikeGuardState = getOrInitSpikeGuardState;
     this.toggleSpikeGuardArmedForSymbol = toggleSpikeGuardArmedForSymbol;
     this.clearSpikeGuardStateForSymbol = clearSpikeGuardStateForSymbol;
     this.runSpikeGuardForActivePosition = runSpikeGuardForActivePosition;
     this.drawSpikeGuardTriggerLine = drawSpikeGuardTriggerLine;
     this.renderSpikeGuardPill = renderSpikeGuardPill;
     this.spikeGuardStateByKey = spikeGuardStateByKey;`,
    ctx
  );
  return { ctx, postedMessages, getRenderScheduled: () => renderScheduled };
}

async function runTests() {
  console.log('Running Cortex Spike Flatten Guard Tests...');

  // 1. Defaults, normalization, clamping, badge & summary in content-isolated.js
  {
    const cfgBlock = extractBlock(
      isolatedSrc,
      'const DEFAULT_SPIKE_GUARD =',
      'const DEFAULT_ORDER_BLOCKS ='
    );
    const ctx = { Math, Number, Boolean, String };
    vm.runInNewContext(
      `${cfgBlock}
       this.DEFAULT_SPIKE_GUARD = DEFAULT_SPIKE_GUARD;
       this.normalizeSpikeGuardConfig = normalizeSpikeGuardConfig;
       this.formatSpikeGuardBadge = formatSpikeGuardBadge;
       this.formatSpikeGuardSummary = formatSpikeGuardSummary;`,
      ctx
    );

    assert.strictEqual(ctx.DEFAULT_SPIKE_GUARD.enabled, false, 'Disabled by default until user enables');
    assert.strictEqual(ctx.DEFAULT_SPIKE_GUARD.autoArmOnOpenTrade, true, 'Auto-arms on every open trade when enabled');
    assert.strictEqual(ctx.DEFAULT_SPIKE_GUARD.direction, 'in_favor', 'Defaults to in-favor spikes only');
    assert.strictEqual(ctx.DEFAULT_SPIKE_GUARD.sizeMultiplier, 2.0, 'Defaults to 2.0x recent avg bar range');
    assert.strictEqual(ctx.DEFAULT_SPIKE_GUARD.lookbackBars, 14, 'Defaults to 14-bar lookback');
    assert.strictEqual(ctx.DEFAULT_SPIKE_GUARD.speedWindowSec, 15, 'Defaults to 15s rapid formation window');
    assert.strictEqual(ctx.DEFAULT_SPIKE_GUARD.pullbackPct, 10, 'Defaults to 10% pullback flatten');

    const clamped = ctx.normalizeSpikeGuardConfig({
      enabled: true,
      direction: 'both',
      sizeMultiplier: 0.2,
      lookbackBars: 500,
      speedWindowSec: -10,
      pullbackPct: 95,
      onlyWhenInProfit: true,
      showChartPill: false,
      showTriggerLine: false,
      voiceAlert: false
    });
    assert.strictEqual(clamped.enabled, true);
    assert.strictEqual(clamped.direction, 'both');
    assert.strictEqual(clamped.sizeMultiplier, 1.1, 'sizeMultiplier clamps to min 1.1');
    assert.strictEqual(clamped.lookbackBars, 100, 'lookbackBars clamps to max 100');
    assert.strictEqual(clamped.speedWindowSec, 0, 'speedWindowSec clamps to min 0');
    assert.strictEqual(clamped.pullbackPct, 50, 'pullbackPct clamps to max 50');
    assert.strictEqual(clamped.onlyWhenInProfit, true);
    assert.strictEqual(clamped.showChartPill, false);
    assert.strictEqual(clamped.showTriggerLine, false);
    assert.strictEqual(clamped.voiceAlert, false);

    assert.strictEqual(ctx.formatSpikeGuardBadge({ enabled: false }), 'OFF');
    assert.strictEqual(ctx.formatSpikeGuardBadge({ enabled: true, sizeMultiplier: 2.0, pullbackPct: 10 }), '2x · 10%');
    const summary = ctx.formatSpikeGuardSummary({ enabled: true, direction: 'in_favor', sizeMultiplier: 2.0, lookbackBars: 14, speedWindowSec: 15, pullbackPct: 10 });
    assert.ok(summary.includes('2×') && summary.includes('14-bar') && summary.includes('15s') && summary.includes('10%') && summary.includes('no confirmation prompt'));
    console.log('  PASS 1: Defaults, clamping, badge & summary');
  }

  // 2. Rapid LONG surge >= 2.0x within <= 15s -> dynamic peak ratcheting -> exact 10% pullback -> one-shot flatten
  {
    const { ctx } = createMainWorldEngineContext();
    const cfg = ctx.getSpikeGuardConfig();
    const pos = { symbol: 'NVDA', side: 'long', entryPrice: 100.0 };
    const state = ctx.getOrInitSpikeGuardState(pos, cfg);
    const history = makeBaselineBars(14, 1.0, 100.0, 1700000000);
    const t0 = 1700001000000;

    // Prior bar seen while already in trade
    const prevBar = { timeSec: 1700000840, open: 100.0, high: 100.4, low: 99.8, close: 100.0 };
    let r = ctx.evaluateSpikeGuardTick({ cfg, pos, state, bars: [...history, prevBar], livePrice: 100.0, nowMs: t0 });
    assert.strictEqual(r.spikeDetected, false);
    assert.strictEqual(r.shouldFlatten, false);

    // New bar opens at 100.0 and shoots to 101.5 (1.5x < 2.0x) -> NOT latched yet
    const liveBar = { timeSec: 1700000900, open: 100.0, high: 101.5, low: 100.0, close: 101.5 };
    r = ctx.evaluateSpikeGuardTick({ cfg, pos, state, bars: [...history, liveBar], livePrice: 101.5, nowMs: t0 + 2000 });
    assert.strictEqual(r.spikeDetected, false);
    assert.strictEqual(r.currentRatio, 1.5);
    assert.strictEqual(r.shouldFlatten, false);

    // Rapid jump to 103.0 within 4s (3.0x >= 2.0x) -> spike latches!
    liveBar.high = 103.0; liveBar.close = 103.0;
    r = ctx.evaluateSpikeGuardTick({ cfg, pos, state, bars: [...history, liveBar], livePrice: 103.0, nowMs: t0 + 4000 });
    assert.strictEqual(r.spikeDetected, true);
    assert.strictEqual(r.spikeDirection, 'up');
    assert.strictEqual(r.spikeBase, 100.0);
    assert.strictEqual(r.spikePeak, 103.0);
    assert.strictEqual(Number(r.triggerPrice.toFixed(4)), 102.7);
    assert.strictEqual(r.shouldFlatten, false);

    // Extends higher to 104.0 at 6s -> peak ratchets to 104.0, 10% trigger ratchets to 103.60!
    liveBar.high = 104.0; liveBar.close = 104.0;
    r = ctx.evaluateSpikeGuardTick({ cfg, pos, state, bars: [...history, liveBar], livePrice: 104.0, nowMs: t0 + 6000 });
    assert.strictEqual(r.spikePeak, 104.0);
    assert.strictEqual(r.spikeRatio, 4.0);
    assert.strictEqual(Number(r.triggerPrice.toFixed(4)), 103.6);
    assert.strictEqual(r.shouldFlatten, false);

    // Pulls back 7.5% to 103.70 -> still below 10%, does NOT flatten yet
    liveBar.close = 103.7;
    r = ctx.evaluateSpikeGuardTick({ cfg, pos, state, bars: [...history, liveBar], livePrice: 103.7, nowMs: t0 + 6500 });
    assert.strictEqual(r.pullbackPctNow, 7.5);
    assert.strictEqual(r.shouldFlatten, false);

    // Pulls back 10.0% to 103.60 -> IMMEDIATE FLATTEN!
    liveBar.close = 103.6;
    r = ctx.evaluateSpikeGuardTick({ cfg, pos, state, bars: [...history, liveBar], livePrice: 103.6, nowMs: t0 + 7000 });
    assert.strictEqual(r.pullbackPctNow, 10);
    assert.strictEqual(r.shouldFlatten, true);
    assert.strictEqual(r.triggered, true);

    // Subsequent tick while close settles -> one-shot lock prevents duplicate flatten!
    liveBar.close = 103.2;
    r = ctx.evaluateSpikeGuardTick({ cfg, pos, state, bars: [...history, liveBar], livePrice: 103.2, nowMs: t0 + 7400 });
    assert.strictEqual(r.shouldFlatten, false, 'One-shot lock must prevent duplicate flatten');
    assert.strictEqual(r.triggered, true);
    console.log('  PASS 2: LONG rapid surge, dynamic peak ratchet, exact 10% flatten & one-shot lock');
  }

  // 3. Rapid SHORT flush >= 2.0x -> trough ratchet -> 10% bounce -> immediate flatten
  {
    const { ctx } = createMainWorldEngineContext();
    const cfg = ctx.getSpikeGuardConfig();
    const pos = { symbol: 'BTC', side: 'short', entryPrice: 100.0 };
    const state = ctx.getOrInitSpikeGuardState(pos, cfg);
    const history = makeBaselineBars(14, 1.0, 100.0, 1700000000);
    const t0 = 1700002000000;

    ctx.evaluateSpikeGuardTick({ cfg, pos, state, bars: [...history, { timeSec: 1700000840, open: 100, high: 100.2, low: 99.8, close: 100 }], livePrice: 100, nowMs: t0 });

    const liveBar = { timeSec: 1700000900, open: 100.0, high: 100.0, low: 97.0, close: 97.0 };
    let r = ctx.evaluateSpikeGuardTick({ cfg, pos, state, bars: [...history, liveBar], livePrice: 97.0, nowMs: t0 + 3000 });
    assert.strictEqual(r.spikeDetected, true);
    assert.strictEqual(r.spikeDirection, 'down');
    assert.strictEqual(r.spikePeak, 97.0);
    assert.strictEqual(Number(r.triggerPrice.toFixed(4)), 97.3);

    // Flushes further to 96.0 -> trough ratchets to 96.0, trigger moves to 96.40
    liveBar.low = 96.0; liveBar.close = 96.0;
    r = ctx.evaluateSpikeGuardTick({ cfg, pos, state, bars: [...history, liveBar], livePrice: 96.0, nowMs: t0 + 4500 });
    assert.strictEqual(r.spikePeak, 96.0);
    assert.strictEqual(Number(r.triggerPrice.toFixed(4)), 96.4);
    assert.strictEqual(r.shouldFlatten, false);

    // Bounces 10% to 96.40 -> IMMEDIATE FLATTEN!
    liveBar.close = 96.4;
    r = ctx.evaluateSpikeGuardTick({ cfg, pos, state, bars: [...history, liveBar], livePrice: 96.4, nowMs: t0 + 5000 });
    assert.strictEqual(r.shouldFlatten, true);
    assert.strictEqual(r.triggered, true);
    console.log('  PASS 3: SHORT rapid flush, trough ratchet & 10% bounce flatten');
  }

  // 4. Sub-poll flash-wick spike + 10% pullback inside ONE poll interval catches peak immediately
  {
    const { ctx } = createMainWorldEngineContext();
    const cfg = ctx.getSpikeGuardConfig();
    const pos = { symbol: 'ETH', side: 'long', entryPrice: 100.0 };
    const state = ctx.getOrInitSpikeGuardState(pos, cfg);
    const history = makeBaselineBars(14, 1.0, 100.0, 1700000000);
    const t0 = 1700003000000;

    ctx.evaluateSpikeGuardTick({ cfg, pos, state, bars: [...history, { timeSec: 1700000840, open: 100, high: 100.3, low: 99.7, close: 100 }], livePrice: 100, nowMs: t0 });

    // New bar opens at 100, flash-spikes to 105 and already retraced to 104.40 (12% pullback!) before first poll on this bar
    const flashBar = { timeSec: 1700000900, open: 100.0, high: 105.0, low: 100.0, close: 104.4 };
    const r = ctx.evaluateSpikeGuardTick({ cfg, pos, state, bars: [...history, flashBar], livePrice: 104.4, nowMs: t0 + 400 });
    assert.strictEqual(r.spikeDetected, true, 'Flash-wick spike must be detected inside single poll');
    assert.strictEqual(r.spikePeak, 105.0, 'Must capture barHigh 105.0 as peak');
    assert.strictEqual(r.shouldFlatten, true, '12% pullback from flash peak must flatten immediately');
    console.log('  PASS 4: Sub-poll flash-wick spike + 10% pullback caught on first tick');
  }

  // 5. Anti-retroactive mid-candle entry guard (entering mid-candle on already-huge bar does NOT falsely fire)
  {
    const { ctx } = createMainWorldEngineContext();
    const cfg = ctx.getSpikeGuardConfig();
    const pos = { symbol: 'SOL', side: 'long', entryPrice: 104.0 };
    const state = ctx.getOrInitSpikeGuardState(pos, cfg);
    const history = makeBaselineBars(14, 1.0, 100.0, 1700000000);
    const t0 = 1700004000000;

    // Already-huge bar (open 100, high 105, close 104 -> 20% off pre-entry high!) when trade first appears
    const midBar = { timeSec: 1700000900, open: 100.0, high: 105.0, low: 100.0, close: 104.0 };
    let r = ctx.evaluateSpikeGuardTick({ cfg, pos, state, bars: [...history, midBar], livePrice: 104.0, nowMs: t0 });
    assert.strictEqual(r.spikeDetected, false, 'Must NOT retroactively trigger on pre-entry bar wick');
    assert.strictEqual(r.shouldFlatten, false);

    // Slight dip after entry does NOT falsely trigger either
    midBar.close = 103.5;
    r = ctx.evaluateSpikeGuardTick({ cfg, pos, state, bars: [...history, midBar], livePrice: 103.5, nowMs: t0 + 500 });
    assert.strictEqual(r.spikeDetected, false);
    assert.strictEqual(r.shouldFlatten, false);

    // NOW a fresh post-entry rocket from 103.5 -> new high 106.5 and pullback to 106.1 -> MUST trigger!
    midBar.high = 106.5; midBar.close = 106.1;
    r = ctx.evaluateSpikeGuardTick({ cfg, pos, state, bars: [...history, midBar], livePrice: 106.1, nowMs: t0 + 2000 });
    assert.strictEqual(r.spikeDetected, true, 'Fresh post-entry rapid surge must still latch');
    assert.strictEqual(r.spikePeak, 106.5);
    assert.strictEqual(r.shouldFlatten, true, 'Pullback >= 10% from fresh post-entry peak must flatten');
    console.log('  PASS 5: Anti-retroactive mid-candle entry guard');
  }

  // 6. Slow grind (> speedWindowSec) does NOT falsely trigger; speedWindowSec = 0 DOES trigger
  {
    const { ctx } = createMainWorldEngineContext({ speedWindowSec: 15 });
    const cfg = ctx.getSpikeGuardConfig();
    const pos = { symbol: 'NVDA', side: 'long', entryPrice: 100.0 };
    const state = ctx.getOrInitSpikeGuardState(pos, cfg);
    const history = makeBaselineBars(14, 1.0, 100.0, 1700000000);
    const t0 = 1700005000000;

    ctx.evaluateSpikeGuardTick({ cfg, pos, state, bars: [...history, { timeSec: 1700000840, open: 100, high: 100.2, low: 99.8, close: 100 }], livePrice: 100, nowMs: t0 });

    const slowBar = { timeSec: 1700000900, open: 100.0, high: 100.0, low: 100.0, close: 100.0 };
    // Grind +0.10 every 2s for 50s -> total +2.50 (2.5x avg bar), but only +0.70 within any 15s window!
    for (let step = 1; step <= 25; step++) {
      const px = 100 + step * 0.1;
      slowBar.high = px; slowBar.close = px;
      const r = ctx.evaluateSpikeGuardTick({ cfg, pos, state, bars: [...history, slowBar], livePrice: px, nowMs: t0 + step * 2000 });
      assert.strictEqual(r.spikeDetected, false, `Slow grind step ${step} must NOT trigger rapid spike guard`);
    }

    // With speedWindowSec = 0 (size-only mode), same 2.5x bar DOES arm and trigger on 10% pullback
    const { ctx: ctx0 } = createMainWorldEngineContext({ speedWindowSec: 0 });
    const cfg0 = ctx0.getSpikeGuardConfig();
    const state0 = ctx0.getOrInitSpikeGuardState(pos, cfg0);
    ctx0.evaluateSpikeGuardTick({ cfg: cfg0, pos, state: state0, bars: [...history, { timeSec: 1700000840, open: 100, high: 100.2, low: 99.8, close: 100 }], livePrice: 100, nowMs: t0 });
    const slowBar0 = { timeSec: 1700000900, open: 100.0, high: 102.5, low: 100.0, close: 102.5 };
    let r0 = ctx0.evaluateSpikeGuardTick({ cfg: cfg0, pos, state: state0, bars: [...history, slowBar0], livePrice: 102.5, nowMs: t0 + 40000 });
    assert.strictEqual(r0.spikeDetected, true, 'speedWindowSec=0 should latch purely on size');
    slowBar0.close = 102.2;
    r0 = ctx0.evaluateSpikeGuardTick({ cfg: cfg0, pos, state: state0, bars: [...history, slowBar0], livePrice: 102.2, nowMs: t0 + 41000 });
    assert.strictEqual(r0.shouldFlatten, true);
    console.log('  PASS 6: Rolling speed window blocks slow grinds & speedWindowSec=0 enables size-only mode');
  }

  // 7. Direction gate (in_favor vs both), onlyWhenInProfit gate, pause toggle & new candle rollover reset
  {
    const history = makeBaselineBars(14, 1.0, 100.0, 1700000000);
    const t0 = 1700006000000;
    const pos = { symbol: 'NVDA', side: 'long', entryPrice: 105.0 };

    // 7a: Adverse sharp drop while LONG with direction='in_favor' -> ignored
    const { ctx: ctxInFavor } = createMainWorldEngineContext({ direction: 'in_favor' });
    const cfgIn = ctxInFavor.getSpikeGuardConfig();
    const stIn = ctxInFavor.getOrInitSpikeGuardState(pos, cfgIn);
    ctxInFavor.evaluateSpikeGuardTick({ cfg: cfgIn, pos, state: stIn, bars: [...history, { timeSec: 1700000840, open: 100, high: 100.2, low: 99.8, close: 100 }], livePrice: 100, nowMs: t0 });
    let r = ctxInFavor.evaluateSpikeGuardTick({ cfg: cfgIn, pos, state: stIn, bars: [...history, { timeSec: 1700000900, open: 100, high: 100, low: 96, close: 96.5 }], livePrice: 96.5, nowMs: t0 + 2000 });
    assert.strictEqual(r.spikeDetected, false, 'Adverse drop must be ignored when direction=in_favor');
    assert.strictEqual(r.shouldFlatten, false);

    // 7b: Same adverse drop with direction='both' -> triggers!
    const { ctx: ctxBoth } = createMainWorldEngineContext({ direction: 'both' });
    const cfgBoth = ctxBoth.getSpikeGuardConfig();
    const stBoth = ctxBoth.getOrInitSpikeGuardState(pos, cfgBoth);
    ctxBoth.evaluateSpikeGuardTick({ cfg: cfgBoth, pos, state: stBoth, bars: [...history, { timeSec: 1700000840, open: 100, high: 100.2, low: 99.8, close: 100 }], livePrice: 100, nowMs: t0 });
    r = ctxBoth.evaluateSpikeGuardTick({ cfg: cfgBoth, pos, state: stBoth, bars: [...history, { timeSec: 1700000900, open: 100, high: 100, low: 96, close: 96.5 }], livePrice: 96.5, nowMs: t0 + 2000 });
    assert.strictEqual(r.spikeDetected, true);
    assert.strictEqual(r.shouldFlatten, true);

    // 7c: onlyWhenInProfit=true blocks flatten when underwater (entry 105, spike 100 -> 103 -> 102.6)
    const { ctx: ctxProf } = createMainWorldEngineContext({ onlyWhenInProfit: true });
    const cfgProf = ctxProf.getSpikeGuardConfig();
    const stProf = ctxProf.getOrInitSpikeGuardState(pos, cfgProf);
    ctxProf.evaluateSpikeGuardTick({ cfg: cfgProf, pos, state: stProf, bars: [...history, { timeSec: 1700000840, open: 100, high: 100.2, low: 99.8, close: 100 }], livePrice: 100, nowMs: t0 });
    r = ctxProf.evaluateSpikeGuardTick({ cfg: cfgProf, pos, state: stProf, bars: [...history, { timeSec: 1700000900, open: 100, high: 103, low: 100, close: 102.6 }], livePrice: 102.6, nowMs: t0 + 2000 });
    assert.strictEqual(r.spikeDetected, true);
    assert.strictEqual(r.shouldFlatten, false, 'Must NOT flatten while underwater if onlyWhenInProfit=true');

    // 7d: Candle rollover clears previous un-triggered spike latch
    r = ctxProf.evaluateSpikeGuardTick({ cfg: cfgProf, pos, state: stProf, bars: [...history, { timeSec: 1700000960, open: 102.6, high: 102.8, low: 102.5, close: 102.7 }], livePrice: 102.7, nowMs: t0 + 62000 });
    assert.strictEqual(r.spikeDetected, false, 'New candle rollover must reset latched spike state');

    // 7e: Per-trade pause toggle suppresses flatten, then re-arm enables it
    const { ctx: ctxPause } = createMainWorldEngineContext();
    const cfgP = ctxPause.getSpikeGuardConfig();
    const posP = { symbol: 'NVDA', side: 'long', entryPrice: 99.0 };
    const stP = ctxPause.getOrInitSpikeGuardState(posP, cfgP);
    assert.strictEqual(ctxPause.toggleSpikeGuardArmedForSymbol('NVDA'), false, 'First toggle pauses');
    ctxPause.evaluateSpikeGuardTick({ cfg: cfgP, pos: posP, state: stP, bars: [...history, { timeSec: 1700000840, open: 100, high: 100.2, low: 99.8, close: 100 }], livePrice: 100, nowMs: t0 });
    r = ctxPause.evaluateSpikeGuardTick({ cfg: cfgP, pos: posP, state: stP, bars: [...history, { timeSec: 1700000900, open: 100, high: 104, low: 100, close: 103.5 }], livePrice: 103.5, nowMs: t0 + 2000 });
    assert.strictEqual(r.spikeDetected, true);
    assert.strictEqual(r.shouldFlatten, false, 'Paused trade must NOT flatten');
    assert.strictEqual(ctxPause.toggleSpikeGuardArmedForSymbol('NVDA'), true, 'Second toggle re-arms');
    r = ctxPause.evaluateSpikeGuardTick({ cfg: cfgP, pos: posP, state: stP, bars: [...history, { timeSec: 1700000900, open: 100, high: 104, low: 100, close: 103.4 }], livePrice: 103.4, nowMs: t0 + 2500 });
    assert.strictEqual(r.shouldFlatten, true, 'Re-armed trade flattens immediately when pullback still >= 10%');
    console.log('  PASS 7: Direction gate, profit gate, candle rollover & per-trade pause/re-arm');
  }

  // 8. runSpikeGuardForActivePosition invokes nativeCloseFn + posts VEST_TV_SPIKE_GUARD_FLATTEN & VEST_TV_SPIKE_GUARD_STATUS
  {
    const { ctx, postedMessages } = createMainWorldEngineContext();
    const history = makeBaselineBars(14, 1.0, 100.0, 1700000000);
    const t0 = 1700007000000;
    let nativeCloseCalled = 0;
    const pos = { symbol: 'NVDA', side: 'long', entryPrice: 99.0, nativeCloseFn: () => { nativeCloseCalled++; return true; } };

    ctx.runSpikeGuardForActivePosition({ pos, symbolKey: 'NVDA', bars: [...history, { timeSec: 1700000840, open: 100, high: 100.2, low: 99.8, close: 100 }], livePrice: 100, nowMs: t0 });
    const evalRes = ctx.runSpikeGuardForActivePosition({ pos, symbolKey: 'NVDA', bars: [...history, { timeSec: 1700000900, open: 100, high: 104, low: 100, close: 103.5 }], livePrice: 103.5, nowMs: t0 + 1500 });

    assert.strictEqual(evalRes.shouldFlatten, true);
    assert.strictEqual(nativeCloseCalled, 1, 'Must call nativeCloseFn immediately when available');
    const flattenMsgs = postedMessages.filter(m => m && m.type === 'VEST_TV_SPIKE_GUARD_FLATTEN');
    const statusMsgs = postedMessages.filter(m => m && m.type === 'VEST_TV_SPIKE_GUARD_STATUS');
    assert.strictEqual(flattenMsgs.length, 1, 'Must post VEST_TV_SPIKE_GUARD_FLATTEN once');
    assert.strictEqual(flattenMsgs[0].payload.closedViaNative, true);
    assert.strictEqual(flattenMsgs[0].payload.symbol, 'NVDA');
    assert.ok(statusMsgs.length >= 1, 'Must sync VEST_TV_SPIKE_GUARD_STATUS to top window');
    console.log('  PASS 8: runSpikeGuardForActivePosition dispatches instant native + isolated flatten');
  }

  // 9. Isolated-world instant zero-prompt flatten: Hypernova Market Close + Exchange Confirm Modal + Companion Fallback + Mobile Dock Chip
  {
    const isolatedGuardBlock = extractBlock(
      isolatedSrc,
      'let latestSpikeGuardStatus = { active: false };',
      'async function executeHypernovaReversePositionAction'
    );
    const cfgBlock = extractBlock(
      isolatedSrc,
      'const DEFAULT_SPIKE_GUARD =',
      'const DEFAULT_ORDER_BLOCKS ='
    );

    const makeMockButton = (text, opts = {}) => {
      const listeners = {};
      const classSet = new Set(opts.classes || []);
      return {
        nodeType: 1,
        id: opts.id || '',
        tagName: opts.tagName || 'BUTTON',
        disabled: Boolean(opts.disabled),
        innerText: text,
        textContent: text,
        parentElement: opts.parentElement || null,
        isConnected: true,
        classList: {
          add: (c) => classSet.add(c),
          remove: (c) => classSet.delete(c),
          toggle: (c, f) => (f === undefined ? (classSet.has(c) ? classSet.delete(c) : classSet.add(c)) : (f ? classSet.add(c) : classSet.delete(c))),
          contains: (c) => classSet.has(c)
        },
        getAttribute: (a) => (opts.attrs && opts.attrs[a]) || null,
        getBoundingClientRect: () => opts.rect || { left: 10, top: 600, width: 220, height: 40 },
        querySelector: (sel) => (opts.querySelector ? opts.querySelector(sel) : null),
        querySelectorAll: (sel) => (opts.querySelectorAll ? opts.querySelectorAll(sel) : []),
        closest: () => opts.closestEl || null,
        addEventListener: (ev, fn) => { listeners[ev] = fn; },
        remove: () => { opts.removed = true; },
        triggerClick: () => { if (listeners.click) listeners.click({ stopPropagation: () => {} }); }
      };
    };

    const clickedEls = [];
    const toasts = [];
    const spoken = [];
    const mainWorldMsgs = [];
    const closeBtn = makeMockButton('Close');
    const marketMenuItem = makeMockButton('Market Close');
    const confirmModalBtn = makeMockButton('Confirm Close Position');
    const confirmDialog = makeMockButton('Close Position Confirm', {
      rect: { width: 320, height: 180 },
      querySelectorAll: () => [confirmModalBtn]
    });

    let dialogOpen = false;
    let menuOpen = false;
    let dockChip = null;
    const dockRight = {
      children: [],
      querySelector: (sel) => (sel === '#vest-mobile-dock-sg-btn' ? dockChip : null),
      appendChild: (el) => { dockChip = el; el.parentElement = dockRight; },
      insertBefore: (el) => { dockChip = el; el.parentElement = dockRight; }
    };
    const mockDock = {
      id: 'vest-cortex-mobile-dock',
      isConnected: true,
      querySelector: (sel) => {
        if (sel === '.vest-mobile-dock-right') return dockRight;
        if (sel === '#vest-mobile-dock-sg-btn') return dockChip;
        return null;
      }
    };

    const ctx = {
      Date, Math, Number, String, Boolean, Array, Object, Promise, setTimeout: () => 0, console,
      CORTEX_MOBILE_DOCK_ID: 'vest-cortex-mobile-dock',
      currentInstrument: 'NVDA',
      settings: {
        spikeGuard: { enabled: true, showChartPill: true, voiceAlert: true, sizeMultiplier: 2.0, pullbackPct: 10 }
      },
      window: { innerHeight: 900, scrollY: 0 },
      document: {
        getElementById: (id) => (id === 'vest-cortex-mobile-dock' ? mockDock : null),
        createElement: () => makeMockButton(''),
        querySelectorAll: (sel) => {
          if (sel.includes('menuitem')) return menuOpen ? [marketMenuItem] : [];
          if (sel.includes('dialog')) return dialogOpen ? [confirmDialog] : [];
          return [];
        }
      },
      normalizeHypernovaBaseSymbol: (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, ''),
      getChartVisualsHostDisplayName: () => 'Hypernova',
      formatHypernovaOrderPrice: (p) => Number(p).toFixed(2),
      isChartVisualsHost: () => true,
      markHypernovaManualCloseRequested: () => {},
      speakCortexVoicePhrase: (phrase) => spoken.push(phrase),
      ensureHypernovaPositionsTabActive: async () => {},
      findHypernovaPositionRowBySymbol: () => ({ closeTrigger: closeBtn, isMobileCard: false }),
      dispatchHypernovaClick: (el) => {
        clickedEls.push(el.innerText);
        if (el === closeBtn) menuOpen = true;
        if (el === marketMenuItem) dialogOpen = true;
      },
      waitForHypernovaCondition: async (fn) => fn(),
      showToast: (msg) => toasts.push(msg),
      syncHypernovaPositionsToMainWorld: () => {},
      postToMainWorlds: (msg) => mainWorldMsgs.push(msg),
      isCortexOwnedElement: () => false
    };

    vm.runInNewContext(
      `${cfgBlock}
       ${isolatedGuardBlock}
       this.executeInstantSpikeGuardFlatten = executeInstantSpikeGuardFlatten;
       this.handleSpikeGuardStatusUpdate = handleSpikeGuardStatusUpdate;
       this.syncMobileDockSpikeGuardChip = syncMobileDockSpikeGuardChip;`,
      ctx
    );

    // 9a: Execute instant flatten -> clicks Close -> clicks Market Close -> auto-clicks Confirm Close Position!
    const ok = await ctx.executeInstantSpikeGuardFlatten({
      symbol: 'NVDA',
      side: 'long',
      spikeRatio: 3.2,
      pullbackPctNow: 10.4,
      spikePeak: 104.0,
      livePrice: 103.58
    });
    assert.strictEqual(ok, true);
    assert.deepStrictEqual(clickedEls, ['Close', 'Market Close', 'Confirm Close Position'], 'Must auto-select Market Close and auto-confirm modal with zero prompt');
    assert.strictEqual(spoken.length, 1, 'Must speak voice alert when voiceAlert=true');
    assert.ok(toasts[0].includes('FLATTENED LONG NVDA'), 'Must notify user after instant flatten');

    // 9b: Mobile Top Dock chip mounts, reflects spike state, and toggles pause on tap
    ctx.handleSpikeGuardStatusUpdate({ active: true, symbol: 'NVDA', armed: true, spikeDetected: true, currentRatio: 2.8, pullbackPctNow: 4.5, targetPullbackPct: 10 });
    assert.ok(dockChip, 'Mobile dock Spike Guard chip must mount');
    assert.strictEqual(dockChip.textContent, '⚡2.8x');
    assert.strictEqual(dockChip.classList.contains('is-spike'), true);
    dockChip.triggerClick();
    assert.strictEqual(mainWorldMsgs.length, 1);
    assert.strictEqual(mainWorldMsgs[0].type, 'VEST_TV_SPIKE_GUARD_TOGGLE_PAUSE');
    assert.strictEqual(mainWorldMsgs[0].payload.symbol, 'NVDA');
    console.log('  PASS 9: Zero-prompt instant Market Close + auto-confirm dialog + Mobile Top Dock chip');
  }

  // 10. Structural checks across isolated, main & CSS
  {
    assert.ok(isolatedSrc.includes("id: 'spikeguard'"), 'Settings modal must include spikeguard tab');
    assert.ok(isolatedSrc.includes('id="vest-sdm-open-spikeguard-btn"'), 'Cortex dropdown must include Spike Flatten Guard item');
    assert.ok(isolatedSrc.includes('id="vest-sg-enabled"'), 'Settings UI must render master Spike Guard toggle');
    assert.ok(isolatedSrc.includes('id="vest-sg-pullback-pct"'), 'Settings UI must render pullback % input');
    assert.ok(isolatedSrc.includes('id="vest-sg-speed-sec"'), 'Settings UI must render speed window input');
    assert.ok(isolatedSrc.includes("if (typeof syncMobileDockSpikeGuardChip === 'function')"), 'ensureMobileTopDock must typeof-guard syncMobileDockSpikeGuardChip');
    assert.ok(mainSrc.includes('vest-cortex-spike-guard-pill'), 'Main world must include chart Spike Guard pill & styles');
    assert.strictEqual(mainSrc.includes('ensureHypernovaOverlayStyles'), false, 'content-main.js must NEVER call undefined ensureHypernovaOverlayStyles (must use ensureHypernovaVisualStyles)');
    assert.ok(mainSrc.includes('VEST_TV_SPIKE_GUARD_TOGGLE_PAUSE'), 'Main world must listen for pause toggle');
    assert.ok(cssSrc.includes('.vest-mobile-dock-sg-btn'), 'CSS must style Mobile Top Dock Spike Guard chip');
    console.log('  PASS 10: Structural Settings UI, dropdown, main-world & CSS checks');
  }

  console.log('All Cortex Spike Flatten Guard Tests PASSED!');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
