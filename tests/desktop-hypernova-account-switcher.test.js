const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const rootDir = path.resolve(__dirname, '..');
const isolatedSrc = fs.readFileSync(path.join(rootDir, 'content', 'content-isolated.js'), 'utf8');
const mainSrc = fs.readFileSync(path.join(rootDir, 'content', 'content-main.js'), 'utf8');
const cssSrc = fs.readFileSync(path.join(rootDir, 'content', 'template-bar.css'), 'utf8');

function extractBlock(src, startMarker, endMarker) {
  const s = src.indexOf(startMarker);
  assert.notStrictEqual(s, -1, `Missing start marker: ${startMarker}`);
  const e = src.indexOf(endMarker, s);
  assert.notStrictEqual(e, -1, `Missing end marker: ${endMarker}`);
  return src.slice(s, e + endMarker.length);
}

const acctBlock = extractBlock(
  isolatedSrc,
  '// === CORTEX MOBILE TOP BAR QUICK ACCOUNT SELECTOR ===',
  '// === END CORTEX MOBILE TOP BAR QUICK ACCOUNT SELECTOR ==='
);

const badgeHelperBlock = extractBlock(
  isolatedSrc,
  'function readActiveHypernovaAccountBadgeKey() {',
  'function persistHypernovaAccountRules('
).replace(/function persistHypernovaAccountRules\($/, '');

const fiberBlock = extractBlock(
  mainSrc,
  '// === MAIN-WORLD REACT FIBER LIVE ACCOUNT DISCOVERY & INSTANT SWITCHER ===',
  '// === END MAIN-WORLD REACT FIBER LIVE ACCOUNT DISCOVERY & INSTANT SWITCHER ==='
);

function makeNode(tag, opts = {}) {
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
    _rect: opts.rect || { left: 600, top: 10, width: 88, height: 28, bottom: 38 },
    classList: {
      add: (...cs) => cs.forEach(c => classSet.add(c)),
      remove: (...cs) => cs.forEach(c => classSet.delete(c)),
      toggle: (c, f) => (f === undefined ? (classSet.has(c) ? classSet.delete(c) : classSet.add(c)) : (f ? classSet.add(c) : classSet.delete(c))),
      contains: (c) => classSet.has(c)
    },
    setAttribute: (k, v) => attrs.set(k, String(v)),
    getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
    getBoundingClientRect: () => node._rect,
    appendChild: (c) => {
      if (c.parentElement && c.parentElement !== node) {
        const oldIdx = c.parentElement.children.indexOf(c);
        if (oldIdx >= 0) c.parentElement.children.splice(oldIdx, 1);
      }
      if (!node.children.includes(c)) node.children.push(c);
      c.parentElement = node;
      c.isConnected = true;
      return c;
    },
    insertBefore: (c, ref) => {
      const idx = node.children.indexOf(ref);
      if (idx === -1) node.children.push(c);
      else node.children.splice(idx, 0, c);
      c.parentElement = node;
      c.isConnected = true;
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
      while (cur) {
        if (cur === node) return true;
        cur = cur.parentElement;
      }
      return false;
    },
    closest: (sel) => {
      const ids = Array.from(String(sel || '').matchAll(/#([a-zA-Z0-9_-]+)/g)).map(m => m[1]);
      let cur = node;
      while (cur) {
        if (cur.id && ids.includes(cur.id)) return cur;
        cur = cur.parentElement;
      }
      return null;
    },
    addEventListener: (ev, fn) => { listeners[ev] = fn; },
    dispatchEvent: (ev) => {
      if (ev && ev.type && listeners[ev.type]) listeners[ev.type](ev);
      return true;
    },
    querySelector: (sel) => {
      if (sel === '.vest-desktop-hn-acct-label') return node._desktopLabelSpan || null;
      if (sel === '.vest-desktop-hn-acct-count') return node._desktopCountSpan || null;
      if (sel === '.vest-mobile-dock-acct-label') return node._mobileLabelSpan || null;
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
      if (node._html.includes('vest-desktop-hn-acct-label')) {
        node._desktopLabelSpan = makeNode('span', { classes: ['vest-desktop-hn-acct-label'] });
        node._desktopLabelSpan.parentElement = node;
      }
      if (node._html.includes('vest-desktop-hn-acct-count')) {
        node._desktopCountSpan = makeNode('span', { classes: ['vest-desktop-hn-acct-count'] });
        node._desktopCountSpan.parentElement = node;
      }
      if (node._html.includes('vest-mobile-dock-acct-label')) {
        node._mobileLabelSpan = makeNode('span', { classes: ['vest-mobile-dock-acct-label'] });
        node._mobileLabelSpan.parentElement = node;
      }
    },
    triggerEvent: (evType, extra = {}) => {
      let stopped = false;
      const ev = {
        type: evType,
        stopPropagation: () => { stopped = true; },
        preventDefault: () => {},
        ...extra
      };
      if (listeners[evType]) listeners[evType](ev);
      return { stopped, ev };
    }
  };
  return node;
}

(async () => {
  // =========================================================================
  // 1. Desktop Hypernova Pill Mounting, Self-Targeting Guards & Mutual Exclusion
  // =========================================================================
  {
    let hostFirmId = 'hypernova';
    let firmEnabled = true;
    let mobileLayout = false;
    let dockMounted = false;
    let hnActiveBadge = 'A23';
    let hnSelectedId = 'hn-uuid-a23';
    const toasts = [];
    const lsStore = {};
    const docListeners = {};

    const studioPill = makeNode('div', { id: 'vest-studio-header-pill', classes: ['vest-studio-pill-floating'] });
    const cortexBtn = makeNode('button', { id: 'vest-studio-pill-btn', text: 'CORTEX v1.1.208' });
    studioPill.appendChild(cortexBtn);

    const mobileDock = makeNode('div', { id: 'vest-cortex-mobile-dock', isConnected: false });
    const mockBody = makeNode('body');
    mockBody.appendChild(studioPill);

    const nativeTrigger = makeNode('button', {
      text: 'A23 ▾',
      attrs: { 'data-testid': 'account-switcher-trigger', 'data-slot': 'dropdown-menu-trigger', 'aria-haspopup': 'menu' },
      rect: { left: 1760, top: 6, width: 54, height: 26, bottom: 32 }
    });
    const statusBanner = makeNode('span', {
      text: 'Active Assessment',
      attrs: { 'data-testid': 'account-status-banner-label' }
    });

    // Nested <bO> children (grouped sections -> <vO> items)
    const hnTriggerFiber = {
      __reactFiber$desk: {
        memoizedProps: {
          triggerLabel: 'A23',
          children: [
            {
              props: {
                children: [
                  { props: { account: { tradingAccountId: 'hn-uuid-a23' }, label: 'A23', planLabel: '$5K', openPnl: '-$14.51', isSelected: true, onSelect: () => { hnSelectedId = 'hn-uuid-a23'; hnActiveBadge = 'A23'; nativeTrigger.innerText = 'A23 ▾'; nativeTrigger.textContent = 'A23 ▾'; } } },
                  { props: { account: { tradingAccountId: 'hn-uuid-a24' }, label: 'A24', planLabel: '$10K', isSelected: false, onSelect: () => { hnSelectedId = 'hn-uuid-a24'; hnActiveBadge = 'A24'; nativeTrigger.innerText = 'A24 ▾'; nativeTrigger.textContent = 'A24 ▾'; } } }
                ]
              }
            },
            {
              props: {
                children: {
                  props: { account: { tradingAccountId: 'hn-uuid-f1' }, label: 'F1', planLabel: '$25K Funded', openPnl: '+$420.00', isSelected: false, onSelect: () => { hnSelectedId = 'hn-uuid-f1'; hnActiveBadge = 'F1'; nativeTrigger.innerText = 'F1 ▾'; nativeTrigger.textContent = 'F1 ▾'; } }
                }
              }
            }
          ]
        },
        return: null
      }
    };

    let isoCtx = null;
    const mainCtx = {
      Date, Math, Number, String, Boolean, Array, Object, Set, Map, JSON,
      window: {},
      document: {
        querySelector: (sel) => (sel.includes('account-switcher-trigger') ? hnTriggerFiber : null),
        querySelectorAll: (sel) => (sel.includes('account-switcher-trigger') ? [hnTriggerFiber] : [])
      },
      postToIsolated: (msg) => {
        if (!isoCtx) return;
        if (msg.type === 'VEST_MOBILE_LIVE_ACCOUNTS_DISCOVERED') isoCtx.handleMainWorldLiveAccountsDiscovered(msg.payload);
        if (msg.type === 'VEST_TV_SWITCH_ACCOUNT_RESULT') isoCtx.handleMainWorldSwitchAccountResult(msg.payload);
      }
    };
    mainCtx.window.top = mainCtx.window;
    vm.runInNewContext(
      `${fiberBlock}
       this.scanVenueSwitcherAccountsFromFiber = scanVenueSwitcherAccountsFromFiber;
       this.executeMainWorldAccountSwitch = executeMainWorldAccountSwitch;`,
      mainCtx
    );

    const findById = (id) => {
      if (id === 'vest-studio-header-pill') return studioPill;
      if (id === 'vest-cortex-mobile-dock') return dockMounted ? mobileDock : null;
      if (id === 'vest-desktop-hn-acct-btn') return studioPill.children.find(c => c.id === 'vest-desktop-hn-acct-btn') || null;
      if (id === 'vest-mobile-acct-menu') return mockBody.children.find(c => c.id === 'vest-mobile-acct-menu') || null;
      return null;
    };

    const docMock = {
      body: mockBody,
      createElement: (tag) => makeNode(tag),
      getElementById: findById,
      querySelector: (sel) => {
        if (sel.includes('account-status-banner-label')) return statusBanner;
        if (sel.includes('account-switcher-trigger')) return nativeTrigger;
        return null;
      },
      querySelectorAll: (sel) => {
        if (sel.includes('account-switcher-trigger')) {
          const desktopBtn = findById('vest-desktop-hn-acct-btn');
          return desktopBtn ? [desktopBtn, nativeTrigger] : [nativeTrigger];
        }
        if (sel === 'header button') {
          const desktopBtn = findById('vest-desktop-hn-acct-btn');
          return desktopBtn ? [desktopBtn, nativeTrigger] : [nativeTrigger];
        }
        return [];
      },
      addEventListener: (ev, fn) => { docListeners[ev] = fn; },
      removeEventListener: (ev) => { delete docListeners[ev]; },
      dispatchEvent: () => true
    };

    const winMock = {
      innerWidth: 1440,
      innerHeight: 900,
      localStorage: {
        getItem: (k) => (k === 'hypernova:selected-account-id' ? hnSelectedId : (k in lsStore ? lsStore[k] : null)),
        setItem: (k, v) => { lsStore[k] = String(v); }
      }
    };

    isoCtx = {
      Date, Math, Number, String, Boolean, Array, Object, Set, Map, JSON, Promise, console,
      setTimeout: (fn, ms) => (ms <= 180 ? (fn(), 0) : 0),
      clearTimeout: () => {},
      KeyboardEvent: function (type, opts) { return { type, ...(opts || {}) }; },
      PointerEvent: function (type, opts) { return { type, ...(opts || {}) }; },
      CORTEX_MOBILE_DOCK_ID: 'vest-cortex-mobile-dock',
      studioPillEl: studioPill,
      document: docMock,
      window: winMock,
      escapeHtml: (s) => String(s || ''),
      getActivePerpFirm: () => ({ id: hostFirmId, name: hostFirmId === 'hypernova' ? 'Hypernova' : 'Vest Markets', enabled: firmEnabled }),
      getChartVisualsHostFirmId: () => hostFirmId,
      getAutoTrailHostFirmId: () => hostFirmId,
      isMobileCortexLayout: () => mobileLayout,
      getMergedAccountSnapshotsList: () => [
        { firmId: 'hypernova', name: 'A23', balance: 4880.90, totalOpenPnl: -14.51 },
        { firmId: 'hypernova', name: 'F1', balance: 25420.00, totalOpenPnl: 420.00 }
      ],
      closeStudioDropdown: () => {},
      postToMainWorlds: (msg) => {
        if (msg.type === 'VEST_TV_SCAN_LIVE_ACCOUNTS_MAIN') {
          mainCtx.scanVenueSwitcherAccountsFromFiber(true);
        } else if (msg.type === 'VEST_TV_SWITCH_ACCOUNT_MAIN') {
          const res = mainCtx.executeMainWorldAccountSwitch(msg.payload || {});
          isoCtx.handleMainWorldSwitchAccountResult({ reqId: msg.payload.reqId, ...res });
        }
      },
      dispatchHypernovaClick: () => {},
      waitForHypernovaCondition: async (fn) => fn(),
      showToast: (m) => toasts.push(String(m)),
      syncMobileTopDockAccountMetrics: () => {},
      syncHypernovaPositionsToMainWorld: () => {},
      applyHypernovaWorkspacePanelsLayout: () => {}
    };

    vm.runInNewContext(
      `${acctBlock}
       ${badgeHelperBlock}
       this.syncDesktopHypernovaAccountSelector = syncDesktopHypernovaAccountSelector;
       this.syncMobileDockAccountSelector = syncMobileDockAccountSelector;
       this.isDesktopHypernovaAccountSwitcherEligible = isDesktopHypernovaAccountSwitcherEligible;
       this.isElementInsideCortexMobileUi = isElementInsideCortexMobileUi;
       this.findMobileVenueAccountSwitcherTrigger = findMobileVenueAccountSwitcherTrigger;
       this.readActiveHypernovaAccountBadgeKey = readActiveHypernovaAccountBadgeKey;
       this.handleMainWorldLiveAccountsDiscovered = handleMainWorldLiveAccountsDiscovered;
       this.handleMainWorldSwitchAccountResult = handleMainWorldSwitchAccountResult;
       this.openMobileDockAccountMenu = openMobileDockAccountMenu;
       this.closeMobileDockAccountMenu = closeMobileDockAccountMenu;
       this.switchMobileVenueAccount = switchMobileVenueAccount;`,
      isoCtx
    );

    // Mount on Desktop Hypernova
    const mounted = isoCtx.syncDesktopHypernovaAccountSelector(studioPill);
    assert.strictEqual(mounted, true, 'Desktop Hypernova switcher pill must mount inside #vest-studio-header-pill');
    const deskBtn = findById('vest-desktop-hn-acct-btn');
    assert.ok(deskBtn, 'Expected #vest-desktop-hn-acct-btn inside #vest-studio-header-pill');
    assert.strictEqual(studioPill.classList.contains('has-desktop-hn-acct-switcher'), true);
    assert.strictEqual(deskBtn._desktopLabelSpan.textContent, 'A23', 'Active Hypernova badge must display A23');
    assert.strictEqual(deskBtn._desktopCountSpan.textContent, '3', 'Nested Fiber <vO> children must passively populate count=3');

    // pointerdown MUST stopPropagation so clicking account switcher never starts pill drag
    const pd = deskBtn.triggerEvent('pointerdown', { button: 0 });
    assert.strictEqual(pd.stopped, true, 'pointerdown on desktop switcher button must stopPropagation');

    // Self-targeting guards: Cortex's own desktop switcher button & children must be excluded
    assert.strictEqual(isoCtx.isElementInsideCortexMobileUi(deskBtn), true);
    assert.strictEqual(isoCtx.isElementInsideCortexMobileUi(deskBtn._desktopLabelSpan), true);
    assert.strictEqual(isoCtx.findMobileVenueAccountSwitcherTrigger(), nativeTrigger, 'Native trigger lookup must skip Cortex desktop pill and return Hypernova trigger');
    assert.strictEqual(isoCtx.readActiveHypernovaAccountBadgeKey(), 'A23', 'Badge reader must read Hypernova account-switcher-trigger while skipping Cortex pill');

    // Open menu via click -> anchored directly below desktop button
    deskBtn._rect = { left: 640, top: 10, width: 92, height: 28, bottom: 38 };
    await isoCtx.openMobileDockAccountMenu(false, deskBtn);
    const menu = findById('vest-mobile-acct-menu');
    assert.ok(menu, 'Desktop switcher menu must render');
    assert.strictEqual(menu.classList.contains('is-desktop-anchored'), true, 'Desktop menu must have .is-desktop-anchored');
    assert.strictEqual(menu.style.left, '640px', 'Desktop menu must anchor directly under button left edge');
    assert.strictEqual(menu.style.top, '44px', 'Desktop menu must anchor 6px below button bottom (38 + 6 = 44px)');
    assert.strictEqual(menu.style.right, 'auto');
    assert.strictEqual(deskBtn.classList.contains('is-open'), true, 'Desktop button must have .is-open while menu is open');
    const rows = menu.children[1].children;
    assert.strictEqual(rows.length, 3, 'All 3 nested Hypernova accounts (A23, A24, F1) must appear in menu');
    assert.ok(rows[0]._html.includes('A23') && rows[0]._html.includes('ACTIVE'), 'Active account A23 must sort first with ACTIVE badge');

    // Clamp near right edge & flip above when pill is dragged near bottom of screen
    deskBtn._rect = { left: 1360, top: 840, width: 92, height: 28, bottom: 868 };
    await isoCtx.openMobileDockAccountMenu(false, deskBtn);
    const clampedMenu = findById('vest-mobile-acct-menu');
    assert.strictEqual(parseInt(clampedMenu.style.left, 10) <= 1440 - 316 - 8, true, 'Menu must clamp cleanly inside right viewport boundary');
    assert.strictEqual(parseInt(clampedMenu.style.top, 10) < 840, true, 'Menu must flip ABOVE button when pill is near viewport bottom');

    // Escape closes menu & clears .is-open
    docListeners.keydown({ key: 'Escape' });
    assert.strictEqual(findById('vest-mobile-acct-menu'), null, 'Escape key must close desktop account menu');
    assert.strictEqual(deskBtn.classList.contains('is-open'), false, 'Closing menu must remove .is-open from desktop button');

    // Instant zero-flash Tier-1 switch to F1 via nested Fiber onSelect
    const okF1 = await isoCtx.switchMobileVenueAccount({
      key: 'hn-uuid-f1', id: 'hn-uuid-f1', badge: 'F1', normKey: 'f1', name: 'F1 · $25K Funded', shortLabel: 'F1', isActive: false
    });
    assert.strictEqual(okF1, true, 'Tier-1 desktop switch to F1 must succeed');
    assert.strictEqual(hnSelectedId, 'hn-uuid-f1', 'Nested Fiber <vO> onSelect must switch live Hypernova state directly');
    assert.strictEqual(deskBtn._desktopLabelSpan.textContent, 'F1', 'Desktop switcher pill must update immediately to F1');
    assert.ok(toasts.some(t => t.includes('Switched account') && t.includes('F1')));

    // Mutual exclusion: switching to Mobile Dock removes desktop button
    dockMounted = true;
    mobileDock.isConnected = true;
    mobileLayout = true;
    assert.strictEqual(isoCtx.syncDesktopHypernovaAccountSelector(studioPill), false);
    assert.strictEqual(findById('vest-desktop-hn-acct-btn'), null, 'Desktop switcher button must be removed when Mobile Top Dock is active');

    // Mutual exclusion: non-Hypernova desktop host or disabled Hypernova firm does not render desktop Hypernova pill
    dockMounted = false;
    mobileDock.isConnected = false;
    mobileLayout = false;
    hostFirmId = 'vestmarkets';
    assert.strictEqual(isoCtx.syncDesktopHypernovaAccountSelector(studioPill), false);
    assert.strictEqual(findById('vest-desktop-hn-acct-btn'), null, 'Non-Hypernova desktop host must not render desktop Hypernova pill');

    hostFirmId = 'hypernova';
    firmEnabled = false;
    assert.strictEqual(isoCtx.syncDesktopHypernovaAccountSelector(studioPill), false);
    assert.strictEqual(findById('vest-desktop-hn-acct-btn'), null, 'Disabled Hypernova firm must not render desktop switcher pill');

    console.log('✓ Desktop Hypernova pill mount, self-target guards, viewport clamping, nested Fiber switch & mutual exclusion verified');
  }

  // =========================================================================
  // 2. Main-World Fallback: Lazy Desktop Radix Popover (CO() tradingAccounts chronological numbering + active-only filter)
  // =========================================================================
  {
    let selectedViaSetter = null;
    const emitted = [];
    const lazyRoot = {
      __reactContainer$lazy: {
        current: {
          child: {
            memoizedState: {
              memoizedState: {
                tradingAccounts: [
                  { tradingAccountId: 'uuid-eval-1', accountType: 'TRADING_ACCOUNT_TYPE_EVALUATION', state: 'TRADING_ACCOUNT_STATE_FAILED', createdAt: '2026-11-01T10:00:00Z' },
                  { tradingAccountId: 'uuid-eval-2', accountType: 'TRADING_ACCOUNT_TYPE_EVALUATION', state: 'TRADING_ACCOUNT_STATE_FAILED', createdAt: '2026-11-05T10:00:00Z' },
                  { tradingAccountId: 'uuid-eval-3', accountType: 'TRADING_ACCOUNT_TYPE_EVALUATION', state: 'TRADING_ACCOUNT_STATE_ACTIVE', createdAt: '2026-11-10T10:00:00Z' },
                  { tradingAccountId: 'uuid-fund-1', accountType: 'TRADING_ACCOUNT_TYPE_FUNDED', state: 'TRADING_ACCOUNT_STATE_ACTIVE', createdAt: '2026-11-12T10:00:00Z' }
                ],
                selectedAccount: { tradingAccountId: 'uuid-eval-3' },
                setSelectedAccount: (id) => { selectedViaSetter = id; }
              },
              next: null
            }
          }
        }
      }
    };

    const lazyCtx = {
      Date, Math, Number, String, Boolean, Array, Object, Set, Map, JSON,
      window: {},
      document: {
        querySelector: () => null,
        querySelectorAll: (sel) => (sel.includes('#root') ? [lazyRoot] : [])
      },
      postToIsolated: (m) => emitted.push(m)
    };
    lazyCtx.window.top = lazyCtx.window;
    vm.runInNewContext(
      `${fiberBlock}
       this.scanVenueSwitcherAccountsFromFiber = scanVenueSwitcherAccountsFromFiber;
       this.executeMainWorldAccountSwitch = executeMainWorldAccountSwitch;`,
      lazyCtx
    );

    const disc = lazyCtx.scanVenueSwitcherAccountsFromFiber(true);
    assert.strictEqual(disc.accounts.length, 2, 'Must exclude FAILED assessments and return only active A3 & F1');
    const a3 = disc.accounts.find(a => a.id === 'uuid-eval-3');
    const f1 = disc.accounts.find(a => a.id === 'uuid-fund-1');
    assert.ok(a3 && a3.badge === 'A3' && a3.isActive === true, 'Chronological badge for 3rd assessment after 2 failed must be A3 (ACTIVE)');
    assert.ok(f1 && f1.badge === 'F1' && f1.isActive === false, 'Funded account must resolve to F1');

    const sw = lazyCtx.executeMainWorldAccountSwitch({ id: 'uuid-fund-1', badge: 'F1', normKey: 'f1' });
    assert.strictEqual(sw.ok, true);
    assert.strictEqual(sw.method, 'fiber_setSelectedAccount');
    assert.strictEqual(selectedViaSetter, 'uuid-fund-1', 'Must invoke CO() setSelectedAccount directly');
    console.log('✓ Lazy Desktop Hypernova CO() tradingAccounts chronological badge numbering & instant setSelectedAccount verified');
  }

  // =========================================================================
  // 2B. Desktop Hypernova Tier-2 Radix DOM Fallback (when Fiber is unavailable)
  // =========================================================================
  {
    let nativeOpen = false;
    let activeBadge = 'A23';
    let clickedUuid = null;
    const toasts = [];
    const studioPill = makeNode('div', { id: 'vest-studio-header-pill', classes: ['vest-studio-pill-floating'] });
    const mockBody = makeNode('body');
    mockBody.appendChild(studioPill);

    const hnTrig = makeNode('button', {
      text: activeBadge,
      attrs: { 'data-testid': 'account-switcher-trigger', 'data-slot': 'dropdown-menu-trigger', 'aria-haspopup': 'menu', 'data-state': 'closed', 'aria-expanded': 'false' }
    });
    hnTrig.dispatchEvent = (ev) => {
      if (ev && ev.type === 'pointerdown' && ev.button === 0 && !ev.ctrlKey) {
        nativeOpen = !nativeOpen;
        hnTrig.setAttribute('data-state', nativeOpen ? 'open' : 'closed');
        hnTrig.setAttribute('aria-expanded', nativeOpen ? 'true' : 'false');
      }
      return true;
    };
    const makeRow = (uuid, badge, title) => {
      const row = makeNode('div', {
        text: `${title}\n${badge}\n$10K | Assessment`,
        attrs: { 'data-testid': `account-item-${uuid}`, role: 'menuitem', 'data-slot': 'dropdown-menu-item' },
        rect: { left: 1600, top: 44, width: 260, height: 46, bottom: 90 }
      });
      row.click = () => {
        clickedUuid = uuid;
        activeBadge = badge;
        hnTrig.innerText = badge;
        hnTrig.textContent = badge;
        nativeOpen = false;
        hnTrig.setAttribute('data-state', 'closed');
        hnTrig.setAttribute('aria-expanded', 'false');
      };
      return row;
    };
    const rowA23 = makeRow('hn-dom-a23', 'A23', 'Active Assessment');
    const rowA24 = makeRow('hn-dom-a24', 'A24', 'Active Assessment');
    const lsStore = {};

    const domCtx = {
      Date, Math, Number, String, Boolean, Array, Object, Set, Map, JSON, Promise, console,
      setTimeout: (fn, ms) => (ms <= 160 ? (fn(), 0) : 0),
      clearTimeout: () => {},
      KeyboardEvent: function (type, opts) { return { type, ...(opts || {}) }; },
      PointerEvent: function (type, opts) { return { type, ...(opts || {}) }; },
      CORTEX_MOBILE_DOCK_ID: 'vest-cortex-mobile-dock',
      studioPillEl: studioPill,
      document: {
        body: mockBody,
        createElement: (tag) => makeNode(tag),
        getElementById: (id) => {
          if (id === 'vest-studio-header-pill') return studioPill;
          if (id === 'vest-desktop-hn-acct-btn') return studioPill.children.find(c => c.id === 'vest-desktop-hn-acct-btn') || null;
          if (id === 'vest-mobile-acct-menu') return mockBody.children.find(c => c.id === 'vest-mobile-acct-menu') || null;
          return null;
        },
        querySelector: (sel) => (sel.includes('account-switcher-trigger') ? hnTrig : null),
        querySelectorAll: (sel) => {
          if (sel.includes('account-switcher-trigger')) return [hnTrig];
          if (sel.includes('account-item-') || sel.includes('account-switcher-list')) return nativeOpen ? [rowA23, rowA24] : [];
          return [];
        },
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: (ev) => {
          if (ev && ev.key === 'Escape') { nativeOpen = false; hnTrig.setAttribute('data-state', 'closed'); }
          return true;
        }
      },
      window: {
        innerWidth: 1920,
        innerHeight: 1080,
        localStorage: {
          getItem: (k) => (k in lsStore ? lsStore[k] : null),
          setItem: (k, v) => { lsStore[k] = String(v); }
        }
      },
      escapeHtml: (s) => String(s || ''),
      getActivePerpFirm: () => ({ id: 'hypernova', name: 'Hypernova', enabled: true }),
      getChartVisualsHostFirmId: () => 'hypernova',
      getAutoTrailHostFirmId: () => 'hypernova',
      isMobileCortexLayout: () => false,
      readActiveHypernovaAccountBadgeKey: () => activeBadge,
      getMergedAccountSnapshotsList: () => [],
      closeStudioDropdown: () => {},
      dispatchHypernovaClick: (el) => { if (el && el.click) el.click(); },
      waitForHypernovaCondition: async (fn) => fn(),
      showToast: (m) => toasts.push(String(m)),
      syncMobileTopDockAccountMetrics: () => {},
      syncHypernovaPositionsToMainWorld: () => {},
      applyHypernovaWorkspacePanelsLayout: () => {}
    };

    vm.runInNewContext(
      `${acctBlock}
       this.syncDesktopHypernovaAccountSelector = syncDesktopHypernovaAccountSelector;
       this.openMobileDockAccountMenu = openMobileDockAccountMenu;
       this.switchMobileVenueAccount = switchMobileVenueAccount;`,
      domCtx
    );

    assert.strictEqual(domCtx.syncDesktopHypernovaAccountSelector(studioPill), true);
    const deskBtn = studioPill.children.find(c => c.id === 'vest-desktop-hn-acct-btn');
    await domCtx.openMobileDockAccountMenu(false, deskBtn);
    const ok = await domCtx.switchMobileVenueAccount({
      key: 'hn-dom-a24', id: 'hn-dom-a24', badge: 'A24', normKey: 'a24', name: 'A24 · Active Assessment', shortLabel: 'A24', isActive: false
    });
    assert.strictEqual(ok, true, 'Desktop Tier-2 Radix fallback switch must succeed');
    assert.strictEqual(clickedUuid, 'hn-dom-a24', 'Must click exact A24 desktop Radix menuitem row');
    assert.strictEqual(deskBtn._desktopLabelSpan.textContent, 'A24', 'Desktop pill badge must update to A24 after Tier-2 switch');
    assert.ok(!toasts.some(t => /tap .* in the open switcher/i.test(t)));
    console.log('✓ Desktop Hypernova Tier-2 Radix DOM fallback & immediate pill sync verified');
  }

  // =========================================================================
  // 3. Structural CSS & Lifecycle Integration Assertions
  // =========================================================================
  {
    for (const token of [
      '#vest-studio-header-pill.has-desktop-hn-acct-switcher',
      '.vest-desktop-hn-acct-btn',
      '.vest-desktop-hn-acct-dot',
      '.vest-desktop-hn-acct-label',
      '.vest-desktop-hn-acct-count',
      '.vest-desktop-hn-acct-caret',
      '#vest-mobile-acct-menu.is-desktop-anchored',
      '.vest-mobile-acct-item:hover',
      '.vest-mobile-acct-footer-btn:hover'
    ]) {
      assert.strictEqual(cssSrc.includes(token), true, `template-bar.css missing required desktop switcher token: ${token}`);
    }
    for (const token of [
      "const CORTEX_DESKTOP_HN_ACCT_BTN_ID = 'vest-desktop-hn-acct-btn';",
      'function isDesktopHypernovaAccountSwitcherEligible(',
      'function syncDesktopHypernovaAccountSelector(',
      'syncDesktopHypernovaAccountSelector(pill);'
    ]) {
      assert.strictEqual(isolatedSrc.includes(token), true, `content-isolated.js missing required desktop switcher wiring: ${token}`);
    }
    console.log('✓ Desktop Hypernova CSS & studio pill lifecycle wiring verified');
  }

  console.log('ALL DESKTOP HYPERNOVA ACCOUNT SWITCHER TESTS PASSED');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
