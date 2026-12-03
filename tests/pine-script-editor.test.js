const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const rootDir = path.join(__dirname, '..');
const pineSrc = fs.readFileSync(path.join(rootDir, 'content', 'pine-runtime.js'), 'utf8');
const mainSrc = fs.readFileSync(path.join(rootDir, 'content', 'content-main.js'), 'utf8');
const isoSrc = fs.readFileSync(path.join(rootDir, 'content', 'content-isolated.js'), 'utf8');
const cssSrc = fs.readFileSync(path.join(rootDir, 'content', 'template-bar.css'), 'utf8');
const swSrc = fs.readFileSync(path.join(rootDir, 'background', 'service-worker.js'), 'utf8');
const manifestObj = JSON.parse(fs.readFileSync(path.join(rootDir, 'manifest.json'), 'utf8'));
const userscriptBuildSrc = fs.readFileSync(path.join(rootDir, 'scripts', 'build-userscript.ps1'), 'utf8');

const Pine = require(path.join(rootDir, 'content', 'pine-runtime.js'));

function extractBlock(src, startMarker, endMarker) {
  const start = src.indexOf(startMarker);
  assert.notStrictEqual(start, -1, `Could not find start marker: ${startMarker}`);
  const end = src.indexOf(endMarker, start + startMarker.length);
  assert.notStrictEqual(end, -1, `Could not find end marker: ${endMarker}`);
  return src.slice(start, end);
}

function makeSyntheticBars(count = 140, intervalSec = 300) {
  const bars = [];
  let prevClose = 100;
  for (let i = 0; i < count; i++) {
    const wave = Math.sin(i * 0.24) * 6 + Math.cos(i * 0.09) * 3 + i * 0.05;
    const close = 100 + wave;
    const open = prevClose;
    const high = Math.max(open, close) + 0.9 + (i % 6 === 0 ? 0.8 : 0);
    const low = Math.min(open, close) - 0.9 - (i % 8 === 0 ? 0.7 : 0);
    bars.push({
      barIndex: i,
      timeSec: 1700000000 + i * intervalSec,
      open,
      high,
      low,
      close,
      volume: 500 + (i % 12) * 150
    });
    prevClose = close;
  }
  return bars;
}

console.log('Running Pine Script Editor & Runtime Tests...');

// 1. Strict MV3 CSP safety check (zero eval / zero new Function in executable code)
{
  const codeOnly = pineSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, '');
  assert.strictEqual(/\beval\s*\(/.test(codeOnly), false, 'pine-runtime.js must NEVER call eval()');
  assert.strictEqual(/\bnew\s+Function\s*\(/.test(codeOnly), false, 'pine-runtime.js must NEVER call new Function()');
  console.log('  PASS 1: Zero eval / new Function (100% MV3 & iframe CSP safe)');
}

// 2. Core Pine language: var persistence, series history [n], user functions with independent TA state, if/switch, loops, arrays
{
  const bars = makeSyntheticBars(40, 60);
  const code = `//@version=5
indicator("Core Language Test", overlay=true)

myAvg(src, len = 3) =>
    ta.sma(src, len)

var int upBars = 0
if close > open
    upBars += 1

prevDiff = close - close[1]
fastAvg = myAvg(close, 3)
slowAvg = myAvg(close, 10)

regime = switch
    fastAvg > slowAvg => 1
    fastAvg < slowAvg => -1
    => 0

var array<float> recent = array.new_float()
array.push(recent, close)
if array.size(recent) > 5
    array.shift(recent)

float loopSum = 0.0
for i = 0 to array.size(recent) - 1
    loopSum += array.get(recent, i)
loopMean = loopSum / math.max(1, array.size(recent))

plot(fastAvg, title="Fast", color=#22c55e)
plot(slowAvg, title="Slow", color=#ef4444)
plot(upBars, title="UpBars", color=#38bdf8)
plot(loopMean, title="LoopMean", color=#f59e0b)
plot(regime, title="Regime", color=#a855f7)
plot(prevDiff, title="PrevDiff", color=#ffffff)
`;
  const res = Pine.runPineScript(code, bars, {}, { symbol: 'NVDA', barIntervalSec: 60 });
  assert.strictEqual(res.ok, true, `Core script failed: ${res.error && res.error.message}`);
  const [pFast, pSlow, pUp, pLoopMean, pRegime, pDiff] = res.outputs.plots;

  // Verify independent call-site state for myAvg(close, 3) vs myAvg(close, 10)
  const expectedSma3 = (bars[39].close + bars[38].close + bars[37].close) / 3;
  const expectedSma10 = bars.slice(30, 40).reduce((a, b) => a + b.close, 0) / 10;
  assert.ok(Math.abs(pFast.values[39] - expectedSma3) < 1e-9, 'myAvg(close, 3) must equal exact 3-bar SMA');
  assert.ok(Math.abs(pSlow.values[39] - expectedSma10) < 1e-9, 'myAvg(close, 10) must maintain independent state from myAvg(close, 3)');

  // Verify var persistence
  const expectedUpCount = bars.filter(b => b.close > b.open).length;
  assert.strictEqual(pUp.values[39], expectedUpCount, 'var int upBars must persist across all bars');

  // Verify array + for-loop mean matches last 5 closes
  const expectedLast5 = bars.slice(35, 40).reduce((a, b) => a + b.close, 0) / 5;
  assert.ok(Math.abs(pLoopMean.values[39] - expectedLast5) < 1e-9, 'array + for loop must compute exact rolling 5-bar mean');

  // Verify switch expression & close[1] history indexing
  assert.strictEqual(pRegime.values[39], expectedSma3 > expectedSma10 ? 1 : -1);
  assert.ok(Math.abs(pDiff.values[39] - (bars[39].close - bars[38].close)) < 1e-9, 'close[1] history lookup must be exact');
  console.log('  PASS 2: Core language (var, [n] history, user functions, switch, arrays, loops)');
}

// 3. Technical indicators accuracy + HTF request.security + input.* overrides
{
  const bars = makeSyntheticBars(120, 300);
  const code = `//@version=5
indicator("TA & HTF Check", overlay=false)

len = input.int(14, "RSI Len", minval=2)
src = input.source(close, "Source")
bbMult = input.float(2.0, "BB Mult")

r = ta.rsi(src, len)
[m, s, h] = ta.macd(src, 12, 26, 9)
[mid, up, lo] = ta.bb(src, 20, bbMult)
a = ta.atr(14)
htfClose = request.security(syminfo.tickerid, "15", close)

plot(r, title="RSI")
plot(m, title="MACD")
plot(up - lo, title="BBWidth")
plot(a, title="ATR")
plot(htfClose, title="HTF15")
`;
  const baseRun = Pine.runPineScript(code, bars, {}, { symbol: 'BTC', barIntervalSec: 300 });
  assert.strictEqual(baseRun.ok, true, `TA script failed: ${baseRun.error && baseRun.error.message}`);
  assert.strictEqual(baseRun.meta.overlay, false);
  assert.strictEqual(baseRun.inputs.length, 3);
  const lastRsi = baseRun.outputs.plots[0].values[119];
  const lastAtr = baseRun.outputs.plots[3].values[119];
  const lastHtf = baseRun.outputs.plots[4].values[119];
  assert.ok(lastRsi >= 0 && lastRsi <= 100, `RSI out of range: ${lastRsi}`);
  assert.ok(lastAtr > 0, `ATR must be positive: ${lastAtr}`);
  assert.ok(Number.isFinite(lastHtf) && lastHtf > 0, 'HTF request.security must return valid resampled close');

  // Override input.float bbMult from 2.0 -> 3.0 and verify BBWidth scales by 1.5x!
  const wideRun = Pine.runPineScript(code, bars, { bbMult: 3.0, src: 'hlc3' }, { symbol: 'BTC', barIntervalSec: 300 });
  assert.strictEqual(wideRun.ok, true);
  const baseWidth = baseRun.outputs.plots[2].values[119];
  const wideRunSameSrc = Pine.runPineScript(code, bars, { bbMult: 3.0 }, { symbol: 'BTC', barIntervalSec: 300 });
  const wideWidth = wideRunSameSrc.outputs.plots[2].values[119];
  assert.ok(Math.abs(wideWidth / baseWidth - 1.5) < 1e-6, 'input.float override must scale Bollinger Band width accurately');
  console.log('  PASS 3: ta.* indicators (RSI, MACD, BB, ATR), request.security HTF resampling & input.* overrides');
}

// 4. All 6 built-in starter templates execute cleanly with expected primitives
{
  const bars = makeSyntheticBars(140, 300);
  assert.strictEqual(Pine.PINE_STARTER_TEMPLATES.length, 6, 'Must include 6 starter Pine templates');
  for (const tpl of Pine.PINE_STARTER_TEMPLATES) {
    const res = Pine.runPineScript(tpl.code, bars, {}, { symbol: 'NVDA', barIntervalSec: 300 });
    assert.strictEqual(res.ok, true, `Starter template "${tpl.id}" failed: ${res.error && res.error.message}`);
    if (tpl.id === 'ema-ribbon-cross') {
      assert.strictEqual(res.meta.overlay, true);
      assert.strictEqual(res.outputs.plots.length, 3);
      assert.strictEqual(res.outputs.fills.length, 1);
    } else if (tpl.id === 'supertrend-atr') {
      assert.strictEqual(res.meta.overlay, true);
      assert.strictEqual(res.outputs.plots.length, 3);
      assert.strictEqual(res.outputs.fills.length, 2);
    } else if (tpl.id === 'session-vwap-bands') {
      assert.strictEqual(res.meta.overlay, true);
      assert.strictEqual(res.outputs.plots.length, 5);
      assert.strictEqual(res.outputs.fills.length, 3);
    } else if (tpl.id === 'rsi-oscillator-pane') {
      assert.strictEqual(res.meta.overlay, false);
      assert.strictEqual(res.outputs.plots.length, 2);
      assert.strictEqual(res.outputs.hlines.length, 3);
    } else if (tpl.id === 'macd-oscillator-pane') {
      assert.strictEqual(res.meta.overlay, false);
      assert.strictEqual(res.outputs.plots.length, 3);
      assert.strictEqual(res.outputs.hlines.length, 1);
    } else if (tpl.id === 'swing-liquidity-levels') {
      assert.strictEqual(res.meta.overlay, true);
      assert.ok(res.outputs.lines.length >= 2, 'Swing liquidity template must generate pivot lines');
      assert.strictEqual(res.outputs.tables.length, 1, 'Swing liquidity template must generate HUD table');
    }
  }
  console.log('  PASS 4: All 6 starter Pine templates run cleanly with expected plots, fills, lines & tables');
}

// 5. Syntax error line reporting & infinite-loop safety budget
{
  const bad = Pine.analyzePineScript(`//@version=5\nindicator("Broken")\nx = (1 + 2\nplot(x)`);
  assert.strictEqual(bad.ok, false, 'Unclosed paren must report syntax error');
  assert.ok(bad.error && bad.error.line >= 3, 'Error must point to broken line');

  const bars = makeSyntheticBars(10, 60);
  const inf = Pine.runPineScript(
    `//@version=5\nindicator("Loop Guard")\nvar x = 0\nwhile true\n    x += 1\nplot(x)`,
    bars,
    {},
    { maxOps: 50000, maxMs: 250 }
  );
  assert.strictEqual(inf.ok, false, 'Infinite while loop must halt safely under runtime budget');
  assert.ok(/exceeded|timed out/i.test(inf.error.message), `Unexpected loop error: ${inf.error.message}`);
  console.log('  PASS 5: Syntax error diagnostics & infinite-loop protection verified');
}

// 6. Main-world Canvas Renderer (overlay + lower sub-pane + caching + alert/status telemetry)
{
  const rendererBlock = extractBlock(
    mainSrc,
    '// === PINE SCRIPT OVERLAY & SUB-PANE CANVAS RENDERER ===',
    '// === END PINE SCRIPT OVERLAY & SUB-PANE CANVAS RENDERER ==='
  );
  const bars = makeSyntheticBars(100, 300);
  const posted = [];
  let strokeCount = 0;
  let fillCount = 0;
  let fillRectCount = 0;
  const drawnTexts = [];

  const mockCtx = {
    save: () => {},
    restore: () => {},
    beginPath: () => {},
    closePath: () => {},
    rect: () => {},
    clip: () => {},
    moveTo: () => {},
    lineTo: () => {},
    arc: () => {},
    roundRect: () => {},
    stroke: () => { strokeCount++; },
    fill: () => { fillCount++; },
    fillRect: () => { fillRectCount++; },
    strokeRect: () => { strokeCount++; },
    setLineDash: () => {},
    fillText: (t) => { drawnTexts.push(String(t)); },
    measureText: (t) => ({ width: String(t || '').length * 6.5 }),
    strokeStyle: '',
    fillStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'middle'
  };

  const emaTpl = Pine.PINE_STARTER_TEMPLATES.find(t => t.id === 'ema-ribbon-cross');
  const rsiTpl = Pine.PINE_STARTER_TEMPLATES.find(t => t.id === 'rsi-oscillator-pane');
  const alertScript = {
    id: 'pine_alert_test',
    name: 'Live Alert Script',
    enabled: true,
    voiceAlerts: true,
    inputs: {},
    code: `//@version=5\nindicator("Live Alert", overlay=true)\nplot(close, color=#22c55e)\nif barstate.islast\n    alert("Breakout triggered!")\n`
  };

  const vmCtx = {
    Date, Math, Number, String, Boolean, Array, Object, JSON, Map, Set, Infinity, isFinite,
    window: {
      CortexPineRuntime: Pine,
      top: { postMessage: (msg) => posted.push(msg) }
    },
    globalThis: { CortexPineRuntime: Pine },
    currentSettings: {
      pineScripts: {
        enabled: true,
        subPaneHeightPx: 120,
        scripts: [
          { id: 's_ema', name: 'EMA Ribbon', code: emaTpl.code, enabled: true, voiceAlerts: false, inputs: {} },
          { id: 's_rsi', name: 'RSI Pane', code: rsiTpl.code, enabled: true, voiceAlerts: false, inputs: {} },
          alertScript
        ]
      }
    }
  };
  vm.runInNewContext(
    `${rendererBlock}
     this.hasEnabledPineScripts = hasEnabledPineScripts;
     this.renderPineScriptsOverlay = renderPineScriptsOverlay;
     this.pineScriptExecCache = pineScriptExecCache;`,
    vmCtx
  );

  assert.strictEqual(vmCtx.hasEnabledPineScripts(), true);
  const barToX = (idx) => 40 + idx * 8;
  const priceToY = (px) => 300 - (px - 100) * 8;

  // Frame 1: executes all 3 scripts, renders overlay + sub-pane, posts status & 1 alert
  vmCtx.renderPineScriptsOverlay({
    ctx: mockCtx,
    bars,
    barToX,
    priceToY,
    barSpacing: 8,
    cssWidth: 1000,
    cssHeight: 600,
    symbolKey: 'NVDA',
    resolutionKey: '5',
    barIntervalSec: 300
  });

  assert.ok(strokeCount > 100, `Expected >100 plot/line strokes, got ${strokeCount}`);
  assert.ok(fillCount > 20, `Expected >20 fill/shape draws, got ${fillCount}`);
  assert.ok(fillRectCount >= 2, 'Expected lower sub-pane backdrop + hline fill rects');
  assert.ok(drawnTexts.some(t => t.includes('RSI Pane')), 'Lower sub-pane must render script title header');
  assert.ok(drawnTexts.some(t => t.startsWith('RSI:')), 'Lower sub-pane must render live last-bar RSI readout');

  const alertMsgs1 = posted.filter(m => m && m.type === 'VEST_PINE_SCRIPT_ALERT');
  const statusMsgs1 = posted.filter(m => m && m.type === 'VEST_PINE_SCRIPT_STATUS_UPDATE');
  assert.strictEqual(alertMsgs1.length, 1, 'Must fire Pine alert once on live bar');
  assert.strictEqual(alertMsgs1[0].payload.message, 'Breakout triggered!');
  assert.strictEqual(statusMsgs1.length, 1, 'Must broadcast runtime statuses to Pine Editor');
  assert.strictEqual(statusMsgs1[0].payload.statuses.length, 3);
  assert.strictEqual(vmCtx.pineScriptExecCache.size, 3);

  // Frame 2 (same bars -> pan/zoom redraw): MUST hit cache and NOT re-fire duplicate alert!
  const prevCacheRef = vmCtx.pineScriptExecCache.get('s_ema').result;
  vmCtx.renderPineScriptsOverlay({
    ctx: mockCtx,
    bars,
    barToX: (idx) => 60 + idx * 8,
    priceToY,
    barSpacing: 8,
    cssWidth: 1000,
    cssHeight: 600,
    symbolKey: 'NVDA',
    resolutionKey: '5',
    barIntervalSec: 300
  });
  assert.strictEqual(vmCtx.pineScriptExecCache.get('s_ema').result, prevCacheRef, 'Pan/zoom frame must reuse cached execution result');
  assert.strictEqual(posted.filter(m => m && m.type === 'VEST_PINE_SCRIPT_ALERT').length, 1, 'Duplicate alert on same bar must be suppressed');
  console.log('  PASS 6: Main-world canvas renderer (overlay + lower sub-pane + pan/zoom cache + deduped alerts)');
}

// 7. Isolated-world normalization + manifest / service-worker / userscript / UI wiring
{
  const normBlock = extractBlock(
    isoSrc,
    'const DEFAULT_PINE_SCRIPTS =',
    'const WORKSPACE_PANELS_SUPPORTED_FIRM_IDS ='
  );
  const isoCtx = { Date, Math, Number, String, Boolean, Array, Object, Set };
  vm.runInNewContext(
    `${normBlock}
     this.DEFAULT_PINE_SCRIPTS = DEFAULT_PINE_SCRIPTS;
     this.normalizePineScriptsConfig = normalizePineScriptsConfig;
     this.formatPineScriptsBadge = formatPineScriptsBadge;`,
    isoCtx
  );

  const def = isoCtx.normalizePineScriptsConfig();
  assert.strictEqual(def.enabled, true);
  assert.strictEqual(def.subPaneHeightPx, 126);
  assert.strictEqual(def.scripts.length, 0);
  assert.strictEqual(isoCtx.formatPineScriptsBadge(def), 'IDE');

  const norm = isoCtx.normalizePineScriptsConfig({
    enabled: true,
    subPaneHeightPx: 999,
    scripts: [
      { id: 'a', name: 'EMA', code: 'plot(close)', enabled: true },
      { id: 'a', name: 'Dup ID', code: 'plot(open)', enabled: false }
    ]
  });
  assert.strictEqual(norm.subPaneHeightPx, 260, 'subPaneHeightPx must clamp to max 260');
  assert.strictEqual(norm.scripts.length, 2);
  assert.notStrictEqual(norm.scripts[0].id, norm.scripts[1].id, 'Duplicate script IDs must be deduplicated');
  assert.strictEqual(isoCtx.formatPineScriptsBadge(norm), '1 ON');
  assert.strictEqual(isoCtx.formatPineScriptsBadge({ ...norm, enabled: false }), 'OFF');

  // Manifest, Service Worker, Userscript & UI wiring assertions
  assert.ok(manifestObj.content_scripts[0].js.includes('content/pine-runtime.js'), 'manifest.json MAIN world must load content/pine-runtime.js');
  assert.ok(manifestObj.content_scripts[1].js.includes('content/pine-runtime.js'), 'manifest.json ISOLATED world must load content/pine-runtime.js');
  assert.ok(swSrc.includes('"content/pine-runtime.js"'), 'service-worker.js dynamic firm registration must include content/pine-runtime.js');
  assert.ok(userscriptBuildSrc.includes('content\\pine-runtime.js'), 'build-userscript.ps1 must bundle content/pine-runtime.js');
  assert.ok(isoSrc.includes('id="vest-sdm-open-pinescript-btn"'), 'Cortex dropdown must include Pine Script Editor item');
  assert.ok(isoSrc.includes("id: 'pinescript'"), 'Settings modal NAV_ITEMS must include Pine Script Editor tab');
  assert.ok(isoSrc.includes('function openFloatingPineEditorDrawer('), 'Isolated world must include live bottom-docked Pine Editor drawer');
  assert.ok(cssSrc.includes('#vest-pine-live-drawer'), 'CSS must style live bottom-docked Pine Editor drawer');
  assert.ok(cssSrc.includes('.vest-pine-layout'), 'CSS must style Pine Script IDE layout');
  console.log('  PASS 7: Config normalization, manifest, service worker, userscript & UI wiring verified');
}

console.log('All Pine Script Editor & Runtime Tests PASSED!');
