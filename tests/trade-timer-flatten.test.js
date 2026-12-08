const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const isoSrc = fs.readFileSync(path.join(ROOT, 'content', 'content-isolated.js'), 'utf8');
const mainSrc = fs.readFileSync(path.join(ROOT, 'content', 'content-main.js'), 'utf8');
const cssSrc = fs.readFileSync(path.join(ROOT, 'content', 'template-bar.css'), 'utf8');

function extractBetween(src, startMarker, endMarker) {
  const s = src.indexOf(startMarker);
  assert.ok(s !== -1, `Missing start marker: ${startMarker}`);
  const e = src.indexOf(endMarker, s);
  assert.ok(e !== -1, `Missing end marker: ${endMarker}`);
  return src.slice(s, e + endMarker.length);
}

const configBlock = extractBetween(
  isoSrc,
  'const DEFAULT_TRADE_TIMER = {',
  'const DEFAULT_ORDER_BLOCKS = {'
).replace('const DEFAULT_ORDER_BLOCKS = {', '');

const engineBlock = extractBetween(
  isoSrc,
  '// === CORTEX TRADE TIMER AUTO-FLATTEN ENGINE ===',
  '// === END CORTEX TRADE TIMER AUTO-FLATTEN ENGINE ==='
);

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); },
    _map: map
  };
}

function createSandbox(overrides = {}) {
  const localStorage = overrides.localStorage || makeMemoryStorage();
  const sessionStorage = overrides.sessionStorage || makeMemoryStorage();
  const toasts = [];
  const spoken = [];
  const postedMain = [];
  const manualCloseMarks = [];
  const domClicks = [];
  let confirmCalls = 0;
  let activeAccount = overrides.activeAccount || {
    firmId: 'hypernova',
    accountId: 'acct-1',
    accountLabel: 'Eval #1'
  };

  const sandbox = {
    console,
    Date,
    Math,
    Map,
    Set,
    Array,
    Object,
    Number,
    String,
    Boolean,
    JSON,
    Promise,
    setTimeout: (fn, ms) => {
      if (overrides.immediateTimeouts) { fn(); return 0; }
      const h = setTimeout(fn, ms);
      if (h && typeof h.unref === 'function') h.unref();
      return h;
    },
    clearTimeout,
    setInterval: () => 999,
    clearInterval: () => {},
    localStorage,
    sessionStorage,
    document: undefined, // pure logic tests unless overridden
    window: undefined,
    currentInstrument: overrides.currentInstrument || 'BTC-USD',
    setCurrentInstrument: (next) => { sandbox.currentInstrument = next; },
    settings: {
      tradeTimer: {
        enabled: true,
        defaultMinutes: 5,
        defaultSeconds: 0,
        armByDefault: true,
        warningSeconds: 30,
        soundAlert: true,
        voiceAlert: true,
        autoCloseModalOnTradeClose: true
      }
    },
    normalizeHypernovaBaseSymbol: (s) => String(s || '').trim().toUpperCase().replace(/-USD.*$/, ''),
    getChartVisualsHostFirmId: () => activeAccount.firmId,
    getChartVisualsHostDisplayName: () => 'Hypernova',
    getActiveTradingAccountIdentity: () => activeAccount,
    setActiveAccount: (next) => { activeAccount = next; },
    escapeHtml: (s) => String(s ?? ''),
    showToast: (msg, dur) => { toasts.push({ msg, dur }); },
    speakCortexVoicePhrase: (phrase) => { spoken.push(phrase); },
    playWithAudioContext: () => {},
    markHypernovaManualCloseRequested: (sym) => { manualCloseMarks.push(sym); },
    postToMainWorlds: (msg) => {
      postedMain.push(msg);
      if (overrides.onPostToMainWorlds) {
        overrides.onPostToMainWorlds(msg, sandbox);
      }
    },
    ensureHypernovaPositionsTabActive: overrides.ensureHypernovaPositionsTabActive || (async () => {}),
    getMergedVenueOpenPositions: overrides.getMergedVenueOpenPositions || (() => []),
    findHypernovaPositionRowBySymbol: overrides.findHypernovaPositionRowBySymbol || (() => null),
    dispatchHypernovaClick: (el) => { domClicks.push(el); },
    waitForHypernovaCondition: async (fn) => (overrides.waitConditionResult !== undefined ? overrides.waitConditionResult : null),
    autoConfirmAnyExchangeCloseDialog: async () => { confirmCalls++; return true; },
    findThirdPartyCompanionCloseButton: overrides.findThirdPartyCompanionCloseButton || (() => null),
    executeTopWindowFlatten: overrides.executeTopWindowFlatten || null,
    syncHypernovaPositionsToMainWorld: () => {},
    _toasts: toasts,
    _spoken: spoken,
    _postedMain: postedMain,
    _manualCloseMarks: manualCloseMarks,
    _domClicks: domClicks,
    _getConfirmCalls: () => confirmCalls
  };

  vm.createContext(sandbox);
  vm.runInContext(
    `${configBlock}\n${engineBlock}\n` +
    `this.__tt = {\n` +
    `  DEFAULT_TRADE_TIMER,\n` +
    `  DEFAULT_TRADE_TIMER_TALLY,\n` +
    `  normalizeTradeTimerConfig,\n` +
    `  normalizeTradeTimerTally,\n` +
    `  formatTradeTimerUsdSigned,\n` +
    `  formatTradeTimerDurationShort,\n` +
    `  formatTradeTimerCountdown,\n` +
    `  formatTradeTimerBadge,\n` +
    `  formatTradeTimerSummary,\n` +
    `  makeTradeTimerPosKey,\n` +
    `  evaluateTradeTimerPositionSync,\n` +
    `  syncTradeTimerPositions,\n` +
    `  startTradeTimerForPosition,\n` +
    `  toggleTradeTimerArmed,\n` +
    `  extendTradeTimer,\n` +
    `  cancelTradeTimer,\n` +
    `  evaluateTradeTimersTick,\n` +
    `  executeTradeTimerFlatten,\n` +
    `  handleTradeTimerNativeCloseResult,\n` +
    `  restorePersistedTradeTimersForKeys,\n` +
    `  restorePersistedTradeTimersForAccount,\n` +
    `  getTradeTimerTally,\n` +
    `  recordTradeTimerOutcome,\n` +
    `  updateTradeTimerHistoryEntryPnl,\n` +
    `  deleteTradeTimerHistoryEntry,\n` +
    `  resetTradeTimerTally,\n` +
    `  computeTradeTimerPnlFromSnapshot,\n` +
    `  classifyTradeTimerOutcome,\n` +
    `  resolveTradeTimerFlattenOutcome,\n` +
    `  activeTradeTimers,\n` +
    `  tradeTimerKnownOpenPositions,\n` +
    `  getBootAt: () => tradeTimerBootAt,\n` +
    `  setBootAt: (v) => { tradeTimerBootAt = v; },\n` +
    `  isBaselineSeeded: () => tradeTimerBaselineSeeded\n` +
    `};`,
    sandbox
  );
  return sandbox;
}

async function runTests() {
  let passed = 0;
  function test(name, fn) {
    return Promise.resolve().then(fn).then(() => {
      passed++;
      console.log(`  PASS: ${name}`);
    });
  }

  console.log('Running Trade Timer (Auto-Flatten Countdown) tests...');

  await test('1. Config normalization, clamping, duration & countdown formatters', () => {
    const sb = createSandbox();
    const tt = sb.__tt;

    const def = tt.normalizeTradeTimerConfig(null);
    assert.strictEqual(def.enabled, false);
    assert.strictEqual(def.defaultMinutes, 5);
    assert.strictEqual(def.defaultSeconds, 0);
    assert.strictEqual(def.armByDefault, true);
    assert.strictEqual(def.warningSeconds, 30);

    // Enforces minimum 5s total duration when 0m 0s passed
    const minClamped = tt.normalizeTradeTimerConfig({ enabled: true, defaultMinutes: 0, defaultSeconds: 0 });
    assert.strictEqual(minClamped.defaultMinutes, 0);
    assert.strictEqual(minClamped.defaultSeconds, 5);

    assert.strictEqual(tt.formatTradeTimerDurationShort(300), '5m');
    assert.strictEqual(tt.formatTradeTimerDurationShort(90), '1m 30s');
    assert.strictEqual(tt.formatTradeTimerDurationShort(3600), '1h');
    assert.strictEqual(tt.formatTradeTimerDurationShort(5400), '1h 30m');

    assert.strictEqual(tt.formatTradeTimerCountdown(300000), '05:00');
    assert.strictEqual(tt.formatTradeTimerCountdown(29100), '00:30');
    assert.strictEqual(tt.formatTradeTimerCountdown(0), '00:00');
    assert.strictEqual(tt.formatTradeTimerCountdown(3661000), '1:01:01');

    assert.strictEqual(tt.formatTradeTimerBadge({ enabled: false }), 'OFF');
    assert.strictEqual(tt.formatTradeTimerBadge({ enabled: true, defaultMinutes: 10, armByDefault: true }), '10m · ARM');
    assert.strictEqual(tt.formatTradeTimerBadge({ enabled: true, defaultMinutes: 10, armByDefault: false }), '10m');
    assert.ok(tt.formatTradeTimerSummary({ enabled: true }).includes('Auto-Flatten armed by default'));
  });

  await test('2. Baseline seeding prevents false popup on page load & refresh with existing open trade', () => {
    const sharedSession = makeMemoryStorage();
    const acct = { firmId: 'vestmarkets', accountId: 'main', accountLabel: 'Main' };

    // Initial session already holds LONG BTC
    const sb1 = createSandbox({ sessionStorage: sharedSession, activeAccount: acct });
    const t0 = sb1.__tt.getBootAt();
    const res1 = sb1.__tt.evaluateTradeTimerPositionSync(
      [{ symbol: 'BTC-PERP', side: 'long', entryPrice: 62000, size: 0.1 }],
      acct,
      true,
      false,
      t0 + 200
    );
    assert.strictEqual(res1.newlyOpened.length, 0, 'Pre-existing open trade on initial scan must NOT trigger popup');
    assert.strictEqual(res1.baselineJustSeeded, true);

    // Simulated page refresh where Positions API hydrates 2s later after an empty initial paint
    const sb2 = createSandbox({ sessionStorage: sharedSession, activeAccount: acct });
    const t1 = sb2.__tt.getBootAt();
    // Initial empty authoritative render after 1.5s seeds baseline as flat
    const rEmpty = sb2.__tt.evaluateTradeTimerPositionSync([], acct, true, false, t1 + 1500);
    assert.strictEqual(rEmpty.baselineJustSeeded, true);
    // 500ms later Positions API returns the pre-refresh BTC-PERP long
    const rHydrated = sb2.__tt.evaluateTradeTimerPositionSync(
      [{ symbol: 'BTC-PERP', side: 'long', entryPrice: 62000, size: 0.1 }],
      acct,
      true,
      false,
      t1 + 2000
    );
    assert.strictEqual(rHydrated.newlyOpened.length, 0, 'Slow-hydrating pre-refresh trade must NOT false-pop');
  });

  await test('3. Genuine new trade open after baseline triggers newlyOpened; side flip cancels old timer and triggers new', () => {
    const sb = createSandbox();
    const acct = { firmId: 'hypernova', accountId: 'acct-1', accountLabel: 'Eval #1' };
    const t0 = sb.__tt.getBootAt();

    // Seed flat baseline
    sb.__tt.evaluateTradeTimerPositionSync([], acct, true, false, t0 + 1400);
    assert.strictEqual(sb.__tt.isBaselineSeeded(), true);

    // User opens LONG BTC
    const openRes = sb.__tt.evaluateTradeTimerPositionSync(
      [{ symbol: 'BTC-USD', side: 'long', entryPrice: 63500, size: 0.05 }],
      acct,
      true,
      false,
      t0 + 2200
    );
    assert.strictEqual(openRes.newlyOpened.length, 1);
    assert.strictEqual(openRes.newlyOpened[0].symbol, 'BTC-USD');
    assert.strictEqual(openRes.newlyOpened[0].side, 'long');

    // Start armed timer for LONG BTC
    const started = sb.__tt.startTradeTimerForPosition(openRes.newlyOpened[0], 300, true, { nowMs: t0 + 2300 });
    assert.ok(started && sb.__tt.activeTradeTimers.has(started.key));

    // User reverses position from LONG BTC to SHORT BTC
    const flipRes = sb.__tt.evaluateTradeTimerPositionSync(
      [{ symbol: 'BTC-USD', side: 'short', entryPrice: 63600, size: 0.05 }],
      acct,
      true,
      false,
      t0 + 4000
    );
    assert.strictEqual(flipRes.reversedKeys.length, 1);
    assert.strictEqual(flipRes.newlyOpened.length, 1);
    assert.strictEqual(flipRes.newlyOpened[0].side, 'short');
  });

  await test('4. Account switch suppresses false popups for existing trades on target account', () => {
    const sb = createSandbox();
    const acct1 = { firmId: 'myfundedperpetuals', accountId: 'eval-1', accountLabel: 'Eval 1' };
    const acct2 = { firmId: 'myfundedperpetuals', accountId: 'funded-2', accountLabel: 'Funded 2' };
    const t0 = sb.__tt.getBootAt();

    // Seed flat on acct1
    sb.__tt.evaluateTradeTimerPositionSync([], acct1, true, false, t0 + 1500);
    assert.strictEqual(sb.__tt.isBaselineSeeded(), true);

    // Switch to acct2 which already holds ETH short
    const swRes = sb.__tt.evaluateTradeTimerPositionSync(
      [{ symbol: 'ETH-USD', side: 'short', entryPrice: 3200, size: 1 }],
      acct2,
      true,
      true,
      t0 + 2000
    );
    assert.strictEqual(swRes.newlyOpened.length, 0, 'Existing position on switched account must NOT pop');

    // After suppression window passes, baseline re-seeds with ETH still quiet
    const postSw = sb.__tt.evaluateTradeTimerPositionSync(
      [{ symbol: 'ETH-USD', side: 'short', entryPrice: 3200, size: 1 }],
      acct2,
      true,
      false,
      t0 + 6000
    );
    assert.strictEqual(postSw.newlyOpened.length, 0);
    assert.strictEqual(sb.__tt.isBaselineSeeded(), true);

    // Opening a brand-new SOL trade on acct2 DOES pop
    const newSol = sb.__tt.evaluateTradeTimerPositionSync(
      [
        { symbol: 'ETH-USD', side: 'short', entryPrice: 3200, size: 1 },
        { symbol: 'SOL-USD', side: 'long', entryPrice: 155, size: 10 }
      ],
      acct2,
      true,
      false,
      t0 + 7000
    );
    assert.strictEqual(newSol.newlyOpened.length, 1);
    assert.strictEqual(newSol.newlyOpened[0].symbol, 'SOL-USD');
  });

  await test('5. Timer persistence across refresh, warning alert, +1m extend, and arm/disarm toggle', () => {
    const sharedLocal = makeMemoryStorage();
    const acct = { firmId: 'hypernova', accountId: 'acct-1', accountLabel: 'Eval #1' };
    const sb1 = createSandbox({ localStorage: sharedLocal, activeAccount: acct });
    const now0 = 1700000000000;
    const key = sb1.__tt.makeTradeTimerPosKey('hypernova', 'acct-1', 'BTC-USD');

    const timer = sb1.__tt.startTradeTimerForPosition(
      { key, firmId: 'hypernova', accountId: 'acct-1', accountLabel: 'Eval #1', symbol: 'BTC-USD', side: 'long', entryPrice: 60000 },
      120,
      true,
      { nowMs: now0 }
    );
    assert.strictEqual(timer.armed, true);

    // Simulate page refresh -> restore persisted timer
    const sb2 = createSandbox({ localStorage: sharedLocal, activeAccount: acct });
    const restored = sb2.__tt.restorePersistedTradeTimersForKeys(new Set([key]), now0 + 5000);
    assert.strictEqual(restored, true);
    const rt = sb2.__tt.activeTradeTimers.get(key);
    assert.ok(rt);
    assert.strictEqual(rt.armed, true);
    assert.strictEqual(rt.endsAt, now0 + 120000);

    // At 25s left (inside 30s warning threshold) -> fires warning ONCE
    const w1 = sb2.__tt.evaluateTradeTimersTick(now0 + 95000);
    assert.strictEqual(w1.length, 1);
    assert.strictEqual(w1[0].type, 'warning');
    const w2 = sb2.__tt.evaluateTradeTimersTick(now0 + 96000);
    assert.strictEqual(w2.length, 0, 'Warning must not repeat every tick');

    // Extend +1m -> pushes remaining back to ~84s and resets warningFired
    sb2.__tt.extendTradeTimer(key, 60, now0 + 96000);
    assert.strictEqual(rt.warningFired, false);
    assert.strictEqual(rt.endsAt, now0 + 180000);

    // Disarm mid-trade
    const nextArmed = sb2.__tt.toggleTradeTimerArmed(key);
    assert.strictEqual(nextArmed, false);
    assert.strictEqual(rt.armed, false);
  });

  await test('6. Armed timer at 00:00 triggers flatten ONCE via native Main World close bridge + auto-confirm', async () => {
    const sb = createSandbox({
      onPostToMainWorlds: (msg, s) => {
        if (msg && msg.type === 'VEST_TV_TRADE_TIMER_NATIVE_CLOSE') {
          s.__tt.handleTradeTimerNativeCloseResult({
            reqId: msg.payload.reqId,
            closedViaNative: true
          });
        }
      }
    });
    const acct = { firmId: 'hypernova', accountId: 'acct-1', accountLabel: 'Eval #1' };
    const t0 = sb.__tt.getBootAt();
    // Seed position as open
    sb.__tt.evaluateTradeTimerPositionSync(
      [{ symbol: 'BTC-USD', side: 'long', entryPrice: 64000, size: 0.1 }],
      acct,
      true,
      false,
      t0 + 1500
    );
    const key = sb.__tt.makeTradeTimerPosKey('hypernova', 'acct-1', 'BTC-USD');
    const timer = sb.__tt.startTradeTimerForPosition(
      { key, firmId: 'hypernova', accountId: 'acct-1', accountLabel: 'Eval #1', symbol: 'BTC-USD', side: 'long', entryPrice: 64000 },
      60,
      true,
      { nowMs: t0 + 2000 }
    );

    // Tick at 00:00 -> emits flatten action ONCE
    const act1 = sb.__tt.evaluateTradeTimersTick(t0 + 62500);
    assert.strictEqual(act1.length, 1);
    assert.strictEqual(act1[0].type, 'flatten');
    const act2 = sb.__tt.evaluateTradeTimersTick(t0 + 63000);
    assert.strictEqual(act2.length, 0, 'Idempotent guard must prevent double flatten');

    const ok = await sb.__tt.executeTradeTimerFlatten(timer);
    assert.strictEqual(ok, true);
    assert.strictEqual(timer.status, 'flattened');
    assert.strictEqual(sb._manualCloseMarks.length, 1);
    assert.strictEqual(sb._getConfirmCalls(), 1);
    assert.ok(sb._postedMain.some(m => m.type === 'VEST_TV_TRADE_TIMER_NATIVE_CLOSE'));
    assert.ok(sb._toasts.some(t => /FLATTENED/i.test(t.msg)));
  });

  await test('7. Armed timer falls back cleanly to DOM Positions Market Close when native bridge returns false', async () => {
    const closeBtn = { id: 'dom-close-trigger' };
    const marketBtn = { id: 'dom-market-item' };
    const sb = createSandbox({
      onPostToMainWorlds: (msg, s) => {
        if (msg && msg.type === 'VEST_TV_TRADE_TIMER_NATIVE_CLOSE') {
          s.__tt.handleTradeTimerNativeCloseResult({ reqId: msg.payload.reqId, closedViaNative: false });
        }
      },
      findHypernovaPositionRowBySymbol: () => ({ closeTrigger: closeBtn }),
      waitConditionResult: marketBtn
    });
    const acct = { firmId: 'myfundedperpetuals', accountId: 'acct-1', accountLabel: 'Funded' };
    const t0 = sb.__tt.getBootAt();
    sb.__tt.evaluateTradeTimerPositionSync(
      [{ symbol: 'ETH-USD', side: 'short', entryPrice: 3100, size: 1 }],
      acct,
      true,
      false,
      t0 + 1500
    );
    const key = sb.__tt.makeTradeTimerPosKey('myfundedperpetuals', 'acct-1', 'ETH-USD');
    const timer = sb.__tt.startTradeTimerForPosition(
      { key, firmId: 'myfundedperpetuals', accountId: 'acct-1', accountLabel: 'Funded', symbol: 'ETH-USD', side: 'short', entryPrice: 3100 },
      30,
      true,
      { nowMs: t0 + 2000 }
    );

    const ok = await sb.__tt.executeTradeTimerFlatten(timer);
    assert.strictEqual(ok, true);
    assert.deepStrictEqual(sb._domClicks, [closeBtn, marketBtn]);
    assert.strictEqual(sb._getConfirmCalls(), 1);
  });

  await test('8. Unarmed timer at 00:00 alerts ONLY and does NOT flatten; account-mismatch safety blocks cross-account flatten', async () => {
    const sb = createSandbox();
    const acct1 = { firmId: 'hypernova', accountId: 'acct-1', accountLabel: 'Eval #1' };
    const acct2 = { firmId: 'hypernova', accountId: 'acct-2', accountLabel: 'Funded #2' };
    const t0 = sb.__tt.getBootAt();
    sb.__tt.evaluateTradeTimerPositionSync(
      [{ symbol: 'SOL-USD', side: 'long', entryPrice: 150, size: 5 }],
      acct1,
      true,
      false,
      t0 + 1500
    );
    const key = sb.__tt.makeTradeTimerPosKey('hypernova', 'acct-1', 'SOL-USD');

    // Unarmed timer hits 00:00 -> returns 'expired', NOT 'flatten'
    const unarmedTimer = sb.__tt.startTradeTimerForPosition(
      { key, firmId: 'hypernova', accountId: 'acct-1', accountLabel: 'Eval #1', symbol: 'SOL-USD', side: 'long', entryPrice: 150 },
      60,
      false,
      { nowMs: t0 + 2000 }
    );
    const expActs = sb.__tt.evaluateTradeTimersTick(t0 + 63000);
    assert.strictEqual(expActs.length, 1);
    assert.strictEqual(expActs[0].type, 'expired');
    assert.strictEqual(unarmedTimer.status, 'expired');
    assert.strictEqual(sb._postedMain.length, 0, 'Unarmed expiry must never send flatten command');

    // Now test account-mismatch safety: user armed timer on acct-1, then switched to acct-2
    const armedTimer = sb.__tt.startTradeTimerForPosition(
      { key, firmId: 'hypernova', accountId: 'acct-1', accountLabel: 'Eval #1', symbol: 'SOL-USD', side: 'long', entryPrice: 150 },
      60,
      true,
      { nowMs: t0 + 70000 }
    );
    sb.setActiveAccount(acct2);
    const blocked = await sb.__tt.executeTradeTimerFlatten(armedTimer);
    assert.strictEqual(blocked, false, 'Must refuse to auto-flatten when active account changed');
    assert.strictEqual(sb._postedMain.length, 0);
    assert.strictEqual(sb._domClicks.length, 0);
    assert.strictEqual(armedTimer.status, 'expired');
  });

  await test('9. Manual trade close (2 consecutive empty authoritative ticks) cancels active timer & cleans storage', () => {
    const sharedLocal = makeMemoryStorage();
    const acct = { firmId: 'hypernova', accountId: 'acct-1', accountLabel: 'Eval #1' };
    const sb = createSandbox({ localStorage: sharedLocal, activeAccount: acct });
    const t0 = sb.__tt.getBootAt();

    sb.__tt.evaluateTradeTimerPositionSync(
      [{ symbol: 'BTC-USD', side: 'long', entryPrice: 65000, size: 0.1 }],
      acct,
      true,
      false,
      t0 + 1500
    );
    const key = sb.__tt.makeTradeTimerPosKey('hypernova', 'acct-1', 'BTC-USD');
    sb.__tt.startTradeTimerForPosition(
      { key, firmId: 'hypernova', accountId: 'acct-1', accountLabel: 'Eval #1', symbol: 'BTC-USD', side: 'long', entryPrice: 65000 },
      180,
      true,
      { nowMs: t0 + 2000 }
    );
    assert.strictEqual(sb.__tt.activeTradeTimers.size, 1);

    // 1st empty tick: anti-flicker keeps timer alive
    sb.__tt.syncTradeTimerPositions([], acct, true, false);
    assert.strictEqual(sb.__tt.activeTradeTimers.size, 1);

    // 2nd consecutive empty authoritative tick: position confirmed closed -> timer auto-cancelled!
    sb.__tt.syncTradeTimerPositions([], acct, true, false);
    assert.strictEqual(sb.__tt.activeTradeTimers.size, 0);
    assert.strictEqual(sharedLocal.getItem('__trading_cortex_trade_timers_v1__'), null);
  });

  await test('10. Structural integration checks (Cortex Menu, Settings Tab, Main World native close, Result Modal, Tally Pill, CSS)', () => {
    assert.ok(isoSrc.includes('id="vest-sdm-open-tradetimer-btn"'), 'Cortex Menu Trade Timer button missing');
    assert.ok(isoSrc.includes("openStudioSettingsModal('tradetimer')"), 'Menu click handler missing');
    assert.ok(isoSrc.includes("id: 'tradetimer'"), 'Settings modal NAV_ITEMS entry missing');
    assert.ok(isoSrc.includes("if (activeTab === 'tradetimer')"), 'Settings modal Trade Timer pane missing');
    assert.ok(isoSrc.includes('id="vest-tt-preview-btn"'), 'Preview Popup button missing in Settings tab');
    assert.ok(isoSrc.includes('id="vest-tt-preview-result-btn"'), 'Preview P/L Modal button missing in Settings tab');
    assert.ok(isoSrc.includes('id="vest-tt-open-now-btn"'), 'Set Timer for Open Trade button missing');
    assert.ok(isoSrc.includes('id="vest-tt-tally-dashboard"'), 'Running Tally dashboard missing in Settings tab');
    assert.ok(isoSrc.includes('id="vest-tt-show-outcome-modal"'), 'Show Outcome Modal toggle missing');
    assert.ok(isoSrc.includes('id="vest-tt-show-tally-pill"'), 'Show Tally Pill toggle missing');
    assert.ok(mainSrc.includes("case 'VEST_TV_TRADE_TIMER_NATIVE_CLOSE':"), 'Main World native close handler missing');
    assert.ok(mainSrc.includes('function recordNativePositionForTradeTimer'), 'Main World native position tracker missing');
    assert.ok(cssSrc.includes('#vest-trade-timer-modal.vest-tt-modal'), 'Modal CSS missing');
    assert.ok(cssSrc.includes('#vest-trade-timer-hud.vest-tt-hud'), 'Floating countdown HUD CSS missing');
    assert.ok(cssSrc.includes('#vest-trade-timer-result-modal.vest-tt-result-modal'), 'Result Modal CSS missing');
    assert.ok(cssSrc.includes('#vest-trade-timer-tally-pill.vest-tt-tally-pill'), 'Tally Pill CSS missing');
  });

  await test('11. Post-flatten PnL capture (live DOM + Vest native snapshot + price math) & Running Tally accumulation', async () => {
    const sharedLocal = makeMemoryStorage();
    const acct = { firmId: 'vestmarkets', accountId: 'main', accountLabel: 'Main' };

    // Trade 1: LONG NVDA-PERP flattened via Main World native snapshot (+$42.80 WIN)
    const sb = createSandbox({
      localStorage: sharedLocal,
      activeAccount: acct,
      currentInstrument: 'NVDA-PERP',
      onPostToMainWorlds: (msg, s) => {
        if (msg && msg.type === 'VEST_TV_TRADE_TIMER_NATIVE_CLOSE') {
          s.__tt.handleTradeTimerNativeCloseResult({
            reqId: msg.payload.reqId,
            closedViaNative: true,
            snapshot: {
              symbol: 'NVDA-PERP',
              side: 'long',
              entryPrice: 130.94,
              exitPrice: 132.65,
              sizeQty: 25,
              unrealizedPnl: 42.80
            }
          });
        }
      }
    });

    const t0 = sb.__tt.getBootAt();
    sb.__tt.evaluateTradeTimerPositionSync(
      [{ symbol: 'NVDA-PERP', side: 'long', entryPrice: 130.94, sizeQty: 25 }],
      acct,
      true,
      false,
      t0 + 1500
    );
    const key1 = sb.__tt.makeTradeTimerPosKey('vestmarkets', 'main', 'NVDA-PERP');
    const timer1 = sb.__tt.startTradeTimerForPosition(
      { key: key1, firmId: 'vestmarkets', accountId: 'main', accountLabel: 'Main', symbol: 'NVDA-PERP', side: 'long', entryPrice: 130.94, sizeQty: 25 },
      120,
      true,
      { nowMs: t0 + 2000 }
    );
    const ok1 = await sb.__tt.executeTradeTimerFlatten(timer1);
    assert.strictEqual(ok1, true);

    let tally = sb.__tt.getTradeTimerTally();
    assert.strictEqual(tally.wins, 1);
    assert.strictEqual(tally.losses, 0);
    assert.strictEqual(tally.totalPnlUsd, 42.80);
    assert.strictEqual(tally.streak, 1);
    assert.strictEqual(tally.history.length, 1);
    assert.strictEqual(tally.history[0].outcome, 'win');

    // Trade 2: SHORT BTC-USD flattened via DOM fallback with computed PnL (-$18.50 LOSS)
    const closeBtn = { id: 'close-btc' };
    const sb2 = createSandbox({
      localStorage: sharedLocal,
      activeAccount: acct,
      onPostToMainWorlds: (msg, s) => {
        if (msg && msg.type === 'VEST_TV_TRADE_TIMER_NATIVE_CLOSE') {
          s.__tt.handleTradeTimerNativeCloseResult({ reqId: msg.payload.reqId, closedViaNative: false });
        }
      },
      findHypernovaPositionRowBySymbol: () => ({ closeTrigger: closeBtn }),
      waitConditionResult: null
    });
    const t2 = sb2.__tt.getBootAt();
    sb2.__tt.evaluateTradeTimerPositionSync(
      [{ symbol: 'BTC-USD', side: 'short', entryPrice: 64000, markPrice: 64370, sizeQty: 0.05 }],
      acct,
      true,
      false,
      t2 + 1500
    );
    const key2 = sb2.__tt.makeTradeTimerPosKey('vestmarkets', 'main', 'BTC-USD');
    const timer2 = sb2.__tt.startTradeTimerForPosition(
      { key: key2, firmId: 'vestmarkets', accountId: 'main', accountLabel: 'Main', symbol: 'BTC-USD', side: 'short', entryPrice: 64000, markPrice: 64370, sizeQty: 0.05 },
      60,
      true,
      { nowMs: t2 + 2000 }
    );
    const ok2 = await sb2.__tt.executeTradeTimerFlatten(timer2);
    assert.strictEqual(ok2, true);

    // Persisted across sessions: 1W, 1L, Overall PnL = 42.80 - 18.50 = +24.30
    tally = sb2.__tt.getTradeTimerTally();
    assert.strictEqual(tally.wins, 1);
    assert.strictEqual(tally.losses, 1);
    assert.strictEqual(tally.totalPnlUsd, 24.30);
    assert.strictEqual(tally.streak, -1);
    assert.strictEqual(tally.bestWinUsd, 42.80);
    assert.strictEqual(tally.worstLossUsd, -18.50);
    assert.strictEqual(tally.history.length, 2);

    // Preview flatten MUST NOT pollute real tally!
    const prevTimer = sb2.__tt.startTradeTimerForPosition(
      { symbol: 'NVDA-PERP', side: 'long', entryPrice: 130.94 },
      10,
      true,
      { isPreview: true }
    );
    await sb2.__tt.executeTradeTimerFlatten(prevTimer);
    tally = sb2.__tt.getTradeTimerTally();
    assert.strictEqual(tally.wins, 1);
    assert.strictEqual(tally.losses, 1);
    assert.strictEqual(tally.totalPnlUsd, 24.30);
  });

  await test('12. Inline Edit PnL, Delete Entry, and Reset Tally recompute stats accurately', () => {
    const sb = createSandbox();
    const tt = sb.__tt;

    tt.recordTradeTimerOutcome({ id: 't1', ts: 1000, symbol: 'NVDA', side: 'long', durationSec: 60, pnlUsd: 50.00, outcome: 'win' });
    tt.recordTradeTimerOutcome({ id: 't2', ts: 2000, symbol: 'BTC', side: 'short', durationSec: 120, pnlUsd: -20.00, outcome: 'loss' });
    let tally = tt.getTradeTimerTally();
    assert.strictEqual(tally.wins, 1);
    assert.strictEqual(tally.losses, 1);
    assert.strictEqual(tally.totalPnlUsd, 30.00);

    // Edit t2 from -$20.00 loss to +$15.50 win -> 2W, 0L, +$65.50, streak +2
    tally = tt.updateTradeTimerHistoryEntryPnl('t2', 15.50);
    assert.strictEqual(tally.wins, 2);
    assert.strictEqual(tally.losses, 0);
    assert.strictEqual(tally.totalPnlUsd, 65.50);
    assert.strictEqual(tally.streak, 2);

    // Delete t1 -> 1W, 0L, +$15.50
    tally = tt.deleteTradeTimerHistoryEntry('t1');
    assert.strictEqual(tally.wins, 1);
    assert.strictEqual(tally.totalPnlUsd, 15.50);
    assert.strictEqual(tally.history.length, 1);

    // Reset tally -> all zeroes
    tally = tt.resetTradeTimerTally();
    assert.strictEqual(tally.wins, 0);
    assert.strictEqual(tally.losses, 0);
    assert.strictEqual(tally.totalPnlUsd, 0);
    assert.strictEqual(tally.history.length, 0);

    // Signed USD formatter check
    assert.strictEqual(tt.formatTradeTimerUsdSigned(42.8), '+$42.80');
    assert.strictEqual(tt.formatTradeTimerUsdSigned(-18.5), '-$18.50');
    assert.strictEqual(tt.formatTradeTimerUsdSigned(0), '$0.00');
  });

  await test('13. Switching instruments preserves & tracks off-chart open trades and live PnL across SPA or full reload', () => {
    const sharedLocal = makeMemoryStorage();
    const sharedSession = makeMemoryStorage();
    const acct = { firmId: 'vestmarkets', accountId: 'main', accountLabel: 'Main' };

    // Step 1: On NVDA-PERP, user opens LONG NVDA-PERP and starts a 5m armed timer
    const sbNvda = createSandbox({
      localStorage: sharedLocal,
      sessionStorage: sharedSession,
      activeAccount: acct,
      currentInstrument: 'NVDA-PERP'
    });
    const t0 = sbNvda.__tt.getBootAt();
    sbNvda.__tt.evaluateTradeTimerPositionSync([], acct, true, false, t0 + 1500, { currentChartSymbol: 'NVDA-PERP' });
    const nvdaOpen = sbNvda.__tt.evaluateTradeTimerPositionSync(
      [{ symbol: 'NVDA-PERP', side: 'long', entryPrice: 130.87, markPrice: 131.10, sizeQty: 20, unrealizedPnl: 4.60 }],
      acct,
      true,
      false,
      t0 + 2200,
      { currentChartSymbol: 'NVDA-PERP' }
    );
    assert.strictEqual(nvdaOpen.newlyOpened.length, 1);
    const nvdaTimer = sbNvda.__tt.startTradeTimerForPosition(nvdaOpen.newlyOpened[0], 300, true, { nowMs: t0 + 2300 });
    assert.strictEqual(nvdaTimer.lastUnrealizedPnl, 4.60);

    // Step 2: User switches chart to BTC-PERP (full page navigation) before Positions table is even mounted!
    const sbBtc = createSandbox({
      localStorage: sharedLocal,
      sessionStorage: sharedSession,
      activeAccount: acct,
      currentInstrument: 'BTC-PERP'
    });
    const t1 = sbBtc.__tt.getBootAt();
    // Immediate restore on boot/first sync brings NVDA-PERP timer back even with empty non-authoritative table
    sbBtc.__tt.evaluateTradeTimerPositionSync([], acct, false, false, t1 + 100, { currentChartSymbol: 'BTC-PERP' });
    const restoredNvda = sbBtc.__tt.activeTradeTimers.get(nvdaTimer.key);
    assert.ok(restoredNvda, 'NVDA-PERP timer MUST restore immediately after switching to BTC-PERP');
    assert.strictEqual(restoredNvda.armed, true);
    assert.strictEqual(restoredNvda.lastUnrealizedPnl, 4.60);

    // Step 3: Positions table loads showing NVDA-PERP live PnL updated to +$18.40 -> updates NVDA timer in background
    sbBtc.__tt.evaluateTradeTimerPositionSync(
      [{ symbol: 'NVDA-PERP', side: 'long', entryPrice: 130.87, markPrice: 131.79, sizeQty: 20, unrealizedPnl: 18.40 }],
      acct,
      true,
      false,
      t1 + 800,
      { currentChartSymbol: 'BTC-PERP' }
    );
    assert.strictEqual(restoredNvda.lastUnrealizedPnl, 18.40);
    assert.strictEqual(restoredNvda.lastMarkPrice, 131.79);

    // Step 4: User opens a second trade (SHORT BTC-PERP) while NVDA-PERP is still open -> triggers popup for BTC-PERP only!
    const btcOpen = sbBtc.__tt.evaluateTradeTimerPositionSync(
      [
        { symbol: 'NVDA-PERP', side: 'long', entryPrice: 130.87, markPrice: 131.90, sizeQty: 20, unrealizedPnl: 20.60 },
        { symbol: 'BTC-PERP', side: 'short', entryPrice: 64500, markPrice: 64480, sizeQty: 0.05, unrealizedPnl: 1.00 }
      ],
      acct,
      true,
      false,
      t1 + 4000,
      { currentChartSymbol: 'BTC-PERP' }
    );
    assert.strictEqual(btcOpen.newlyOpened.length, 1);
    assert.strictEqual(btcOpen.newlyOpened[0].symbol, 'BTC-PERP');
    assert.strictEqual(restoredNvda.lastUnrealizedPnl, 20.60);
  });

  await test('14. Filtered ("Current Market Only") or virtualized Positions table NEVER cancels timers on other instruments', () => {
    const acct = { firmId: 'vestmarkets', accountId: 'main', accountLabel: 'Main' };
    const sb = createSandbox({ activeAccount: acct, currentInstrument: 'BTC-PERP' });
    const t0 = sb.__tt.getBootAt();

    // Seed both NVDA-PERP and BTC-PERP open
    sb.__tt.evaluateTradeTimerPositionSync(
      [
        { symbol: 'NVDA-PERP', side: 'long', entryPrice: 130.87, sizeQty: 20, unrealizedPnl: 5.00 },
        { symbol: 'BTC-PERP', side: 'short', entryPrice: 64500, sizeQty: 0.05, unrealizedPnl: 2.00 }
      ],
      acct,
      true,
      false,
      t0 + 1500,
      { currentChartSymbol: 'BTC-PERP' }
    );
    const nvdaKey = sb.__tt.makeTradeTimerPosKey('vestmarkets', 'main', 'NVDA-PERP');
    const btcKey = sb.__tt.makeTradeTimerPosKey('vestmarkets', 'main', 'BTC-PERP');
    sb.__tt.startTradeTimerForPosition({ key: nvdaKey, firmId: 'vestmarkets', accountId: 'main', symbol: 'NVDA-PERP', side: 'long', entryPrice: 130.87 }, 300, true, { nowMs: t0 + 2000 });
    sb.__tt.startTradeTimerForPosition({ key: btcKey, firmId: 'vestmarkets', accountId: 'main', symbol: 'BTC-PERP', side: 'short', entryPrice: 64500 }, 300, true, { nowMs: t0 + 2000 });

    // Case A: Table is filtered to "Current Market Only" (only shows BTC-PERP) for 3 ticks -> NVDA-PERP MUST NOT close!
    for (let i = 0; i < 3; i++) {
      const r = sb.__tt.evaluateTradeTimerPositionSync(
        [{ symbol: 'BTC-PERP', side: 'short', entryPrice: 64500, sizeQty: 0.05, unrealizedPnl: 2.00 }],
        acct,
        true,
        false,
        t0 + 6000 + i * 1000,
        { currentChartSymbol: 'BTC-PERP', positionsFilteredToCurrentChart: true }
      );
      assert.strictEqual(r.closedKeys.length, 0, 'Filtered table must never mark off-chart NVDA-PERP closed');
    }

    // Case B: Positions (2) tab badge reports 2 open positions while virtualizer only renders BTC-PERP -> MUST NOT close!
    for (let i = 0; i < 3; i++) {
      const r = sb.__tt.evaluateTradeTimerPositionSync(
        [{ symbol: 'BTC-PERP', side: 'short', entryPrice: 64500, sizeQty: 0.05, unrealizedPnl: 2.00 }],
        acct,
        true,
        false,
        t0 + 10000 + i * 1000,
        { currentChartSymbol: 'BTC-PERP', positionsFilteredToCurrentChart: false, reportedOpenCount: 2 }
      );
      assert.strictEqual(r.closedKeys.length, 0, 'Partial virtualized table must never mark off-screen NVDA-PERP closed');
    }

    // Case C: Unfiltered authoritative table with reportedOpenCount=1 (NVDA genuinely closed) -> 2 ticks closes NVDA only!
    const r1 = sb.__tt.evaluateTradeTimerPositionSync(
      [{ symbol: 'BTC-PERP', side: 'short', entryPrice: 64500, sizeQty: 0.05, unrealizedPnl: 2.00 }],
      acct,
      true,
      false,
      t0 + 15000,
      { currentChartSymbol: 'BTC-PERP', positionsFilteredToCurrentChart: false, reportedOpenCount: 1 }
    );
    assert.strictEqual(r1.closedKeys.length, 0);
    const r2 = sb.__tt.evaluateTradeTimerPositionSync(
      [{ symbol: 'BTC-PERP', side: 'short', entryPrice: 64500, sizeQty: 0.05, unrealizedPnl: 2.00 }],
      acct,
      true,
      false,
      t0 + 16000,
      { currentChartSymbol: 'BTC-PERP', positionsFilteredToCurrentChart: false, reportedOpenCount: 1 }
    );
    assert.deepStrictEqual(Array.from(r2.closedKeys), [nvdaKey]);
  });

  await test('15. Off-chart timer at 00:00 flattens ONLY target instrument via Positions table (never wrong chart!) & logs exact PnL', async () => {
    const nvdaCloseBtn = { id: 'nvda-row-close' };
    const btcCloseBtn = { id: 'btc-row-close' };
    const marketItemBtn = { id: 'market-close-item' };
    let topFlattenCalled = false;
    let tabActivated = false;

    const acct = { firmId: 'vestmarkets', accountId: 'main', accountLabel: 'Main' };
    const sb = createSandbox({
      activeAccount: acct,
      currentInstrument: 'BTC-PERP', // User is currently viewing BTC-PERP chart!
      ensureHypernovaPositionsTabActive: async () => { tabActivated = true; },
      getMergedVenueOpenPositions: () => [
        { symbol: 'NVDA-PERP', side: 'long', entryPrice: 130.87, markPrice: 132.12, sizeQty: 20, unrealizedPnl: 25.00 },
        { symbol: 'BTC-PERP', side: 'short', entryPrice: 64500, markPrice: 64550, sizeQty: 0.05, unrealizedPnl: -2.50 }
      ],
      findHypernovaPositionRowBySymbol: (sym) => {
        const up = String(sym || '').toUpperCase();
        if (up.includes('NVDA')) return { closeTrigger: nvdaCloseBtn };
        if (up.includes('BTC')) return { closeTrigger: btcCloseBtn };
        return null;
      },
      waitConditionResult: marketItemBtn,
      executeTopWindowFlatten: () => { topFlattenCalled = true; }
    });

    const t0 = sb.__tt.getBootAt();
    sb.__tt.evaluateTradeTimerPositionSync(
      [
        { symbol: 'NVDA-PERP', side: 'long', entryPrice: 130.87, markPrice: 131.00, sizeQty: 20, unrealizedPnl: 2.60 },
        { symbol: 'BTC-PERP', side: 'short', entryPrice: 64500, markPrice: 64550, sizeQty: 0.05, unrealizedPnl: -2.50 }
      ],
      acct,
      true,
      false,
      t0 + 1500,
      { currentChartSymbol: 'BTC-PERP' }
    );
    const nvdaKey = sb.__tt.makeTradeTimerPosKey('vestmarkets', 'main', 'NVDA-PERP');
    const btcKey = sb.__tt.makeTradeTimerPosKey('vestmarkets', 'main', 'BTC-PERP');
    const nvdaTimer = sb.__tt.startTradeTimerForPosition(
      { key: nvdaKey, firmId: 'vestmarkets', accountId: 'main', symbol: 'NVDA-PERP', side: 'long', entryPrice: 130.87, sizeQty: 20, unrealizedPnl: 2.60 },
      60,
      true,
      { nowMs: t0 + 2000 }
    );
    const btcTimer = sb.__tt.startTradeTimerForPosition(
      { key: btcKey, firmId: 'vestmarkets', accountId: 'main', symbol: 'BTC-PERP', side: 'short', entryPrice: 64500, sizeQty: 0.05, unrealizedPnl: -2.50 },
      300,
      true,
      { nowMs: t0 + 2000 }
    );

    const ok = await sb.__tt.executeTradeTimerFlatten(nvdaTimer);
    assert.strictEqual(ok, true);
    assert.strictEqual(tabActivated, true, 'Must activate Positions tab to locate off-chart NVDA-PERP row');
    assert.strictEqual(sb._postedMain.length, 0, 'Must NOT fire native chart close when viewing a different instrument (BTC-PERP)');
    assert.strictEqual(topFlattenCalled, false, 'Must NEVER invoke generic top-window flatten for an off-chart symbol');
    assert.deepStrictEqual(sb._domClicks, [nvdaCloseBtn, marketItemBtn], 'Must click ONLY NVDA-PERP Close -> Market');
    assert.strictEqual(btcTimer.status, 'running', 'BTC-PERP timer must remain untouched and running');

    // Fresh refreshed PnL (+$25.00, NOT stale +$2.60!) must be logged in Running Tally
    const tally = sb.__tt.getTradeTimerTally();
    assert.strictEqual(tally.wins, 1);
    assert.strictEqual(tally.losses, 0);
    assert.strictEqual(tally.totalPnlUsd, 25.00);
    assert.strictEqual(tally.history[0].symbol, 'NVDA-PERP');
  });

  console.log(`\nAll ${passed} Trade Timer tests passed!`);
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
