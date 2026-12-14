const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

console.log('Running Order Entry Slide-Out, Custom Color/Opacity, Progress Bar & Chart Range Bar Tests...');

const isolatedSrc = fs.readFileSync(path.join(__dirname, '..', 'content', 'content-isolated.js'), 'utf8');
const mainSrc = fs.readFileSync(path.join(__dirname, '..', 'content', 'content-main.js'), 'utf8');
const cssSrc = fs.readFileSync(path.join(__dirname, '..', 'content', 'template-bar.css'), 'utf8');

function extractRange(src, startMarker, endMarker) {
  const start = src.indexOf(startMarker);
  assert.ok(start >= 0, `Could not find start marker: ${startMarker}`);
  const end = src.indexOf(endMarker, start);
  assert.ok(end > start, `Could not find end marker: ${endMarker}`);
  return src.slice(start, end);
}

// =========================================================================
// 1. Firm Defaults & Normalization (all 4 venues)
// =========================================================================
{
  const defaultVisualsBlock = extractRange(isolatedSrc, 'const DEFAULT_HYPERNOVA_VISUALS =', 'const WORKSPACE_PANELS_SUPPORTED_FIRM_IDS =');
  const normFirmsBlock = extractRange(isolatedSrc, 'const WORKSPACE_PANELS_SUPPORTED_FIRM_IDS =', 'function getActivePerpFirm()');

  const ctx = {};
  vm.runInNewContext(
    `${defaultVisualsBlock}
     function normalizeHypernovaVisualsConfig(v) { return { ...(v || {}) }; }
     const CHART_VISUALS_SUPPORTED_FIRM_IDS = ['hypernova', 'myfundedperpetuals', 'kalshipro'];
     ${normFirmsBlock}
     this.WORKSPACE_PANELS_SUPPORTED_FIRM_IDS = WORKSPACE_PANELS_SUPPORTED_FIRM_IDS;
     this.DEFAULT_PERP_FIRMS = DEFAULT_PERP_FIRMS;
     this.normalizeOrderEntryHexColor = normalizeOrderEntryHexColor;
     this.normalizePerpFirmsConfig = normalizePerpFirmsConfig;`,
    ctx
  );

  assert.deepStrictEqual(
    Array.from(ctx.WORKSPACE_PANELS_SUPPORTED_FIRM_IDS),
    ['hypernova', 'myfundedperpetuals', 'goatfundedperpetuals', 'vestmarkets', 'kalshipro']
  );

  const normalized = ctx.normalizePerpFirmsConfig([
    {
      id: 'hypernova',
      orderEntryPulloutTab: true,
      orderEntryPulloutSide: 'right',
      orderEntryCustomStyleEnabled: true,
      orderEntryBgColor: '#1a2',
      orderEntryBgOpacity: 5,
      showAccountProgressBar: false
    },
    {
      id: 'vestmarkets',
      orderEntryPulloutSide: 'invalid-side',
      orderEntryBgColor: 'not-a-hex',
      orderEntryBgOpacity: 199
    }
  ]);

  const hn = normalized.find(f => f.id === 'hypernova');
  const vest = normalized.find(f => f.id === 'vestmarkets');
  const mfp = normalized.find(f => f.id === 'myfundedperpetuals');
  const kalshi = normalized.find(f => f.id === 'kalshipro');

  assert.strictEqual(hn.orderEntryPulloutTab, true);
  assert.strictEqual(hn.orderEntryPulloutSide, 'right');
  assert.strictEqual(hn.orderEntryCustomStyleEnabled, true);
  assert.strictEqual(hn.orderEntryBgColor, '#11aa22', '3-char hex must expand cleanly to 6-char hex');
  assert.strictEqual(hn.orderEntryBgOpacity, 15, 'Opacity below 15 must clamp to 15');
  assert.strictEqual(hn.showAccountProgressBar, false);

  assert.strictEqual(vest.orderEntryPulloutSide, 'left', 'Invalid side must default safely to left');
  assert.strictEqual(vest.orderEntryBgColor, '#0b111e', 'Invalid hex must fall back to #0b111e');
  assert.strictEqual(vest.orderEntryBgOpacity, 100, 'Opacity above 100 must clamp to 100');

  assert.strictEqual(mfp.orderEntryPulloutSide, 'left');
  assert.strictEqual(mfp.orderEntryBgOpacity, 92);
  assert.strictEqual(kalshi.orderEntryPulloutSide, 'left');
  assert.strictEqual(kalshi.orderEntryBgColor, '#0b111e');
  assert.strictEqual(kalshi.showTvBottomBar, true);
  console.log('✓ Firm config defaults & normalization (all 4 venues) verified');
}

// =========================================================================
// 2. Shared DOM Harness for Order Entry Styling, Progress Bar, Left/Right Slide-Out & Mobile Mode
// =========================================================================
function makeEl(tag, opts = {}) {
  const classes = new Set((opts.className || '').split(/\s+/).filter(Boolean));
  const attrs = { ...(opts.attrs || {}) };
  const styles = {};
  const listeners = {};
  const children = [];
  const el = {
    nodeType: 1,
    tagName: tag.toUpperCase(),
    id: opts.id || '',
    type: opts.type || '',
    disabled: Boolean(opts.disabled),
    isConnected: true,
    parentElement: null,
    children,
    _textContent: opts.textContent || '',
    _innerHTML: '',
    _rect: opts.rect || { top: 60, left: 0, width: 320, height: 600, bottom: 660, right: 320 },
    _clicked: 0,
    _dispatched: [],
    get textContent() {
      if (this._textContent) return this._textContent;
      return this.children.map(c => c.textContent).join(' ');
    },
    set textContent(v) { this._textContent = String(v); },
    get innerHTML() { return this._innerHTML; },
    set innerHTML(v) {
      this._innerHTML = String(v);
      // Parse minimal data-side spans & chevron for tab tests
      this.children.length = 0;
      if (this._innerHTML.includes('vest-hn-od-chevron')) {
        const buySpan = makeEl('span', { className: 'vest-hn-od-half vest-hn-od-buy', attrs: { 'data-side': 'buy' }, textContent: 'BUY' });
        const midSpan = makeEl('span', { className: 'vest-hn-od-mid' });
        const chevSpan = makeEl('span', { className: 'vest-hn-od-chevron', textContent: '›' });
        midSpan.appendChild(chevSpan);
        const sellSpan = makeEl('span', { className: 'vest-hn-od-half vest-hn-od-sell', attrs: { 'data-side': 'sell' }, textContent: 'SELL' });
        this.appendChild(buySpan);
        this.appendChild(midSpan);
        this.appendChild(sellSpan);
      }
    },
    get className() { return Array.from(classes).join(' '); },
    set className(v) {
      classes.clear();
      String(v || '').split(/\s+/).filter(Boolean).forEach(c => classes.add(c));
    },
    classList: {
      add: (...cs) => cs.forEach(c => classes.add(c)),
      remove: (...cs) => cs.forEach(c => classes.delete(c)),
      toggle: (c, f) => {
        const next = f === undefined ? !classes.has(c) : Boolean(f);
        if (next) classes.add(c); else classes.delete(c);
        return next;
      },
      contains: (c) => classes.has(c)
    },
    style: {
      setProperty: (k, v) => { styles[k] = v; },
      removeProperty: (k) => { delete styles[k]; },
      get top() { return styles.top || ''; },
      set top(v) { styles.top = v; },
      _map: styles
    },
    getAttribute: (k) => (k in attrs ? attrs[k] : null),
    setAttribute: (k, v) => { attrs[k] = String(v); },
    appendChild: (child) => {
      child.parentElement = el;
      children.push(child);
      return child;
    },
    remove: () => {
      if (el.parentElement) {
        const idx = el.parentElement.children.indexOf(el);
        if (idx >= 0) el.parentElement.children.splice(idx, 1);
        el.parentElement = null;
      }
      el.isConnected = false;
    },
    getBoundingClientRect: () => el._rect,
    addEventListener: (ev, fn) => { listeners[ev] = fn; },
    click: () => { el._clicked++; if (typeof opts.onClick === 'function') opts.onClick(el); },
    dispatchEvent: (ev) => { el._dispatched.push(ev); return true; },
    matches: (singleSel) => {
      const s = singleSel.trim();
      if (!s) return false;
      if (s === 'button') return el.tagName === 'BUTTON';
      if (s === 'aside') return el.tagName === 'ASIDE';
      if (s === 'form') return el.tagName === 'FORM';
      if (s === 'input:not([type="search"])') return el.tagName === 'INPUT' && el.type !== 'search';
      if (s.startsWith('.')) return classes.has(s.slice(1));
      if (s.startsWith('#')) return el.id === s.slice(1);
      const attrEq = s.match(/^([a-z]*)\[([a-z0-9-]+)(?:(\*)?="([^"]+)"(?:\s+i)?)?\]$/i);
      if (attrEq) {
        const [, tagPart, attrName, star, val] = attrEq;
        if (tagPart && el.tagName !== tagPart.toUpperCase()) return false;
        const actual = attrName === 'class' ? el.className : el.getAttribute(attrName);
        if (val === undefined) return actual !== null && actual !== undefined && (attrName !== 'class' || actual.length > 0);
        if (actual === null || actual === undefined) return false;
        return star ? String(actual).toLowerCase().includes(val.toLowerCase()) : String(actual).toLowerCase() === val.toLowerCase();
      }
      return false;
    },
    closest: (selectorList) => {
      const parts = selectorList.split(',').map(p => p.trim()).filter(Boolean);
      let cur = el;
      while (cur) {
        if (parts.some(p => cur.matches && cur.matches(p))) return cur;
        cur = cur.parentElement;
      }
      return null;
    },
    querySelectorAll: (selectorList) => {
      const parts = selectorList.split(',').map(p => p.trim()).filter(Boolean);
      const out = [];
      const walk = (node) => {
        for (const c of node.children) {
          if (parts.some(p => c.matches && c.matches(p))) out.push(c);
          walk(c);
        }
      };
      walk(el);
      return out;
    },
    querySelector: (selectorList) => el.querySelectorAll(selectorList)[0] || null,
    _listeners: listeners,
    _classes: classes
  };
  return el;
}

const parseNumBlock = extractRange(isolatedSrc, 'function parseHypernovaNumber(text)', 'function getHypernovaDecimalPlaces(text)');
const wsBlock = extractRange(
  isolatedSrc,
  'const HN_ORDER_DRAWER_TAB_ID =',
  'function ensureCortexTopBar()'
);

function createWorkspaceHarness(initialVw = 1440, initialVh = 900) {
  const body = makeEl('body', { rect: { top: 0, left: 0, width: initialVw, height: initialVh, bottom: initialVh, right: initialVw } });
  const rootClasses = new Set();
  const rootStyles = {};
  const ls = {};
  const winListeners = {};
  let activeFirm = null;
  let hostFirmId = 'hypernova';
  let vw = initialVw;
  let vh = initialVh;

  const doc = {
    body,
    documentElement: {
      classList: {
        add: (...cs) => cs.forEach(c => rootClasses.add(c)),
        remove: (...cs) => cs.forEach(c => rootClasses.delete(c)),
        toggle: (c, f) => {
          const next = f === undefined ? !rootClasses.has(c) : Boolean(f);
          if (next) rootClasses.add(c); else rootClasses.delete(c);
          return next;
        },
        contains: (c) => rootClasses.has(c)
      },
      style: {
        setProperty: (k, v) => { rootStyles[k] = v; },
        removeProperty: (k) => { delete rootStyles[k]; }
      }
    },
    createElement: (tag) => makeEl(tag),
    getElementById: (id) => body.querySelector(`#${id}`),
    querySelector: (sel) => {
      // Handle simple descendant selectors used by Hypernova (.trade-page .trade-grid etc.)
      if (sel.includes(' ') && !sel.includes(',')) {
        const parts = sel.trim().split(/\s+/);
        let cur = body;
        for (const p of parts) {
          cur = cur ? cur.querySelector(p) : null;
        }
        return cur;
      }
      const alts = sel.split(',').map(s => s.trim());
      for (const a of alts) {
        if (a.includes(' ')) {
          const parts = a.split(/\s+/);
          let cur = body;
          for (const p of parts) cur = cur ? cur.querySelector(p) : null;
          if (cur) return cur;
        } else {
          const found = body.querySelector(a);
          if (found) return found;
        }
      }
      return null;
    },
    querySelectorAll: (sel) => body.querySelectorAll(sel),
    addEventListener: () => {},
    dispatchEvent: () => true
  };

  const ctx = {
    isTopWindow: true,
    WORKSPACE_PANELS_SUPPORTED_FIRM_IDS: ['hypernova', 'myfundedperpetuals', 'vestmarkets', 'kalshipro'],
    Event: function (t) { this.type = t; },
    KeyboardEvent: function (t, init) { this.type = t; this.key = init && init.key; },
    setTimeout: () => 1,
    clearTimeout: () => {},
    setInterval: () => 1,
    requestAnimationFrame: (fn) => { fn(); return 1; },
    cancelAnimationFrame: () => {},
    getChartVisualsHostFirmId: () => hostFirmId,
    getActivePerpFirm: () => activeFirm,
    window: {
      get innerWidth() { return vw; },
      get innerHeight() { return vh; },
      getComputedStyle: () => ({ display: 'block', visibility: 'visible', opacity: '1' }),
      localStorage: {
        getItem: (k) => (k in ls ? ls[k] : null),
        setItem: (k, v) => { ls[k] = String(v); }
      },
      dispatchEvent: () => {},
      addEventListener: (ev, fn) => { winListeners[ev] = fn; },
      removeEventListener: (ev) => { delete winListeners[ev]; }
    },
    document: doc
  };

  vm.runInNewContext(
    `${parseNumBlock}
     ${wsBlock}
     this.applyHypernovaWorkspacePanelsLayout = applyHypernovaWorkspacePanelsLayout;
     this.setHypernovaOrderDrawerOpen = setHypernovaOrderDrawerOpen;
     this.resolveVenueWorkspaceDom = resolveVenueWorkspaceDom;
     this.findActiveMobileOrderEntrySheet = findActiveMobileOrderEntrySheet;
     this.selectOrderEntrySideTabSafely = selectOrderEntrySideTabSafely;
     this.syncTradingViewBottomBarFromTop = syncTradingViewBottomBarFromTop;`,
    ctx
  );

  return {
    ctx,
    body,
    doc,
    rootClasses,
    rootStyles,
    ls,
    winListeners,
    setFirm: (f) => { activeFirm = f; hostFirmId = f ? f.id : ''; },
    setViewport: (w, h) => { vw = w; vh = h; }
  };
}

// =========================================================================
// 3. Desktop Hypernova: Custom Color/Opacity, Progress Bar Hide, Left/Right Slide-Out & Horizontal Swipe
// =========================================================================
{
  const h = createWorkspaceHarness(1440, 900);
  const tradePage = makeEl('div', { className: 'trade-page' });
  const tradeGrid = makeEl('div', { className: 'trade-grid', rect: { top: 48, bottom: 866, left: 0, right: 1440, width: 1440, height: 818 } });
  const rightCol = makeEl('div', { className: 'trade-right-column', rect: { top: 48, bottom: 866, left: 1120, right: 1440, width: 320, height: 818 } });

  // Upper side selector tabs (Long / Short)
  const sideTabsRow = makeEl('div');
  const longTab = makeEl('button', { textContent: 'Long', rect: { top: 110, bottom: 142, left: 1130, right: 1270, width: 140, height: 32 } });
  const shortTab = makeEl('button', { textContent: 'Short', rect: { top: 110, bottom: 142, left: 1280, right: 1420, width: 140, height: 32 } });
  sideTabsRow.appendChild(longTab);
  sideTabsRow.appendChild(shortTab);
  rightCol.appendChild(sideTabsRow);

  // Portfolio summary with red/green progress meter + Account Value row
  const portfolioSummary = makeEl('div', { attrs: { 'data-testid': 'portfolio-summary' } });
  const acctValRow = makeEl('div', { attrs: { 'data-testid': 'account-value' }, textContent: '$4,852.34' });
  const meterBlock = makeEl('div', { rect: { top: 610, bottom: 668, left: 1130, right: 1420, width: 290, height: 58 } });
  const meterBar = makeEl('div', { rect: { top: 615, bottom: 625, left: 1130, right: 1420, width: 290, height: 10 } });
  const meterMarker = makeEl('div', { attrs: { 'data-testid': 'account-meter-marker' } });
  const meterBreach = makeEl('div', { attrs: { 'data-testid': 'meter-breach' }, textContent: '$4,850' });
  meterBar.appendChild(meterMarker);
  meterBlock.appendChild(meterBar);
  meterBlock.appendChild(meterBreach);
  portfolioSummary.appendChild(acctValRow);
  portfolioSummary.appendChild(meterBlock);
  rightCol.appendChild(portfolioSummary);

  tradeGrid.appendChild(rightCol);
  tradePage.appendChild(tradeGrid);
  h.body.appendChild(tradePage);

  // Apply dark custom color @ 80% opacity, hide progress bar, Left-edge slide-out
  h.setFirm({
    id: 'hypernova',
    enabled: true,
    showOrderBookColumn: true,
    orderEntryPulloutTab: true,
    orderEntryPulloutSide: 'left',
    orderEntryCustomStyleEnabled: true,
    orderEntryBgColor: '#0b111e',
    orderEntryBgOpacity: 80,
    showAccountProgressBar: false,
    showBottomTickerBar: true,
    showTvBottomBar: false
  });
  h.ctx.applyHypernovaWorkspacePanelsLayout();

  // Custom Order Entry Styling checks
  assert.strictEqual(h.rootClasses.has('vest-cortex-oe-custom-bg'), true);
  assert.strictEqual(h.rootClasses.has('vest-cortex-oe-custom-dark'), true);
  assert.strictEqual(h.rootClasses.has('vest-cortex-oe-custom-light'), false);
  assert.strictEqual(h.rootStyles['--vest-oe-custom-bg'], 'rgba(11, 17, 30, 0.8)');
  assert.strictEqual(h.rootStyles['--vest-oe-custom-blur'], '14px');
  assert.strictEqual(h.rootStyles['--vest-oe-custom-fg'], '#f1f5f9');

  // Switch to solid light background -> switches to light contrast & disables blur
  h.setFirm({
    id: 'hypernova',
    enabled: true,
    orderEntryPulloutTab: true,
    orderEntryPulloutSide: 'left',
    orderEntryCustomStyleEnabled: true,
    orderEntryBgColor: '#f8fafc',
    orderEntryBgOpacity: 100,
    showAccountProgressBar: false
  });
  h.ctx.applyHypernovaWorkspacePanelsLayout();
  assert.strictEqual(h.rootClasses.has('vest-cortex-oe-custom-light'), true);
  assert.strictEqual(h.rootClasses.has('vest-cortex-oe-custom-dark'), false);
  assert.strictEqual(h.rootStyles['--vest-oe-custom-blur'], '0px');
  assert.strictEqual(h.rootStyles['--vest-oe-custom-fg'], '#0f172a');

  // Progress bar hidden & desktop meter block tagged without tagging Account Value root
  assert.strictEqual(h.rootClasses.has('vest-hn-hide-progress-bar'), true);
  assert.strictEqual(meterBlock.classList.contains('vest-cortex-hn-progress-meter'), true, 'Desktop progress meter block must be tagged');
  assert.strictEqual(portfolioSummary.classList.contains('vest-cortex-hn-progress-meter'), false, 'Must NOT hide entire portfolio-summary container');

  // Left-edge half-green BUY / half-red SELL tab
  assert.strictEqual(h.rootClasses.has('vest-hn-order-drawer-enabled'), true);
  assert.strictEqual(h.rootClasses.has('vest-hn-order-drawer-left'), true);
  assert.strictEqual(h.rootClasses.has('vest-hn-order-drawer-right'), false);
  const tab = h.doc.getElementById('vest-hn-order-drawer-tab');
  assert.ok(tab, 'BUY/SELL pull-out tab must mount');
  assert.ok(tab.innerHTML.includes('vest-hn-od-buy') && tab.innerHTML.includes('BUY'), 'Tab must contain green BUY half');
  assert.ok(tab.innerHTML.includes('vest-hn-od-sell') && tab.innerHTML.includes('SELL'), 'Tab must contain red SELL half');
  assert.strictEqual(tab.querySelector('.vest-hn-od-chevron').textContent, '›', 'Left-edge closed chevron must point right');

  // Horizontal pull-out swipe RIGHT on the red SELL half -> opens drawer AND clicks Short tab
  const sellHalf = tab.querySelector('.vest-hn-od-sell');
  tab._rect = { top: 380, bottom: 504, left: 0, right: 30, width: 30, height: 124 };
  tab._listeners.pointerdown({ button: 0, pointerType: 'touch', clientX: 10, clientY: 480, target: sellHalf, stopPropagation: () => {} });
  h.winListeners.pointermove({ clientX: 48, clientY: 482 });
  h.winListeners.pointerup({ clientX: 54, clientY: 482, preventDefault: () => {} });
  assert.strictEqual(h.rootClasses.has('vest-hn-order-drawer-open'), true, 'Pulling Left tab right must open drawer');
  assert.strictEqual(shortTab._clicked, 1, 'Pulling from red SELL half must safely switch Hypernova side tab to Short');
  assert.strictEqual(longTab._clicked, 0);
  assert.strictEqual(tab.querySelector('.vest-hn-od-chevron').textContent, '‹', 'Left-edge open chevron must point left');

  // Vertical drag moves tab WITHOUT closing drawer
  tab._listeners.pointerdown({ button: 0, pointerType: 'mouse', clientX: 320, clientY: 440, target: tab, stopPropagation: () => {} });
  h.winListeners.pointermove({ clientX: 320, clientY: 510 });
  h.winListeners.pointerup({ clientX: 320, clientY: 510, preventDefault: () => {} });
  assert.strictEqual(h.rootClasses.has('vest-hn-order-drawer-open'), true, 'Vertical drag must NOT close drawer');
  assert.ok(Number(h.ls.__trading_cortex_hn_order_tab_y__) > 0.5, 'Vertical drag must persist new Y ratio');

  // Horizontal push-in swipe LEFT -> closes drawer
  tab._listeners.pointerdown({ button: 0, pointerType: 'touch', clientX: 325, clientY: 440, target: tab, stopPropagation: () => {} });
  h.winListeners.pointermove({ clientX: 280, clientY: 442 });
  h.winListeners.pointerup({ clientX: 270, clientY: 442, preventDefault: () => {} });
  assert.strictEqual(h.rootClasses.has('vest-hn-order-drawer-open'), false, 'Pushing Left tab back left must close drawer');

  // Switch to Right-edge mode -> flips classes & pull-left opens!
  h.setFirm({
    id: 'hypernova',
    enabled: true,
    orderEntryPulloutTab: true,
    orderEntryPulloutSide: 'right',
    orderEntryCustomStyleEnabled: false,
    showAccountProgressBar: true
  });
  h.ctx.applyHypernovaWorkspacePanelsLayout();
  assert.strictEqual(h.rootClasses.has('vest-cortex-oe-custom-bg'), false, 'Disabling custom styling must clear class');
  assert.strictEqual(h.rootStyles['--vest-oe-custom-bg'], undefined, 'Disabling custom styling must clear CSS var');
  assert.strictEqual(h.rootClasses.has('vest-hn-hide-progress-bar'), false, 'Re-enabling progress bar must clear hide class');
  assert.strictEqual(h.rootClasses.has('vest-hn-order-drawer-right'), true);
  assert.strictEqual(tab.classList.contains('is-right'), true);
  assert.strictEqual(tab.querySelector('.vest-hn-od-chevron').textContent, '‹');

  // Pull LEFT on Right-edge tab -> opens
  tab._listeners.pointerdown({ button: 0, pointerType: 'touch', clientX: 1425, clientY: 410, target: tab.querySelector('.vest-hn-od-buy'), stopPropagation: () => {} });
  h.winListeners.pointermove({ clientX: 1380, clientY: 412 });
  h.winListeners.pointerup({ clientX: 1370, clientY: 412, preventDefault: () => {} });
  assert.strictEqual(h.rootClasses.has('vest-hn-order-drawer-open'), true, 'Pulling Right tab left must open drawer');
  assert.strictEqual(longTab._clicked, 1, 'Pulling from green BUY half must select Long tab');

  // Immediate follow-up click right after pointerup (<320ms) MUST be deduped and NOT close it back!
  tab._listeners.click({ target: tab, clientY: 410, stopPropagation: () => {} });
  assert.strictEqual(h.rootClasses.has('vest-hn-order-drawer-open'), true, 'Follow-up click after pointerup must be deduped');

  // Fresh tab instance: plain native click event (without pointerup) MUST toggle open & closed!
  tab.remove();
  h.setFirm({
    id: 'hypernova',
    enabled: true,
    orderEntryPulloutTab: true,
    orderEntryPulloutSide: 'left',
    orderEntryCustomStyleEnabled: false,
    showAccountProgressBar: true
  });
  h.ctx.setHypernovaOrderDrawerOpen(false, true);
  h.ctx.applyHypernovaWorkspacePanelsLayout();
  const freshTab = h.doc.getElementById('vest-hn-order-drawer-tab');
  assert.ok(freshTab && freshTab.innerHTML.includes('vest-hn-od-slash'), 'Tab must render full-bleed angled SVG divider slash');
  freshTab._listeners.click({ target: freshTab.querySelector('.vest-hn-od-buy'), clientY: 410, stopPropagation: () => {} });
  assert.strictEqual(h.rootClasses.has('vest-hn-order-drawer-open'), true, 'Plain click on BUY/SELL tab must open drawer');
  freshTab._listeners.click({ target: freshTab, clientY: 410, stopPropagation: () => {} });
  assert.strictEqual(h.rootClasses.has('vest-hn-order-drawer-open'), false, 'Plain click on open BUY/SELL tab must close drawer');

  // Horizontal pull followed by pointercancel (iOS Safari left-edge cancel) MUST STILL open drawer!
  freshTab._rect = { top: 380, bottom: 512, left: 0, right: 30, width: 30, height: 132 };
  freshTab._listeners.pointerdown({ button: 0, pointerType: 'touch', clientX: 8, clientY: 420, target: freshTab.querySelector('.vest-hn-od-buy'), stopPropagation: () => {} });
  h.winListeners.pointermove({ clientX: 46, clientY: 422 });
  h.winListeners.pointercancel({});
  assert.strictEqual(h.rootClasses.has('vest-hn-order-drawer-open'), true, 'Horizontal pull ending in pointercancel must still open drawer');

  console.log('✓ Desktop Hypernova custom styling, progress bar hiding, Left/Right slide-out, native click & swipe gestures verified');
}

// =========================================================================
// 4. Live-Order Safety Guard: NEVER click submit or Vest lower-half execution buttons!
// =========================================================================
{
  const h = createWorkspaceHarness(1440, 900);
  const vestPanel = makeEl('div', { rect: { top: 50, bottom: 850, left: 1120, right: 1440, width: 320, height: 800 } });
  const bottomExecRow = makeEl('div');
  const vestBuyExec = makeEl('button', { textContent: 'Buy/Long', rect: { top: 680, bottom: 724, left: 1130, right: 1270, width: 140, height: 44 } });
  const vestSellExec = makeEl('button', { textContent: 'Sell/Short', rect: { top: 680, bottom: 724, left: 1280, right: 1420, width: 140, height: 44 } });
  bottomExecRow.appendChild(vestBuyExec);
  bottomExecRow.appendChild(vestSellExec);
  vestPanel.appendChild(bottomExecRow);

  const clickedBottom = h.ctx.selectOrderEntrySideTabSafely(vestPanel, 'buy');
  assert.strictEqual(clickedBottom, false, 'Must NEVER click lower-half execution buttons (Vest Buy/Long & Sell/Short)');
  assert.strictEqual(vestBuyExec._clicked, 0);
  assert.strictEqual(vestSellExec._clicked, 0);

  // Also never click <button type="submit"> even if in upper half!
  const submitPanel = makeEl('div', { rect: { top: 50, bottom: 850, left: 1120, right: 1440, width: 320, height: 800 } });
  const submitRow = makeEl('div');
  const subBuy = makeEl('button', { type: 'submit', textContent: 'Buy', rect: { top: 90, bottom: 120, left: 1130, right: 1270, width: 140, height: 30 } });
  const subSell = makeEl('button', { type: 'submit', textContent: 'Sell', rect: { top: 90, bottom: 120, left: 1280, right: 1420, width: 140, height: 30 } });
  submitRow.appendChild(subBuy);
  submitRow.appendChild(subSell);
  submitPanel.appendChild(submitRow);
  assert.strictEqual(h.ctx.selectOrderEntrySideTabSafely(submitPanel, 'sell'), false, 'Must NEVER click type="submit" buttons');
  assert.strictEqual(subBuy._clicked, 0);
  assert.strictEqual(subSell._clicked, 0);
  console.log('✓ Live-order safety guard (blocks submit & Vest lower-half execution buttons) verified');
}

// =========================================================================
// 5. Mobile Slide-Out Drawer & Mobile Order Sheet Tagging (Hypernova + Vest Markets)
// =========================================================================
{
  const h = createWorkspaceHarness(390, 844);
  const mobileDock = makeEl('div', { id: 'vest-cortex-mobile-dock', rect: { top: 0, bottom: 66, left: 0, right: 390, width: 390, height: 66 } });
  h.body.appendChild(mobileDock);

  // Mount Search Markets modal -> MUST be ignored by mobile order sheet detector!
  const searchMarketsModal = makeEl('div', {
    attrs: { role: 'dialog' },
    textContent: 'Search markets All Markets Crypto Stocks BTC ETH',
    rect: { top: 80, bottom: 720, left: 12, right: 378, width: 366, height: 640 }
  });
  const searchInput = makeEl('input', { type: 'search', attrs: { placeholder: 'Search markets' } });
  searchMarketsModal.appendChild(searchInput);
  h.body.appendChild(searchMarketsModal);

  // Hypernova mobile bottom Buy / Sell opener buttons
  let mountedSheet = null;
  let sheetCloseBtn = null;
  const openMobileSheet = () => {
    if (mountedSheet) return;
    mountedSheet = makeEl('div', {
      attrs: { role: 'dialog', 'data-slot': 'drawer-content' },
      textContent: 'Market Limit Amount Leverage Available Margin Long Short',
      rect: { top: 180, bottom: 844, left: 0, right: 390, width: 390, height: 664 }
    });
    const amtInput = makeEl('input', { type: 'text' });
    sheetCloseBtn = makeEl('button', {
      attrs: { 'aria-label': 'Close order sheet' },
      textContent: '×',
      onClick: () => {
        if (mountedSheet) {
          mountedSheet.remove();
          mountedSheet = null;
        }
      }
    });
    mountedSheet.appendChild(amtInput);
    mountedSheet.appendChild(sheetCloseBtn);
    h.body.appendChild(mountedSheet);
  };

  const buyOpener = makeEl('button', { textContent: '↗ Buy', rect: { top: 740, bottom: 786, left: 10, right: 190, width: 180, height: 46 }, onClick: openMobileSheet });
  const sellOpener = makeEl('button', { textContent: '↘ Sell', rect: { top: 740, bottom: 786, left: 200, right: 380, width: 180, height: 46 }, onClick: openMobileSheet });
  h.body.appendChild(buyOpener);
  h.body.appendChild(sellOpener);

  h.setFirm({
    id: 'hypernova',
    enabled: true,
    orderEntryPulloutTab: true,
    orderEntryPulloutSide: 'left',
    orderEntryCustomStyleEnabled: true,
    orderEntryBgColor: '#121826',
    orderEntryBgOpacity: 88,
    showAccountProgressBar: false
  });
  h.ctx.applyHypernovaWorkspacePanelsLayout();

  // Search markets modal MUST NOT be tagged as mobile order sheet!
  assert.strictEqual(searchMarketsModal.classList.contains('vest-cortex-mobile-oe-sheet'), false, 'Search markets dialog must NEVER be tagged as Order Entry sheet');
  assert.strictEqual(h.rootClasses.has('vest-hn-order-drawer-enabled'), true, 'Mobile slide-out tab must activate when Buy/Sell openers exist');
  assert.strictEqual(h.rootClasses.has('vest-hn-order-drawer-mobile'), true);
  assert.strictEqual(h.rootClasses.has('vest-hn-order-drawer-left'), true);
  assert.strictEqual(h.rootClasses.has('vest-hn-order-drawer-open'), false);
  assert.strictEqual(h.rootStyles['--vest-hn-drawer-top'], '66px', 'Mobile drawer top must sit cleanly below Cortex mobile dock');

  // Tap red SELL half on mobile -> clicks ↘ Sell opener & tags mounted sheet .vest-cortex-mobile-oe-sheet
  const tab = h.doc.getElementById('vest-hn-order-drawer-tab');
  tab._listeners.pointerdown({ button: 0, pointerType: 'touch', clientX: 12, clientY: 460, target: tab.querySelector('.vest-hn-od-sell'), stopPropagation: () => {} });
  h.winListeners.pointerup({ clientX: 12, clientY: 460, preventDefault: () => {} });
  assert.strictEqual(sellOpener._clicked, 1, 'Tapping SELL half on mobile must click mobile Sell opener');
  assert.strictEqual(buyOpener._clicked, 0);
  h.ctx.applyHypernovaWorkspacePanelsLayout();
  assert.ok(mountedSheet && mountedSheet.classList.contains('vest-cortex-mobile-oe-sheet'), 'Opened mobile sheet must be tagged .vest-cortex-mobile-oe-sheet');
  assert.strictEqual(h.rootClasses.has('vest-hn-order-drawer-open'), true);

  // Tap tab again -> closes mobile sheet via its close button
  tab._listeners.pointerdown({ button: 0, pointerType: 'touch', clientX: 340, clientY: 460, target: tab, stopPropagation: () => {} });
  h.winListeners.pointerup({ clientX: 340, clientY: 460, preventDefault: () => {} });
  assert.strictEqual(sheetCloseBtn._clicked, 1, 'Closing mobile drawer must click sheet close button');
  h.ctx.applyHypernovaWorkspacePanelsLayout();
  assert.strictEqual(h.rootClasses.has('vest-hn-order-drawer-open'), false);

  // Vest Markets mobile white Vaul order sheet tagging
  const vestVaulSheet = makeEl('div', { attrs: { 'vaul-drawer': '' }, rect: { top: 120, bottom: 844, left: 0, right: 390, width: 390, height: 724 } });
  const vestOrderForm = makeEl('form', { attrs: { 'data-testid': 'order-form' }, rect: { top: 160, bottom: 800, left: 16, right: 374, width: 358, height: 640 } });
  vestVaulSheet.appendChild(vestOrderForm);
  h.body.appendChild(vestVaulSheet);
  h.setFirm({
    id: 'vestmarkets',
    enabled: true,
    orderEntryPulloutTab: true,
    orderEntryPulloutSide: 'left',
    orderEntryCustomStyleEnabled: true,
    orderEntryBgColor: '#0e131f',
    orderEntryBgOpacity: 90
  });
  h.ctx.applyHypernovaWorkspacePanelsLayout();
  assert.strictEqual(vestVaulSheet.classList.contains('vest-cortex-mobile-oe-sheet'), true, 'Vest Markets mobile Vaul sheet must be tagged .vest-cortex-mobile-oe-sheet');
  assert.strictEqual(h.rootClasses.has('vest-cortex-oe-custom-bg'), true);
  assert.strictEqual(h.rootClasses.has('vest-hn-order-drawer-open'), true);
  console.log('✓ Mobile slide-out drawer & mobile sheet tagging (Hypernova + Vest Markets, ignoring Search Markets) verified');
}

// =========================================================================
// 6. Kalshi Pro Desktop Order Ticket Resolution
// =========================================================================
{
  const h = createWorkspaceHarness(1440, 900);
  const kalshiMain = makeEl('main', { rect: { top: 56, bottom: 880, left: 0, right: 1440, width: 1440, height: 824 } });
  const kalshiTicket = makeEl('aside', {
    textContent: 'Buy Yes No Limit Amount Contracts Review Order',
    rect: { top: 56, bottom: 820, left: 1110, right: 1430, width: 320, height: 764 }
  });
  kalshiMain.appendChild(kalshiTicket);
  h.body.appendChild(kalshiMain);
  h.setFirm({
    id: 'kalshipro',
    enabled: true,
    orderEntryPulloutTab: true,
    orderEntryPulloutSide: 'left',
    orderEntryCustomStyleEnabled: true,
    orderEntryBgColor: '#101522',
    orderEntryBgOpacity: 85
  });
  h.ctx.applyHypernovaWorkspacePanelsLayout();
  assert.strictEqual(kalshiTicket.classList.contains('vest-cortex-oe-drawer'), true, 'Kalshi Pro order ticket must be tagged .vest-cortex-oe-drawer');
  assert.strictEqual(h.rootClasses.has('vest-hn-order-drawer-enabled'), true);
  assert.strictEqual(h.rootClasses.has('vest-hn-order-drawer-left'), true);
  assert.strictEqual(h.rootClasses.has('vest-cortex-oe-custom-bg'), true);
  console.log('✓ Kalshi Pro desktop order ticket resolution, slide-out drawer & custom color verified');
}

// =========================================================================
// 7. TradingView Bottom Range Bar Hiding (Mobile blob: iframe + Main World Periodic Sync)
// =========================================================================
{
  const tvMainBlock = extractRange(mainSrc, 'function getWorkspacePanelsMainWorldFirmId()', '// === HYPERNOVA DISABLE CHART-CLICK LIMIT ORDER SWITCH ===');
  const blobClasses = new Set();
  const appendedStyles = [];
  let blobResizeCount = 0;

  const blobDoc = {
    documentElement: {
      classList: {
        contains: (c) => blobClasses.has(c),
        toggle: (c, f) => { if (f) blobClasses.add(c); else blobClasses.delete(c); }
      }
    },
    head: { appendChild: (s) => appendedStyles.push(s) },
    getElementById: (id) => appendedStyles.find(s => s.id === id) || null,
    createElement: () => ({ id: '', textContent: '' }),
    querySelector: (sel) => (sel.includes('.chart-controls-bar') ? {} : null),
    defaultView: { dispatchEvent: (ev) => { if (ev && ev.type === 'resize') blobResizeCount++; } }
  };

  const mainCtx = {
    currentSettings: {
      perpFirms: [{ id: 'hypernova', enabled: true, showTvBottomBar: false }]
    },
    Event: function (t) { this.type = t; },
    requestAnimationFrame: (fn) => { fn(); return 1; },
    cancelAnimationFrame: () => {},
    setTimeout: () => 1,
    clearTimeout: () => {},
    window: {
      top: { location: { hostname: 'app.hypernova.xyz' } },
      location: { hostname: 'app.hypernova.xyz', href: 'https://app.hypernova.xyz/trade' }
    },
    document: {
      documentElement: {},
      querySelector: () => null,
      querySelectorAll: (sel) => (sel === 'iframe' ? [{ src: 'blob:https://app.hypernova.xyz/abc', contentDocument: blobDoc }] : [])
    }
  };

  vm.runInNewContext(
    `${tvMainBlock}
     this.getWorkspacePanelsMainWorldFirmId = getWorkspacePanelsMainWorldFirmId;
     this.syncTradingViewBottomBarMainWorld = syncTradingViewBottomBarMainWorld;`,
    mainCtx
  );

  mainCtx.syncTradingViewBottomBarMainWorld();
  assert.strictEqual(blobClasses.has('vest-cortex-hide-tv-bottom-bar'), true, 'Main world must hide bottom bar on unnamed blob: chart iframe');
  assert.ok(appendedStyles.length === 1 && appendedStyles[0].textContent.includes('.chart-controls-bar'), 'Injected style must target .chart-controls-bar');
  assert.ok(appendedStyles[0].textContent.includes('[class*="bottom-widgetbar-content"]'), 'Injected style must also target bottom-widgetbar-content');
  assert.ok(blobResizeCount >= 1, 'Toggling bottom bar must trigger resize inside blob iframe');

  // Verify content-main.js maintenance loop re-runs syncTradingViewBottomBarMainWorld() for late-hydrating mobile iframes
  const maintStart = mainSrc.indexOf('// Keep a lightweight maintenance interval');
  assert.ok(maintStart > 0);
  assert.strictEqual(
    mainSrc.slice(maintStart).includes('syncTradingViewBottomBarMainWorld()'),
    true,
    'content-main.js maintenance interval must re-run syncTradingViewBottomBarMainWorld() for late-hydrating mobile iframes'
  );
  console.log('✓ TradingView bottom range bar hiding (mobile blob: iframe & periodic main-world sync) verified');
}

// =========================================================================
// 8. Structural Settings UI, HOST_TAG_CLASS_RE & CSS Guard Verification
// =========================================================================
{
  const requiredSettingIds = [
    'id="vest-pf-hn-order-entry-pullout"',
    'id="vest-pf-hn-order-entry-side"',
    'id="vest-pf-hn-oe-custom-style"',
    'id="vest-pf-hn-oe-bg-color"',
    'id="vest-pf-hn-oe-bg-opacity"',
    'id="vest-pf-hn-oe-bg-opacity-val"',
    'id="vest-pf-hn-show-progress-bar"',
    'id="vest-pf-hn-show-tv-bottom-bar"'
  ];
  for (const idStr of requiredSettingIds) {
    assert.strictEqual(isolatedSrc.includes(idStr), true, `Settings UI must include ${idStr}`);
  }
  assert.strictEqual(
    isolatedSrc.includes('mobile-oe-sheet|hn-progress-meter'),
    true,
    'HOST_TAG_CLASS_RE must exclude mobile-oe-sheet and hn-progress-meter from Cortex-owned modal detection'
  );
  const requiredCssSnippets = [
    'html.vest-hn-hide-progress-bar [data-testid="portfolio-summary-strip"]',
    'html.vest-hn-hide-progress-bar .vest-cortex-hn-progress-meter',
    'html.vest-cortex-oe-custom-bg .vest-cortex-oe-drawer',
    'html.vest-cortex-oe-custom-bg .vest-cortex-mobile-oe-sheet',
    'html.vest-hn-order-drawer-enabled.vest-hn-order-drawer-left',
    'html.vest-hn-order-drawer-enabled.vest-hn-order-drawer-open.vest-hn-order-drawer-left .vest-cortex-oe-drawer',
    'html.vest-hn-order-drawer-enabled.vest-hn-order-drawer-mobile .vest-cortex-mobile-oe-sheet',
    '[role="dialog"]:not(.vest-cortex-mobile-oe-sheet)',
    '#vest-hn-order-drawer-tab .vest-hn-od-buy',
    '#vest-hn-order-drawer-tab .vest-hn-od-sell',
    '#vest-hn-order-drawer-tab .vest-hn-od-slash',
    'clip-path: polygon(0 0, 100% 0, 100% 43%, 0 57%) !important;'
  ];
  for (const snippet of requiredCssSnippets) {
    assert.strictEqual(cssSrc.includes(snippet), true, `template-bar.css must include: ${snippet}`);
  }
  // Explicitly verify the Left-edge open rule sets transform: translateX(0) !important so it beats the closed translateX(-100%) specificity!
  const leftOpenIdx = cssSrc.indexOf('html.vest-hn-order-drawer-enabled.vest-hn-order-drawer-open.vest-hn-order-drawer-left .vest-cortex-oe-drawer');
  assert.ok(leftOpenIdx > 0);
  const leftOpenRule = cssSrc.slice(leftOpenIdx, leftOpenIdx + 280);
  assert.strictEqual(leftOpenRule.includes('transform: translateX(0) !important;'), true, 'Left-edge open rule MUST set transform: translateX(0) !important');
  assert.strictEqual(leftOpenRule.includes('opacity: 1 !important;'), true, 'Left-edge open rule MUST set opacity: 1 !important');
  assert.strictEqual(leftOpenRule.includes('pointer-events: auto !important;'), true, 'Left-edge open rule MUST set pointer-events: auto !important');

  // Verify content-main.js closeBtn prevents mobile pullout pointerdown hijack & always notifies isolated world
  assert.strictEqual(mainSrc.includes('closeBtn.onpointerdown = (ev) => {'), true, 'Position X button must stop pointerdown propagation on mobile pullout');
  assert.strictEqual(mainSrc.includes('closedViaNative: closedNative'), true, 'Position X button must always forward closedViaNative to isolated world');
  console.log('✓ Settings UI controls, HOST_TAG_CLASS_RE, Left-edge CSS specificity & angled divider verified');
}

// =========================================================================
// 9. Hypernova Position X Close Flow (Radix menu trigger, .close-position-menu & close-position-modal auto-confirm)
// =========================================================================
(async () => {
  const closeBlock = extractRange(
    isolatedSrc,
    'function findOpenCloseMenuMarketButton()',
    'function findThirdPartyCompanionCloseButton('
  );

  // 9a. Silent native no-op fallthrough -> opens Radix close-position-menu-trigger (pointerdown only, no double-toggle click!)
  //     -> clicks Market Close inside .close-position-menu -> auto-confirms [data-testid="close-position-modal"]!
  const actionLog = [];
  let menuMounted = false;
  let modalMounted = false;
  let rowStillPresent = true;

  const radixTrigger = makeEl('button', {
    attrs: {
      'data-testid': 'close-position-menu-trigger',
      'data-slot': 'dropdown-menu-trigger',
      'data-state': 'closed'
    },
    textContent: 'Close',
    onClick: () => { actionLog.push('trigger.click'); }
  });
  const origDispatch = radixTrigger.dispatchEvent;
  radixTrigger.dispatchEvent = (ev) => {
    origDispatch(ev);
    if (ev && ev.type === 'pointerdown') {
      actionLog.push('trigger.pointerdown');
      radixTrigger.setAttribute('data-state', 'open');
      menuMounted = true;
    }
    return true;
  };

  const marketMenuBtn = makeEl('button', {
    textContent: 'Market Close',
    onClick: () => {
      actionLog.push('menu.market_close');
      menuMounted = false;
      modalMounted = true;
    }
  });
  const closeMenuPopover = makeEl('div', { className: 'close-position-menu' });
  closeMenuPopover.appendChild(marketMenuBtn);

  const modalXBtn = makeEl('button', {
    attrs: { 'aria-label': 'Close' },
    textContent: '×',
    onClick: () => { actionLog.push('modal.dismiss_x_WRONG'); }
  });
  const modalConfirmBtn = makeEl('button', {
    textContent: 'Market Close',
    onClick: () => {
      actionLog.push('modal.confirm_market_close');
      modalMounted = false;
      rowStillPresent = false;
    }
  });
  const closePosModal = makeEl('div', {
    attrs: { 'data-testid': 'close-position-modal', role: 'dialog' },
    rect: { top: 200, bottom: 500, left: 400, right: 800, width: 400, height: 300 }
  });
  closePosModal.appendChild(modalXBtn);
  closePosModal.appendChild(modalConfirmBtn);

  const toasts = [];
  const closeCtx = {
    PointerEvent: function (t, init) { this.type = t; Object.assign(this, init || {}); },
    MouseEvent: function (t, init) { this.type = t; Object.assign(this, init || {}); },
    setTimeout: () => 1,
    setInterval,
    clearInterval,
    Date,
    window: { scrollY: 0 },
    getChartVisualsHostDisplayName: () => 'Hypernova',
    ensureHypernovaPositionsTabActive: async () => true,
    findHypernovaPositionRowBySymbol: () => (rowStillPresent ? { closeTrigger: radixTrigger, isMobileCard: false } : null),
    findThirdPartyCompanionCloseButton: () => null,
    dispatchHypernovaClick: (el) => { if (el && typeof el.click === 'function') el.click(); return true; },
    waitForHypernovaCondition: async (fn, timeoutMs = 400) => {
      const immediate = fn();
      if (immediate) return immediate;
      const start = Date.now();
      while (Date.now() - start < Math.min(timeoutMs, 120)) {
        await new Promise(r => setTimeout(r, 15));
        const res = fn();
        if (res) return res;
      }
      return null;
    },
    collapseAutoExpandedMobilePositionCard: async () => {},
    syncHypernovaPositionsToMainWorld: () => {},
    showToast: (msg) => toasts.push(msg),
    document: {
      querySelectorAll: (sel) => {
        if (sel.includes('.close-position-menu')) return menuMounted ? [closeMenuPopover] : [];
        if (sel.includes('[data-testid="close-position-modal"]')) return modalMounted ? [closePosModal] : [];
        return [];
      }
    }
  };

  vm.runInNewContext(
    `${closeBlock}
     this.executeHypernovaClosePositionAction = executeHypernovaClosePositionAction;`,
    closeCtx
  );

  // Run with closedViaNative=true while native callback did nothing (row still present, no modal) -> MUST fall through and close!
  const closedOk = await closeCtx.executeHypernovaClosePositionAction({ symbol: 'STRK', side: 'long', closedViaNative: true, directDomClose: false });
  assert.strictEqual(closedOk, true);
  assert.deepStrictEqual(
    actionLog,
    ['trigger.pointerdown', 'menu.market_close', 'modal.confirm_market_close'],
    'Must fall through silent native no-op, open Radix menu via pointerdown (no double-toggle .click()), click Market Close, and confirm close-position-modal without clicking modal X'
  );
  assert.strictEqual(rowStillPresent, false);

  // 9b. When native callback DOES open [data-testid="close-position-modal"] directly -> confirm immediately and NEVER touch Positions table trigger!
  actionLog.length = 0;
  rowStillPresent = true;
  modalMounted = true;
  const confirmedDirect = await closeCtx.executeHypernovaClosePositionAction({ symbol: 'STRK', side: 'long', closedViaNative: true, directDomClose: false });
  assert.strictEqual(confirmedDirect, true);
  assert.deepStrictEqual(
    actionLog,
    ['modal.confirm_market_close'],
    'When native onCancel opens close-position-modal, must auto-confirm immediately without double-clicking Positions table'
  );

  console.log('✓ Hypernova position X close flow (silent native fallthrough, Radix trigger, .close-position-menu & close-position-modal auto-confirm) verified');
  console.log('All Order Entry Slide-Out, Custom Color/Opacity, Progress Bar & Chart Range Bar Tests PASSED!');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
