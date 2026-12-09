const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const rootDir = path.resolve(__dirname, '..');
const isolatedSrc = fs.readFileSync(path.join(rootDir, 'content', 'content-isolated.js'), 'utf8');

function extractBlock(src, startMarker, endMarker) {
  const s = src.indexOf(startMarker);
  assert.notStrictEqual(s, -1, `Missing start marker: ${startMarker}`);
  const e = src.indexOf(endMarker, s);
  assert.notStrictEqual(e, -1, `Missing end marker: ${endMarker}`);
  return src.slice(s, e + endMarker.length);
}

const autoCloseBlock = extractBlock(
  isolatedSrc,
  '// === HYPERNOVA AUTO-CLOSE SEARCH MARKETS ON REFRESH ===',
  '// === END HYPERNOVA AUTO-CLOSE SEARCH MARKETS ON REFRESH ==='
);

function makeEl(tag, opts = {}) {
  const attrs = new Map(Object.entries(opts.attrs || {}));
  const children = [];
  const el = {
    tagName: String(tag || 'DIV').toUpperCase(),
    id: opts.id || '',
    placeholder: opts.placeholder || (opts.attrs && opts.attrs.placeholder) || '',
    innerText: opts.text || '',
    textContent: opts.text || '',
    disabled: Boolean(opts.disabled),
    isConnected: opts.isConnected !== false,
    parentElement: null,
    children,
    _rect: opts.rect || { left: 12, top: 90, width: 320, height: 42, bottom: 132 },
    getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
    hasAttribute: (k) => attrs.has(k),
    setAttribute: (k, v) => attrs.set(k, String(v)),
    getBoundingClientRect: () => el._rect,
    appendChild: (c) => { children.push(c); c.parentElement = el; return c; },
    querySelector: (sel) => {
      if (sel === 'svg') return opts.hasSvg ? { tagName: 'SVG' } : null;
      return null;
    },
    querySelectorAll: (sel) => {
      const out = [];
      const wantButtons = /button|role="button"/i.test(sel);
      const walk = (n) => {
        for (const c of n.children || []) {
          if (wantButtons && (c.tagName === 'BUTTON' || c.getAttribute('role') === 'button')) {
            out.push(c);
          }
          walk(c);
        }
      };
      walk(el);
      return out;
    },
    closest: (sel) => {
      let cur = el;
      while (cur) {
        if (sel.includes('symbol-toolbar-trigger') && cur.getAttribute('data-testid') === 'symbol-toolbar-trigger') return cur;
        cur = cur.parentElement;
      }
      return null;
    },
    blur: () => { el._blurred = true; },
    click: () => { if (opts.onClick) opts.onClick(); },
    dispatchEvent: (ev) => { if (opts.onDispatch) opts.onDispatch(ev); return true; }
  };
  return el;
}

// =========================================================================
// 1. Auto-dismiss Hypernova "Search markets" overlay on load when enabled
// =========================================================================
{
  let menuOpen = true;
  let closeClicks = 0;
  let intervalCb = null;
  let clearedIntervals = 0;
  let docListeners = {};

  const body = makeEl('body');
  const overlay = makeEl('div', {
    text: 'Search markets\nAll Markets Crypto Stocks Pre-IPO\nMarket Price 24h Change\nSTRK 0.04907 -8.18%',
    attrs: { role: 'dialog' }
  });
  const headerRow = makeEl('div');
  const inputWrap = makeEl('div');
  const searchInput = makeEl('input', { placeholder: 'Search markets', attrs: { placeholder: 'Search markets' } });
  const closeBtn = makeEl('button', {
    hasSvg: true,
    text: '',
    rect: { left: 320, top: 90, width: 38, height: 38, bottom: 128 },
    onClick: () => {
      closeClicks++;
      menuOpen = false;
      overlay.isConnected = false;
      searchInput.isConnected = false;
    }
  });
  inputWrap.appendChild(searchInput);
  headerRow.appendChild(inputWrap);
  headerRow.appendChild(closeBtn);
  overlay.appendChild(headerRow);
  body.appendChild(overlay);

  let fakeNow = 1000;
  const ctx = {
    Date: { now: () => fakeNow },
    KeyboardEvent: function (type, opts) { return { type, ...(opts || {}) }; },
    setInterval: (fn) => { intervalCb = fn; return 42; },
    clearInterval: () => { clearedIntervals++; intervalCb = null; },
    window: { getComputedStyle: () => ({ display: 'flex', visibility: 'visible', opacity: '1' }) },
    document: {
      body,
      documentElement: makeEl('html'),
      querySelectorAll: (sel) => (sel === 'input' ? (menuOpen ? [searchInput] : []) : []),
      querySelector: () => null,
      addEventListener: (ev, fn) => { docListeners[ev] = fn; },
      removeEventListener: (ev) => { delete docListeners[ev]; },
      dispatchEvent: () => true
    },
    isElementInsideCortexMobileUi: () => false,
    dispatchHypernovaClick: (b) => b.click()
  };

  vm.runInNewContext(
    `${autoCloseBlock}
     this.ensureHypernovaMarketMenuAutoCloseOnLoad = ensureHypernovaMarketMenuAutoCloseOnLoad;
     this.findOpenHypernovaMarketMenu = findOpenHypernovaMarketMenu;`,
    ctx
  );

  // Disabled setting must NOT touch open menu
  assert.strictEqual(ctx.ensureHypernovaMarketMenuAutoCloseOnLoad({ id: 'hypernova', enabled: true, autoCloseMarketMenuOnLoad: false }), false);
  assert.strictEqual(menuOpen, true, 'Disabled setting must leave Search markets menu untouched');
  assert.strictEqual(closeClicks, 0);

  // Enabled setting on Hypernova must blur input, click square X close button, and close menu cleanly
  assert.strictEqual(ctx.ensureHypernovaMarketMenuAutoCloseOnLoad({ id: 'hypernova', enabled: true, autoCloseMarketMenuOnLoad: true }), true);
  assert.strictEqual(searchInput._blurred, true, 'Search markets input should blur to prevent iOS keyboard pop');
  assert.strictEqual(closeClicks, 1, 'Must click the exact X close button beside Search markets');
  assert.strictEqual(menuOpen, false, 'Search markets menu must be closed');

  // After staying closed for > 1.4s, watcher must shut down completely (zero ongoing overhead)
  fakeNow += 1600;
  if (intervalCb) intervalCb();
  assert.strictEqual(clearedIntervals, 1, 'Watcher must self-teardown once menu stays closed');

  // If user opens Search markets later in session, re-running ensureHypernovaMarketMenuAutoCloseOnLoad must NOT close it!
  menuOpen = true;
  overlay.isConnected = true;
  searchInput.isConnected = true;
  assert.strictEqual(ctx.ensureHypernovaMarketMenuAutoCloseOnLoad({ id: 'hypernova', enabled: true, autoCloseMarketMenuOnLoad: true }), false);
  assert.strictEqual(menuOpen, true, 'Must NEVER close Search markets after initial refresh dismiss completed');
  console.log('✓ Hypernova auto-close on refresh (disabled guard, X button click, blur, auto-teardown) verified');
}

// =========================================================================
// 2. Manual user tap on symbol-toolbar-trigger immediately cancels auto-close
// =========================================================================
{
  let menuOpen = false;
  let closeClicks = 0;
  let docListeners = {};
  let fakeNow = 2000;

  const body = makeEl('body');
  const symTrigger = makeEl('button', { attrs: { 'data-testid': 'symbol-toolbar-trigger' } });
  const overlay = makeEl('div', {
    text: 'Search markets All Markets Crypto Stocks',
    attrs: { role: 'dialog' }
  });
  const searchInput = makeEl('input', { placeholder: 'Search markets', attrs: { placeholder: 'Search markets' } });
  const closeBtn = makeEl('button', { text: '×', onClick: () => { closeClicks++; menuOpen = false; } });
  overlay.appendChild(searchInput);
  overlay.appendChild(closeBtn);
  body.appendChild(overlay);

  const ctx = {
    Date: { now: () => fakeNow },
    KeyboardEvent: function (type, opts) { return { type, ...(opts || {}) }; },
    setInterval: () => 99,
    clearInterval: () => {},
    window: { getComputedStyle: () => ({ display: 'block', visibility: 'visible', opacity: '1' }) },
    document: {
      body,
      documentElement: makeEl('html'),
      querySelectorAll: (sel) => (sel === 'input' ? (menuOpen ? [searchInput] : []) : []),
      querySelector: () => symTrigger,
      addEventListener: (ev, fn) => { docListeners[ev] = fn; },
      removeEventListener: (ev) => { delete docListeners[ev]; },
      dispatchEvent: () => true
    },
    isElementInsideCortexMobileUi: () => false
  };

  vm.runInNewContext(
    `${autoCloseBlock}
     this.ensureHypernovaMarketMenuAutoCloseOnLoad = ensureHypernovaMarketMenuAutoCloseOnLoad;`,
    ctx
  );

  // Boot watcher active while menu isn't open yet
  assert.strictEqual(ctx.ensureHypernovaMarketMenuAutoCloseOnLoad({ id: 'hypernova', enabled: true, autoCloseMarketMenuOnLoad: true }), true);
  // User deliberately taps symbol-toolbar-trigger to open Search markets!
  docListeners.pointerdown({ target: symTrigger });
  menuOpen = true;
  assert.strictEqual(ctx.ensureHypernovaMarketMenuAutoCloseOnLoad({ id: 'hypernova', enabled: true, autoCloseMarketMenuOnLoad: true }), false);
  assert.strictEqual(closeClicks, 0, 'Manual tap on symbol-toolbar-trigger must cancel auto-close immediately');
  console.log('✓ Manual user-intent guard (symbol-toolbar-trigger tap) verified');
}

// =========================================================================
// 3. Escape fallback when no explicit close button is found & Settings wiring
// =========================================================================
{
  let escCount = 0;
  const body = makeEl('body');
  const overlay = makeEl('div', {
    text: 'Search markets All Markets Crypto Stocks',
    attrs: { role: 'dialog' }
  });
  const searchInput = makeEl('input', {
    placeholder: 'Search markets',
    attrs: { placeholder: 'Search markets' },
    onDispatch: (ev) => { if (ev && ev.key === 'Escape') escCount++; }
  });
  overlay.appendChild(searchInput);
  body.appendChild(overlay);

  const ctx = {
    Date: { now: () => 3000 },
    KeyboardEvent: function (type, opts) { return { type, ...(opts || {}) }; },
    setInterval: () => 7,
    clearInterval: () => {},
    window: { getComputedStyle: () => ({ display: 'block', visibility: 'visible', opacity: '1' }) },
    document: {
      body,
      documentElement: makeEl('html'),
      querySelectorAll: (sel) => (sel === 'input' ? [searchInput] : []),
      querySelector: () => null,
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: (ev) => { if (ev && ev.key === 'Escape') escCount++; return true; }
    },
    isElementInsideCortexMobileUi: () => false
  };

  vm.runInNewContext(
    `${autoCloseBlock}
     this.dismissOpenHypernovaMarketMenu = dismissOpenHypernovaMarketMenu;`,
    ctx
  );

  assert.strictEqual(ctx.dismissOpenHypernovaMarketMenu(false), true);
  assert.ok(escCount >= 1, 'Escape fallback must fire when no explicit close button exists');

  for (const tok of [
    'autoCloseMarketMenuOnLoad: false',
    'id="vest-pf-hn-auto-close-market-menu"',
    'Auto-Close "Search Markets" Menu on Refresh',
    "'vest-pf-hn-auto-close-market-menu'",
    'ensureHypernovaMarketMenuAutoCloseOnLoad(activeFirm)'
  ]) {
    assert.strictEqual(isolatedSrc.includes(tok), true, `content-isolated.js missing Hypernova auto-close token: ${tok}`);
  }
  console.log('✓ Escape fallback & Hypernova Perp Firm Settings wiring verified');
}

console.log('ALL HYPERNOVA AUTO-CLOSE MARKET MENU TESTS PASSED');
