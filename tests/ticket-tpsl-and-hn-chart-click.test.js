const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

console.log('Running Hypernova Chart-Click Limit Disable & All-Networks Order-Ticket TP/SL Preview Tests...');

const isolatedSrc = fs.readFileSync(path.join(__dirname, '../content/content-isolated.js'), 'utf8');
const mainSrc = fs.readFileSync(path.join(__dirname, '../content/content-main.js'), 'utf8');
const cssSrc = fs.readFileSync(path.join(__dirname, '../content/template-bar.css'), 'utf8');

function extractBlock(src, startMarker, endMarker) {
  const s = src.indexOf(startMarker);
  assert(s !== -1, `Start marker not found: ${startMarker}`);
  const e = src.indexOf(endMarker, s);
  assert(e !== -1, `End marker not found: ${endMarker}`);
  return src.slice(s, e);
}

// ============================================================================
// PART 1: Feature 1 — Hypernova Disable Chart-Click Limit Order Switch
// ============================================================================
{
  // 1a. Structural checks in content-isolated.js & content-main.js
  assert.strictEqual(isolatedSrc.includes('disableChartClickLimitSwitch: false'), true, 'Hypernova default must include disableChartClickLimitSwitch: false');
  assert.strictEqual(isolatedSrc.includes('id="vest-pf-hn-disable-chart-click-limit"'), true, 'Hypernova Workspace UI must render disable chart-click toggle');
  assert.strictEqual(isolatedSrc.includes("'vest-pf-hn-disable-chart-click-limit'"), true, 'Toggle must be in WORKSPACE_TOGGLE_IDS for instant live apply');
  assert.strictEqual(isolatedSrc.includes("el.id === 'vest-pf-hn-disable-chart-click-limit'"), true, 'Toggle must trigger Main-World sync immediately');
  assert.strictEqual(mainSrc.includes("case 'VEST_HN_CHART_MOUSEUP_SUPPRESS':"), true, 'Main world must handle VEST_HN_CHART_MOUSEUP_SUPPRESS');
  assert.strictEqual(mainSrc.includes('syncHypernovaChartClickLimitBlock();'), true, 'VEST_TV_CONFIG_UPDATE must sync Hypernova chart-click block');

  // 1b. Real VM execution of Feature 1 dual-layer Main-World blocker
  const hnBlockSrc = extractBlock(
    mainSrc,
    '// === HYPERNOVA DISABLE CHART-CLICK LIMIT ORDER SWITCH ===',
    '// === END HYPERNOVA DISABLE CHART-CLICK LIMIT ORDER SWITCH ==='
  );

  // Build mock React Fiber tree containing BOTH Hypernova's $e Zustand store AND xx() controller
  let prefState = { chartClickSetsPrice: true, otherPref: 42 };
  const setPreferenceCalls = [];
  const mockZustandStore = {
    getState: () => ({
      preferences: { ...prefState },
      setPreference: (k, v) => {
        setPreferenceCalls.push({ k, v });
        prefState[k] = v;
      },
      setSkip: () => {}
    }),
    setState: (updater) => {
      const next = typeof updater === 'function' ? updater({ preferences: { ...prefState } }) : updater;
      if (next && next.preferences) prefState = { ...prefState, ...next.preferences };
    }
  };
  let overlayNotifyCount = 0;
  const mockChartClickController = {
    onMouseDown: () => {},
    onMouseUp: () => {},
    onCrossHairMoved: () => {},
    notifyOverlayAction: () => { overlayNotifyCount++; }
  };

  const mockFiberRoot = {
    memoizedState: {
      memoizedState: [() => {}, [mockZustandStore]],
      next: {
        memoizedState: { current: mockChartClickController },
        next: null
      }
    },
    child: null,
    sibling: null
  };

  const mockEl = { __reactFiber$abc: mockFiberRoot };
  let activeHost = 'hypernova';
  const ctx = {
    window: { top: null, location: { hostname: 'app.hypernova.xyz' }, addEventListener: () => {} },
    document: {
      body: mockEl,
      getElementById: () => null,
      querySelectorAll: () => [mockEl]
    },
    getReactFiberFromElement: (el) => (el && el.__reactFiber$abc) || null,
    currentSettings: {
      perpFirms: [{ id: 'hypernova', enabled: true, disableChartClickLimitSwitch: false }]
    },
    getChartVisualsMainWorldFirmId: () => activeHost,
    setInterval: () => 1,
    clearInterval: () => {},
    Set,
    WeakSet
  };
  ctx.window.top = ctx.window;

  vm.runInNewContext(
    `${hnBlockSrc}
     this.isHypernovaChartClickLimitDisabled = isHypernovaChartClickLimitDisabled;
     this.syncHypernovaChartClickLimitBlock = syncHypernovaChartClickLimitBlock;
     this.suppressHypernovaChartClickNow = suppressHypernovaChartClickNow;`,
    ctx
  );

  // Initially OFF -> should not touch chartClickSetsPrice or call notifyOverlayAction
  assert.strictEqual(ctx.isHypernovaChartClickLimitDisabled(), false);
  ctx.syncHypernovaChartClickLimitBlock();
  assert.strictEqual(prefState.chartClickSetsPrice, true, 'OFF state must preserve chartClickSetsPrice=true');
  ctx.suppressHypernovaChartClickNow();
  assert.strictEqual(overlayNotifyCount, 0, 'OFF state must not suppress chart clicks');

  // Toggle ON -> Layer 1 sets chartClickSetsPrice=false, Layer 2 invokes notifyOverlayAction()
  ctx.currentSettings.perpFirms[0].disableChartClickLimitSwitch = true;
  assert.strictEqual(ctx.isHypernovaChartClickLimitDisabled(), true);
  ctx.syncHypernovaChartClickLimitBlock();
  assert.strictEqual(prefState.chartClickSetsPrice, false, 'ON state must disable Hypernova chartClickSetsPrice preference');
  const countBeforeMouseUp = overlayNotifyCount;
  ctx.suppressHypernovaChartClickNow();
  assert.strictEqual(overlayNotifyCount, countBeforeMouseUp + 1, 'ON state must call xx.notifyOverlayAction() on chart mouseup suppress');

  // Toggle back OFF -> Layer 1 cleanly restores user preference to true
  ctx.currentSettings.perpFirms[0].disableChartClickLimitSwitch = false;
  ctx.syncHypernovaChartClickLimitBlock();
  assert.strictEqual(prefState.chartClickSetsPrice, true, 'Turning toggle OFF must restore prior chartClickSetsPrice=true');

  // Non-Hypernova host -> strictly inactive
  ctx.currentSettings.perpFirms[0].disableChartClickLimitSwitch = true;
  activeHost = null;
  assert.strictEqual(ctx.isHypernovaChartClickLimitDisabled(), false, 'Non-Hypernova host must never activate Hypernova chart-click blocker');

  console.log('✓ Hypernova Disable Chart-Click Limit Order Switch (Settings UI + Layer 1 Zustand + Layer 2 notifyOverlayAction) verified');
}

// ============================================================================
// PART 2: Feature 2 — Order-Ticket TP & SL Preview Config & Settings UI (All Networks)
// ============================================================================
{
  // 2a. Config normalization in content-isolated.js
  const cfgBlock = extractBlock(
    isolatedSrc,
    'const DEFAULT_ORDER_TICKET_TPSL_PREVIEW =',
    'const WORKSPACE_PANELS_SUPPORTED_FIRM_IDS ='
  );
  const cfgCtx = {};
  vm.runInNewContext(
    `${cfgBlock}
     this.DEFAULT_ORDER_TICKET_TPSL_PREVIEW = DEFAULT_ORDER_TICKET_TPSL_PREVIEW;
     this.normalizeOrderTicketTpSlPreviewConfig = normalizeOrderTicketTpSlPreviewConfig;`,
    cfgCtx
  );

  const defCfg = cfgCtx.normalizeOrderTicketTpSlPreviewConfig(null);
  assert.strictEqual(defCfg.enabled, true);
  assert.strictEqual(defCfg.tpEnabled, true);
  assert.strictEqual(defCfg.tpColor, '#22c55e', 'Default TP color must be green (#22c55e)');
  assert.strictEqual(defCfg.tpLineStyle, 'dotted', 'Default TP line style must be dotted');
  assert.strictEqual(defCfg.tpLineWidth, 1.5);
  assert.strictEqual(defCfg.tpBoxDashedOutline, true, 'Default TP pill must have dashed outline');
  assert.strictEqual(defCfg.slEnabled, true);
  assert.strictEqual(defCfg.slColor, '#ef4444', 'Default SL color must be red (#ef4444)');
  assert.strictEqual(defCfg.slLineStyle, 'dotted', 'Default SL line style must be dotted');
  assert.strictEqual(defCfg.slLineWidth, 1.5);
  assert.strictEqual(defCfg.slBoxDashedOutline, true, 'Default SL pill must have dashed outline');

  const customCfg = cfgCtx.normalizeOrderTicketTpSlPreviewConfig({
    tpColor: '#10b981',
    tpLineStyle: 'solid',
    tpLineWidth: 3.4,
    tpOpacity: 120,
    tpBoxDashedOutline: false,
    slColor: 'not-a-color',
    slLineStyle: 'dashed',
    slLineWidth: 0.2,
    slFontSize: 30,
    slLabelAlign: 'left'
  });
  assert.strictEqual(customCfg.tpColor, '#10b981');
  assert.strictEqual(customCfg.tpLineStyle, 'solid');
  assert.strictEqual(customCfg.tpLineWidth, 3.5, 'Line width should round to nearest 0.5px');
  assert.strictEqual(customCfg.tpOpacity, 100, 'Opacity should clamp at 100');
  assert.strictEqual(customCfg.tpBoxDashedOutline, false);
  assert.strictEqual(customCfg.slColor, '#ef4444', 'Invalid hex must fall back to default red');
  assert.strictEqual(customCfg.slLineStyle, 'dashed');
  assert.strictEqual(customCfg.slLineWidth, 1, 'Line width should clamp minimum at 1px');
  assert.strictEqual(customCfg.slFontSize, 22, 'Font size should clamp maximum at 22px');
  assert.strictEqual(customCfg.slLabelAlign, 'left');

  // 2b. Verify Settings UI renders Order-Ticket TP & SL Preview card on ALL firms (including Vest Markets!)
  assert.strictEqual(cssSrc.includes('.vest-pf-subcard.is-green'), true, 'CSS must style green Take Profit subcard');
  assert.strictEqual(cssSrc.includes('.vest-pf-subcard.is-red.is-dashed-accent'), true, 'CSS must style dashed red Stop Loss subcard');

  const renderStart = isolatedSrc.indexOf('function renderPerpFirmsHtml() {');
  const renderEnd = isolatedSrc.indexOf('function renderRightPaneContent() {', renderStart);
  const renderBlock = isolatedSrc.slice(renderStart, renderEnd);
  const firmsFixture = [
    { id: 'vestmarkets', name: 'Vest Markets', url: 'https://next.vestmarkets.com/trade', matchPatterns: ['next.vestmarkets.com'], enabled: true, accountTier: 'Live DEX' },
    { id: 'hypernova', name: 'Hypernova', url: 'https://app.hypernova.xyz/trade', matchPatterns: ['app.hypernova.xyz'], enabled: true, accountTier: 'Prop Perps' },
    { id: 'myfundedperpetuals', name: 'My Funded Perpetuals', url: 'https://myfundedperpetuals.com/trade/', matchPatterns: ['myfundedperpetuals.com'], enabled: true, accountTier: 'Evaluation' },
    { id: 'kalshipro', name: 'Kalshi Pro', url: 'https://pro.kalshi.com', matchPatterns: ['pro.kalshi.com'], enabled: true, accountTier: 'Perpetuals' }
  ];
  const renderSandbox = {
    Set, Array, Number, String, Boolean,
    CHART_VISUALS_SUPPORTED_FIRM_IDS: ['hypernova', 'myfundedperpetuals', 'kalshipro'],
    WORKSPACE_PANELS_SUPPORTED_FIRM_IDS: ['hypernova', 'myfundedperpetuals', 'vestmarkets'],
    draftSettings: { perpFirms: firmsFixture, orderTicketTpSlPreview: defCfg },
    settings: { chartPriceAlerts: [] },
    currentInstrument: 'NVDA',
    selectedFirmId: 'vestmarkets',
    selectedFirmSubTab: 'chart',
    expandedFirmSubcards: new Set(['vestmarkets:ticket-tp', 'vestmarkets:ticket-sl']),
    normalizePerpFirmsConfig: (list) => list || firmsFixture,
    normalizeOrderTicketTpSlPreviewConfig: cfgCtx.normalizeOrderTicketTpSlPreviewConfig,
    getActivePerpFirm: () => firmsFixture[0],
    getPropFirmLogoSvg: () => '<svg></svg>',
    normalizeHypernovaVisualsConfig: () => ({
      enabled: true, positionOverlayEnabled: true, tpSlBoxesEnabled: true, reverseButtonEnabled: true,
      tradeBoxesFontSize: 11, mobileTradeBoxesFontSize: 12, tradeLineStyle: 'solid', tradeLineWidth: 1.5,
      currentPriceLineEnabled: true, currentPriceColor: '#38bdf8', currentPriceStyle: 'dashed', currentPriceWidth: 1.5, currentPriceOpacity: 85, currentPriceText: 'Current Price', currentPriceFontSize: 11, currentPriceShowLabel: true, currentPriceShowPrice: true, currentPriceLabelAlign: 'right',
      breachPriceLineEnabled: true, breachPriceColor: '#ef4444', breachPriceStyle: 'dashed', breachPriceWidth: 1.5, breachPriceOpacity: 90, breachPriceText: 'Breach Price', breachPriceFontSize: 11, breachPriceShowLabel: true, breachPriceShowPrice: true, breachPriceLabelAlign: 'right',
      breachTradeLineEnabled: true, breachTradeColor: '#3b82f6', breachTradeStyle: 'dashed', breachTradeWidth: 1.5, breachTradeOpacity: 90, breachTradeText: 'Breach Trade', breachTradeFontSize: 11, breachTradeShowLabel: true, breachTradeShowPrice: true, breachTradeBoxDashedOutline: true,
      tradeAlertsEnabled: true, stopOutAlertEnabled: true, profitTargetAlertEnabled: true, tradeAlertVoiceEnabled: true, tradeAlertChimeEnabled: true, stopOutAlertTemplate: '', profitTargetAlertTemplate: '',
      priceAlertsEnabled: true, priceAlertVoiceEnabled: true, priceAlertChimeEnabled: true, priceAlertTemplate: '', priceAlertApproachTicks: 3, priceAlertRearmSeconds: 0, priceAlertColor: '#f59e0b', priceAlertLineStyle: 'dashed'
    }),
    normalizeChartPriceAlerts: () => [],
    normalizeHypernovaBaseSymbol: (s) => String(s || '').toUpperCase(),
    getGlobalCortexAlertVoiceLabel: () => 'Default',
    escapeHtml: (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  };
  vm.createContext(renderSandbox);
  vm.runInContext(renderBlock, renderSandbox);

  for (const firm of firmsFixture) {
    renderSandbox.selectedFirmId = firm.id;
    renderSandbox.selectedFirmSubTab = 'chart';
    const html = renderSandbox.renderPerpFirmsHtml();
    assert(html.includes('data-pf-subtab="chart"'), `${firm.id} must show Chart & Lines subtab`);
    assert(html.includes('id="vest-pf-ticket-tpsl-enabled"'), `${firm.id} must show Order-Ticket TP/SL master toggle`);
    assert(html.includes('id="vest-pf-ticket-tp-color"'), `${firm.id} must show TP color picker`);
    assert(html.includes('id="vest-pf-ticket-tp-style"'), `${firm.id} must show TP solid/dashed/dotted selector`);
    assert(html.includes('id="vest-pf-ticket-tp-width"'), `${firm.id} must show TP line thickness slider`);
    assert(html.includes('id="vest-pf-ticket-tp-box-dashed"'), `${firm.id} must show TP dashed outline toggle`);
    assert(html.includes('id="vest-pf-ticket-sl-color"'), `${firm.id} must show SL color picker`);
    assert(html.includes('id="vest-pf-ticket-sl-style"'), `${firm.id} must show SL solid/dashed/dotted selector`);
    assert(html.includes('id="vest-pf-ticket-sl-width"'), `${firm.id} must show SL line thickness slider`);
    assert(html.includes('id="vest-pf-ticket-sl-box-dashed"'), `${firm.id} must show SL dashed outline toggle`);
  }
  console.log('✓ Order-Ticket TP/SL Preview config normalization & all-network Settings UI (Vest, Hypernova, MFP, Kalshi) verified');
}

// ============================================================================
// PART 3: Feature 2 — Cross-Venue DOM Order-Ticket TP & SL Scraper VM Tests
// ============================================================================
{
  const scraperBlock = extractBlock(
    isolatedSrc,
    '// === ORDER-TICKET TP & SL PREVIEW SCRAPER (ALL NETWORKS) ===',
    '// === END ORDER-TICKET TP & SL PREVIEW SCRAPER (ALL NETWORKS) ==='
  );

  // Tiny DOM builder for realistic multi-venue order tickets
  function makeEl(tag, opts = {}) {
    const attrs = { ...(opts.attrs || {}) };
    if (opts.id) attrs.id = opts.id;
    if (opts.testId) attrs['data-testid'] = opts.testId;
    if (opts.className) attrs.class = opts.className;
    if (opts.ariaLabel) attrs['aria-label'] = opts.ariaLabel;
    if (opts.placeholder) attrs.placeholder = opts.placeholder;
    const el = {
      tagName: tag.toUpperCase(),
      id: opts.id || '',
      type: opts.type || (tag === 'input' ? 'text' : ''),
      name: opts.name || '',
      value: opts.value !== undefined ? String(opts.value) : '',
      checked: Boolean(opts.checked),
      className: opts.className || '',
      parentElement: null,
      children: [],
      _ownText: opts.text || '',
      getAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
      getBoundingClientRect() { return opts.hidden ? { width: 0, height: 0 } : { width: 120, height: 28 }; },
      get textContent() {
        return this._ownText + (this.children.length ? ' ' + this.children.map(c => c.textContent).join(' ') : '');
      },
      get innerText() { return this.textContent; },
      closest(sel) {
        const parts = String(sel || '').split(',').map(s => s.trim()).filter(Boolean);
        let cur = this;
        while (cur) {
          if (parts.some(p => matchesSimpleSelector(cur, p))) return cur;
          cur = cur.parentElement;
        }
        return null;
      },
      querySelectorAll(sel) {
        const out = [];
        const parts = sel.split(',').map(s => s.trim()).filter(Boolean);
        const walk = (node) => {
          for (const ch of node.children) {
            if (parts.some(p => matchesDescendantSelector(ch, p, node))) out.push(ch);
            walk(ch);
          }
        };
        walk(this);
        return out;
      },
      querySelector(sel) {
        return this.querySelectorAll(sel)[0] || null;
      }
    };
    if (Array.isArray(opts.children)) {
      for (const ch of opts.children) {
        ch.parentElement = el;
        el.children.push(ch);
      }
    }
    return el;
  }

  function matchesSimpleSelector(el, sel) {
    if (!el || !sel) return false;
    let rest = sel.trim();
    const tagMatch = rest.match(/^([a-z0-9]+)/i);
    if (tagMatch) {
      if (el.tagName !== tagMatch[1].toUpperCase()) return false;
      rest = rest.slice(tagMatch[0].length);
    }
    while (rest.length) {
      if (rest[0] === '#') {
        const m = rest.match(/^#([a-z0-9_-]+)/i);
        if (!m || el.id !== m[1]) return false;
        rest = rest.slice(m[0].length);
      } else if (rest[0] === '.') {
        const m = rest.match(/^\.([a-z0-9_-]+)/i);
        if (!m || !String(el.className || '').split(/\s+/).includes(m[1])) return false;
        rest = rest.slice(m[0].length);
      } else if (rest[0] === '[') {
        const m = rest.match(/^\[([a-z0-9_-]+)(?:(\^|\$|\*)?="([^"]*)")?\]/i);
        if (!m) return false;
        const val = el.getAttribute(m[1]);
        if (m[3] === undefined) {
          if (val === null) return false;
        } else if (m[2] === '^') {
          if (!val || !val.startsWith(m[3])) return false;
        } else if (m[2] === '$') {
          if (!val || !val.endsWith(m[3])) return false;
        } else if (m[2] === '*') {
          if (!val || !val.includes(m[3])) return false;
        } else {
          if (val !== m[3]) return false;
        }
        rest = rest.slice(m[0].length);
      } else {
        return false;
      }
    }
    return true;
  }

  function matchesDescendantSelector(el, sel, root) {
    const tokens = sel.trim().split(/\s+/);
    if (!matchesSimpleSelector(el, tokens[tokens.length - 1])) return false;
    let cur = el.parentElement;
    for (let i = tokens.length - 2; i >= 0; i--) {
      let found = false;
      while (cur && cur !== root.parentElement) {
        if (matchesSimpleSelector(cur, tokens[i])) { found = true; cur = cur.parentElement; break; }
        cur = cur.parentElement;
      }
      if (!found) return false;
    }
    return true;
  }

  const scraperCtx = {
    window: { getComputedStyle: () => ({ display: 'block', visibility: 'visible', opacity: '1' }) },
    document: { querySelector: () => null, querySelectorAll: () => [] },
    isTopWindow: true,
    isElementInsideCortexMobileUi: () => false,
    latestChartMarketTelemetry: { symbol: 'NVDA', livePrice: 154.0, updatedAt: Date.now() },
    getCurrentTopChartSymbolForFlatCheck: () => 'NVDA',
    normalizeHypernovaBaseSymbol: (s) => String(s || '').replace(/-USD$/i, '').toUpperCase(),
    normalizeOrderTicketTpSlPreviewConfig: (x) => x || { enabled: true },
    settings: { orderTicketTpSlPreview: { enabled: true } },
    postToMainWorlds: () => {},
    isExtensionValid: () => true,
    findActiveOrderTicketPanel: () => null
  };

  vm.runInNewContext(
    `${scraperBlock}
     this.scrapeLiveOrderTicketTpSlPreview = scrapeLiveOrderTicketTpSlPreview;
     this.scrapeOrderTicketTpSlFromContainer = scrapeOrderTicketTpSlFromContainer;
     this.detectOrderTicketSideAndContext = detectOrderTicketSideAndContext;`,
    scraperCtx
  );

  // Case A: Hypernova explicit TP/SL price inputs
  const hnPricePanel = makeEl('div', {
    children: [
      makeEl('button', { text: 'Long', attrs: { 'aria-selected': 'true' } }),
      makeEl('div', { text: 'TP/SL', children: [makeEl('input', { type: 'checkbox', checked: true })] }),
      makeEl('input', { testId: 'tpsl-tp-price-input', value: '162.50' }),
      makeEl('input', { testId: 'tpsl-sl-price-input', value: '148.25' })
    ]
  });
  const resHnPrice = scraperCtx.scrapeLiveOrderTicketTpSlPreview(hnPricePanel);
  assert.strictEqual(resHnPrice.tpPrice, 162.5);
  assert.strictEqual(resHnPrice.tpDecimals, 2);
  assert.strictEqual(resHnPrice.slPrice, 148.25);
  assert.strictEqual(resHnPrice.slDecimals, 2);

  // Case B: Hypernova compact inline screenshot rows ("TP | - _ % + | $157.08" & "SL | - _ % + | $152.46")
  const hnInlineRenderedPanel = makeEl('div', {
    children: [
      makeEl('span', { text: '4x' }),
      makeEl('button', { text: 'Long NVDA' }),
      makeEl('div', { text: 'TP/SL', children: [makeEl('input', { type: 'checkbox', checked: true })] }),
      makeEl('div', {
        children: [
          makeEl('span', { text: 'TP' }),
          makeEl('button', { text: '-' }),
          makeEl('div', { children: [makeEl('input', { value: '8' }), makeEl('span', { text: '%' })] }),
          makeEl('button', { text: '+' }),
          makeEl('span', { text: '$157.08' })
        ]
      }),
      makeEl('div', {
        children: [
          makeEl('span', { text: 'SL' }),
          makeEl('button', { text: '-' }),
          makeEl('div', { children: [makeEl('input', { value: '-4' }), makeEl('span', { text: '%' })] }),
          makeEl('button', { text: '+' }),
          makeEl('span', { text: '$152.46' })
        ]
      })
    ]
  });
  const resHnInlineRendered = scraperCtx.scrapeLiveOrderTicketTpSlPreview(hnInlineRenderedPanel);
  assert.strictEqual(resHnInlineRendered.tpPrice, 157.08, 'Must read exact rendered right-hand TP price');
  assert.strictEqual(resHnInlineRendered.slPrice, 152.46, 'Must read exact rendered right-hand SL price');

  // Case C: Hypernova inline screenshot rows while Amount = 0 (right side shows "--", must compute from ROE% / 4x leverage!)
  const hnInlineCalcPanel = makeEl('div', {
    children: [
      makeEl('span', { text: '4x' }),
      makeEl('button', { text: 'Long NVDA' }),
      makeEl('div', { text: 'TP/SL', children: [makeEl('input', { type: 'checkbox', checked: true })] }),
      makeEl('div', {
        children: [
          makeEl('span', { text: 'TP' }),
          makeEl('button', { text: '-' }),
          makeEl('div', { children: [makeEl('input', { value: '8' }), makeEl('span', { text: '%' })] }),
          makeEl('button', { text: '+' }),
          makeEl('span', { text: '--' })
        ]
      }),
      makeEl('div', {
        children: [
          makeEl('span', { text: 'SL' }),
          makeEl('button', { text: '-' }),
          makeEl('div', { children: [makeEl('input', { value: '-' }), makeEl('span', { text: '%' })] }),
          makeEl('button', { text: '+' }),
          makeEl('span', { text: '--' })
        ]
      })
    ]
  });
  const resHnInlineCalc = scraperCtx.scrapeLiveOrderTicketTpSlPreview(hnInlineCalcPanel);
  assert.strictEqual(resHnInlineCalc.tpPrice, 157.08, 'Must compute 154 * (1 + 8%/4) = 157.08 when right side is --');
  assert.strictEqual(resHnInlineCalc.slPrice, null, 'Empty sign "-" in SL input must NOT create a false SL pill');

  // Case D: Hypernova unchecked TP/SL checkbox clears preview cleanly
  const hnOffPanel = makeEl('div', {
    children: [
      makeEl('div', { text: 'TP/SL', children: [makeEl('input', { type: 'checkbox', checked: false })] })
    ]
  });
  const resHnOff = scraperCtx.scrapeLiveOrderTicketTpSlPreview(hnOffPanel);
  assert.strictEqual(resHnOff.tpPrice, null);
  assert.strictEqual(resHnOff.slPrice, null);

  // Case E: Vest Markets (At Price mode + toggled OFF)
  const vestPricePanel = makeEl('div', {
    children: [
      makeEl('button', { testId: 'tpsl-toggle', attrs: { role: 'checkbox', 'aria-checked': 'true', 'data-state': 'checked' } }),
      makeEl('button', { testId: 'tpsl-unit-price', attrs: { 'data-state': 'active' }, text: 'At Price' }),
      makeEl('button', { testId: 'tpsl-unit-pct', attrs: { 'data-state': 'inactive' }, text: 'In %' }),
      makeEl('input', { testId: 'tpsl-input-tp', value: '160.25' }),
      makeEl('input', { testId: 'tpsl-input-sl', value: '149.75' })
    ]
  });
  const resVestPrice = scraperCtx.scrapeLiveOrderTicketTpSlPreview(vestPricePanel);
  assert.strictEqual(resVestPrice.tpPrice, 160.25);
  assert.strictEqual(resVestPrice.slPrice, 149.75);

  // Case F: Vest Markets (In % mode using rendered w4 colon estimate "Long Est. fill price: $159.50 (+$24.50)")
  const vestPctPanel = makeEl('div', {
    className: 'bg-card vest-panel-managed',
    children: [
      makeEl('button', { testId: 'tpsl-toggle', attrs: { role: 'checkbox', 'aria-checked': 'true', 'data-state': 'checked' } }),
      makeEl('button', { testId: 'tpsl-unit-pct', attrs: { 'data-state': 'active' }, text: 'In %' }),
      makeEl('input', { testId: 'tpsl-input-tp', value: '10' }),
      makeEl('p', { testId: 'tpsl-est-tp-long', text: 'Long Est. fill price: $159.50 (+$24.50)' }),
      makeEl('input', { testId: 'tpsl-input-sl', value: '5' }),
      makeEl('p', { testId: 'tpsl-est-sl-long', text: 'Long Est. fill price: $150.10 (-$12.25)' })
    ]
  });
  const resVestPct = scraperCtx.scrapeLiveOrderTicketTpSlPreview(vestPctPanel);
  assert.strictEqual(resVestPct.tpPrice, 159.5, 'Must parse Vest w4 colon-formatted TP estimate price');
  assert.strictEqual(resVestPct.slPrice, 150.1, 'Must parse Vest w4 colon-formatted SL estimate price');

  // Case F2: Mid-typing trailing decimal dot ("155.") & collapsed pull-out drawer (.vest-cortex-oe-drawer with opacity: 0)
  const drawerPanel = makeEl('div', {
    className: 'trade-right-column vest-cortex-oe-drawer',
    children: [
      makeEl('input', { testId: 'tpsl-input-tp', value: '155.' }),
      makeEl('input', { testId: 'tpsl-input-sl', value: '145.50' })
    ]
  });
  const prevGetCS = scraperCtx.window.getComputedStyle;
  scraperCtx.window.getComputedStyle = () => ({ display: 'block', visibility: 'visible', opacity: '0' });
  const resDrawer = scraperCtx.scrapeLiveOrderTicketTpSlPreview(drawerPanel);
  scraperCtx.window.getComputedStyle = prevGetCS;
  assert.strictEqual(resDrawer.tpPrice, 155, 'Trailing dot mid-typing & collapsed pull-out drawer must still resolve TP');
  assert.strictEqual(resDrawer.slPrice, 145.5, 'Collapsed pull-out drawer must preserve SL preview');

  // Case F3: Verify isCortexOwnedElement() does NOT reject host panels tagged with .vest-cortex-oe-drawer / .vest-panel-managed
  const ownedFnBlock = extractBlock(
    isolatedSrc,
    'function isCortexOwnedElement(el)',
    'function detectOpenSiteModalOverlay()'
  );
  const ownedCtx = {};
  vm.runInNewContext(`${ownedFnBlock}\nthis.isCortexOwnedElement = isCortexOwnedElement;`, ownedCtx);
  assert.strictEqual(
    ownedCtx.isCortexOwnedElement({ nodeType: 1, id: '', className: 'trade-right-column vest-cortex-oe-drawer', closest: () => null }),
    false,
    'Host Order Entry drawer tagged with .vest-cortex-oe-drawer must NOT be rejected as Cortex-owned UI'
  );
  assert.strictEqual(
    ownedCtx.isCortexOwnedElement({ nodeType: 1, id: '', className: 'bg-card vest-panel-managed', closest: () => null }),
    false,
    'Host Order Form tagged with .vest-panel-managed must NOT be rejected as Cortex-owned UI'
  );
  assert.strictEqual(
    ownedCtx.isCortexOwnedElement({ nodeType: 1, id: 'vest-studio-settings-dialog', className: 'vest-tvs-overlay', closest: () => null }),
    true,
    'Real Cortex settings modal must still be classified as Cortex-owned UI'
  );

  // Case G: My Funded Perpetuals & Kalshi Pro direct price inputs
  const mfpPanel = makeEl('div', {
    children: [
      makeEl('input', { id: 'take-profit-price', value: '165.00' }),
      makeEl('input', { id: 'stop-loss-price', value: '145.50' })
    ]
  });
  const resMfp = scraperCtx.scrapeLiveOrderTicketTpSlPreview(mfpPanel);
  assert.strictEqual(resMfp.tpPrice, 165);
  assert.strictEqual(resMfp.slPrice, 145.5);

  const kalshiPanel = makeEl('div', {
    children: [
      makeEl('input', { id: 'perps-tpsl-tp-price', value: '68.400' }),
      makeEl('input', { id: 'perps-tpsl-sl-price', value: '61.200' })
    ]
  });
  const resKalshi = scraperCtx.scrapeLiveOrderTicketTpSlPreview(kalshiPanel);
  assert.strictEqual(resKalshi.tpPrice, 68.4);
  assert.strictEqual(resKalshi.tpDecimals, 3);
  assert.strictEqual(resKalshi.slPrice, 61.2);
  assert.strictEqual(resKalshi.slDecimals, 3);

  // Case H: My Funded Perpetuals — Trailing Stop Loss checked ("Starts at $51,639.92", Size = $10,000 USD, Est. Price $51,383.00, Fees 0.030%, Short BTC)
  const mfpTrailingPanel = makeEl('div', {
    children: [
      makeEl('button', { text: 'Sell / Short', attrs: { 'aria-pressed': 'true' } }),
      makeEl('div', {
        children: [
          makeEl('input', { ariaLabel: 'Size', value: '10000' }),
          makeEl('button', { ariaLabel: 'Size Denomination', attrs: { role: 'combobox' }, text: 'USD' })
        ]
      }),
      makeEl('div', { text: 'Take Profit / Stop Loss', children: [makeEl('input', { id: 'enable-tp-sl', type: 'checkbox', checked: true })] }),
      makeEl('input', { id: 'take-profit-price', value: '50100.00' }),
      makeEl('div', { text: 'Trailing stop loss', children: [makeEl('input', { id: 'stop-loss-trailing', type: 'checkbox', checked: true })] }),
      makeEl('div', {
        children: [
          makeEl('span', { text: 'Trail Distance' }),
          makeEl('span', { text: 'Starts at $51,639.92' }),
          makeEl('div', { children: [makeEl('input', { value: '.50' }), makeEl('span', { text: '%' })] })
        ]
      }),
      makeEl('div', { text: 'Estimated Price · $51,383.00 · Max Slippage · 1% · Fees · 0.030%' }),
      makeEl('button', { text: 'Sell / Short BTC' })
    ]
  });
  const resMfpTrail = scraperCtx.scrapeLiveOrderTicketTpSlPreview(mfpTrailingPanel);
  assert.strictEqual(resMfpTrail.tpPrice, 50100, 'Must still extract TP alongside Trailing Stop Loss');
  assert.strictEqual(resMfpTrail.slIsTrailing, true, 'Must flag slIsTrailing=true when Trailing stop loss is checked');
  assert.strictEqual(resMfpTrail.slPrice, 51639.92, 'Must extract exact Starts at price ($51,639.92)');
  assert.strictEqual(resMfpTrail.slDecimals, 2);
  // Loss math: (51639.92 - 51383.00) * (10000 / 51383.00) = $50.001 + fees (10000 + 10050.001) * 0.0003 = $6.015 => -$56.02
  assert.strictEqual(resMfpTrail.slEstLossUsd, -56.02, 'Must compute accurate estimated loss net of fees (-$56.02)');

  // Case H2: MFP Trailing Stop Loss with coin denomination (Size = 0.2 BTC)
  const mfpTrailingCoinPanel = makeEl('div', {
    children: [
      makeEl('button', { text: 'Sell / Short', attrs: { 'aria-pressed': 'true' } }),
      makeEl('div', {
        children: [
          makeEl('input', { ariaLabel: 'Size', value: '0.2' }),
          makeEl('button', { ariaLabel: 'Size Denomination', attrs: { role: 'combobox' }, text: 'BTC' })
        ]
      }),
      makeEl('div', { text: 'Trailing stop loss', children: [makeEl('input', { id: 'stop-loss-trailing', type: 'checkbox', checked: true })] }),
      makeEl('div', {
        children: [
          makeEl('span', { text: 'Trail Distance' }),
          makeEl('span', { text: 'Starts at $51,639.92' }),
          makeEl('div', { children: [makeEl('input', { value: '.50' }), makeEl('span', { text: '%' })] })
        ]
      }),
      makeEl('div', { text: 'Estimated Price · $51,383.00 · Fees · 0.030%' })
    ]
  });
  const resMfpTrailCoin = scraperCtx.scrapeLiveOrderTicketTpSlPreview(mfpTrailingCoinPanel);
  assert.strictEqual(resMfpTrailCoin.slIsTrailing, true);
  assert.strictEqual(resMfpTrailCoin.slPrice, 51639.92);
  // 256.92 * 0.2 = 51.384 + (10276.60 + 10327.984) * 0.0003 = 6.181 => -$57.57
  assert.strictEqual(resMfpTrailCoin.slEstLossUsd, -57.57, 'Must compute accurate coin-size estimated loss (-$57.57)');

  // Case H3: MFP Trailing Stop Loss unchecked clears trailing SL cleanly
  const mfpTrailingOffPanel = makeEl('div', {
    children: [
      makeEl('div', { text: 'Trailing stop loss', children: [makeEl('input', { id: 'stop-loss-trailing', type: 'checkbox', checked: false })] }),
      makeEl('input', { id: 'stop-loss-price', value: '' })
    ]
  });
  const resMfpTrailOff = scraperCtx.scrapeLiveOrderTicketTpSlPreview(mfpTrailingOffPanel);
  assert.strictEqual(resMfpTrailOff.slIsTrailing, false);
  assert.strictEqual(resMfpTrailOff.slPrice, null);

  // Case I1: Exact Hypernova Short inline TP/SL row reproduction (Long button has "order-panel-side-button-inactive",
  // Short button has role="radio" aria-checked="true", SL row has BOTH "-4.43 %" AND "$ 51888.8" direct price input)
  const prevSym = scraperCtx.getCurrentTopChartSymbolForFlatCheck;
  const prevTel = scraperCtx.latestChartMarketTelemetry;
  scraperCtx.getCurrentTopChartSymbolForFlatCheck = () => 'BTC';
  scraperCtx.latestChartMarketTelemetry = { symbol: 'BTC', livePrice: 51666.0, updatedAt: Date.now() };

  const hnShortDualSlPanel = makeEl('div', {
    children: [
      makeEl('span', { text: '10x' }),
      makeEl('div', {
        className: 'order-panel-side-toggle order-panel-side-toggle-short',
        attrs: { role: 'radiogroup', 'aria-label': 'Order side' },
        children: [
          makeEl('button', {
            testId: 'side-buy',
            className: 'order-panel-side-button order-panel-side-button-inactive active:scale-95',
            attrs: { role: 'radio', 'aria-checked': 'false' },
            text: 'Long'
          }),
          makeEl('button', {
            testId: 'side-sell',
            className: 'order-panel-side-button order-panel-side-button-active',
            attrs: { role: 'radio', 'aria-checked': 'true' },
            text: 'Short'
          })
        ]
      }),
      makeEl('div', { text: 'Amount 50.00 USD', children: [makeEl('input', { ariaLabel: 'Amount', value: '50.00' })] }),
      makeEl('div', { text: 'TP/SL', children: [makeEl('input', { type: 'checkbox', checked: true })] }),
      makeEl('div', {
        className: 'order-panel-tpsl-rows',
        children: [
          makeEl('div', {
            className: 'order-panel-tpsl-row',
            children: [
              makeEl('span', { className: 'order-panel-tpsl-row-label', text: 'TP' }),
              makeEl('div', {
                className: 'order-panel-tpsl-step',
                children: [
                  makeEl('button', { testId: 'tpsl-row-tp-step-down', text: '–' }),
                  makeEl('label', {
                    className: 'order-panel-tpsl-row-percent',
                    children: [
                      makeEl('input', { testId: 'tpsl-row-tp-percent-input', ariaLabel: 'take profit percent', value: '' }),
                      makeEl('span', { text: '%' })
                    ]
                  }),
                  makeEl('button', { testId: 'tpsl-row-tp-step-up', text: '+' })
                ]
              }),
              makeEl('label', {
                className: 'order-panel-tpsl-row-price-field',
                children: [
                  makeEl('input', { testId: 'tpsl-row-tp-price-input', ariaLabel: 'take profit price', value: '' })
                ]
              })
            ]
          }),
          makeEl('div', {
            className: 'order-panel-tpsl-row',
            children: [
              makeEl('span', { className: 'order-panel-tpsl-row-label', text: 'SL' }),
              makeEl('div', {
                className: 'order-panel-tpsl-step',
                children: [
                  makeEl('button', { testId: 'tpsl-row-sl-step-down', text: '–' }),
                  makeEl('label', {
                    className: 'order-panel-tpsl-row-percent',
                    children: [
                      makeEl('input', { testId: 'tpsl-row-sl-percent-input', ariaLabel: 'stop loss percent', value: '-4.43' }),
                      makeEl('span', { text: '%' })
                    ]
                  }),
                  makeEl('button', { testId: 'tpsl-row-sl-step-up', text: '+' })
                ]
              }),
              makeEl('label', {
                className: 'order-panel-tpsl-row-price-field',
                children: [
                  makeEl('span', { testId: 'tpsl-row-sl-currency', text: '$' }),
                  makeEl('input', { testId: 'tpsl-row-sl-price-input', ariaLabel: 'stop loss price', value: '51888.8' })
                ]
              })
            ]
          })
        ]
      }),
      makeEl('div', {
        className: 'order-panel-rr-summary',
        children: [
          makeEl('span', { text: 'Risk $' }),
          makeEl('input', { testId: 'rr-risk-input', value: '0.22' })
        ]
      }),
      makeEl('button', {
        testId: 'place-order-button',
        className: 'order-panel-submit-button order-panel-submit-button-short',
        text: 'Short BTC'
      })
    ]
  });
  const resHnShortDual = scraperCtx.scrapeLiveOrderTicketTpSlPreview(hnShortDualSlPanel);
  assert.strictEqual(resHnShortDual.side, 'short', 'Must detect Hypernova Short side despite "inactive" class on Long button');
  assert.strictEqual(resHnShortDual.slPrice, 51888.8, 'Must use exact typed SL price $51888.8 instead of recomputing $51437.1 below entry');
  assert.strictEqual(resHnShortDual.slDecimals, 1);
  assert.strictEqual(resHnShortDual.tpPrice, null, 'Empty TP and Risk $0.22 must NOT produce a fake TP pill');

  // Case I2: Hypernova Short inline row with ONLY -4.43% filled (price field blank) must compute ABOVE entry (> 51666)
  const hnShortPctOnlyPanel = makeEl('div', {
    children: [
      makeEl('span', { text: '10x' }),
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
      makeEl('div', { text: 'TP/SL', children: [makeEl('input', { type: 'checkbox', checked: true })] }),
      makeEl('div', {
        className: 'order-panel-tpsl-row',
        children: [
          makeEl('span', { text: 'SL' }),
          makeEl('button', { text: '–' }),
          makeEl('label', { children: [makeEl('input', { testId: 'tpsl-row-sl-percent-input', ariaLabel: 'stop loss percent', value: '-4.43' }), makeEl('span', { text: '%' })] }),
          makeEl('button', { text: '+' }),
          makeEl('label', { children: [makeEl('input', { testId: 'tpsl-row-sl-price-input', ariaLabel: 'stop loss price', value: '' })] })
        ]
      }),
      makeEl('button', { testId: 'place-order-button', className: 'order-panel-submit-button-short', text: 'Short BTC' })
    ]
  });
  const resHnShortPctOnly = scraperCtx.scrapeLiveOrderTicketTpSlPreview(hnShortPctOnlyPanel);
  assert.strictEqual(resHnShortPctOnly.side, 'short', 'Must detect Short side on %-only fallback');
  assert(resHnShortPctOnly.slPrice > 51666, `Short SL from -4.43% must be ABOVE entry 51666, got ${resHnShortPctOnly.slPrice}`);
  assert.strictEqual(resHnShortPctOnly.slPrice, 51894.9, '51666 * (1 + 0.0443 / 10) = 51894.9');

  // Case I3: Generic venue inline row (no known data-testids) with BOTH "% stepper" and "$ price" inputs in the same rowEl
  // plus Tailwind "active:scale-95" class on the inactive Long button (tests Priority B directly!)
  const genericDualRowPanel = makeEl('div', {
    children: [
      makeEl('span', { text: '10x' }),
      makeEl('button', { className: 'btn-tab active:scale-95', text: 'Long' }),
      makeEl('button', { className: 'btn-tab is-active', text: 'Short' }),
      makeEl('div', { text: 'TP/SL', children: [makeEl('input', { type: 'checkbox', checked: true })] }),
      makeEl('div', {
        children: [
          makeEl('span', { text: 'SL' }),
          makeEl('button', { text: '-' }),
          makeEl('div', { children: [makeEl('input', { value: '-4.43' }), makeEl('span', { text: '%' })] }),
          makeEl('button', { text: '+' }),
          makeEl('div', { children: [makeEl('span', { text: '$' }), makeEl('input', { value: '51888.8' })] })
        ]
      }),
      makeEl('button', { text: 'Short BTC' })
    ]
  });
  const resGenericDual = scraperCtx.scrapeLiveOrderTicketTpSlPreview(genericDualRowPanel);
  assert.strictEqual(resGenericDual.side, 'short', 'Tailwind active:scale-95 on inactive Long must NOT override active Short');
  assert.strictEqual(resGenericDual.slPrice, 51888.8, 'Priority B must prefer sibling "$ 51888.8" direct price input over "-4.43 %" stepper');

  // Case I4: findStopLossInput() must return Hypernova's SL price input ("51888.8"), NEVER the SL percent input ("-4.43")
  const findSlFnBlock = extractBlock(
    isolatedSrc,
    'function findStopLossInput(panel)',
    'function roundStopPrice('
  );
  const findSlCtx = { Array, String, Boolean };
  vm.runInNewContext(`${findSlFnBlock}\nthis.findStopLossInput = findStopLossInput;`, findSlCtx);
  const foundSlInp = findSlCtx.findStopLossInput(hnShortDualSlPanel);
  assert.ok(foundSlInp, 'findStopLossInput must locate Hypernova inline SL price input');
  assert.strictEqual(foundSlInp.value, '51888.8', 'findStopLossInput must select price input (51888.8), NOT percent input (-4.43)');

  scraperCtx.getCurrentTopChartSymbolForFlatCheck = prevSym;
  scraperCtx.latestChartMarketTelemetry = prevTel;

  console.log('✓ Cross-venue order-ticket TP/SL scraping (Hypernova, Vest, MFP including Trailing Stop Loss, Kalshi) verified');
}

// ============================================================================
// PART 4: Feature 2 — Main-World Canvas Renderer (Dotted Line + Dashed Pill + Custom Styling + Anti-Overlap)
// ============================================================================
{
  const previewBlock = extractBlock(
    mainSrc,
    '// === ORDER-TICKET TP & SL PREVIEW LINES & DASHED-OUTLINE PILLS (ALL NETWORKS) ===',
    '// === END ORDER-TICKET TP & SL PREVIEW LINES & DASHED-OUTLINE PILLS ==='
  );

  // Also check that boot gates include orderTicketTpSlPreviewActive / hasActiveOrderTicketTpSlPreview
  assert.strictEqual(mainSrc.includes('const orderTicketTpSlPreviewActive = hasActiveOrderTicketTpSlPreview();'), true, 'renderIctSessionIndicators must compute orderTicketTpSlPreviewActive');
  assert.strictEqual(mainSrc.includes('!orderTicketTpSlPreviewActive'), true, 'Render loop early-exit gates must include !orderTicketTpSlPreviewActive');
  assert.strictEqual(mainSrc.includes('hasActiveOrderTicketTpSlPreview() ||'), true, 'Boot polling loop must check hasActiveOrderTicketTpSlPreview()');
  assert.strictEqual(mainSrc.includes('renderOrderTicketTpSlPreviewLines('), true, 'Render loop must invoke renderOrderTicketTpSlPreviewLines for all networks');

  const mainCtx = {
    window: { top: { innerWidth: 1440 }, matchMedia: () => ({ matches: false }) },
    currentSettings: {},
    normalizeHypernovaMainSymbol: (s) => String(s || '').replace(/-USD$/i, '').toUpperCase(),
    hypernovaHexToRgba: (hex, op) => `${hex}@${op}`,
    formatHypernovaDisplayPrice: (p) => Number(p).toFixed(2)
  };
  vm.runInNewContext(
    `${previewBlock}
     this.setLive = (v) => { liveOrderTicketTpSlPreview = v; };
     this.getOrderTicketTpSlPreviewConfig = getOrderTicketTpSlPreviewConfig;
     this.hasActiveOrderTicketTpSlPreview = hasActiveOrderTicketTpSlPreview;
     this.renderOrderTicketTpSlPreviewLines = renderOrderTicketTpSlPreviewLines;`,
    mainCtx
  );

  function createMockCanvasCtx() {
    const ops = [];
    let curDash = [];
    const ctx = {
      strokeStyle: '',
      fillStyle: '',
      lineWidth: 1,
      globalAlpha: 1,
      font: '',
      textBaseline: 'alphabetic',
      shadowColor: '',
      shadowBlur: 0,
      save() {},
      restore() {},
      setLineDash(d) { curDash = Array.from(d || []); },
      beginPath() { this._pathKind = null; },
      moveTo(x, y) { this._pathKind = 'line'; this._y = y; },
      lineTo() {},
      roundRect(x, y, w, h) { this._pathKind = 'pill'; this._rect = { x, y, w, h }; },
      arc(x, y, r) { this._pathKind = 'dot'; this._dot = { x, y, r }; },
      stroke() {
        ops.push({
          type: 'stroke',
          pathKind: this._pathKind,
          dash: curDash.slice(),
          strokeStyle: this.strokeStyle,
          lineWidth: this.lineWidth,
          y: this._y,
          rect: this._rect
        });
      },
      fill() {
        ops.push({ type: 'fill', pathKind: this._pathKind, fillStyle: this.fillStyle });
      },
      measureText(str) { return { width: str.length * 6.5 }; },
      fillText(str, x, y) { ops.push({ type: 'text', text: str, x, y }); },
      _ops: ops
    };
    return ctx;
  }

  // Price -> Y linear mapper (170 -> y=0, 130 -> y=400; 10px per $1)
  const priceToY = (p) => (170 - p) * 10;

  // 4a. Default styling: Green TP + Red SL, dotted lines [2, 4], dashed pill outlines [4, 3]
  mainCtx.setLive({ symbol: 'NVDA', tpPrice: 160, tpDecimals: 2, slPrice: 150, slDecimals: 2, side: 'long', tpslEnabled: true });
  assert.strictEqual(mainCtx.hasActiveOrderTicketTpSlPreview('NVDA-USD'), true, 'Must activate for matching symbol across any network');
  assert.strictEqual(mainCtx.hasActiveOrderTicketTpSlPreview('DEFAULT'), true, 'Must NOT drop preview when chart symbolKey is still DEFAULT');
  assert.strictEqual(mainCtx.hasActiveOrderTicketTpSlPreview('BTC-USD'), false, 'Must ignore mismatched symbol');

  // Verify real normalizeHypernovaMainSymbol strips Vest "Perpetual Future" cleanly
  const realNormSymBlock = extractBlock(
    mainSrc,
    'function normalizeHypernovaMainSymbol(raw)',
    'function formatHypernovaDisplayPrice('
  );
  const symNormCtx = {};
  vm.runInNewContext(`${realNormSymBlock}\nthis.normalizeHypernovaMainSymbol = normalizeHypernovaMainSymbol;`, symNormCtx);
  assert.strictEqual(symNormCtx.normalizeHypernovaMainSymbol('NVDA Perpetual Future'), 'NVDA', 'Must normalize Vest "NVDA Perpetual Future" to NVDA');
  assert.strictEqual(symNormCtx.normalizeHypernovaMainSymbol('NVDA-USD-PERP'), 'NVDA', 'Must normalize Vest "NVDA-USD-PERP" to NVDA');

  const c1 = createMockCanvasCtx();
  const rects1 = mainCtx.renderOrderTicketTpSlPreviewLines(c1, 'NVDA-USD', priceToY, 900, 400, []);
  assert.strictEqual(rects1.length, 2, 'Should render both TP and SL pills');

  const lineStrokes1 = c1._ops.filter(o => o.type === 'stroke' && o.pathKind === 'line');
  const pillStrokes1 = c1._ops.filter(o => o.type === 'stroke' && o.pathKind === 'pill');
  const texts1 = c1._ops.filter(o => o.type === 'text').map(o => o.text);
  assert.strictEqual(lineStrokes1.length, 2);
  assert.deepStrictEqual(lineStrokes1[0].dash, [2, 4], 'Default TP line must be dotted [2, 4]');
  assert.strictEqual(lineStrokes1[0].strokeStyle, '#22c55e@90', 'Default TP line must be green');
  assert.deepStrictEqual(lineStrokes1[1].dash, [2, 4], 'Default SL line must be dotted [2, 4]');
  assert.strictEqual(lineStrokes1[1].strokeStyle, '#ef4444@90', 'Default SL line must be red');
  assert.strictEqual(pillStrokes1.length, 2);
  assert.deepStrictEqual(pillStrokes1[0].dash, [4, 3], 'Default TP pill must have dashed outline [4, 3]');
  assert.strictEqual(pillStrokes1[0].strokeStyle, '#22c55e');
  assert.deepStrictEqual(pillStrokes1[1].dash, [4, 3], 'Default SL pill must have dashed outline [4, 3]');
  assert.strictEqual(pillStrokes1[1].strokeStyle, '#ef4444');
  assert.strictEqual(texts1[0], 'Take Profit · $160.00');
  assert.strictEqual(texts1[1], 'Stop Loss · $150.00');

  // 4b. Custom colors, line widths, solid/dashed styles, solid pill outline toggle
  mainCtx.currentSettings.orderTicketTpSlPreview = {
    enabled: true,
    tpColor: '#a855f7',
    tpLineStyle: 'solid',
    tpLineWidth: 3.5,
    tpBoxDashedOutline: false,
    slColor: '#f59e0b',
    slLineStyle: 'dashed',
    slLineWidth: 2.5,
    slBoxDashedOutline: true
  };
  const c2 = createMockCanvasCtx();
  mainCtx.renderOrderTicketTpSlPreviewLines(c2, 'NVDA', priceToY, 900, 400, []);
  const lineStrokes2 = c2._ops.filter(o => o.type === 'stroke' && o.pathKind === 'line');
  const pillStrokes2 = c2._ops.filter(o => o.type === 'stroke' && o.pathKind === 'pill');
  assert.deepStrictEqual(lineStrokes2[0].dash, [], 'Custom solid TP line must use empty dash []');
  assert.strictEqual(lineStrokes2[0].lineWidth, 3.5);
  assert.strictEqual(lineStrokes2[0].strokeStyle, '#a855f7@90');
  assert.deepStrictEqual(pillStrokes2[0].dash, [], 'TP pill with boxDashedOutline=false must use solid outline []');
  assert.deepStrictEqual(lineStrokes2[1].dash, [7, 5], 'Custom dashed SL line must use [7, 5]');
  assert.strictEqual(lineStrokes2[1].lineWidth, 2.5);
  assert.strictEqual(lineStrokes2[1].strokeStyle, '#f59e0b@90');
  assert.deepStrictEqual(pillStrokes2[1].dash, [4, 3]);

  // 4c. Off-screen clamping & smart anti-overlap nudging against Current Price pill
  mainCtx.currentSettings.orderTicketTpSlPreview = { enabled: true };
  mainCtx.setLive({ symbol: 'NVDA', tpPrice: 185, tpDecimals: 2, slPrice: 150, slDecimals: 2, side: 'long', tpslEnabled: true });
  const c3 = createMockCanvasCtx();
  const fakeCurrentPricePill = { x: 750, y: 190, w: 140, h: 20 }; // sits right at y=200 (price=150)
  const rects3 = mainCtx.renderOrderTicketTpSlPreviewLines(c3, 'NVDA', priceToY, 900, 400, [fakeCurrentPricePill]);
  const texts3 = c3._ops.filter(o => o.type === 'text').map(o => o.text);
  assert.strictEqual(texts3[0], '▲ Above chart · Take Profit · $185.00', 'Off-screen TP above viewport must clamp with ▲ Above chart');
  const slRect = rects3.find(r => r.kind === 'sl');
  const overlapsCurrent = slRect.y < (fakeCurrentPricePill.y + fakeCurrentPricePill.h + 3) && (slRect.y + slRect.h + 3) > fakeCurrentPricePill.y;
  assert.strictEqual(overlapsCurrent, false, 'SL preview pill must nudge cleanly to avoid colliding with Current Price pill');

  // 4d. MFP Trailing Stop Loss pill renders dotted line [2, 4], dashed outline [4, 3], "Trailing Stop Loss", formatted price & estimated loss
  mainCtx.currentSettings.orderTicketTpSlPreview = { enabled: true };
  mainCtx.setLive({
    symbol: 'BTC',
    tpPrice: null,
    slPrice: 51639.92,
    slDecimals: 2,
    slIsTrailing: true,
    slEstLossUsd: -56.02,
    side: 'short',
    tpslEnabled: true
  });
  const btcPriceToY = (p) => (52000 - p) * 0.4;
  const c4 = createMockCanvasCtx();
  mainCtx.renderOrderTicketTpSlPreviewLines(c4, 'BTC-USD', btcPriceToY, 900, 400, []);
  const lineStrokes4 = c4._ops.filter(o => o.type === 'stroke' && o.pathKind === 'line');
  const pillStrokes4 = c4._ops.filter(o => o.type === 'stroke' && o.pathKind === 'pill');
  const texts4 = c4._ops.filter(o => o.type === 'text').map(o => o.text);
  assert.deepStrictEqual(lineStrokes4[0].dash, [2, 4], 'Trailing SL line must be dotted [2, 4]');
  assert.deepStrictEqual(pillStrokes4[0].dash, [4, 3], 'Trailing SL pill must have dashed outline [4, 3]');
  assert.strictEqual(texts4[0], 'Trailing Stop Loss · $51,639.92 · Est. -$56.02', 'Pill must show Trailing Stop Loss, Starts at price, and estimated loss');

  // Live fallback est. loss calculation in Main World using latestChartMarketPrice when slEstLossUsd is null
  mainCtx.latestChartMarketPrice = 51383;
  mainCtx.setLive({
    symbol: 'BTC',
    tpPrice: null,
    slPrice: 51639.92,
    slDecimals: 2,
    slIsTrailing: true,
    slEstLossUsd: null,
    slTrailNotionalUsd: 10000,
    slTrailFeeRate: 0.0003,
    side: 'short',
    tpslEnabled: true
  });
  const c5 = createMockCanvasCtx();
  mainCtx.renderOrderTicketTpSlPreviewLines(c5, 'BTC', btcPriceToY, 900, 400, []);
  const texts5 = c5._ops.filter(o => o.type === 'text').map(o => o.text);
  assert.strictEqual(
    texts5[0],
    'Trailing Stop Loss · $51,639.92 · Est. -$56.02 · 256.92 pts · 2,569 ticks',
    'Main World live fallback must compute estimated loss plus points and ticks from latestChartMarketPrice'
  );

  // 4e. Cross-instrument guard: BTC order-ticket SL ($51,756) MUST NEVER render on NVDA ($144) or ETH ($2,500) even if symbol is DEFAULT or empty!
  mainCtx.latestChartMarketPrice = 144;
  mainCtx.setLive({ symbol: '', tpPrice: 53000, slPrice: 51756, side: 'long', tpslEnabled: true });
  assert.strictEqual(mainCtx.hasActiveOrderTicketTpSlPreview('NVDA'), false, 'BTC order-ticket TP/SL ($51,756) must NEVER render on NVDA ($144) even when snap.symbol is empty');
  assert.strictEqual(mainCtx.hasActiveOrderTicketTpSlPreview('DEFAULT'), false, 'BTC order-ticket TP/SL ($51,756) must NEVER render on DEFAULT chart when livePrice is $144');
  const c6 = createMockCanvasCtx();
  const rects6 = mainCtx.renderOrderTicketTpSlPreviewLines(c6, 'NVDA', priceToY, 900, 400, []);
  assert.strictEqual(rects6.length, 0, 'Must draw zero pills when preview price scale does not match current instrument');
  mainCtx.latestChartMarketPrice = 51383;

  console.log('✓ Main-World canvas renderer (dotted/dashed/solid lines, dashed pill outlines, MFP Trailing Stop Loss + est. loss, clamping & anti-overlap) verified');
}

// ============================================================================
// PART 5: Ticks & Points on Order-Ticket Previews, Active TP/SL Boxes, & Vest Markets Existing TP/SL Pills
// ============================================================================
{
  const previewAndVestBlock = extractBlock(
    mainSrc,
    '// === ORDER-TICKET TP & SL PREVIEW LINES & DASHED-OUTLINE PILLS (ALL NETWORKS) ===',
    '// === END VEST MARKETS EXISTING ACTIVE POSITION TP & SL TICKS/POINTS PILLS ==='
  );

  // Structural verification for active TP/SL floating boxes (Hypernova/MFP/Kalshi) + Vest Markets render/boot gates + fail price guard
  assert.strictEqual(mainSrc.includes('.vest-hn-tpsl-row-dist'), true, 'Active TP/SL box CSS & DOM must include points/ticks distance row');
  assert.strictEqual(mainSrc.includes('vest-hn-tpsl-pts'), true, 'Active TP/SL box must render points span');
  assert.strictEqual(mainSrc.includes('vest-hn-tpsl-ticks'), true, 'Active TP/SL box must render ticks span');
  assert.strictEqual(mainSrc.includes('const isVestActiveTpSlHost ='), true, 'Main render loop must enable Vest Markets existing TP/SL pills host flag');
  assert.strictEqual(mainSrc.includes('renderVestActiveTpSlPills('), true, 'Main render loop must render Vest Markets existing TP/SL ticks & points pills');
  assert.strictEqual(mainSrc.includes('|\\bfail\\s*price\\b'), true, 'extractNativeHypernovaChartLines must ignore Vest Est. fail price PositionLine');

  let mockTopWidth = 1440;
  const distCtx = {
    window: { top: { get innerWidth() { return mockTopWidth; } }, matchMedia: () => ({ matches: false }) },
    currentSettings: {},
    latestChartMarketPrice: 133.82,
    normalizeHypernovaMainSymbol: (s) => String(s || '').replace(/-(USD-)?PERP$/i, '').replace(/-USD$/i, '').toUpperCase(),
    hypernovaHexToRgba: (hex, op) => `${hex}@${op}`,
    formatHypernovaDisplayPrice: (p) => Number(p).toFixed(2)
  };
  vm.runInNewContext(
    `${previewAndVestBlock}
     this.setLive = (v) => { liveOrderTicketTpSlPreview = v; };
     this.inferEffectiveTickSizeFromBars = inferEffectiveTickSizeFromBars;
     this.resolveChartTickSizeForTpSl = resolveChartTickSizeForTpSl;
     this.computeTpSlPointsAndTicks = computeTpSlPointsAndTicks;
     this.formatTpSlPointsAndTicksLabel = formatTpSlPointsAndTicksLabel;
     this.renderOrderTicketTpSlPreviewLines = renderOrderTicketTpSlPreviewLines;
     this.parseVestNativeLegTag = parseVestNativeLegTag;
     this.collectVestActiveTpSlEntries = collectVestActiveTpSlEntries;
     this.renderVestActiveTpSlPills = renderVestActiveTpSlPills;`,
    distCtx
  );

  // 5a. Tick-size resolution & points/ticks formatting accuracy across stocks (2 & 3 decimals), crypto, singular/plural & custom tick override
  const nvdaSeries2Dec = { symbolInfo: () => ({ name: 'NVDA-PERP', minmov: 1, pricescale: 100 }) };
  const nvdaSeries3Dec = { symbolInfo: () => ({ name: 'NVDA-PERP', minmov: 1, pricescale: 1000 }) };
  const btcSeries1Dec = { symbolInfo: () => ({ name: 'BTC-PERP', minmov: 1, pricescale: 10 }) };
  const mfpBtcSeries2Dec = { symbolInfo: () => ({ name: 'BTC-USD', minmov: 1, pricescale: 100 }) };

  assert.strictEqual(distCtx.resolveChartTickSizeForTpSl(nvdaSeries2Dec, null, 133.82), 0.01);
  assert.strictEqual(distCtx.resolveChartTickSizeForTpSl(nvdaSeries3Dec, null, 133.825), 0.001);
  assert.strictEqual(distCtx.resolveChartTickSizeForTpSl(btcSeries1Dec, null, 51666), 0.1);

  // 5a-bar. Live bar-based tick refinement (fixes MFP BTC-USD pricescale=100 showing 6,800 ticks instead of 68 ticks for a $68 move!)
  const makeBars = (seq) => seq.map((c, idx) => ({
    timeSec: 1796490000 + idx * 60,
    open: c[0],
    high: c[1],
    low: c[2],
    close: c[3]
  }));

  // MFP BTC-USD (Hyperliquid): symbolInfo says pricescale=100 ($0.01) for ".00" axis display, but all candles trade in $1 ticks
  const mfpBtcBars = makeBars(Array.from({ length: 20 }, (_, i) => [43400 + i * 3, 43405 + i * 3, 43396 + i * 3, 43401 + i * 3]));
  const mfpBtcTick = distCtx.resolveChartTickSizeForTpSl(mfpBtcSeries2Dec, null, 43629, mfpBtcBars);
  assert.strictEqual(mfpBtcTick, 1, 'MFP BTC-USD integer Hyperliquid candles must refine tickSize from $0.01 to $1.00');
  const btc68 = distCtx.computeTpSlPointsAndTicks(43561, 43629, mfpBtcTick);
  assert.strictEqual(btc68.fullText, '68 pts · 68 ticks', 'BTC $43,629 -> $43,561 must show 68 pts · 68 ticks, NEVER 6,800 ticks');

  // Hypernova BTC/USD (pricescale=10 -> raw $0.1, integer candles) -> refines to $1
  assert.strictEqual(distCtx.resolveChartTickSizeForTpSl(btcSeries1Dec, null, 43629, mfpBtcBars), 1);

  // MFP ETH-USD (pricescale=100 -> raw $0.01, real Hyperliquid ETH candles move in $0.10 ticks)
  const ethBars = makeBars(Array.from({ length: 20 }, (_, i) => [
    Number((2450 + i * 0.3).toFixed(2)),
    Number((2450.5 + i * 0.3).toFixed(2)),
    Number((2449.7 + i * 0.3).toFixed(2)),
    Number((2450.1 + i * 0.3).toFixed(2))
  ]));
  assert.strictEqual(distCtx.resolveChartTickSizeForTpSl(mfpBtcSeries2Dec, null, 2450, ethBars), 0.1, 'ETH $0.10 candles on pricescale=100 must refine to 0.1');

  // NVDA-PERP true $0.01 candles must stay 0.01
  const nvdaCentBars = makeBars(Array.from({ length: 20 }, (_, i) => [
    Number((133.80 + i * 0.03).toFixed(2)),
    Number((133.84 + i * 0.03).toFixed(2)),
    Number((133.79 + i * 0.03).toFixed(2)),
    Number((133.81 + i * 0.03).toFixed(2))
  ]));
  assert.strictEqual(distCtx.resolveChartTickSizeForTpSl(nvdaSeries2Dec, null, 133.82, nvdaCentBars), 0.01);

  // Vest NVDA-PERP half-cent ($0.005) candles when pricescale=100 (raw $0.01) must step DOWN to 0.005
  const nvdaHalfCentBars = makeBars(Array.from({ length: 20 }, (_, i) => [
    Number((133.800 + i * 0.015).toFixed(3)),
    Number((133.825 + i * 0.015).toFixed(3)),
    Number((133.795 + i * 0.015).toFixed(3)),
    Number((133.815 + i * 0.015).toFixed(3))
  ]));
  assert.strictEqual(distCtx.resolveChartTickSizeForTpSl(nvdaSeries2Dec, null, 133.825, nvdaHalfCentBars), 0.005);

  // ES/NQ Futures ($0.25 ticks on pricescale=100)
  const esQuarterBars = makeBars(Array.from({ length: 20 }, (_, i) => [
    5950 + i * 0.5,
    5950.75 + i * 0.5,
    5949.75 + i * 0.5,
    5950.25 + i * 0.5
  ]));
  assert.strictEqual(distCtx.resolveChartTickSizeForTpSl(nvdaSeries2Dec, null, 5950, esQuarterBars), 0.25);

  // Tiny memecoin (1e-8 tick) must NOT be falsely coarsened
  const pepeSeries = { symbolInfo: () => ({ name: 'PEPE', minmov: 1, pricescale: 1e8 }) };
  const pepeBars = makeBars(Array.from({ length: 20 }, (_, i) => [
    Number((0.00001200 + i * 3e-8).toFixed(8)),
    Number((0.00001204 + i * 3e-8).toFixed(8)),
    Number((0.00001199 + i * 3e-8).toFixed(8)),
    Number((0.00001201 + i * 3e-8).toFixed(8))
  ]));
  assert.strictEqual(distCtx.resolveChartTickSizeForTpSl(pepeSeries, null, 0.000012, pepeBars), 1e-8);

  // Manual customTickSize always overrides bar inference (e.g. CME BTC $5 tick)
  distCtx.currentSettings = { autoTrail: { customTickSize: 5 } };
  assert.strictEqual(distCtx.resolveChartTickSizeForTpSl(mfpBtcSeries2Dec, null, 43629, mfpBtcBars), 5);
  distCtx.currentSettings = {};

  const m2 = distCtx.computeTpSlPointsAndTicks(135.82, 133.82, 0.01);
  assert.strictEqual(m2.points, 2);
  assert.strictEqual(m2.ticks, 200);
  assert.strictEqual(m2.fullText, '2 pts · 200 ticks');
  assert.strictEqual(m2.compactText, '2p · 200t');

  const m1pt = distCtx.computeTpSlPointsAndTicks(132.82, 133.82, 0.01);
  assert.strictEqual(m1pt.fullText, '1 pt · 100 ticks', 'Singular "1 pt" must be formatted cleanly');

  const m1tick = distCtx.computeTpSlPointsAndTicks(133.81, 133.82, 0.01);
  assert.strictEqual(m1tick.fullText, '0.01 pts · 1 tick', 'Singular "1 tick" must be formatted cleanly');

  const m3dec = distCtx.computeTpSlPointsAndTicks(132.575, 133.825, 0.001);
  assert.strictEqual(m3dec.points, 1.25);
  assert.strictEqual(m3dec.ticks, 1250);
  assert.strictEqual(m3dec.fullText, '1.25 pts · 1,250 ticks');

  distCtx.currentSettings = { autoTrail: { customTickSize: 0.25 } };
  assert.strictEqual(distCtx.resolveChartTickSizeForTpSl(nvdaSeries2Dec, null, 133.82), 0.25, 'Custom tick size setting must take precedence when > 0');
  distCtx.currentSettings = {};

  function makeCanvasCtx() {
    const ops = [];
    let dash = [];
    return {
      strokeStyle: '', fillStyle: '', lineWidth: 1, globalAlpha: 1, font: '', textBaseline: 'alphabetic', shadowColor: '', shadowBlur: 0,
      save() {}, restore() {},
      setLineDash(d) { dash = Array.from(d || []); },
      beginPath() { this._k = null; },
      moveTo(x, y) { this._k = 'line'; this._y = y; },
      lineTo() {},
      roundRect(x, y, w, h) { this._k = 'pill'; this._rect = { x, y, w, h }; },
      arc() { this._k = 'dot'; },
      stroke() { ops.push({ type: 'stroke', pathKind: this._k, dash: dash.slice(), strokeStyle: this.strokeStyle, rect: this._rect }); },
      fill() { ops.push({ type: 'fill', pathKind: this._k, fillStyle: this.fillStyle }); },
      measureText(str) { return { width: str.length * 6.5 }; },
      fillText(str, x, y) { ops.push({ type: 'text', text: str, x, y }); },
      _ops: ops
    };
  }
  const nvdaPriceToY = (p) => (140 - p) * 20;

  // 5b. Order-Ticket TP & SL Previews: Market uses live chart price; Limit locks to limitEntryPrice!
  distCtx.latestChartMarketPrice = 133.82;
  distCtx.setLive({ symbol: 'NVDA', tpPrice: 135.82, tpDecimals: 2, slPrice: 132.82, slDecimals: 2, side: 'long', tpslEnabled: true });
  const ocMarket = makeCanvasCtx();
  distCtx.renderOrderTicketTpSlPreviewLines(ocMarket, 'NVDA-PERP', nvdaPriceToY, 1000, 400, [], nvdaSeries2Dec);
  const marketTexts = ocMarket._ops.filter(o => o.type === 'text').map(o => o.text);
  assert.strictEqual(marketTexts[0], 'Take Profit · $135.82 · 2 pts · 200 ticks');
  assert.strictEqual(marketTexts[1], 'Stop Loss · $132.82 · 1 pt · 100 ticks');

  // Limit order at $134.00 while live price is $133.82 -> distances must measure from $134.00!
  distCtx.setLive({ symbol: 'NVDA', tpPrice: 136.50, tpDecimals: 2, slPrice: 133.50, slDecimals: 2, limitEntryPrice: 134.00, entryPrice: 134.00, side: 'long', tpslEnabled: true });
  const ocLimit = makeCanvasCtx();
  distCtx.renderOrderTicketTpSlPreviewLines(ocLimit, 'NVDA-PERP', nvdaPriceToY, 1000, 400, [], nvdaSeries2Dec);
  const limitTexts = ocLimit._ops.filter(o => o.type === 'text').map(o => o.text);
  assert.strictEqual(limitTexts[0], 'Take Profit · $136.50 · 2.5 pts · 250 ticks', 'Limit TP preview must compute points & ticks from limitEntryPrice');
  assert.strictEqual(limitTexts[1], 'Stop Loss · $133.50 · 0.5 pts · 50 ticks', 'Limit SL preview must compute points & ticks from limitEntryPrice');

  // 5c. Vest Markets Existing Active Position TP & SL Pills (native multi-leg, deduplication, DOM fallback, compact mobile & anti-overlap)
  assert.strictEqual(distCtx.parseVestNativeLegTag('tp', 'TP +$24.50'), 'TP');
  assert.strictEqual(distCtx.parseVestNativeLegTag('tp', 'TP 2 +$40.00'), 'TP 2');
  assert.strictEqual(distCtx.parseVestNativeLegTag('sl', 'SL 1 -$12.50'), 'SL 1');
  assert.strictEqual(distCtx.parseVestNativeLegTag('tp', 'TP LIMIT +$24.50'), 'TP Limit');

  const vestPosMulti = {
    symbol: 'NVDA',
    side: 'long',
    entryPrice: 133.825,
    tpPrice: 135.825,
    slPrice: 132.575,
    _nativeLines: {
      tpLines: [
        { price: 135.825, text: 'TP 1 +$20.00' },
        { price: 135.825, text: 'TP 1 LIMIT +$20.00' }, // duplicate trigger+limit at identical price -> deduplicate!
        { price: 137.325, text: 'TP 2 +$35.00' }
      ],
      slLines: [
        { price: 132.575, text: 'SL -$12.50' }
      ]
    }
  };
  const vcDesktop = makeCanvasCtx();
  const vestRects = distCtx.renderVestActiveTpSlPills(vcDesktop, 'NVDA-PERP', vestPosMulti, nvdaSeries3Dec, nvdaPriceToY, 1000, 400, []);
  assert.strictEqual(vestRects.length, 3, 'Must render 3 deduplicated pills (TP 1, TP 2, SL)');
  const vestTexts = vcDesktop._ops.filter(o => o.type === 'text').map(o => o.text);
  assert.strictEqual(vestTexts[0], 'TP 1 · 2 pts · 2,000 ticks');
  assert.strictEqual(vestTexts[1], 'TP 2 · 3.5 pts · 3,500 ticks');
  assert.strictEqual(vestTexts[2], 'SL · 1.25 pts · 1,250 ticks');
  const vestPillStrokes = vcDesktop._ops.filter(o => o.type === 'stroke' && o.pathKind === 'pill');
  assert.strictEqual(vestPillStrokes.length, 3);
  assert.deepStrictEqual(vestPillStrokes[0].dash, [], 'Vest existing TP/SL pills must use clean solid border distinct from dashed preview pills');

  // DOM fallback when native chart TP/SL lines are not present
  const vestPosDomOnly = { symbol: 'NVDA', side: 'long', entryPrice: 133.82, tpPrice: 135.82, slPrice: 132.82, _nativeLines: { tpLines: [], slLines: [] } };
  const vcDom = makeCanvasCtx();
  const domRects = distCtx.renderVestActiveTpSlPills(vcDom, 'NVDA-PERP', vestPosDomOnly, nvdaSeries2Dec, nvdaPriceToY, 1000, 400, []);
  const domTexts = vcDom._ops.filter(o => o.type === 'text').map(o => o.text);
  assert.strictEqual(domRects.length, 2);
  assert.strictEqual(domTexts[0], 'TP · 2 pts · 200 ticks');
  assert.strictEqual(domTexts[1], 'SL · 1 pt · 100 ticks');

  // Anti-overlap: Order-ticket preview at same price as Vest active TP pill nudges cleanly without colliding
  distCtx.setLive({ symbol: 'NVDA', tpPrice: 135.82, tpDecimals: 2, slPrice: null, side: 'long', tpslEnabled: true });
  const vcCombo = makeCanvasCtx();
  const previewOverVestRects = distCtx.renderOrderTicketTpSlPreviewLines(vcCombo, 'NVDA-PERP', nvdaPriceToY, 1000, 400, domRects, nvdaSeries2Dec);
  assert.strictEqual(previewOverVestRects.length, 1);
  const activeTpRect = domRects[0];
  const prevTpRect = previewOverVestRects[0];
  const collides = prevTpRect.y < (activeTpRect.y + activeTpRect.h + 3) && (prevTpRect.y + prevTpRect.h + 3) > activeTpRect.y;
  assert.strictEqual(collides, false, 'Order-ticket TP preview pill must nudge cleanly around Vest active TP pill');

  // Compact mobile format + off-screen clamping
  mockTopWidth = 390;
  const vestOffscreen = { symbol: 'NVDA', side: 'long', entryPrice: 133.82, tpPrice: 145.82, slPrice: 115.82, _nativeLines: { tpLines: [], slLines: [] } };
  const vcMobile = makeCanvasCtx();
  distCtx.renderVestActiveTpSlPills(vcMobile, 'NVDA-PERP', vestOffscreen, nvdaSeries2Dec, nvdaPriceToY, 370, 400, []);
  const mobileTexts = vcMobile._ops.filter(o => o.type === 'text').map(o => o.text);
  assert.strictEqual(mobileTexts[0], '▲ TP · 12p · 1,200t', 'Compact off-screen TP above chart must show ▲ compact ticks/points');
  assert.strictEqual(mobileTexts[1], '▼ SL · 18p · 1,800t', 'Compact off-screen SL below chart must show ▼ compact ticks/points');
  mockTopWidth = 1440;

  console.log('✓ Ticks & points on Order-Ticket TP/SL previews, Active TP/SL boxes, and Vest Markets existing TP/SL pills verified');
}

console.log('All Hypernova Chart-Click & Order-Ticket TP/SL Preview Tests Passed!');
