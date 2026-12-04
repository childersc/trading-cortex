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

console.log('Running Cortex Floor Protection Guard Tests...');

const cfgBlock = extractBlock(
  isolatedSrc,
  'const DEFAULT_FLOOR_GUARD =',
  'const DEFAULT_ORDER_BLOCKS ='
);
const engineBlock = extractBlock(
  isolatedSrc,
  '// === CORTEX FLOOR PROTECTION GUARD ENGINE ===',
  '// === END CORTEX FLOOR PROTECTION GUARD ENGINE ==='
);

// 1. Defaults, normalization, clamping, badge & summary
{
  const ctx = { Math, Number, Boolean, String };
  vm.runInNewContext(
    `${cfgBlock}
     this.DEFAULT_FLOOR_GUARD = DEFAULT_FLOOR_GUARD;
     this.normalizeFloorGuardConfig = normalizeFloorGuardConfig;
     this.formatFloorGuardBadge = formatFloorGuardBadge;
     this.formatFloorGuardSummary = formatFloorGuardSummary;`,
    ctx
  );

  assert.strictEqual(ctx.DEFAULT_FLOOR_GUARD.enabled, true);
  assert.strictEqual(ctx.DEFAULT_FLOOR_GUARD.showTicketBanner, true);
  assert.strictEqual(ctx.DEFAULT_FLOOR_GUARD.blockBeforeSubmit, true);
  assert.strictEqual(ctx.DEFAULT_FLOOR_GUARD.minBreachDistancePct, 0.5);
  assert.strictEqual(ctx.DEFAULT_FLOOR_GUARD.maxBreachCandles, 1.5);
  assert.strictEqual(ctx.DEFAULT_FLOOR_GUARD.maxDailyFloorRiskPct, 80);
  assert.strictEqual(ctx.DEFAULT_FLOOR_GUARD.minDailyBufferUsd, 25);

  const norm = ctx.normalizeFloorGuardConfig({
    enabled: true,
    minBreachDistancePct: 99,
    maxBreachCandles: -2,
    maxDailyFloorRiskPct: 500,
    minDailyBufferUsd: -5
  });
  assert.strictEqual(norm.minBreachDistancePct, 20);
  assert.strictEqual(norm.maxBreachCandles, 0);
  assert.strictEqual(norm.maxDailyFloorRiskPct, 200);
  assert.strictEqual(norm.minDailyBufferUsd, 0);

  assert.strictEqual(ctx.formatFloorGuardBadge({ enabled: false }), 'OFF');
  assert.strictEqual(ctx.formatFloorGuardBadge({ enabled: true }), '0.5% · 80%');
  const sum = ctx.formatFloorGuardSummary({ enabled: true });
  assert.ok(sum.includes('0.5%') && sum.includes('1.5×') && sum.includes('80%') && sum.includes('$25'));
  console.log('  PASS 1: Defaults, clamping, badge & summary');
}

// 2. Pure risk evaluator across all 4 breach rules + safe/reduce-only bypass
{
  const ctx = { Date, Math, Number, String, Boolean, Array, Object, console };
  vm.runInNewContext(
    `${cfgBlock}
     ${engineBlock}
     this.evaluateFloorProtectionRisk = evaluateFloorProtectionRisk;`,
    ctx
  );

  // 2a: Safe trade -> should NOT warn
  let r = ctx.evaluateFloorProtectionRisk({
    cfg: { enabled: true },
    ticket: { side: 'long', symbol: 'NVDA', entryPrice: 150, breachPrice: 145, orderQty: 5, stopLossPrice: 149, feesAndSlippageUsd: 1 },
    floor: { dailyFloor: 9700, dailyBuffer: 300 },
    market: { livePrice: 150, avgBarRange: 0.4, resolution: '5m' }
  });
  assert.strictEqual(r.shouldWarn, false, 'Well-buffered trade must NOT trigger warning');
  assert.strictEqual(r.severity, 'none');

  // 2b: Tight Fail Price (0.42% away — Vest Markets NVDA example) -> WARNING
  r = ctx.evaluateFloorProtectionRisk({
    cfg: { enabled: true },
    ticket: { side: 'long', symbol: 'NVDA', entryPrice: 153.95, breachPrice: 153.31, orderNotionalUsd: 3137.62, feesAndSlippageUsd: 1.43 },
    floor: { firmName: 'Vest Markets' },
    market: { livePrice: 153.95, avgBarRange: 0.2, resolution: '1m' }
  });
  assert.strictEqual(r.shouldWarn, true, '0.42% Fail Price must warn');
  assert.strictEqual(r.severity, 'warning');
  assert.ok(r.breachDistPct > 0.4 && r.breachDistPct < 0.45);
  assert.ok(r.reasons.some(txt => txt.includes('0.5%')));

  // 2c: Extreme proximity (0.12% away) -> CRITICAL
  r = ctx.evaluateFloorProtectionRisk({
    cfg: { enabled: true },
    ticket: { side: 'short', symbol: 'BTC', entryPrice: 100000, breachPrice: 100120, orderQty: 0.5 },
    floor: { dailyBuffer: 500 },
    market: { livePrice: 100000, avgBarRange: 250, resolution: '1m' }
  });
  assert.strictEqual(r.shouldWarn, true);
  assert.strictEqual(r.severity, 'critical', '0.12% & 0.5 avg candles must escalate to critical');
  assert.ok(r.candlesToBreach <= 0.6);

  // 2d: Candle volatility rule catches volatile coin even when % distance > 0.5% (0.8% away, but avg candle is 0.7% -> 1.1 candles!)
  r = ctx.evaluateFloorProtectionRisk({
    cfg: { enabled: true, minBreachDistancePct: 0.5, maxBreachCandles: 1.5 },
    ticket: { side: 'long', symbol: 'TRUMP', entryPrice: 10.0, breachPrice: 9.92, orderQty: 100 },
    floor: { dailyBuffer: 300 },
    market: { livePrice: 10.0, avgBarRange: 0.07, resolution: '5m' }
  });
  assert.strictEqual(r.shouldWarn, true, '1.1 avg candles to breach must warn even when distance is 0.8%');
  assert.ok(r.reasons.some(txt => txt.includes('average 5m candles')));

  // 2e: Daily Floor implied breach price when venue does not display explicit Breach Price (MFP style)
  r = ctx.evaluateFloorProtectionRisk({
    cfg: { enabled: true },
    ticket: { side: 'long', symbol: 'ETH', entryPrice: 2500, orderNotionalUsd: 50000, feesAndSlippageUsd: 10 },
    floor: { dailyFloor: 9700, dailyBuffer: 200 },
    market: { livePrice: 2500, avgBarRange: 4, resolution: '1m' }
  });
  assert.strictEqual(r.shouldWarn, true, 'Implied Daily Floor breach at 0.38% move must warn');
  assert.strictEqual(r.breachSource, 'daily_floor');

  // 2f: Planned Stop Loss + Fees >= 80% of remaining Daily Floor -> warns (100%+ -> critical)
  r = ctx.evaluateFloorProtectionRisk({
    cfg: { enabled: true, maxDailyFloorRiskPct: 80 },
    ticket: { side: 'long', symbol: 'ETH', entryPrice: 2500, orderQty: 10, stopLossPrice: 2465, feesAndSlippageUsd: 15 },
    floor: { dailyFloor: 9700, dailyBuffer: 400 },
    market: { livePrice: 2500, avgBarRange: 5 }
  });
  assert.strictEqual(r.shouldWarn, true, 'SL ($350) + Fees ($15) = 91.3% of $400 floor must warn');
  assert.ok(r.dailyFloorRiskPct > 90);

  // 2g: Critically low remaining Daily Floor buffer <= $25
  r = ctx.evaluateFloorProtectionRisk({
    cfg: { enabled: true, minDailyBufferUsd: 25 },
    ticket: { side: 'long', symbol: 'SOL', entryPrice: 150, orderNotionalUsd: 500 },
    floor: { dailyFloor: 4850, dailyBuffer: 18 },
    market: { livePrice: 150 }
  });
  assert.strictEqual(r.shouldWarn, true, 'Daily buffer $18 <= $25 must warn');

  // 2h: Reduce-Only order NEVER warns
  r = ctx.evaluateFloorProtectionRisk({
    cfg: { enabled: true },
    ticket: { side: 'short', symbol: 'NVDA', entryPrice: 153.95, breachPrice: 153.96, orderQty: 50, reduceOnly: true },
    floor: { dailyBuffer: 5 },
    market: { livePrice: 153.95, avgBarRange: 0.5 }
  });
  assert.strictEqual(r.shouldWarn, false, 'Reduce-Only order must NEVER be blocked');
  console.log('  PASS 2: All 4 breach risk rules, implied floor math, volatility & Reduce-Only bypass');
}

// 3. Capture-phase Pre-Submit Interceptor + Blocking Modal (Cancel vs Proceed Anyway) + Live Ticket Banner
{
  const makeNode = (tag, opts = {}) => {
    const attrs = new Map(Object.entries(opts.attrs || {}));
    const classSet = new Set(opts.classes || []);
    const listeners = {};
    const node = {
      tagName: String(tag || 'DIV').toUpperCase(),
      id: opts.id || '',
      type: opts.type || '',
      value: opts.value || '',
      checked: Boolean(opts.checked),
      disabled: Boolean(opts.disabled),
      innerText: opts.text || '',
      textContent: opts.text || '',
      children: [],
      parentElement: null,
      isConnected: true,
      classList: {
        add: (...cs) => cs.forEach(c => classSet.add(c)),
        remove: (...cs) => cs.forEach(c => classSet.delete(c)),
        toggle: (c, f) => (f === undefined ? (classSet.has(c) ? classSet.delete(c) : classSet.add(c)) : (f ? classSet.add(c) : classSet.delete(c))),
        contains: (c) => classSet.has(c)
      },
      setAttribute: (k, v) => attrs.set(k, String(v)),
      getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
      getBoundingClientRect: () => opts.rect || { left: 0, top: 0, width: 300, height: 420 },
      appendChild: (c) => { node.children.push(c); c.parentElement = node; return c; },
      insertBefore: (c, ref) => {
        const idx = node.children.indexOf(ref);
        if (idx === -1) node.children.push(c); else node.children.splice(idx, 0, c);
        c.parentElement = node;
        return c;
      },
      remove: () => {
        if (node.parentElement) {
          const i = node.parentElement.children.indexOf(node);
          if (i >= 0) node.parentElement.children.splice(i, 1);
        }
        node.parentElement = null;
        node.isConnected = false;
      },
      contains: (other) => {
        let cur = other;
        while (cur) { if (cur === node) return true; cur = cur.parentElement; }
        return false;
      },
      closest: (sel) => {
        if (sel.includes('button') && node.tagName === 'BUTTON') return node;
        return null;
      },
      addEventListener: (ev, fn) => { listeners[ev] = fn; },
      click: () => {
        if (opts.onNativeClick) opts.onNativeClick();
        if (listeners.click) listeners.click({ stopPropagation: () => {} });
      },
      querySelector: (sel) => {
        if (sel === '#vest-fg-modal-cancel-btn') return node._cancelBtn || null;
        if (sel === '#vest-fg-modal-proceed-btn') return node._proceedBtn || null;
        const walk = (n) => {
          for (const c of (n.children || [])) {
            if (sel === `#${c.id}`) return c;
            const d = walk(c);
            if (d) return d;
          }
          return null;
        };
        return walk(node);
      },
      querySelectorAll: (sel) => {
        const out = [];
        const walk = (n) => {
          for (const c of (n.children || [])) {
            if (sel.includes('button') && c.tagName === 'BUTTON') out.push(c);
            if (sel.includes('input') && c.tagName === 'INPUT') out.push(c);
            walk(c);
          }
        };
        walk(node);
        return out;
      },
      set innerHTML(val) {
        node._html = String(val || '');
        if (node._html.includes('vest-fg-modal-cancel-btn')) {
          node._cancelBtn = makeNode('button', { id: 'vest-fg-modal-cancel-btn', text: 'Cancel Order (Stay Safe)' });
          node._proceedBtn = makeNode('button', { id: 'vest-fg-modal-proceed-btn', text: 'Proceed Anyway' });
        }
      }
    };
    return node;
  };

  let nativeOrderSubmittedCount = 0;
  const spoken = [];
  const toasts = [];
  const mockBody = makeNode('body');
  const ticketPanel = makeNode('div', {
    id: 'rail-right',
    text: 'Order Value $3,137.62 Est. Slippage $1.12 Fee $0.31 Fail Price Long $153.31 Short $154.68'
  });
  const amtInput = makeNode('input', { type: 'text', value: '20.3755', attrs: { 'aria-label': 'Amount' } });
  const btnRow = makeNode('div');
  const buyLongBtn = makeNode('button', {
    text: 'Buy/Long',
    onNativeClick: () => { nativeOrderSubmittedCount++; }
  });
  const sellShortBtn = makeNode('button', { text: 'Sell/Short' });
  const closePosBtn = makeNode('button', { text: 'Close' });
  btnRow.appendChild(buyLongBtn);
  btnRow.appendChild(sellShortBtn);
  ticketPanel.appendChild(amtInput);
  ticketPanel.appendChild(btnRow);
  mockBody.appendChild(ticketPanel);
  mockBody.appendChild(closePosBtn);

  const docMock = {
    body: mockBody,
    createElement: (tag) => makeNode(tag),
    getElementById: (id) => {
      const walk = (n) => {
        for (const c of (n.children || [])) {
          if (c.id === id) return c;
          const d = walk(c);
          if (d) return d;
        }
        return null;
      };
      return walk(mockBody);
    },
    querySelector: (sel) => (sel === '#rail-right' ? ticketPanel : null),
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {}
  };

  const ctx = {
    Date, Math, Number, String, Boolean, Array, Object, console,
    isTopWindow: true,
    currentInstrument: 'NVDA',
    latestFailPrices: { long: 153.31, short: 154.68 },
    settings: { floorGuard: { enabled: true, showTicketBanner: true, blockBeforeSubmit: true, voiceAlert: true } },
    document: docMock,
    escapeHtml: (s) => String(s || ''),
    isAutoTrailSupportedHost: () => true,
    getChartVisualsHostFirmId: () => 'vest',
    getAutoTrailHostFirmId: () => 'vest',
    getActivePerpFirm: () => ({ id: 'vest', name: 'Vest Markets' }),
    isElementInsideCortexMobileUi: (el) => Boolean(el && el.id && el.id.startsWith('vest-')),
    parseHypernovaNumber: (t) => Number(String(t || '').replace(/[^0-9.-]/g, '')),
    formatHypernovaOrderPrice: (p) => Number(p).toFixed(2),
    speakCortexVoicePhrase: (phrase) => spoken.push(phrase),
    showToast: (m) => toasts.push(m)
  };

  vm.runInNewContext(
    `${cfgBlock}
     ${engineBlock}
     this.handleLiveMarketTelemetryForFloorGuard = handleLiveMarketTelemetryForFloorGuard;
     this.syncFloorGuardTicketBanner = syncFloorGuardTicketBanner;
     this.handleFloorGuardCaptureClick = handleFloorGuardCaptureClick;
     this.isFloorGuardOrderSubmitButton = isFloorGuardOrderSubmitButton;`,
    ctx
  );

  // Feed live market telemetry (NVDA @ 153.95, avgBarRange 0.35 -> Fail $153.31 is 0.42% / 1.8 bars away!)
  ctx.handleLiveMarketTelemetryForFloorGuard({ symbol: 'NVDA', livePrice: 153.95, avgBarRange: 0.35, resolution: '1m' });

  // 3a: Live ticket banner must mount automatically inside order ticket right before Buy/Long row
  const banner = docMock.getElementById('vest-floor-guard-ticket-banner');
  assert.ok(banner, 'Live Floor Protection warning banner must mount inside order ticket');
  assert.ok(banner._html.includes('FLOOR BREACH WARNING'), `Unexpected banner HTML: ${banner._html}`);

  // 3b: Non-submit Close button must NEVER be intercepted
  assert.strictEqual(ctx.isFloorGuardOrderSubmitButton(closePosBtn).isSubmit, false, 'Close button must never be intercepted');

  // 3c: Clicking Buy/Long must be BLOCKED before execution and show blocking popup!
  let prevented = false, stopped = false, immStopped = false;
  ctx.handleFloorGuardCaptureClick({
    target: buyLongBtn,
    preventDefault: () => { prevented = true; },
    stopPropagation: () => { stopped = true; },
    stopImmediatePropagation: () => { immStopped = true; }
  });
  assert.strictEqual(prevented, true, 'Must preventDefault on risky order submit');
  assert.strictEqual(stopped, true, 'Must stopPropagation on risky order submit');
  assert.strictEqual(immStopped, true, 'Must stopImmediatePropagation on risky order submit');
  assert.strictEqual(nativeOrderSubmittedCount, 0, 'Exchange order must NOT execute while modal is awaiting decision');
  assert.strictEqual(spoken.length, 1, 'Must speak Cortex voice warning');

  const modal = docMock.getElementById('vest-floor-guard-modal');
  assert.ok(modal, 'Blocking Floor Protection modal must mount');

  // 3d: Clicking Cancel Order closes modal cleanly with 0 orders executed
  modal._cancelBtn.click();
  assert.strictEqual(docMock.getElementById('vest-floor-guard-modal'), null, 'Cancel must remove modal');
  assert.strictEqual(nativeOrderSubmittedCount, 0, 'Cancel must NOT execute trade');
  assert.ok(toasts.some(t => t.includes('cancelled by Floor Protection Guard')));

  // 3e: Trigger again, click Proceed Anyway -> replays native click cleanly ONCE!
  ctx.handleFloorGuardCaptureClick({
    target: buyLongBtn,
    preventDefault: () => {},
    stopPropagation: () => {},
    stopImmediatePropagation: () => {}
  });
  const modal2 = docMock.getElementById('vest-floor-guard-modal');
  assert.ok(modal2, 'Second attempt must still guard until user confirms');
  modal2._proceedBtn.click();
  assert.strictEqual(nativeOrderSubmittedCount, 1, 'Proceed Anyway must cleanly replay native order submit ONCE');
  assert.strictEqual(docMock.getElementById('vest-floor-guard-modal'), null);
  console.log('  PASS 3: Live ticket banner, capture-phase submit block, Cancel & Proceed Anyway');
}

// 4. Structural checks across isolated, main & CSS
{
  assert.ok(isolatedSrc.includes("id: 'floorguard'"), 'Settings modal must include floorguard tab');
  assert.ok(isolatedSrc.includes('id="vest-sdm-open-floorguard-btn"'), 'Cortex dropdown must include Floor Protection Guard item');
  assert.ok(isolatedSrc.includes('id="vest-fg-enabled"'), 'Settings UI must include master Floor Protection toggle');
  assert.ok(isolatedSrc.includes('id="vest-fg-breach-pct"'), 'Settings UI must include min breach % input');
  assert.ok(isolatedSrc.includes('installFloorGuardListeners()'), 'init() must install Floor Protection listeners');
  assert.ok(mainSrc.includes('VEST_TV_LIVE_MARKET_TELEMETRY'), 'Main world must broadcast live market price & avg candle range');
  assert.ok(cssSrc.includes('#vest-floor-guard-ticket-banner') && cssSrc.includes('#vest-floor-guard-modal'), 'CSS must style live ticket banner and pre-submit blocking modal');
  console.log('  PASS 4: Structural Settings UI, dropdown, telemetry bridge & CSS checks');
}

// 5. Hypernova Short side detection + SL price (never percent) regression test
{
  const findSlBlock = extractBlock(
    isolatedSrc,
    'function findStopLossInput(panel)',
    'function roundStopPrice('
  );

  const makeEl = (tag, opts = {}) => {
    const attrs = { ...(opts.attrs || {}) };
    if (opts.testId) attrs['data-testid'] = opts.testId;
    if (opts.ariaLabel) attrs['aria-label'] = opts.ariaLabel;
    if (opts.className) attrs.class = opts.className;
    const el = {
      tagName: String(tag || 'DIV').toUpperCase(),
      id: opts.id || '',
      type: opts.type || (tag === 'input' ? 'text' : ''),
      name: opts.name || '',
      value: opts.value !== undefined ? String(opts.value) : '',
      className: opts.className || '',
      children: [],
      parentElement: null,
      _ownText: opts.text || '',
      get textContent() {
        return this._ownText + (this.children.length ? ' ' + this.children.map(c => c.textContent).join(' ') : '');
      },
      get innerText() { return this.textContent; },
      getAttribute: (k) => (Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null),
      getBoundingClientRect: () => ({ width: 120, height: 28 }),
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          for (const c of n.children) {
            if (sel.includes('button') && c.tagName === 'BUTTON') out.push(c);
            else if (sel.includes('input') && c.tagName === 'INPUT') out.push(c);
            walk(c);
          }
        };
        walk(this);
        return out;
      },
      querySelector(sel) {
        const m = sel.match(/\[data-testid="([^"]+)"\]/);
        const walk = (n) => {
          for (const c of n.children) {
            if (m && c.getAttribute('data-testid') === m[1]) return c;
            const d = walk(c);
            if (d) return d;
          }
          return null;
        };
        return walk(this);
      }
    };
    for (const ch of (opts.children || [])) {
      ch.parentElement = el;
      el.children.push(ch);
    }
    return el;
  };

  const hnShortPanel = makeEl('div', {
    text: 'Order Value $50.00 Fee $0.02 Breach Price $54,589',
    children: [
      makeEl('button', {
        testId: 'side-buy',
        className: 'order-panel-side-button order-panel-side-button-inactive',
        attrs: { role: 'radio', 'aria-checked': 'false' },
        text: 'Long'
      }),
      makeEl('button', {
        testId: 'side-sell',
        className: 'order-panel-side-button order-panel-side-button-active',
        attrs: { role: 'radio', 'aria-checked': 'true' },
        text: 'Short'
      }),
      makeEl('div', {
        text: 'SL',
        children: [
          makeEl('label', { children: [makeEl('input', { testId: 'tpsl-row-sl-percent-input', ariaLabel: 'stop loss percent', value: '-4.43' }), makeEl('span', { text: '%' })] }),
          makeEl('label', { children: [makeEl('span', { text: '$' }), makeEl('input', { testId: 'tpsl-row-sl-price-input', ariaLabel: 'stop loss price', value: '51888.8' })] })
        ]
      }),
      makeEl('button', {
        testId: 'place-order-button',
        className: 'order-panel-submit-button order-panel-submit-button-short',
        text: 'Short BTC'
      })
    ]
  });

  const ctx = {
    Date, Math, Number, String, Boolean, Array, Object, Set, console,
    isTopWindow: true,
    currentInstrument: 'BTC',
    latestFailPrices: {},
    latestChartMarketTelemetry: { symbol: 'BTC', livePrice: 51666, avgBarRange: 180, resolution: '1m' },
    getChartVisualsHostFirmId: () => 'hypernova',
    getAutoTrailHostFirmId: () => 'hypernova',
    scrapeHypernovaOrderTicketBreachPrice: () => ({ price: 54589 }),
    isElementInsideCortexMobileUi: () => false,
    parseHypernovaNumber: (t) => Number(String(t || '').replace(/[^0-9.-]/g, ''))
  };
  vm.runInNewContext(
    `${cfgBlock}
     ${findSlBlock}
     ${engineBlock}
     this.scrapeOrderTicketSnapshot = scrapeOrderTicketSnapshot;
     this.evaluateFloorProtectionRisk = evaluateFloorProtectionRisk;
     this.isFloorGuardOrderSubmitButton = isFloorGuardOrderSubmitButton;`,
    ctx
  );

  const snap = ctx.scrapeOrderTicketSnapshot(hnShortPanel, null);
  assert.strictEqual(snap.side, 'short', 'Floor Guard must detect Hypernova Short side (not LONG)');
  assert.strictEqual(snap.stopLossPrice, 51888.8, 'Floor Guard must read SL price 51888.8 (not percent -4.43)');

  const risk = ctx.evaluateFloorProtectionRisk({
    cfg: { enabled: true },
    ticket: snap,
    floor: { dailyFloor: 4850, dailyBuffer: 2.87 },
    market: { livePrice: 51666, avgBarRange: 180, resolution: '1m' }
  });
  assert.strictEqual(risk.side, 'short');
  assert(risk.breachDistPct > 5.0, `Short breach $54,589 above $51,666 must be >5% away (not 0.00%!), got ${risk.breachDistPct}`);
  assert(risk.slLossUsd > 0 && risk.slLossUsd < 1.0, `SL $51,888.8 on $50 Short must be ~$0.22 loss (not $50+!), got ${risk.slLossUsd}`);

  // Clicking Hypernova Long/Short radio toggle must NOT be intercepted as an order submit button
  const shortRadio = hnShortPanel.querySelector('[data-testid="side-sell"]');
  assert.strictEqual(ctx.isFloorGuardOrderSubmitButton(shortRadio, hnShortPanel).isSubmit, false, 'Hypernova role="radio" side toggle must never be treated as submit');
  console.log('  PASS 5: Hypernova Short side detection, SL price vs percent, & accurate Short breach distance');
}

console.log('All Cortex Floor Protection Guard Tests PASSED!');
