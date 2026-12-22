const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const rootDir = path.join(__dirname, '..');
const manifest = JSON.parse(fs.readFileSync(path.join(rootDir, 'manifest.json'), 'utf8'));
const isolatedSrc = fs.readFileSync(path.join(rootDir, 'content', 'content-isolated.js'), 'utf8');
const mainSrc = fs.readFileSync(path.join(rootDir, 'content', 'content-main.js'), 'utf8');
const cssSrc = fs.readFileSync(path.join(rootDir, 'content', 'template-bar.css'), 'utf8');
const userscriptPath = path.join(rootDir, 'userscript', 'trading-cortex.user.js');
const metaPath = path.join(rootDir, 'userscript', 'trading-cortex.meta.js');
const distUserscriptPath = path.join(rootDir, 'dist', 'trading-cortex.user.js');

function extractBlock(source, startMarker, endMarker) {
  const startIdx = source.indexOf(startMarker);
  assert.notStrictEqual(startIdx, -1, `Could not find start marker: ${startMarker}`);
  const endIdx = source.indexOf(endMarker, startIdx + startMarker.length);
  assert.notStrictEqual(endIdx, -1, `Could not find end marker: ${endMarker}`);
  return source.slice(startIdx, endIdx);
}

// ---------------------------------------------------------------------------
// Minimal Mock DOM helpers for testing mobile docked top bar & push-down
// ---------------------------------------------------------------------------
function makeClassList(initial = []) {
  const set = new Set(initial);
  return {
    add: (...cls) => cls.forEach((c) => set.add(c)),
    remove: (...cls) => cls.forEach((c) => set.delete(c)),
    toggle: (c, force) => {
      if (force === undefined) {
        if (set.has(c)) { set.delete(c); return false; }
        set.add(c); return true;
      }
      if (force) set.add(c); else set.delete(c);
      return Boolean(force);
    },
    contains: (c) => set.has(c),
    toArray: () => Array.from(set)
  };
}

function makeStyle() {
  const map = new Map();
  const proxy = new Proxy({
    setProperty(k, v) { map.set(k, String(v)); },
    removeProperty(k) { map.delete(k); },
    getPropertyValue(k) { return map.get(k) || ''; }
  }, {
    get(target, prop) {
      if (prop in target) return target[prop];
      return map.get(String(prop)) || '';
    },
    set(target, prop, value) {
      if (value === '' || value === null || value === undefined) map.delete(String(prop));
      else map.set(String(prop), String(value));
      return true;
    }
  });
  return proxy;
}

function makeElement(tagName, opts = {}) {
  const attrs = new Map(Object.entries(opts.attrs || {}));
  const listeners = new Map();
  const el = {
    nodeType: 1,
    tagName: String(tagName || 'DIV').toUpperCase(),
    id: opts.id || '',
    classList: makeClassList(opts.classes || []),
    style: makeStyle(),
    children: [],
    parentElement: null,
    parentNode: null,
    isConnected: opts.isConnected !== undefined ? opts.isConnected : false,
    ownerDocument: opts.ownerDocument || null,
    textContent: opts.textContent || '',
    offsetHeight: opts.offsetHeight || 36,
    offsetWidth: opts.offsetWidth || 140,
    _computedStyle: opts.computedStyle || { position: 'static', display: 'block', visibility: 'visible', top: 'auto' },
    _rect: opts.rect || { top: 0, left: 0, bottom: 36, right: 390, width: 390, height: 36 },
    _matchesSelectors: new Set(opts.matches || []),
    setAttribute(k, v) {
      attrs.set(k, String(v));
      if (k === 'id') el.id = String(v);
    },
    getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
    removeAttribute(k) { attrs.delete(k); },
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    click() {
      const fns = listeners.get('click') || [];
      fns.forEach((fn) => fn({ stopPropagation() {}, preventDefault() {} }));
    },
    getBoundingClientRect() { return { ...el._rect }; },
    matches(sel) {
      const parts = String(sel).split(',').map((s) => s.trim());
      for (const p of parts) {
        if (el._matchesSelectors.has(p)) return true;
        if (p === '[data-vest-mobile-pushed="1"]' && attrs.get('data-vest-mobile-pushed') === '1') return true;
        if (p.startsWith('#') && el.id === p.slice(1)) return true;
        if (p.startsWith('.') && el.classList.contains(p.slice(1))) return true;
        if (p.toUpperCase() === el.tagName) return true;
      }
      return false;
    },
    closest(sel) {
      let cur = el;
      while (cur) {
        if (typeof cur.matches === 'function' && cur.matches(sel)) return cur;
        cur = cur.parentElement;
      }
      return null;
    },
    appendChild(child) {
      if (child.parentElement && child.parentElement !== el) {
        child.parentElement.removeChild(child);
      }
      if (!el.children.includes(child)) el.children.push(child);
      child.parentElement = el;
      child.parentNode = el;
      const syncConn = (n, val) => { n.isConnected = val; (n.children || []).forEach((c) => syncConn(c, val)); };
      syncConn(child, el.isConnected);
      return child;
    },
    insertBefore(child, refNode) {
      if (child.parentElement && child.parentElement !== el) {
        child.parentElement.removeChild(child);
      }
      const existingIdx = el.children.indexOf(child);
      if (existingIdx !== -1) el.children.splice(existingIdx, 1);
      const refIdx = refNode ? el.children.indexOf(refNode) : -1;
      if (refIdx === -1) el.children.push(child);
      else el.children.splice(refIdx, 0, child);
      child.parentElement = el;
      child.parentNode = el;
      const syncConn = (n, val) => { n.isConnected = val; (n.children || []).forEach((c) => syncConn(c, val)); };
      syncConn(child, el.isConnected);
      return child;
    },
    removeChild(child) {
      const idx = el.children.indexOf(child);
      if (idx !== -1) el.children.splice(idx, 1);
      child.parentElement = null;
      child.parentNode = null;
      const syncConn = (n, val) => { n.isConnected = val; (n.children || []).forEach((c) => syncConn(c, val)); };
      syncConn(child, false);
      return child;
    },
    remove() {
      if (el.parentElement) el.parentElement.removeChild(el);
    },
    contains(other) {
      let cur = other;
      while (cur) {
        if (cur === el) return true;
        cur = cur.parentElement;
      }
      return false;
    },
    querySelector(sel) {
      const walk = (node) => {
        for (const c of node.children || []) {
          if (c.matches(sel)) return c;
          const found = walk(c);
          if (found) return found;
        }
        return null;
      };
      return walk(el);
    },
    get firstChild() { return el.children[0] || null; },
    set innerHTML(html) {
      // Build structural children for #vest-cortex-mobile-dock template
      el.children = [];
      if (String(html).includes('vest-mobile-dock-left')) {
        const inner = makeElement('div', { classes: ['vest-mobile-dock-inner'], ownerDocument: el.ownerDocument });
        const left = makeElement('div', { classes: ['vest-mobile-dock-left'], ownerDocument: el.ownerDocument });
        const right = makeElement('div', { classes: ['vest-mobile-dock-right'], ownerDocument: el.ownerDocument });
        const venue = makeElement('span', { id: 'vest-mobile-dock-venue', classes: ['vest-mobile-dock-venue'], ownerDocument: el.ownerDocument });
        const btn = makeElement('button', { id: 'vest-mobile-dock-settings-btn', classes: ['vest-mobile-dock-icon-btn'], ownerDocument: el.ownerDocument });
        right.appendChild(venue);
        right.appendChild(btn);
        inner.appendChild(left);
        inner.appendChild(right);
        el.appendChild(inner);
      }
    }
  };
  return el;
}

// ===========================================================================
// 1. Test Mobile Detection, Docked Top Bar Mount, Site Push-Down & Teardown
// ===========================================================================
{
  const dockBlock = extractBlock(
    isolatedSrc,
    "const CORTEX_MOBILE_DOCK_ID = 'vest-cortex-mobile-dock';",
    'let studioMenuOpen = false;'
  );

  function createMobileDockHarness({ width = 390, height = 844, coarse = true, ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile Safari/604.1', platform = 'iPhone', maxTouchPoints = 5, firmEnabled = true, userscript = true } = {}) {
    const docEl = makeElement('html', { isConnected: true });
    const body = makeElement('body', { isConnected: true });
    docEl.appendChild(body);

    const fixedHeader = makeElement('header', {
      id: 'site-fixed-header',
      computedStyle: { position: 'fixed', display: 'flex', visibility: 'visible', top: '0px' },
      rect: { top: 0, left: 0, bottom: 48, right: width, width, height: 48 }
    });
    const innerStickyNav = makeElement('nav', {
      id: 'nested-nav-inside-fixed-header',
      computedStyle: { position: 'sticky', display: 'flex', visibility: 'visible', top: '0px' },
      rect: { top: 0, left: 0, bottom: 32, right: width, width, height: 32 }
    });
    fixedHeader.appendChild(innerStickyNav);

    const stickySubHeader = makeElement('nav', {
      id: 'site-sticky-bar',
      computedStyle: { position: 'sticky', display: 'flex', visibility: 'visible', top: '2px' },
      rect: { top: 2, left: 0, bottom: 40, right: width, width, height: 38 }
    });

    const lowerFixedWidget = makeElement('div', {
      id: 'lower-fixed-toast',
      computedStyle: { position: 'fixed', display: 'block', visibility: 'visible', top: '220px' },
      rect: { top: 220, left: 10, bottom: 260, right: width - 10, width: width - 20, height: 40 }
    });

    const siteDialog = makeElement('div', {
      id: 'exchange-modal',
      matches: ['[role="dialog"]'],
      computedStyle: { position: 'fixed', display: 'block', visibility: 'visible', top: '0px' },
      rect: { top: 0, left: 0, bottom: height, right: width, width, height }
    });

    const pill = makeElement('div', {
      id: 'vest-studio-header-pill',
      classes: ['vest-studio-pill-floating'],
      offsetWidth: 130,
      offsetHeight: 28
    });
    pill.style.left = '120px';
    pill.style.top = '10px';

    body.appendChild(fixedHeader);
    body.appendChild(stickySubHeader);
    body.appendChild(lowerFixedWidget);
    body.appendChild(siteDialog);
    body.appendChild(pill);

    const allNodes = () => {
      const list = [];
      const walk = (n) => {
        list.push(n);
        (n.children || []).forEach(walk);
      };
      walk(docEl);
      return list;
    };

    const mockDocument = {
      documentElement: docEl,
      body,
      createElement(tag) { return makeElement(tag, { ownerDocument: mockDocument }); },
      getElementById(id) {
        return allNodes().find((n) => n.id === id) || null;
      },
      querySelectorAll(sel) {
        if (sel === 'iframe') return [];
        if (sel === '[data-vest-mobile-pushed="1"]') {
          return allNodes().filter((n) => n.getAttribute('data-vest-mobile-pushed') === '1');
        }
        return allNodes().filter((n) => n.matches(sel) && n !== docEl && n !== body);
      }
    };
    docEl.ownerDocument = mockDocument;
    body.ownerDocument = mockDocument;
    pill.ownerDocument = mockDocument;

    const resizeHandlers = [];
    let openedSettingsTab = null;
    const mockWindow = {
      innerWidth: width,
      innerHeight: height,
      location: { hostname: 'app.hypernova.xyz' },
      __TRADING_CORTEX_USERSCRIPT__: userscript,
      matchMedia: (q) => ({ matches: q.includes('coarse') ? coarse : false }),
      getComputedStyle: (el) => el._computedStyle || { position: 'static', display: 'block', visibility: 'visible', top: 'auto' },
      addEventListener: (ev, fn) => { resizeHandlers.push({ ev, fn }); }
    };

    const ctx = {
      window: mockWindow,
      document: mockDocument,
      navigator: { userAgent: ua, platform, maxTouchPoints },
      settings: { studioPillPosByHost: {} },
      studioPillEl: pill,
      studioPillHostIframe: null,
      studioMenuOpen: false,
      latestUpdateChannel: 'dev',
      getSafeExtVersion: () => manifest.version,
      getActivePerpFirm: () => ({ id: 'hypernova', name: 'Hypernova', enabled: firmEnabled }),
      isCortexOwnedElement: (el) => Boolean(el && ((el.id && el.id.startsWith('vest-')) || el.closest('#vest-cortex-mobile-dock') || el.closest('#vest-studio-header-pill'))),
      closeStudioDropdown: () => {},
      openStudioSettingsModal: (tab) => { openedSettingsTab = tab; },
      updateStudioDropdownPosition: () => {},
      ensureCortexTopBar: () => {},
      repositionAllMinimizedBoxes: () => {},
      Date,
      Math,
      Number,
      Boolean,
      String,
      parseFloat,
      isFinite
    };

    vm.runInNewContext(
      `${dockBlock}
      this.isMobileCortexLayout = isMobileCortexLayout;
      this.isActiveFirmEnabledForTopDock = isActiveFirmEnabledForTopDock;
      this.isMobileTopDockActive = isMobileTopDockActive;
      this.ensureMobileTopDock = ensureMobileTopDock;
      this.clearMobileTopDock = clearMobileTopDock;
      this.computeHeaderSafePillZIndex = computeHeaderSafePillZIndex;
      this.syncHeaderAwarePillZIndex = syncHeaderAwarePillZIndex;
      this.dockStudioPillNextToMarketSelector = dockStudioPillNextToMarketSelector;`,
      ctx
    );

    return {
      ctx,
      mockWindow,
      mockDocument,
      docEl,
      body,
      pill,
      fixedHeader,
      innerStickyNav,
      stickySubHeader,
      lowerFixedWidget,
      siteDialog,
      resizeHandlers,
      getOpenedSettingsTab: () => openedSettingsTab
    };
  }

  // 1a. iPhone Safari viewport on enabled firm -> mounts top dock & pushes site + top-pinned headers down
  {
    const h = createMobileDockHarness({ width: 390, height: 844, coarse: true, firmEnabled: true });
    assert.strictEqual(h.ctx.isMobileCortexLayout(), true, 'iPhone 390px must be detected as mobile layout');
    assert.strictEqual(h.ctx.isActiveFirmEnabledForTopDock(), true);

    h.ctx.dockStudioPillNextToMarketSelector(h.pill);

    const dock = h.mockDocument.getElementById('vest-cortex-mobile-dock');
    assert.ok(dock && dock.isConnected, 'Mobile docked top bar must be mounted');
    assert.strictEqual(h.body.firstChild, dock, 'Mobile top dock must sit at very top of body');
    assert.strictEqual(h.pill.classList.contains('vest-studio-pill-mobile-docked'), true, 'Pill must switch to mobile-docked mode');
    assert.strictEqual(h.pill.classList.contains('vest-studio-pill-floating'), false, 'Floating class must be removed when mobile-docked');
    assert.strictEqual(h.pill.style.left, '', 'Floating left style must be cleared');
    assert.strictEqual(dock.contains(h.pill), true, 'Pill must be docked inside #vest-cortex-mobile-dock');
    assert.strictEqual(h.docEl.classList.contains('vest-mobile-top-dock-active'), true);
    assert.strictEqual(h.body.classList.contains('vest-mobile-top-dock-active'), true);
    assert.strictEqual(h.docEl.style.getPropertyValue('--vest-mobile-dock-height'), '36px');

    // Top-pinned fixed & sticky headers pushed down cleanly
    assert.strictEqual(h.fixedHeader.style.top, '36px', 'Fixed header at top:0 must be pushed down by dock height');
    assert.strictEqual(h.fixedHeader.getAttribute('data-vest-mobile-pushed'), '1');
    assert.strictEqual(h.innerStickyNav.getAttribute('data-vest-mobile-pushed'), null, 'Child inside already-pushed fixed header must NOT be double-pushed');
    assert.strictEqual(h.stickySubHeader.style.top, '38px', 'Sticky bar at top:2px must be pushed down to 38px');
    assert.strictEqual(h.lowerFixedWidget.getAttribute('data-vest-mobile-pushed'), null, 'Lower fixed element (top:220px) must remain untouched');
    assert.strictEqual(h.siteDialog.getAttribute('data-vest-mobile-pushed'), null, 'Site dialog modal must remain untouched');

    // Quick settings button in mobile dock opens Settings modal directly
    const settingsBtn = dock.querySelector('#vest-mobile-dock-settings-btn');
    assert.ok(settingsBtn, 'Mobile dock must include quick settings button');
    settingsBtn.click();
    assert.strictEqual(h.getOpenedSettingsTab(), 'about');

    // Venue badge shows firm name + Mobile tag in userscript mode
    const venueEl = dock.querySelector('#vest-mobile-dock-venue');
    assert.strictEqual(venueEl.textContent, 'Hypernova · Mobile');

    // Resizing back to desktop (1440px, non-touch) cleanly tears down dock & restores every header
    h.mockWindow.innerWidth = 1440;
    h.mockWindow.matchMedia = () => ({ matches: false });
    h.ctx.navigator.userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0';
    h.ctx.navigator.platform = 'Win32';
    h.ctx.navigator.maxTouchPoints = 0;
    const resizeEvt = h.resizeHandlers.find((r) => r.ev === 'resize');
    assert.ok(resizeEvt, 'Resize handler must be registered');
    resizeEvt.fn();

    assert.strictEqual(h.mockDocument.getElementById('vest-cortex-mobile-dock'), null, 'Mobile dock must be removed on desktop resize');
    assert.strictEqual(h.body.classList.contains('vest-mobile-top-dock-active'), false);
    assert.strictEqual(h.docEl.style.getPropertyValue('--vest-mobile-dock-height'), '');
    assert.strictEqual(h.fixedHeader.style.top, '', 'Fixed header original top must be cleanly restored');
    assert.strictEqual(h.fixedHeader.getAttribute('data-vest-mobile-pushed'), null);
    assert.strictEqual(h.stickySubHeader.style.top, '', 'Sticky bar original top must be cleanly restored');
    assert.strictEqual(h.pill.classList.contains('vest-studio-pill-floating'), true, 'Desktop floating pill must be restored');
    assert.strictEqual(h.pill.parentElement, h.body);
  }

  // 1b. Disabled firm on mobile must NOT mount top dock or push the site down
  {
    const h = createMobileDockHarness({ width: 390, height: 844, coarse: true, firmEnabled: false });
    h.ctx.dockStudioPillNextToMarketSelector(h.pill);
    assert.strictEqual(h.mockDocument.getElementById('vest-cortex-mobile-dock'), null, 'Disabled site must NOT mount mobile top dock');
    assert.strictEqual(h.body.classList.contains('vest-mobile-top-dock-active'), false, 'Disabled site must NOT push body down');
    assert.strictEqual(h.fixedHeader.getAttribute('data-vest-mobile-pushed'), null, 'Disabled site must NOT shift site headers');
  }

  // 1c. iPadOS Safari (MacIntel + maxTouchPoints > 1, 1024px) activates mobile top dock; Desktop 1440px does NOT
  {
    const ipad = createMobileDockHarness({ width: 1024, height: 1366, coarse: true, ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15', platform: 'MacIntel', maxTouchPoints: 5 });
    assert.strictEqual(ipad.ctx.isMobileCortexLayout(), true, 'iPadOS Safari (1024px touch) must enable mobile dock');

    const desktop = createMobileDockHarness({ width: 1440, height: 900, coarse: false, ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0', platform: 'Win32', maxTouchPoints: 0 });
    assert.strictEqual(desktop.ctx.isMobileCortexLayout(), false, 'Desktop 1440px mouse viewport must keep hovering pill');
    desktop.ctx.dockStudioPillNextToMarketSelector(desktop.pill);
    assert.strictEqual(desktop.mockDocument.getElementById('vest-cortex-mobile-dock'), null);
    assert.strictEqual(desktop.pill.classList.contains('vest-studio-pill-floating'), true);
  }

  // 1d. Header-aware pill & mobile dock z-index: My Funded Perpetuals sticky z-50 header must NOT bury Cortex pill
  {
    const mfpDesktop = createMobileDockHarness({ width: 1440, height: 900, coarse: false, ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0', platform: 'Win32', maxTouchPoints: 0 });
    mfpDesktop.fixedHeader._computedStyle = { position: 'sticky', display: 'flex', visibility: 'visible', top: '0px', zIndex: '50' };
    mfpDesktop.siteDialog._computedStyle = { position: 'fixed', display: 'block', visibility: 'visible', top: '0px', zIndex: '90' };
    mfpDesktop.ctx.dockStudioPillNextToMarketSelector(mfpDesktop.pill);
    const mfpRes = mfpDesktop.ctx.computeHeaderSafePillZIndex();
    assert.strictEqual(mfpRes.foundTopHeader, true, 'MFP sticky z-50 header must be detected');
    assert.strictEqual(mfpRes.maxHeaderZ, 50, 'MFP header z-index must read as 50 (ignoring z-90 dialog)');
    assert.strictEqual(mfpRes.pillZ, 52, 'Floating Cortex pill z-index must sit just above z-50 header (52)');
    assert.strictEqual(mfpRes.dockZ, 52, 'Mobile dock z-index must sit just above z-50 header (52)');
    assert.strictEqual(mfpDesktop.docEl.style.getPropertyValue('--vest-studio-pill-z'), '52');
    assert.strictEqual(mfpDesktop.docEl.style.getPropertyValue('--vest-mobile-dock-z'), '52');

    // Low-z header (e.g. Hypernova / Kalshi z-20) stays in low modal-safe band (25 / 38)
    const kalshiDesktop = createMobileDockHarness({ width: 1440, height: 900, coarse: false, ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0', platform: 'Win32', maxTouchPoints: 0 });
    kalshiDesktop.fixedHeader._computedStyle = { position: 'relative', display: 'flex', visibility: 'visible', top: '0px', zIndex: '20' };
    kalshiDesktop.siteDialog._computedStyle = { position: 'fixed', display: 'block', visibility: 'visible', top: '0px', zIndex: '120' };
    kalshiDesktop.ctx.dockStudioPillNextToMarketSelector(kalshiDesktop.pill);
    assert.strictEqual(kalshiDesktop.docEl.style.getPropertyValue('--vest-studio-pill-z'), '25', 'Low-z header keeps pill in modal-safe z-25 band');
    assert.strictEqual(kalshiDesktop.docEl.style.getPropertyValue('--vest-mobile-dock-z'), '38', 'Low-z header keeps mobile dock in z-38 band');

    // Before top header mounts (initial SPA hydration), keeps safe fallback 55
    const hydrating = createMobileDockHarness({ width: 1440, height: 900, coarse: false, ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0', platform: 'Win32', maxTouchPoints: 0 });
    hydrating.fixedHeader.remove();
    hydrating.stickySubHeader.remove();
    hydrating.ctx.dockStudioPillNextToMarketSelector(hydrating.pill);
    assert.strictEqual(hydrating.docEl.style.getPropertyValue('--vest-studio-pill-z'), '55', 'Hydrating page without header yet must use safe fallback z-55');
  }
  console.log('✓ Mobile docked top bar mount, site/header push-down, header-aware z-index, disabled-site guard, and desktop restore verified');
}

// ===========================================================================
// 2. Test Touch TP/SL Drag & Two-Finger Cancel + CSS Rules
// ===========================================================================
{
  const dragBlock = extractBlock(
    mainSrc,
    'function startHypernovaTpSlDrag(',
    'function renderHypernovaChartVisuals('
  );

  const viewListeners = {};
  const makeEmitter = (map) => ({
    addEventListener: (ev, fn) => { (map[ev] = map[ev] || []).push(fn); },
    removeEventListener: (ev, fn) => { if (map[ev]) map[ev] = map[ev].filter((f) => f !== fn); },
    emit: (ev, arg) => { (map[ev] || []).slice().forEach((fn) => fn(arg)); }
  });
  const view = makeEmitter(viewListeners);
  const ownerDoc = { ...makeEmitter({}), defaultView: view };
  const posted = [];
  const ctx = {
    window: { top: { postMessage: (msg) => posted.push(msg) } },
    activeHypernovaDrag: null,
    latestHypernovaYToPriceFn: (y) => 100 - y * 0.1,
    latestHypernovaPaneRect: { top: 0, height: 400 },
    hypernovaManualTpSlBySymbol: {},
    scheduleIctSessionsRender: () => {},
    computeHypernovaTargetPnlUsd: () => 25,
    formatHypernovaDollarAmount: () => '+$25.00',
    setTimeout: () => 1,
    Math,
    Number,
    Date
  };
  vm.runInNewContext(`${dragBlock}\nthis.startHypernovaTpSlDrag = startHypernovaTpSlDrag;`, ctx);

  const pos = { symbol: 'ETH', side: 'long', entryPrice: 3000, sizeQty: 1, notionalUsd: 3000, unrealizedPnl: 0 };
  const makeTouchEvt = (overrides = {}) => ({
    pointerType: 'touch',
    pointerId: 11,
    button: -1,
    buttons: 1,
    clientY: 150,
    preventDefault() {},
    stopPropagation() {},
    stopImmediatePropagation() {},
    currentTarget: { setPointerCapture() {}, releasePointerCapture() {} },
    ...overrides
  });

  // Safari touch pointerdown with button:-1 starts drag; second finger pointerId:12 cancels without submitting
  ctx.startHypernovaTpSlDrag(makeTouchEvt({ pointerId: 11, button: -1 }), 'sl', pos, ownerDoc);
  assert.ok(ctx.activeHypernovaDrag, 'Touch pointerdown must start TP/SL drag');
  view.emit('pointerdown', makeTouchEvt({ pointerId: 12, button: 0 }));
  assert.strictEqual(ctx.activeHypernovaDrag, null, 'Second finger tap must cancel touch TP/SL drag cleanly');
  view.emit('pointerup', makeTouchEvt({ pointerId: 11, button: 0, clientY: 220 }));
  assert.strictEqual(posted.length, 0, 'Two-finger cancelled touch drag must never submit order');

  // Verify CSS mobile & touch tokens + high-specificity dark theme armor (prevents white settings menu on iOS Safari)
  for (const token of [
    'html.vest-mobile-top-dock-active',
    'body.vest-mobile-top-dock-active',
    '#vest-cortex-mobile-dock',
    '#vest-cortex-mobile-dock .vest-mobile-dock-stats',
    '#vest-cortex-mobile-dock .vest-mobile-dock-stat-div',
    '.quote-rail-details .symbol-toolbar-metrics',
    'env(safe-area-inset-top, 0px)',
    'body.vest-site-modal-open #vest-cortex-mobile-dock',
    'color-scheme: dark !important;',
    '#vest-studio-settings-dialog .vest-tvs-card',
    '#vest-studio-settings-dialog .vest-tvs-content',
    '#vest-studio-settings-dialog .vest-indicator-tile',
    '#vest-studio-settings-dialog .vest-indicator-settings-btn',
    '#vest-studio-settings-dialog .vest-tvs-toggle-box',
    '#vest-studio-settings-dialog button',
    'body.vest-mobile-top-dock-active #vest-studio-settings-dialog .vest-tvs-card',
    '-webkit-appearance: none !important;',
    '@media (max-width: 900px)',
    'min-width: 0 !important'
  ]) {
    assert.strictEqual(cssSrc.includes(token), true, `template-bar.css missing required mobile token: ${token}`);
  }
  assert.strictEqual(mainSrc.includes('touch-action: none !important;'), true, 'content-main.js must enforce touch-action: none on chart boxes/handles');
  assert.strictEqual(mainSrc.includes('@media (pointer: coarse)'), true, 'content-main.js must include coarse-pointer chart sizing');
  for (const token of [
    '.vest-hn-chart-box.is-mobile-compact',
    '.vest-hn-entry-box.is-mobile-compact',
    '.vest-hn-entry-box.is-mobile-ultra',
    '.vest-hn-tpsl-box.is-mobile-compact',
    '.vest-hn-tpsl-box.is-mobile-ultra',
    'const isCompactMobileChart =',
    'const isUltraNarrowChart =',
    'const mobileFontFactor =',
    'const mobileFontMax ='
  ]) {
    assert.strictEqual(mainSrc.includes(token), true, `content-main.js missing mobile-compact chart box token: ${token}`);
  }
  console.log('✓ Touch TP/SL drag start/cancel, mobile-compact chart overlays, and responsive CSS verified');
}

// ===========================================================================
// 3. Verify Generated Safari Mobile / Universal Userscript Bundle
// ===========================================================================
{
  assert.strictEqual(fs.existsSync(userscriptPath), true, `Expected published userscript at ${userscriptPath} (run scripts/build-userscript.ps1)`);
  assert.strictEqual(fs.existsSync(metaPath), true, `Expected published meta file at ${metaPath}`);
  assert.strictEqual(fs.existsSync(distUserscriptPath), true, `Expected dist userscript at ${distUserscriptPath}`);
  const usSrc = fs.readFileSync(userscriptPath, 'utf8');
  const metaSrc = fs.readFileSync(metaPath, 'utf8');

  // Syntax-check entire generated userscript via vm.Script
  new vm.Script(usSrc, { filename: 'trading-cortex.user.js' });

  // Validate Userscript header metadata for Safari Mobile (Userscripts / Stay / Tampermonkey)
  const requiredHeaderTokens = [
    '// ==UserScript==',
    '// ==/UserScript==',
    `// @version      ${manifest.version}`,
    '// @updateURL    https://raw.githubusercontent.com/childersc/trading-cortex/dev/userscript/trading-cortex.meta.js',
    '// @downloadURL  https://raw.githubusercontent.com/childersc/trading-cortex/dev/userscript/trading-cortex.user.js',
    '// @match        https://app.hypernova.xyz/*',
    '// @match        https://*.vestmarkets.com/*',
    '// @match        https://*.myfundedperpetuals.com/*',
    '// @match        https://*.kalshi.com/*',
    '// @exclude      https://trade.vestmarkets.com/*',
    '// @run-at       document-start',
    '// @inject-into  content',
    '// @grant        GM.getValue',
    '// @grant        GM.setValue',
    '// @grant        GM.xmlHttpRequest',
    '// @grant        GM.addStyle',
    '// @grant        GM_getValue',
    '// @grant        GM_setValue',
    '// @grant        GM_xmlhttpRequest',
    '// @grant        GM_addStyle',
    '// @grant        unsafeWindow'
  ];
  for (const tok of requiredHeaderTokens) {
    assert.strictEqual(usSrc.includes(tok), true, `userscript/trading-cortex.user.js missing header directive: ${tok}`);
    assert.strictEqual(metaSrc.includes(tok), true, `userscript/trading-cortex.meta.js missing header directive: ${tok}`);
  }

  // Test the embedded chrome.* compatibility shim with GM4 async API (Quoid Userscripts on Safari iOS)
  const shimBlock = extractBlock(
    usSrc,
    'function createUserscriptChromeShim() {',
    'let isolatedBooted = false;'
  );
  const gmStore = new Map();
  const lsStore = new Map();
  const ssStore = new Map();
  let xhrCalledUrl = null;

  const shimCtx = {
    EXT_VERSION: manifest.version,
    EXT_NAME: manifest.name,
    GM: {
      getValue: async (k, def) => (gmStore.has(k) ? gmStore.get(k) : def),
      setValue: async (k, v) => { gmStore.set(k, v); },
      xmlHttpRequest: (opts) => {
        xhrCalledUrl = opts.url;
        return Promise.resolve({
          status: 200,
          responseText: JSON.stringify([{ title: 'FOMC Rate Decision', country: 'USD', impact: 'High', date: '2026-11-26T14:00:00-05:00' }])
        });
      }
    },
    window: {
      localStorage: {
        getItem: (k) => (lsStore.has(k) ? lsStore.get(k) : null),
        setItem: (k, v) => { lsStore.set(k, String(v)); }
      },
      sessionStorage: {
        getItem: (k) => (ssStore.has(k) ? ssStore.get(k) : null),
        setItem: (k, v) => { ssStore.set(k, String(v)); }
      }
    },
    setTimeout: (fn) => { fn(); return 1; },
    Date,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    JSON,
    Set,
    Promise
  };

  vm.runInNewContext(`${shimBlock}\nthis.chrome = createUserscriptChromeShim();`, shimCtx);
  const chromeShim = shimCtx.chrome;

  // Validate isExtensionValid() contract
  assert.strictEqual(Boolean(chromeShim.runtime.id), true);
  assert.strictEqual(chromeShim.runtime.getManifest().version, manifest.version);
  assert.ok(chromeShim.runtime.getURL('').length > 0, 'chrome.runtime.getURL("") must return non-empty string for isExtensionValid()');

  // Test storage set/get/onChanged deduplication & GM4 async GM.setValue + concurrent write serialization
  let onChangedCalls = 0;
  let lastChange = null;
  chromeShim.storage.onChanged.addListener((changes, area) => {
    onChangedCalls++;
    lastChange = { changes, area };
  });

  (async () => {
    await Promise.all([
      chromeShim.storage.local.set({ settings: { theme: 'dark', scale: 1.2 } }),
      chromeShim.storage.local.set({ templates: [{ id: 't1', name: 'OB' }] })
    ]);
    assert.strictEqual(onChangedCalls, 2, 'Concurrent writes must both serialize cleanly and fire onChanged');
    assert.strictEqual(lastChange.area, 'local');
    assert.strictEqual(gmStore.size, 1, 'Storage must persist via async GM.setValue');
    assert.strictEqual(lsStore.size, 1, 'Storage must also mirror to localStorage');

    // Identical write must NOT trigger redundant onChanged (prevents feedback loops!)
    await chromeShim.storage.local.set({ settings: { theme: 'dark', scale: 1.2 } });
    assert.strictEqual(onChangedCalls, 2, 'Identical write must NOT fire duplicate onChanged');

    const loaded = await chromeShim.storage.local.get(['settings', 'templates']);
    assert.deepStrictEqual(loaded.settings, { theme: 'dark', scale: 1.2 });
    assert.deepStrictEqual(loaded.templates, [{ id: 't1', name: 'OB' }]);

    // Tab info message returns stable numeric tabId
    const tab1 = await chromeShim.runtime.sendMessage({ action: 'getCurrentTabInfo' });
    const tab2 = await chromeShim.runtime.sendMessage({ action: 'getCurrentTabInfo' });
    assert.strictEqual(tab1.ok, true);
    assert.strictEqual(typeof tab1.tabId, 'number');
    assert.strictEqual(tab1.tabId, tab2.tabId, 'Session tab ID must remain stable within tab');

    // Economic calendar message uses async GM.xmlHttpRequest and caches feed
    const cal = await chromeShim.runtime.sendMessage({ action: 'fetchEconomicCalendar', forceRefresh: true });
    assert.strictEqual(cal.ok, true);
    assert.strictEqual(cal.feed.source, 'ForexFactory');
    assert.strictEqual(cal.feed.events.length, 1);
    assert.strictEqual(xhrCalledUrl, 'https://nfs.faireconomy.media/ff_calendar_thisweek.json');

    // Verify same-origin blob: iframe injector + CSP fallback logic
    const injectBlock = extractBlock(
      usSrc,
      'const injectedDocs =',
      '// Inject content-main.js into the current frame'
    );
    const appendedScripts = [];
    const iframeDocEl = {
      _attrs: new Map(),
      getAttribute(k) { return this._attrs.get(k) || null; },
      setAttribute(k, v) { this._attrs.set(k, String(v)); },
      appendChild(node) {
        appendedScripts.push(node);
        node.parentNode = iframeDocEl;
        // Simulate inline script succeeding on normal doc
        if (!node.src) {
          iframeDocEl.setAttribute('data-vest-cortex-main-ran', '1');
        }
      },
      removeChild(node) { node.parentNode = null; }
    };
    const mockIframeDoc = {
      documentElement: iframeDocEl,
      createElement: (tag) => ({
        tagName: tag.toUpperCase(),
        _attrs: new Map(),
        setAttribute(k, v) { this._attrs.set(k, String(v)); },
        addEventListener() {}
      })
    };
    const injCtx = {
      MAIN_WORLD_PAYLOAD: 'window.__VEST_CHART_TEMPLATES_MAIN_INITIALIZED__ = true;',
      WeakSet,
      Blob: function () {},
      URL: { createObjectURL: () => 'blob:mock', revokeObjectURL: () => {} }
    };
    vm.runInNewContext(`${injectBlock}\nthis.injectMainWorldIntoDocument = injectMainWorldIntoDocument;`, injCtx);

    assert.strictEqual(injCtx.injectMainWorldIntoDocument(mockIframeDoc, {}), true);
    assert.strictEqual(appendedScripts.length, 1, 'Main world script must be injected once into same-origin iframe');
    // Calling a second time must be a strict no-op
    assert.strictEqual(injCtx.injectMainWorldIntoDocument(mockIframeDoc, {}), true);
    assert.strictEqual(appendedScripts.length, 1, 'Duplicate iframe injection must be prevented');

    // Simulate CSP blocking inline script -> verify automatic blob: fallback triggers
    const cspScripts = [];
    const cspDocEl = {
      getAttribute: () => null,
      appendChild(node) { cspScripts.push(node); node.parentNode = cspDocEl; },
      removeChild(node) { node.parentNode = null; }
    };
    const cspDoc = {
      documentElement: cspDocEl,
      createElement: (tag) => ({ tagName: tag.toUpperCase(), setAttribute() {}, addEventListener() {} })
    };
    assert.strictEqual(injCtx.injectMainWorldIntoDocument(cspDoc, {}), true);
    assert.strictEqual(cspScripts.length, 2, 'Strict CSP blocking inline script must fall back to blob: script');
    assert.strictEqual(cspScripts[1].src, 'blob:mock');

    console.log('✓ Safari Mobile userscript bundle, chrome.* shim, storage dedupe, news proxy & blob: iframe injector verified');

    // =========================================================================
    // 5. Mobile Top Bar Quick Account Selector (Hypernova / MFP / Vest)
    // =========================================================================
    {
      const acctBlock = extractBlock(
        isolatedSrc,
        '// === CORTEX MOBILE TOP BAR QUICK ACCOUNT SELECTOR ===',
        '// === END CORTEX MOBILE TOP BAR QUICK ACCOUNT SELECTOR ==='
      );

      const makeAcctNode = (tag, opts = {}) => {
        const attrs = new Map(Object.entries(opts.attrs || {}));
        const classSet = new Set(opts.classes || []);
        const listeners = {};
        const node = {
          tagName: String(tag || 'DIV').toUpperCase(),
          id: opts.id || '',
          type: opts.type || '',
          disabled: Boolean(opts.disabled),
          innerText: opts.text || '',
          textContent: opts.text || '',
          title: '',
          style: {},
          children: [],
          parentElement: null,
          isConnected: opts.isConnected !== false,
          classList: {
            add: (...cs) => cs.forEach(c => classSet.add(c)),
            remove: (...cs) => cs.forEach(c => classSet.delete(c)),
            toggle: (c, f) => (f === undefined ? (classSet.has(c) ? classSet.delete(c) : classSet.add(c)) : (f ? classSet.add(c) : classSet.delete(c))),
            contains: (c) => classSet.has(c)
          },
          setAttribute: (k, v) => attrs.set(k, String(v)),
          getAttribute: (k) => attrs.has(k) ? attrs.get(k) : null,
          getBoundingClientRect: () => opts.rect || { left: 10, top: 8, width: 80, height: 30, bottom: 38 },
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
          closest: () => null,
          addEventListener: (ev, fn) => { listeners[ev] = fn; },
          dispatchEvent: () => true,
          querySelector: (sel) => {
            if (sel === '.vest-mobile-dock-acct-label') return node._labelSpan || null;
            if (sel === '.vest-mobile-dock-right') return node._rightSlot || null;
            const walk = (n) => {
              for (const c of (n.children || [])) {
                if (sel === `#${c.id}`) return c;
                const deep = walk(c);
                if (deep) return deep;
              }
              return null;
            };
            return walk(node);
          },
          querySelectorAll: () => node._menuItems || [],
          set innerHTML(val) {
            node._html = String(val || '');
            if (node._html.includes('vest-mobile-dock-acct-label')) {
              node._labelSpan = makeAcctNode('span', { classes: ['vest-mobile-dock-acct-label'] });
            }
          },
          triggerClick: () => { if (listeners.click) listeners.click({ stopPropagation: () => {} }); }
        };
        return node;
      };

      const settingsGear = makeAcctNode('button', { id: 'vest-mobile-dock-settings-btn' });
      const rightSlot = makeAcctNode('div', { classes: ['vest-mobile-dock-right'] });
      rightSlot.appendChild(settingsGear);
      const mockDock = makeAcctNode('div', { id: 'vest-cortex-mobile-dock', rect: { top: 0, bottom: 36, width: 390, height: 36 } });
      mockDock._rightSlot = rightSlot;
      mockDock.appendChild(rightSlot);

      const mockBody = makeAcctNode('body');
      mockBody.appendChild(mockDock);

      const nativeTrigger = makeAcctNode('button', { text: 'A16 ▾', attrs: { 'data-testid': 'account-switcher-trigger' } });
      const itemA16 = makeAcctNode('button', { text: 'A16\nActive Assessment · $5,003.68', attrs: { 'data-testid': 'account-item-a16', 'aria-selected': 'true' } });
      const itemF1 = makeAcctNode('button', { text: 'F1\nFunded · $10,250.00', attrs: { 'data-testid': 'account-item-f1' } });
      const dangerousLogout = makeAcctNode('button', { text: 'Disconnect Account', attrs: { 'data-testid': 'account-item-logout' } });
      const dangerousBuy = makeAcctNode('button', { text: 'New Assessment $99', attrs: { 'role': 'menuitem' } });

      let nativeMenuOpen = false;
      let activeBadge = 'A16';
      const clickedOrder = [];
      const toasts = [];
      const lsStore = {};

      const docMock = {
        body: mockBody,
        createElement: (tag) => makeAcctNode(tag),
        getElementById: (id) => {
          if (id === 'vest-cortex-mobile-dock') return mockDock;
          if (id === 'vest-mobile-dock-acct-btn') return rightSlot.children.find(c => c.id === 'vest-mobile-dock-acct-btn') || null;
          if (id === 'vest-mobile-acct-menu') return mockBody.children.find(c => c.id === 'vest-mobile-acct-menu') || null;
          return null;
        },
        querySelector: (sel) => {
          if (sel.includes('account-switcher-trigger')) return nativeTrigger;
          return null;
        },
        querySelectorAll: (sel) => {
          if (sel.includes('account-switcher-trigger')) return [nativeTrigger];
          if (sel.includes('account-item-')) return nativeMenuOpen ? [itemA16, itemF1, dangerousLogout, dangerousBuy] : [];
          return [];
        },
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: (ev) => {
          if (ev && ev.key === 'Escape') nativeMenuOpen = false;
          return true;
        }
      };

      const acctCtx = {
        Date, Math, Number, String, Boolean, Array, Object, Set, Map, JSON, Promise, console,
        setTimeout: (fn, ms) => (ms <= 100 ? (fn(), 0) : 0),
        KeyboardEvent: function (type, opts) { return { type, ...(opts || {}) }; },
        PointerEvent: function (type, opts) { return { type, ...(opts || {}) }; },
        CORTEX_MOBILE_DOCK_ID: 'vest-cortex-mobile-dock',
        document: docMock,
        window: {
          localStorage: {
            getItem: (k) => (k in lsStore ? lsStore[k] : null),
            setItem: (k, v) => { lsStore[k] = String(v); }
          }
        },
        escapeHtml: (s) => String(s || ''),
        getActivePerpFirm: () => ({ id: 'hypernova', name: 'Hypernova' }),
        getChartVisualsHostFirmId: () => 'hypernova',
        getAutoTrailHostFirmId: () => 'hypernova',
        readActiveHypernovaAccountBadgeKey: () => activeBadge,
        getMergedAccountSnapshotsList: () => [],
        closeStudioDropdown: () => {},
        dispatchHypernovaClick: (el) => {
          clickedOrder.push(el.getAttribute('data-testid') || el.innerText);
          if (el === nativeTrigger) nativeMenuOpen = !nativeMenuOpen;
          if (el === itemF1) { activeBadge = 'F1'; nativeMenuOpen = false; }
        },
        waitForHypernovaCondition: async (fn) => fn(),
        showToast: (m) => toasts.push(m),
        syncMobileTopDockAccountMetrics: () => {},
        syncHypernovaPositionsToMainWorld: () => {},
        applyHypernovaWorkspacePanelsLayout: () => {}
      };

      vm.runInNewContext(
        `${acctBlock}
         this.formatMobileCompactAccountLabel = formatMobileCompactAccountLabel;
         this.scrapeNativeAccountMenuItems = scrapeNativeAccountMenuItems;
         this.syncMobileDockAccountSelector = syncMobileDockAccountSelector;
         this.openMobileDockAccountMenu = openMobileDockAccountMenu;
         this.switchMobileVenueAccount = switchMobileVenueAccount;`,
        acctCtx
      );

      assert.strictEqual(acctCtx.formatMobileCompactAccountLabel('A16 · Active Assessment'), 'A16');
      assert.strictEqual(acctCtx.formatMobileCompactAccountLabel('Account 108'), 'Acc 108');

      // Mount pill in mobile dock before settings gear
      acctCtx.syncMobileDockAccountSelector();
      const acctBtn = rightSlot.children.find(c => c.id === 'vest-mobile-dock-acct-btn');
      assert.ok(acctBtn, 'Mobile dock must mount #vest-mobile-dock-acct-btn');
      assert.strictEqual(rightSlot.children[0].id, 'vest-mobile-dock-acct-btn', 'Account pill must insert before settings gear');
      assert.strictEqual(acctBtn._labelSpan.textContent, 'A16');
      assert.strictEqual(mockDock.classList.contains('has-acct-switcher'), true);

      // Opening menu probes native switcher, filters out Disconnect/Buy, closes native popover, and renders Cortex menu
      await acctCtx.openMobileDockAccountMenu(false);
      assert.strictEqual(nativeMenuOpen, false, 'Native popover must dismiss cleanly after probing');
      const menuEl = mockBody.children.find(c => c.id === 'vest-mobile-acct-menu');
      assert.ok(menuEl, 'Cortex mobile account menu must render');
      const listEl = menuEl.children[1];
      assert.strictEqual(listEl.children.length, 2, 'Must list only safe A16 and F1 accounts (filtering out Disconnect & New Assessment)');

      // Tap F1 row -> opens native switcher and clicks exact account-item-f1!
      const f1Row = listEl.children.find(r => {
        const k = r.getAttribute('data-acct-key');
        return k === 'f1' || k === 'account-item-f1';
      });
      assert.ok(f1Row, 'F1 row must be present in menu');
      await acctCtx.switchMobileVenueAccount({ key: 'account-item-f1', id: 'account-item-f1', testId: 'account-item-f1', badge: 'F1', name: 'F1 · Funded', shortLabel: 'F1', isActive: false });
      assert.ok(clickedOrder.includes('account-item-f1'), 'Switching must click exact safe target account item');
      assert.strictEqual(activeBadge, 'F1');
      acctCtx.syncMobileDockAccountSelector();
      assert.strictEqual(acctBtn._labelSpan.textContent, 'F1', 'Mobile Cortex bar pill must update immediately to F1');
      assert.ok(toasts.some(t => t.includes('Switched account → F1')), 'Must show swap confirmation toast');

      assert.ok(cssSrc.includes('.vest-mobile-dock-acct-btn') && cssSrc.includes('#vest-mobile-acct-menu'), 'CSS must style mobile account selector pill and dropdown menu');
      console.log('✓ Mobile Cortex Bar Quick Account Selector (probe, dangerous-action filter, 1-tap swap & pill sync) verified');

      // 5B. Vest 2.0 (next.vestmarkets.com) regression: garbled "110Account 110Instant" active name,
      // strict deduplication against "Account 110", ghost-account filtering, and non-bouncing single .click() Radix swap!
      {
        const vestRight = makeAcctNode('div', { classes: ['vest-mobile-dock-right'] });
        const vestGear = makeAcctNode('button', { id: 'vest-mobile-dock-settings-btn' });
        vestRight.appendChild(vestGear);
        const vestDock = makeAcctNode('div', { id: 'vest-cortex-mobile-dock', rect: { top: 0, bottom: 36, width: 390, height: 36 } });
        vestDock._rightSlot = vestRight;
        vestDock.appendChild(vestRight);
        const vestBody = makeAcctNode('body');
        vestBody.appendChild(vestDock);

        let vestMenuOpen = false;
        let vestActiveRawName = '110Account 110Instant';
        let triggerClickCalls = 0;
        let triggerPointerCalls = 0;
        let item108ClickCalls = 0;

        const vestTrigger = makeAcctNode('button', { text: vestActiveRawName, attrs: { 'data-testid': 'account-selector-trigger' } });
        vestTrigger.click = () => { triggerClickCalls++; vestMenuOpen = !vestMenuOpen; };
        vestTrigger.dispatchEvent = (ev) => {
          if (ev && ev.type === 'pointerdown') { triggerPointerCalls++; vestMenuOpen = !vestMenuOpen; }
          return true;
        };

        const row108 = makeAcctNode('div', { text: '108\nAccount 108\nINSTANT\nOPEN · Vest Capital Instant', attrs: { 'data-testid': 'account-item-108', 'role': 'menuitem' } });
        row108.click = () => { item108ClickCalls++; vestActiveRawName = '108Account 108Instant'; vestTrigger.innerText = vestActiveRawName; vestTrigger.textContent = vestActiveRawName; vestMenuOpen = false; };
        const row110 = makeAcctNode('div', { text: '110\nAccount 110\nINSTANT\nOPEN · Vest Capital Instant', attrs: { 'data-testid': 'account-item-110', 'role': 'menuitem', 'aria-selected': 'true' } });
        const row111 = makeAcctNode('div', { text: '111\nAccount 111\nINSTANT\nOPEN · Vest Capital Instant', attrs: { 'data-testid': 'account-item-111', 'role': 'menuitem' } });

        const vestDoc = {
          body: vestBody,
          createElement: (tag) => makeAcctNode(tag),
          getElementById: (id) => {
            if (id === 'vest-cortex-mobile-dock') return vestDock;
            if (id === 'vest-mobile-dock-acct-btn') return vestRight.children.find(c => c.id === 'vest-mobile-dock-acct-btn') || null;
            if (id === 'vest-mobile-acct-menu') return vestBody.children.find(c => c.id === 'vest-mobile-acct-menu') || null;
            return null;
          },
          querySelector: (sel) => (sel.includes('account-selector-trigger') ? vestTrigger : null),
          querySelectorAll: (sel) => {
            if (sel.includes('account-selector-trigger')) return [vestTrigger];
            if (sel.includes('account-item-')) return vestMenuOpen ? [row108, row110, row111] : [];
            return [];
          },
          addEventListener: () => {},
          removeEventListener: () => {},
          dispatchEvent: (ev) => { if (ev && ev.key === 'Escape') vestMenuOpen = false; return true; }
        };

        const vestLs = {};
        const vestToasts = [];
        const vestCtx = {
          Date, Math, Number, String, Boolean, Array, Object, Set, Map, JSON, Promise, console,
          setTimeout: (fn, ms) => (ms <= 100 ? (fn(), 0) : 0),
          KeyboardEvent: function (type, opts) { return { type, ...(opts || {}) }; },
          PointerEvent: function (type, opts) { return { type, ...(opts || {}) }; },
          CORTEX_MOBILE_DOCK_ID: 'vest-cortex-mobile-dock',
          document: vestDoc,
          window: { localStorage: { getItem: (k) => (k in vestLs ? vestLs[k] : null), setItem: (k, v) => { vestLs[k] = String(v); } } },
          escapeHtml: (s) => String(s || ''),
          getActivePerpFirm: () => ({ id: 'vest', name: 'Vest Markets' }),
          getChartVisualsHostFirmId: () => 'vest',
          getAutoTrailHostFirmId: () => 'vest',
          readCurrentSelectedAccount: () => ({ name: vestActiveRawName, id: vestActiveRawName }),
          // Stale ghost accounts (Account 93 & Funded 3) in snapshots registry should NOT pollute authoritative live Vest switcher list!
          getMergedAccountSnapshotsList: () => [
            { key: 'vest::Account 93', id: 'Account 93', name: 'Account 93', firmId: 'vest', balance: 0 },
            { key: 'vest::Funded 3', id: 'Funded 3', name: 'Funded 3', firmId: 'vest', balance: 500 },
            { key: 'vest::Account 108', id: 'Account 108', name: 'Account 108', firmId: 'vest', balance: 487.52 }
          ],
          closeStudioDropdown: () => {},
          dispatchHypernovaClick: (el) => {
            // Simulate toggle-bounce if both pointerdown & click fire together!
            if (el === vestTrigger) { vestMenuOpen = !vestMenuOpen; vestMenuOpen = !vestMenuOpen; }
          },
          waitForHypernovaCondition: async (fn) => fn(),
          showToast: (m) => vestToasts.push(m),
          syncMobileTopDockAccountMetrics: () => {},
          syncHypernovaPositionsToMainWorld: () => {},
          applyHypernovaWorkspacePanelsLayout: () => {}
        };

        vm.runInNewContext(
          `${acctBlock}
           this.cleanMobileAccountLabelInfo = cleanMobileAccountLabelInfo;
           this.syncMobileDockAccountSelector = syncMobileDockAccountSelector;
           this.openMobileDockAccountMenu = openMobileDockAccountMenu;
           this.switchMobileVenueAccount = switchMobileVenueAccount;`,
          vestCtx
        );

        const c110 = vestCtx.cleanMobileAccountLabelInfo('110Account 110Instant');
        assert.strictEqual(c110.name, 'Account 110', 'Must clean "110Account 110Instant" -> "Account 110"');
        assert.strictEqual(c110.shortLabel, 'Acc 110', 'Compact pill label must be "Acc 110"');
        assert.strictEqual(c110.normKey, 'account110');

        vestCtx.syncMobileDockAccountSelector();
        const vestPill = vestRight.children.find(c => c.id === 'vest-mobile-dock-acct-btn');
        assert.strictEqual(vestPill._labelSpan.textContent, 'Acc 110', 'Top bar pill must show "Acc 110" (never "110Account ...")');

        await vestCtx.openMobileDockAccountMenu(false);
        const vMenu = vestBody.children.find(c => c.id === 'vest-mobile-acct-menu');
        const vRows = vMenu.children[1].children;
        assert.strictEqual(vRows.length, 3, 'Must show exactly the 3 live accounts (Account 110 deduplicated, stale Account 93 & Funded 3 excluded)');
        assert.ok(vRows[0]._html.includes('Account 110') && vRows[0]._html.includes('ACTIVE'), 'Account 110 must appear once as ACTIVE');
        assert.ok(!vRows.some(r => r._html.includes('110Account')), 'Must NEVER render garbled "110Account 110Instant"');
        assert.ok(vRows.some(r => r._html.includes('$487.52')), 'Authoritative live Account 108 should still be enriched with $487.52 balance from snapshots');

        // Switch to Account 108 -> must open via single .click() (0 pointerdown bounce!), click Account 108, and update pill to Acc 108!
        const okSwap = await vestCtx.switchMobileVenueAccount({ key: 'account-item-108', normKey: 'account108', testId: 'account-item-108', name: 'Account 108', shortLabel: 'Acc 108', isActive: false });
        assert.strictEqual(okSwap, true, 'Vest 2.0 account switch must succeed cleanly');
        assert.strictEqual(triggerPointerCalls, 0, 'Must NOT double-fire pointerdown when single .click() opens switcher');
        assert.strictEqual(item108ClickCalls, 1, 'Must click Account 108 row once');
        vestCtx.syncMobileDockAccountSelector();
        assert.strictEqual(vestPill._labelSpan.textContent, 'Acc 108', 'Pill must update immediately to Acc 108');
        console.log('✓ Vest 2.0 (next.vestmarkets.com) mobile account naming, deduplication, ghost filtering & non-bouncing Radix swap verified');
      }

      // 5C. Bundle-matched Vest 2.0 Mobile Vaul Drawer (`#mobile-account-selector`):
      // ALL 3 accounts share identical `data-testid="account-item-eval"`, 350+ char cards containing "Close"/"Drawdown",
      // inert outer <div> wrapper, and inner `<a href="/portfolio">` whose default navigation must be prevented while switching!
      {
        const mRight = makeAcctNode('div', { classes: ['vest-mobile-dock-right'] });
        mRight.appendChild(makeAcctNode('button', { id: 'vest-mobile-dock-settings-btn' }));
        const mDock = makeAcctNode('div', { id: 'vest-cortex-mobile-dock', rect: { top: 0, bottom: 36, width: 390, height: 36 } });
        mDock._rightSlot = mRight;
        mDock.appendChild(mRight);
        const mBody = makeAcctNode('body');
        mBody.appendChild(mDock);

        let drawerOpen = false;
        let curActive = '110Account 110Instant';
        let navigatedToPortfolio = false;
        let switchedToId = null;

        const drawerTrigger = makeAcctNode('button', {
          text: curActive,
          attrs: { 'data-testid': 'account-selector-trigger', 'data-slot': 'drawer-trigger' }
        });
        drawerTrigger.click = () => { drawerOpen = !drawerOpen; };

        const makeVestMobileCard = (num, uuid) => {
          const longCardText = `Account ${num}\nINSTANT\nOPEN · Vest Capital Instant\nBalance $500.00 · Unrealized PnL +$12.34 · Max Daily Loss $50.00 · Max Drawdown $100.00 · Profit Target $550.00 · Positions 1 · Close Positions Available · Withdraw Eligible After Target Reached · Sparkline History 1d 7d 30d Extra Padding To Exceed 220 Chars Easily`;
          const copyBtn = makeAcctNode('button', { text: '', attrs: { text: uuid }, rect: { width: 16, height: 16 } });
          const innerLink = makeAcctNode('a', { text: longCardText, attrs: { href: '/portfolio' }, rect: { width: 340, height: 120 } });
          const clickListeners = [];
          innerLink.addEventListener = (ev, fn) => { if (ev === 'click') clickListeners.push(fn); };
          innerLink.click = () => {
            let defaultPrevented = false;
            const syntheticEv = { preventDefault: () => { defaultPrevented = true; }, stopPropagation: () => {} };
            clickListeners.splice(0).forEach(fn => fn(syntheticEv));
            // React onClick runs Do(uuid) + closeDrawer()
            switchedToId = uuid;
            curActive = `${num}Account ${num}Instant`;
            drawerTrigger.innerText = curActive;
            drawerTrigger.textContent = curActive;
            drawerOpen = false;
            // React Router Link only navigates if !event.defaultPrevented!
            if (!defaultPrevented) navigatedToPortfolio = true;
          };
          innerLink.appendChild(copyBtn);

          // Inert outer <div data-testid="account-item-eval"> — has ZERO onClick handler, matching real Vest 2.0 fSt!
          const outerWrap = makeAcctNode('div', {
            text: longCardText,
            attrs: { 'data-testid': 'account-item-eval' },
            rect: { width: 350, height: 130 }
          });
          outerWrap.appendChild(innerLink);
          outerWrap.closest = (sel) => (sel.includes('mobile-account-selector') ? { id: 'mobile-account-selector' } : null);
          outerWrap.querySelector = (sel) => {
            if (sel === '[text]') return copyBtn;
            if (sel.includes('a')) return innerLink;
            return null;
          };
          outerWrap.querySelectorAll = (sel) => (sel.includes('a') ? [innerLink] : []);
          outerWrap.click = () => { throw new Error('Must NOT click inert outer <div data-testid="account-item-eval"> — must click inner <a>!'); };
          return outerWrap;
        };

        const card108 = makeVestMobileCard(108, 'uuid-108-aaaa');
        const card110 = makeVestMobileCard(110, 'uuid-110-bbbb');
        const card111 = makeVestMobileCard(111, 'uuid-111-cccc');

        const mDoc = {
          body: mBody,
          createElement: (tag) => makeAcctNode(tag),
          getElementById: (id) => {
            if (id === 'vest-cortex-mobile-dock') return mDock;
            if (id === 'vest-mobile-dock-acct-btn') return mRight.children.find(c => c.id === 'vest-mobile-dock-acct-btn') || null;
            if (id === 'vest-mobile-acct-menu') return mBody.children.find(c => c.id === 'vest-mobile-acct-menu') || null;
            return null;
          },
          querySelector: (sel) => (sel.includes('account-selector-trigger') ? drawerTrigger : null),
          querySelectorAll: (sel) => {
            if (sel.includes('account-selector-trigger')) return [drawerTrigger];
            if (sel.includes('account-item-')) return drawerOpen ? [card108, card110, card111] : [];
            return [];
          },
          addEventListener: () => {},
          removeEventListener: () => {},
          dispatchEvent: (ev) => { if (ev && ev.key === 'Escape') drawerOpen = false; return true; }
        };

        const mLs = {};
        const mCtx = {
          Date, Math, Number, String, Boolean, Array, Object, Set, Map, JSON, Promise, console,
          setTimeout: (fn, ms) => (ms <= 100 ? (fn(), 0) : 0),
          clearTimeout: () => {},
          KeyboardEvent: function (type, opts) { return { type, ...(opts || {}) }; },
          PointerEvent: function (type, opts) { return { type, ...(opts || {}) }; },
          CORTEX_MOBILE_DOCK_ID: 'vest-cortex-mobile-dock',
          document: mDoc,
          window: { localStorage: { getItem: (k) => (k in mLs ? mLs[k] : null), setItem: (k, v) => { mLs[k] = String(v); } } },
          escapeHtml: (s) => String(s || ''),
          getActivePerpFirm: () => ({ id: 'vest', name: 'Vest Markets' }),
          getChartVisualsHostFirmId: () => 'vest',
          getAutoTrailHostFirmId: () => 'vest',
          readCurrentSelectedAccount: () => ({ name: curActive, id: curActive }),
          getMergedAccountSnapshotsList: () => [],
          closeStudioDropdown: () => {},
          dispatchHypernovaClick: (el) => { if (el.click) el.click(); },
          waitForHypernovaCondition: async (fn) => fn(),
          showToast: () => {},
          syncMobileTopDockAccountMetrics: () => {},
          syncHypernovaPositionsToMainWorld: () => {},
          applyHypernovaWorkspacePanelsLayout: () => {}
        };
        vm.runInNewContext(
          `${acctBlock}
           this.openMobileDockAccountMenu = openMobileDockAccountMenu;
           this.switchMobileVenueAccount = switchMobileVenueAccount;
           this.syncMobileDockAccountSelector = syncMobileDockAccountSelector;`,
          mCtx
        );

        await mCtx.openMobileDockAccountMenu(false);
        const mMenu = mBody.children.find(c => c.id === 'vest-mobile-acct-menu');
        const mRows = mMenu.children[1].children;
        assert.strictEqual(mRows.length, 3, 'All 3 long-text Vest mobile cards sharing account-item-eval must be discovered');

        // Switch from Account 110 -> Account 111 (3rd card with identical data-testid="account-item-eval"!)
        const ok111 = await mCtx.switchMobileVenueAccount({
          key: 'uuid-111-cccc', id: 'uuid-111-cccc', normKey: 'account111', testId: 'account-item-eval',
          name: 'Account 111', shortLabel: 'Acc 111', isActive: false
        });
        assert.strictEqual(ok111, true, 'Switching to Account 111 via mobile Vaul drawer must succeed');
        assert.strictEqual(switchedToId, 'uuid-111-cccc', 'Must switch to EXACT Account 111 UUID (never collide with Account 108 on account-item-eval!)');
        assert.strictEqual(navigatedToPortfolio, false, 'Must prevent /portfolio navigation so user stays on live Trade chart');
        console.log('✓ Vest 2.0 mobile Vaul Drawer (shared account-item-eval, 350-char cards, inner <a> click & /portfolio nav guard) verified');
      }

      // 5D. Bundle-matched Vest 2.0 Radix DropdownMenuTrigger (`data-slot="dropdown-menu-trigger"`):
      // Trigger IGNORES .click() and ONLY opens on pointerdown(button=0, ctrlKey=false) — verify immediate open & switch!
      {
        const rRight = makeAcctNode('div', { classes: ['vest-mobile-dock-right'] });
        rRight.appendChild(makeAcctNode('button', { id: 'vest-mobile-dock-settings-btn' }));
        const rDock = makeAcctNode('div', { id: 'vest-cortex-mobile-dock', rect: { top: 0, bottom: 36, width: 390, height: 36 } });
        rDock._rightSlot = rRight;
        rDock.appendChild(rRight);
        const rBody = makeAcctNode('body');
        rBody.appendChild(rDock);

        let radixOpen = false;
        let radixActive = '110Account 110Instant';
        let radixSwitched = null;
        let radixClickIgnoredCount = 0;

        const radixTrigger = makeAcctNode('button', {
          text: radixActive,
          attrs: { 'data-testid': 'account-selector-trigger', 'data-slot': 'dropdown-menu-trigger', 'aria-haspopup': 'menu' }
        });
        // Real Radix DropdownMenuTrigger ignores .click() and opens ONLY on pointerdown!
        radixTrigger.click = () => { radixClickIgnoredCount++; };
        radixTrigger.dispatchEvent = (ev) => {
          if (ev && ev.type === 'pointerdown' && ev.button === 0 && !ev.ctrlKey) radixOpen = !radixOpen;
          return true;
        };

        const makeRadixItem = (num, uuid) => {
          const copyBtn = makeAcctNode('button', { text: '', attrs: { text: uuid }, rect: { width: 16, height: 16 } });
          const item = makeAcctNode('div', {
            text: `Account ${num}\nINSTANT\nOPEN · Vest Capital Instant`,
            attrs: { 'data-testid': 'account-item-eval', 'role': 'menuitem', 'data-slot': 'dropdown-menu-item' },
            rect: { width: 320, height: 52 }
          });
          item.querySelector = (sel) => (sel === '[text]' ? copyBtn : null);
          item.click = () => {
            radixSwitched = uuid;
            radixActive = `${num}Account ${num}Instant`;
            radixTrigger.innerText = radixActive;
            radixOpen = false;
          };
          return item;
        };
        const ri108 = makeRadixItem(108, 'uuid-r-108');
        const ri110 = makeRadixItem(110, 'uuid-r-110');
        const ri111 = makeRadixItem(111, 'uuid-r-111');

        const rDoc = {
          body: rBody,
          createElement: (tag) => makeAcctNode(tag),
          getElementById: (id) => (id === 'vest-cortex-mobile-dock' ? rDock : null),
          querySelector: (sel) => (sel.includes('account-selector-trigger') ? radixTrigger : null),
          querySelectorAll: (sel) => {
            if (sel.includes('account-selector-trigger')) return [radixTrigger];
            if (sel.includes('account-item-')) return radixOpen ? [ri108, ri110, ri111] : [];
            return [];
          },
          addEventListener: () => {},
          removeEventListener: () => {},
          dispatchEvent: (ev) => { if (ev && ev.key === 'Escape') radixOpen = false; return true; }
        };

        const rLs = {};
        const rCtx = {
          Date, Math, Number, String, Boolean, Array, Object, Set, Map, JSON, Promise, console,
          setTimeout: (fn, ms) => (ms <= 100 ? (fn(), 0) : 0),
          clearTimeout: () => {},
          KeyboardEvent: function (type, opts) { return { type, ...(opts || {}) }; },
          PointerEvent: function (type, opts) { return { type, ...(opts || {}) }; },
          CORTEX_MOBILE_DOCK_ID: 'vest-cortex-mobile-dock',
          document: rDoc,
          window: { localStorage: { getItem: (k) => (k in rLs ? rLs[k] : null), setItem: (k, v) => { rLs[k] = String(v); } } },
          escapeHtml: (s) => String(s || ''),
          getActivePerpFirm: () => ({ id: 'vest', name: 'Vest Markets' }),
          getChartVisualsHostFirmId: () => 'vest',
          getAutoTrailHostFirmId: () => 'vest',
          readCurrentSelectedAccount: () => ({ name: radixActive, id: radixActive }),
          getMergedAccountSnapshotsList: () => [],
          closeStudioDropdown: () => {},
          dispatchHypernovaClick: () => {},
          waitForHypernovaCondition: async (fn) => fn(),
          showToast: () => {},
          syncMobileTopDockAccountMetrics: () => {},
          syncHypernovaPositionsToMainWorld: () => {},
          applyHypernovaWorkspacePanelsLayout: () => {}
        };
        vm.runInNewContext(
          `${acctBlock}
           this.switchMobileVenueAccount = switchMobileVenueAccount;`,
          rCtx
        );

        const okR = await rCtx.switchMobileVenueAccount({
          key: 'uuid-r-111', id: 'uuid-r-111', normKey: 'account111', testId: 'account-item-eval',
          name: 'Account 111', shortLabel: 'Acc 111', isActive: false
        });
        assert.strictEqual(okR, true, 'Radix DropdownMenuTrigger switch must succeed');
        assert.strictEqual(radixClickIgnoredCount, 0, 'Must choose pointerdown FIRST for data-slot="dropdown-menu-trigger" (0 wasted .click())');
        assert.strictEqual(radixSwitched, 'uuid-r-111', 'Must click exact Account 111 row');
        console.log('✓ Vest 2.0 Radix DropdownMenuTrigger pointerdown-first open & exact UUID switch verified');
      }

      // 5E. Main-World React Fiber Live Account Discovery & Instant In-Place Switch (Vest 2.0 + Hypernova CO/bO/vO)
      {
        const mainSrc = fs.readFileSync(path.join(rootDir, 'content', 'content-main.js'), 'utf8');
        const fiberBlock = extractBlock(
          mainSrc,
          '// === MAIN-WORLD REACT FIBER LIVE ACCOUNT DISCOVERY & INSTANT SWITCHER ===',
          '// === END MAIN-WORLD REACT FIBER LIVE ACCOUNT DISCOVERY & INSTANT SWITCHER ==='
        );

        let vestZustandActive = 'uuid-110';
        let hnSelected = 'hn-a16';
        const emitted = [];

        const vestTriggerEl = {
          __reactFiber$mock: {
            memoizedState: {
              // dI() useMemo tuple: [computedObject, deps]
              memoizedState: [{
                evalAccounts: [
                  { id: 'uuid-108', capitalAccount: { name: 'Account 108', stage: 'instant', status: 'open' } },
                  { id: 'uuid-110', capitalAccount: { name: 'Account 110', stage: 'instant', status: 'open' } },
                  { id: 'uuid-111', capitalAccount: { name: 'Account 111', stage: 'instant', status: 'open' } }
                ],
                fundedAccounts: [],
                mainAccount: null
              }, []],
              next: {
                memoizedState: {
                  activeAccountId: 'uuid-110',
                  setActiveAccountId: (id) => { vestZustandActive = id; }
                },
                next: null
              }
            },
            return: null
          }
        };

        const hnTriggerEl = {
          __reactFiber$mock: {
            memoizedProps: {
              triggerLabel: 'A16',
              children: [
                { props: { account: { tradingAccountId: 'hn-a16' }, label: 'A16', planLabel: '$5K', isSelected: true, onSelect: () => { hnSelected = 'hn-a16'; } } },
                { props: { account: { tradingAccountId: 'hn-f1' }, label: 'F1', planLabel: '$10K', isSelected: false, onSelect: () => { hnSelected = 'hn-f1'; } } }
              ]
            },
            return: null
          }
        };

        const runFiberTest = (triggerSelector, triggerEl) => {
          const fCtx = {
            Date, Math, Number, String, Boolean, Array, Object, Set, Map, JSON,
            window: {},
            document: {
              querySelector: (sel) => (sel === triggerSelector ? triggerEl : null),
              querySelectorAll: (sel) => (sel === triggerSelector ? [triggerEl] : [])
            },
            postToIsolated: (m) => emitted.push(m)
          };
          fCtx.window.top = fCtx.window;
          vm.runInNewContext(
            `${fiberBlock}
             this.scanVenueSwitcherAccountsFromFiber = scanVenueSwitcherAccountsFromFiber;
             this.executeMainWorldAccountSwitch = executeMainWorldAccountSwitch;`,
            fCtx
          );
          return fCtx;
        };

        const vestFiberCtx = runFiberTest('[data-testid="account-selector-trigger"]', vestTriggerEl);
        const vDisc = vestFiberCtx.scanVenueSwitcherAccountsFromFiber(true);
        assert.strictEqual(vDisc.accounts.length, 3, 'Vest Fiber scan must passively discover all 3 accounts without opening drawer');
        const vSw = vestFiberCtx.executeMainWorldAccountSwitch({ id: 'uuid-111', normKey: 'account111', name: 'Account 111' });
        assert.strictEqual(vSw.ok, true);
        assert.strictEqual(vestZustandActive, 'uuid-111', 'Vest Fiber switcher must invoke setActiveAccountId directly');

        const hnFiberCtx = runFiberTest('[data-testid="account-switcher-trigger"]', hnTriggerEl);
        const hDisc = hnFiberCtx.scanVenueSwitcherAccountsFromFiber(true);
        assert.strictEqual(hDisc.accounts.length, 2, 'Hypernova Fiber scan must passively discover A16 & F1 without opening popover');
        const hSw = hnFiberCtx.executeMainWorldAccountSwitch({ id: 'hn-f1', badge: 'F1', normKey: 'f1' });
        assert.strictEqual(hSw.ok, true);
        assert.strictEqual(hnSelected, 'hn-f1', 'Hypernova Fiber switcher must invoke vO onSelect directly');

        // Real Vest 2.0 selector-only dI() (no setActiveAccountId on hooks, mainAccount present, [text] UUID active mark,
        // downward #root.__reactContainer$ fallback, AND mounted <a href="/portfolio"> vs <div role="menuitem"> defaultPrevented!)
        let mobileCardSwitched = null;
        let mobileCardDefaultPrevented = null;
        let radixMenuSwitched = null;
        let radixMenuDefaultPrevented = null;
        const rootContainerEl = {
          __reactContainer$mock: {
            current: {
              child: {
                memoizedState: {
                  memoizedState: [{
                    evalAccounts: [
                      { id: 'uuid-108', capitalAccount: { name: 'Account 108', stage: 'instant', status: 'open' } },
                      { id: 'uuid-110', capitalAccount: { name: 'Account 110', stage: 'instant', status: 'open' } }
                    ],
                    fundedAccounts: [],
                    mainAccount: { id: 'uuid-primary', capitalAccount: null }
                  }, []],
                  next: null
                }
              }
            }
          }
        };
        const trigWithCopy = {
          querySelector: (s) => (s === '[text]' ? { getAttribute: (a) => (a === 'text' ? 'uuid-110' : null) } : null)
        };
        const mobileLinkNode = {
          tagName: 'A',
          getAttribute: (a) => (a === 'href' ? '/portfolio' : null),
          __reactProps$mock: {
            onClick: (ev) => {
              mobileCardSwitched = 'uuid-108';
              mobileCardDefaultPrevented = Boolean(ev && ev.defaultPrevented);
            }
          }
        };
        const mobileCardWrap = {
          tagName: 'DIV',
          innerText: 'Account 108 INSTANT',
          getAttribute: (a) => (a === 'data-testid' ? 'account-item-eval' : null),
          querySelector: (s) => (s === '[text]' ? { getAttribute: () => 'uuid-108' } : mobileLinkNode)
        };
        const radixItemWrap = {
          tagName: 'DIV',
          innerText: 'Account 110 INSTANT',
          getAttribute: (a) => (a === 'role' ? 'menuitem' : (a === 'data-testid' ? 'account-item-eval' : null)),
          querySelector: (s) => (s === '[text]' ? { getAttribute: () => 'uuid-110' } : null),
          __reactProps$mock: {
            onClick: (ev) => {
              radixMenuSwitched = 'uuid-110';
              radixMenuDefaultPrevented = Boolean(ev && ev.defaultPrevented);
            }
          }
        };
        const realVestCtx = {
          Date, Math, Number, String, Boolean, Array, Object, Set, Map, JSON,
          window: {},
          document: {
            querySelector: (sel) => (sel === '[data-testid="account-selector-trigger"]' ? trigWithCopy : null),
            querySelectorAll: (sel) => {
              if (sel === '#root' || sel === 'header, nav, #root, #__next') return [rootContainerEl];
              if (sel === '[data-testid^="account-item-"]') return [mobileCardWrap, radixItemWrap];
              return [];
            }
          },
          postToIsolated: (m) => emitted.push(m)
        };
        realVestCtx.window.top = realVestCtx.window;
        vm.runInNewContext(
          `${fiberBlock}
           this.scanVenueSwitcherAccountsFromFiber = scanVenueSwitcherAccountsFromFiber;
           this.executeMainWorldAccountSwitch = executeMainWorldAccountSwitch;`,
          realVestCtx
        );
        const rvDisc = realVestCtx.scanVenueSwitcherAccountsFromFiber(true);
        assert.strictEqual(rvDisc.accounts.length, 3, 'Must discover evalAccounts + mainAccount ("Primary Account") via #root.__reactContainer$ BFS');
        assert.ok(rvDisc.accounts.some(a => a.id === 'uuid-primary' && a.name === 'Primary Account'), 'mainAccount must resolve to "Primary Account"');
        assert.ok(rvDisc.accounts.some(a => a.id === 'uuid-110' && a.isActive === true), 'Active UUID from trigger [text] must mark Account 110 active');

        const mSw = realVestCtx.executeMainWorldAccountSwitch({ id: 'uuid-108', normKey: 'account108', name: 'Account 108' });
        assert.strictEqual(mSw.ok, true);
        assert.strictEqual(mobileCardSwitched, 'uuid-108');
        assert.strictEqual(mobileCardDefaultPrevented, true, 'Mounted <a href="/portfolio"> reactProps.onClick MUST pass defaultPrevented=true to stay on Trade chart');

        const rSw = realVestCtx.executeMainWorldAccountSwitch({ id: 'uuid-110', normKey: 'account110', name: 'Account 110' });
        assert.strictEqual(rSw.ok, true);
        assert.strictEqual(radixMenuSwitched, 'uuid-110');
        assert.strictEqual(radixMenuDefaultPrevented, false, 'Mounted Radix [role="menuitem"] reactProps.onClick MUST keep defaultPrevented=false so Radix closes menu');
        console.log('✓ Main-World React Fiber passive discovery & instant in-place switch (Vest 2.0 + Hypernova) verified');
      }

      // 5F. End-to-End Wired Isolated <-> Main World Bridge Tests:
      // (a) Vest 2.0 Zustand v5 useCallback deps[0] (`V` + `Pe` + `yr`) with hidden desktop Lye() (`max-md:hidden`)
      // (b) Vest 2.0 delayed-mount Vaul Drawer (`dashboard-card-profit-<UUID>`, NO `[text]`, never double-toggles trigger!)
      // (c) Vest 2.0 Radix `eft`/`AR` (`personal-risk-controls-open-<UUID>`, avatar prefix "F"/"P" skip, Funded 3 auto-click)
      // (d) Hypernova `bO`/`vO` with duplicate "Active Assessment" titles across A16 & A17 (must key by badge, never collapse!)
      {
        const mainSrc = fs.readFileSync(path.join(rootDir, 'content', 'content-main.js'), 'utf8');
        const fiberBlock = extractBlock(
          mainSrc,
          '// === MAIN-WORLD REACT FIBER LIVE ACCOUNT DISCOVERY & INSTANT SWITCHER ===',
          '// === END MAIN-WORLD REACT FIBER LIVE ACCOUNT DISCOVERY & INSTANT SWITCHER ==='
        );

        // (a) Real Vest 2.0 Zustand v5 useCallback deps[0] (`V`, `Pe`, `yr`) + hidden desktop header!
        {
          let vActiveId = 'uuid-110-bbbb';
          let vSwitchCalls = 0;
          const vToasts = [];
          const vestAccts = [
            { id: 'uuid-primary-000', cap: null },
            { id: 'uuid-108-aaaa', cap: { id: 'uuid-108-aaaa', name: 'Account 108', index: 108, stage: 'instant', status: 'open' } },
            { id: 'uuid-110-bbbb', cap: { id: 'uuid-110-bbbb', name: 'Account 110', index: 110, stage: 'instant', status: 'open' } },
            { id: 'uuid-funded-333', cap: { id: 'uuid-funded-333', name: 'Funded 3', index: 3, stage: 'live', status: 'open' } },
            { id: 'uuid-closed-93', cap: { id: 'uuid-closed-93', name: 'Account 93', index: 93, stage: 'instant', status: 'failed' } }
          ];
          const Vstore = {
            getState: () => ({
              activeAccountId: vActiveId,
              primaryAccountId: 'uuid-primary-000',
              accounts: Object.fromEntries(vestAccts.map(a => [a.id, { id: a.id, type: 'perp' }])),
              setActiveAccountId: (nextId) => { vActiveId = nextId; vSwitchCalls++; }
            }),
            setState: () => {},
            subscribe: () => () => {}
          };
          const PeStore = {
            getState: () => ({
              clearCapitalStore: () => {},
              accounts: Object.fromEntries(vestAccts.filter(a => a.cap).map(a => [a.id, a.cap]))
            }),
            setState: () => {},
            subscribe: () => () => {}
          };
          const yrStore = {
            getState: () => ({ namesByAccount: { 'uuid-108-aaaa': 'Account 108' } }),
            setState: () => {},
            subscribe: () => () => {}
          };
          const rootEl = {
            __reactContainer$v5: {
              current: {
                child: {
                  memoizedState: {
                    // Exact Zustand v5 St(n, s): React.useCallback(() => s(n.getState()), [n, s])!
                    memoizedState: [() => vActiveId, [Vstore, (s) => s.activeAccountId]],
                    next: {
                      memoizedState: [() => PeStore.getState().accounts, [PeStore, (s) => s.accounts]],
                      next: {
                        memoizedState: [() => yrStore.getState().namesByAccount, [yrStore, (s) => s.namesByAccount]],
                        next: null
                      }
                    }
                  }
                }
              }
            }
          };

          const zRight = makeAcctNode('div', { classes: ['vest-mobile-dock-right'] });
          zRight.appendChild(makeAcctNode('button', { id: 'vest-mobile-dock-settings-btn' }));
          const zDock = makeAcctNode('div', { id: 'vest-cortex-mobile-dock', rect: { top: 0, bottom: 36, width: 390, height: 36 } });
          zDock._rightSlot = zRight;
          zDock.appendChild(zRight);
          const zBody = makeAcctNode('body');
          zBody.appendChild(zDock);

          const zMainDoc = {
            querySelector: () => null,
            querySelectorAll: (sel) => (sel.includes('#root') ? [rootEl] : [])
          };
          let zIsoCtx = null;
          const zMainCtx = {
            Date, Math, Number, String, Boolean, Array, Object, Set, Map, JSON,
            window: {},
            document: zMainDoc,
            postToIsolated: (msg) => {
              if (!zIsoCtx) return;
              if (msg.type === 'VEST_MOBILE_LIVE_ACCOUNTS_DISCOVERED') zIsoCtx.handleMainWorldLiveAccountsDiscovered(msg.payload);
              if (msg.type === 'VEST_TV_SWITCH_ACCOUNT_RESULT') zIsoCtx.handleMainWorldSwitchAccountResult(msg.payload);
            }
          };
          zMainCtx.window.top = zMainCtx.window;
          vm.runInNewContext(
            `${fiberBlock}
             this.scanVenueSwitcherAccountsFromFiber = scanVenueSwitcherAccountsFromFiber;
             this.executeMainWorldAccountSwitch = executeMainWorldAccountSwitch;`,
            zMainCtx
          );

          const zLs = {};
          const zIsoDoc = {
            body: zBody,
            createElement: (tag) => makeAcctNode(tag),
            getElementById: (id) => {
              if (id === 'vest-cortex-mobile-dock') return zDock;
              if (id === 'vest-mobile-dock-acct-btn') return zRight.children.find(c => c.id === 'vest-mobile-dock-acct-btn') || null;
              if (id === 'vest-mobile-acct-menu') return zBody.children.find(c => c.id === 'vest-mobile-acct-menu') || null;
              return null;
            },
            querySelector: () => null,
            querySelectorAll: () => [],
            addEventListener: () => {},
            removeEventListener: () => {},
            dispatchEvent: () => true
          };
          zIsoCtx = {
            Date, Math, Number, String, Boolean, Array, Object, Set, Map, JSON, Promise, console,
            setTimeout: (fn, ms) => (ms <= 160 ? (fn(), 0) : 0),
            clearTimeout: () => {},
            KeyboardEvent: function (type, opts) { return { type, ...(opts || {}) }; },
            PointerEvent: function (type, opts) { return { type, ...(opts || {}) }; },
            CORTEX_MOBILE_DOCK_ID: 'vest-cortex-mobile-dock',
            document: zIsoDoc,
            window: { localStorage: { getItem: (k) => (k in zLs ? zLs[k] : null), setItem: (k, v) => { zLs[k] = String(v); } } },
            escapeHtml: (s) => String(s || ''),
            getActivePerpFirm: () => ({ id: 'vest', name: 'Vest Markets' }),
            getChartVisualsHostFirmId: () => 'vest',
            getAutoTrailHostFirmId: () => 'vest',
            readCurrentSelectedAccount: () => null, // desktop Lye() hidden (max-md:hidden)!
            getMergedAccountSnapshotsList: () => [],
            closeStudioDropdown: () => {},
            postToMainWorlds: (msg) => {
              if (msg.type === 'VEST_TV_SCAN_LIVE_ACCOUNTS_MAIN') {
                zMainCtx.scanVenueSwitcherAccountsFromFiber(true);
              } else if (msg.type === 'VEST_TV_SWITCH_ACCOUNT_MAIN') {
                const res = zMainCtx.executeMainWorldAccountSwitch(msg.payload || {});
                zIsoCtx.handleMainWorldSwitchAccountResult({ reqId: msg.payload.reqId, ...res });
              }
            },
            dispatchHypernovaClick: () => {},
            waitForHypernovaCondition: async (fn) => fn(),
            showToast: (m) => vToasts.push(String(m)),
            syncMobileTopDockAccountMetrics: () => {},
            syncHypernovaPositionsToMainWorld: () => {},
            applyHypernovaWorkspacePanelsLayout: () => {}
          };
          vm.runInNewContext(
            `${acctBlock}
             this.handleMainWorldLiveAccountsDiscovered = handleMainWorldLiveAccountsDiscovered;
             this.handleMainWorldSwitchAccountResult = handleMainWorldSwitchAccountResult;
             this.openMobileDockAccountMenu = openMobileDockAccountMenu;
             this.switchMobileVenueAccount = switchMobileVenueAccount;
             this.syncMobileDockAccountSelector = syncMobileDockAccountSelector;`,
            zIsoCtx
          );

          await zIsoCtx.openMobileDockAccountMenu(false);
          const zMenu = zBody.children.find(c => c.id === 'vest-mobile-acct-menu');
          assert.ok(zMenu, 'Cortex menu must render via Zustand v5 Fiber even when desktop Lye() trigger is hidden');
          const zRows = zMenu.children[1].children;
          assert.strictEqual(zRows.length, 4, 'Must discover all 4 active Vest accounts (Primary, 108, 110, Funded 3) and exclude failed Account 93');
          assert.ok(!zRows.some(r => r._html.includes('Account 93')), 'Failed Account 93 must never appear');
          assert.ok(zRows[0]._html.includes('Account 110') && zRows[0]._html.includes('ACTIVE'), 'Account 110 must be ACTIVE');

          const swapped = await zIsoCtx.switchMobileVenueAccount({
            key: 'uuid-108-aaaa', id: 'uuid-108-aaaa', normKey: 'account108', name: 'Account 108', shortLabel: 'Acc 108', isActive: false
          });
          assert.strictEqual(swapped, true, 'Zustand v5 switch must succeed instantly with zero visible DOM trigger');
          assert.strictEqual(vActiveId, 'uuid-108-aaaa', 'V.getState().setActiveAccountId must be called with exact UUID');
          assert.strictEqual(vSwitchCalls, 1);
          assert.ok(vToasts.some(t => t.includes('Switched account') && t.includes('Acc 108')), 'Must toast Switched account -> Acc 108');
          assert.ok(!vToasts.some(t => /tap .* in the open switcher/i.test(t)), 'Must NEVER tell user to tap one in the open switcher');
          const zPill = zRight.children.find(c => c.id === 'vest-mobile-dock-acct-btn');
          assert.strictEqual(zPill._labelSpan.textContent, 'Acc 108', 'Pill must flip immediately to Acc 108');
        }

        // (b) Vest 2.0 Tier 2 DOM: Delayed Vaul Drawer + Radix AR (`personal-risk-controls-open-<UUID>`, NO `[text]`, avatar prefix "F") + Hypernova duplicate "Active Assessment" titles!
        {
          // Hypernova A16 + A17 sharing "Active Assessment" title + F1 Funded
          const hnToasts = [];
          let hnOpen = false;
          let hnActive = 'A16';
          let hnSwitchedId = null;
          let hnPtrDowns = 0;

          const hnTrig = makeAcctNode('button', {
            text: hnActive,
            attrs: { 'data-testid': 'account-switcher-trigger', 'data-slot': 'dropdown-menu-trigger', 'aria-haspopup': 'menu', 'data-state': 'closed', 'aria-expanded': 'false' }
          });
          hnTrig.dispatchEvent = (ev) => {
            if (ev && ev.type === 'pointerdown' && ev.button === 0 && !ev.ctrlKey) {
              hnPtrDowns++;
              hnOpen = !hnOpen;
              hnTrig.setAttribute('data-state', hnOpen ? 'open' : 'closed');
              hnTrig.setAttribute('aria-expanded', hnOpen ? 'true' : 'false');
            }
            return true;
          };

          const makeHnRow = (uuid, badge, title) => {
            const titleNode = makeAcctNode('span', { text: title, classes: ['account-switcher-item-title'] });
            const lblAttr = makeAcctNode('span', { text: title, attrs: { 'data-testid': `account-label-${uuid}` } });
            const row = makeAcctNode('div', {
              text: `${title}\n${badge}\n$10K | Assessment`,
              attrs: { 'data-testid': `account-item-${uuid}`, 'role': 'menuitem', 'data-slot': 'dropdown-menu-item' },
              rect: { width: 280, height: 48 }
            });
            row.querySelector = (sel) => {
              if (sel.includes('account-switcher-item-title')) return titleNode;
              if (sel.includes('account-label-')) return lblAttr;
              return null;
            };
            row.click = () => {
              hnSwitchedId = uuid;
              hnActive = badge;
              hnTrig.innerText = badge;
              hnTrig.textContent = badge;
              hnOpen = false;
              hnTrig.setAttribute('data-state', 'closed');
              hnTrig.setAttribute('aria-expanded', 'false');
            };
            return row;
          };
          const rA16 = makeHnRow('hn-uuid-a16', 'A16', 'Active Assessment');
          const rA17 = makeHnRow('hn-uuid-a17', 'A17', 'Active Assessment');
          const rF1 = makeHnRow('hn-uuid-f1', 'F1', 'Funded Account');

          const hnRight = makeAcctNode('div', { classes: ['vest-mobile-dock-right'] });
          hnRight.appendChild(makeAcctNode('button', { id: 'vest-mobile-dock-settings-btn' }));
          const hnDock = makeAcctNode('div', { id: 'vest-cortex-mobile-dock', rect: { top: 0, bottom: 36, width: 390, height: 36 } });
          hnDock._rightSlot = hnRight;
          hnDock.appendChild(hnRight);
          const hnBody = makeAcctNode('body');
          hnBody.appendChild(hnDock);

          const hnDoc = {
            body: hnBody,
            createElement: (tag) => makeAcctNode(tag),
            getElementById: (id) => (id === 'vest-cortex-mobile-dock' ? hnDock : (id === 'vest-mobile-acct-menu' ? hnBody.children.find(c => c.id === 'vest-mobile-acct-menu') || null : null)),
            querySelector: (sel) => (sel.includes('account-switcher-trigger') ? hnTrig : null),
            querySelectorAll: (sel) => {
              if (sel.includes('account-switcher-trigger')) return [hnTrig];
              if (sel.includes('account-item-') || sel.includes('account-switcher-list')) return hnOpen ? [rA16, rA17, rF1] : [];
              return [];
            },
            addEventListener: () => {},
            removeEventListener: () => {},
            dispatchEvent: (ev) => { if (ev && ev.key === 'Escape') { hnOpen = false; hnTrig.setAttribute('data-state', 'closed'); } return true; }
          };

          const hnLs = {};
          const hnCtx = {
            Date, Math, Number, String, Boolean, Array, Object, Set, Map, JSON, Promise, console,
            setTimeout: (fn, ms) => (ms <= 160 ? (fn(), 0) : 0),
            clearTimeout: () => {},
            KeyboardEvent: function (type, opts) { return { type, ...(opts || {}) }; },
            PointerEvent: function (type, opts) { return { type, ...(opts || {}) }; },
            CORTEX_MOBILE_DOCK_ID: 'vest-cortex-mobile-dock',
            document: hnDoc,
            window: { localStorage: { getItem: (k) => (k in hnLs ? hnLs[k] : null), setItem: (k, v) => { hnLs[k] = String(v); } } },
            escapeHtml: (s) => String(s || ''),
            getActivePerpFirm: () => ({ id: 'hypernova', name: 'Hypernova' }),
            getChartVisualsHostFirmId: () => 'hypernova',
            getAutoTrailHostFirmId: () => 'hypernova',
            readActiveHypernovaAccountBadgeKey: () => hnActive,
            getMergedAccountSnapshotsList: () => [],
            closeStudioDropdown: () => {},
            dispatchHypernovaClick: (el) => { if (el.click) el.click(); },
            waitForHypernovaCondition: async (fn) => fn(),
            showToast: (m) => hnToasts.push(String(m)),
            syncMobileTopDockAccountMetrics: () => {},
            syncHypernovaPositionsToMainWorld: () => {},
            applyHypernovaWorkspacePanelsLayout: () => {}
          };
          vm.runInNewContext(
            `${acctBlock}
             this.openMobileDockAccountMenu = openMobileDockAccountMenu;
             this.switchMobileVenueAccount = switchMobileVenueAccount;`,
            hnCtx
          );

          await hnCtx.openMobileDockAccountMenu(false);
          const hnMenu = hnBody.children.find(c => c.id === 'vest-mobile-acct-menu');
          assert.strictEqual(hnMenu.children[1].children.length, 3, 'Hypernova A16, A17 (both titled "Active Assessment") and F1 MUST all be preserved (never collapsed!)');

          const okA17 = await hnCtx.switchMobileVenueAccount({
            key: 'hn-uuid-a17', id: 'hn-uuid-a17', badge: 'A17', normKey: 'a17', name: 'A17 · Active Assessment', shortLabel: 'A17', isActive: false
          });
          assert.strictEqual(okA17, true, 'Hypernova Tier 2 switch to A17 must auto-click and succeed');
          assert.strictEqual(hnSwitchedId, 'hn-uuid-a17', 'Must click exact A17 row itself');
          assert.strictEqual(hnOpen, false, 'Hypernova dropdown must close cleanly after switching');
          assert.ok(!hnToasts.some(t => /tap .* in the open switcher/i.test(t)), 'Must NEVER tell user to tap one in the open switcher');
        }
        console.log('✓ End-to-end Zustand v5 Fiber (Vest hidden Lye) + Hypernova duplicate-title badge keying & auto-click verified');
      }
    }

    console.log('ALL MOBILE USERSCRIPT & TOP DOCK TESTS PASSED');
  })().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
