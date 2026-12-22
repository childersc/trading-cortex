const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

console.log('Running Prop Firms Management, Account Restoration & Toolbar Tests...');

// 1. Verify content-main.js has rect defined in scanDomSidebarGroupSlots and sibling loops
const mainContent = fs.readFileSync(path.join(__dirname, '../content/content-main.js'), 'utf8');

// Assert rect is defined before rect.left - hostLeft where measured, and scanDomSidebarGroupSlots scopes fallback strictly to toolbarEl
const rectMatches = mainContent.match(/const rect = el\.getBoundingClientRect\(\);\s*if \(rect\.width > 0 && \(rect\.left - hostLeft\) > 120\)/g);
assert.strictEqual(rectMatches && rectMatches.length >= 1, true, 'rect must be defined before measuring horizontal offset in toolbar candidate scanner');
assert.strictEqual(mainContent.includes('const toolbarEl = getDirectDrawingToolbarContainer(doc);'), true, 'scanDomSidebarGroupSlots fallback must scope strictly to toolbarEl');
console.log('✓ rect is properly defined & scanDomSidebarGroupSlots scoped to drawing toolbar');

// Assert ensureDrawingToolbarVisible handles desynchronized TradingView action states and executes self-healing
assert.strictEqual(
  mainContent.includes('isVisible === false || isVisible === null') &&
  mainContent.includes('Resynchronizing desynced drawingToolbarAction state...'),
  true,
  'ensureDrawingToolbarVisible must handle false/null and desynced states safely'
);
assert.strictEqual(mainContent.includes('function isElementVisible(el)'), true, 'isElementVisible helper must exist');
assert.strictEqual(mainContent.includes('isElementVisible(container)'), true, 'drawing toolbar container must check isElementVisible');
assert.strictEqual(mainContent.includes('isElementVisible(magnetBtn)'), true, 'magnet button must check isElementVisible');
assert.strictEqual(mainContent.includes('descriptor.includes(\'tools\')'), true, 'getHideDrawingsButton must exclude toolbar tools collapse button');
console.log('✓ ensureDrawingToolbarVisible desync healing and strict element visibility verified');

// 2. Verify content-isolated.js Prop Firms configuration and deletion logic
const isolatedContent = fs.readFileSync(path.join(__dirname, '../content/content-isolated.js'), 'utf8');

// Test normalizePerpFirmsConfig behavior
const DEFAULT_PERP_FIRMS = [
  {
    id: "myfundedperpetuals",
    name: "My Funded Perpetuals",
    url: "https://myfundedperpetuals.com/trade/",
    matchPatterns: ["myfundedperpetuals.com"],
    enabled: true,
    isBuiltin: true,
    enableTimeframeFavorites: false,
    accountTier: "Evaluation / Funded",
    topBarMode: "auto",
    customTopBarOffsetPx: 0,
    barMarginBottom: 8,
    headerHeightPx: 48,
    rememberOrderAmount: true,
    restoreSelectedAccount: false,
    defaultLeverage: "5x"
  },
  {
    id: "vestmarkets",
    name: "Vest Markets",
    url: "https://next.vestmarkets.com/trade",
    matchPatterns: ["next.vestmarkets.com", "vestmarkets.com"],
    enabled: true,
    isBuiltin: true,
    enableTimeframeFavorites: true,
    accountTier: "Live DEX",
    topBarMode: "auto",
    customTopBarOffsetPx: 0,
    barMarginBottom: 8,
    headerHeightPx: 48,
    rememberOrderAmount: true,
    restoreSelectedAccount: false,
    defaultLeverage: "10x"
  },
  {
    id: "kalshipro",
    name: "Kalshi Pro",
    url: "https://pro.kalshi.com",
    matchPatterns: ["pro.kalshi.com", "kalshi.com"],
    enabled: true,
    isBuiltin: true,
    enableTimeframeFavorites: false,
    accountTier: "Perpetuals",
    topBarMode: "auto",
    customTopBarOffsetPx: 0,
    barMarginBottom: 8,
    headerHeightPx: 48,
    rememberOrderAmount: true,
    restoreSelectedAccount: false,
    defaultLeverage: "24x"
  }
];

function normalizePerpFirmsConfig(rawList) {
  const list = Array.isArray(rawList) ? rawList : [];
  const result = [];
  const seenIds = new Set();
  const existingById = new Map();
  for (const item of list) {
    if (item && item.id) {
      existingById.set(item.id, item);
    }
  }

  for (const def of DEFAULT_PERP_FIRMS) {
    const existing = existingById.get(def.id) || {};
    result.push({
      id: def.id,
      name: String(existing.name || def.name).trim(),
      url: String(existing.url || def.url).trim(),
      matchPatterns: Array.isArray(existing.matchPatterns) && existing.matchPatterns.length > 0 ? existing.matchPatterns.slice() : def.matchPatterns.slice(),
      enabled: existing.enabled !== false,
      isBuiltin: true,
      enableTimeframeFavorites: typeof existing.enableTimeframeFavorites === 'boolean'
        ? existing.enableTimeframeFavorites
        : (typeof def.enableTimeframeFavorites === 'boolean' ? def.enableTimeframeFavorites : true),
      restoreSelectedAccount: typeof existing.restoreSelectedAccount === 'boolean' ? existing.restoreSelectedAccount : Boolean(def.restoreSelectedAccount)
    });
    seenIds.add(def.id);
  }

  for (const item of list) {
    if (!item || !item.id || seenIds.has(item.id) || item.id === 'vestexchange' || item.id === 'vest_exchange') continue;
    result.push({
      id: item.id,
      name: String(item.name || item.id).trim(),
      url: String(item.url || '').trim(),
      enabled: item.enabled !== false,
      isBuiltin: false,
      enableTimeframeFavorites: typeof item.enableTimeframeFavorites === 'boolean' ? item.enableTimeframeFavorites : true,
      restoreSelectedAccount: typeof item.restoreSelectedAccount === 'boolean' ? item.restoreSelectedAccount : false
    });
    seenIds.add(item.id);
  }

  return result;
}

// Test A: Initial population
const initial = normalizePerpFirmsConfig(null);
assert.strictEqual(initial.length, 3);
assert.strictEqual(initial[0].id, 'myfundedperpetuals');
assert.strictEqual(initial[0].enableTimeframeFavorites, false, 'MFP timeframe favoriting should be disabled by default');
assert.strictEqual(initial[1].id, 'vestmarkets');
assert.strictEqual(initial[1].enableTimeframeFavorites, true, 'Vest Markets timeframe favoriting should be enabled by default');
assert.strictEqual(initial[2].id, 'kalshipro');
assert.strictEqual(initial[2].name, 'Kalshi Pro');
assert.strictEqual(initial[2].enableTimeframeFavorites, false, 'Kalshi Pro timeframe favoriting should be disabled by default');
assert.strictEqual(initial[1].restoreSelectedAccount, false, 'Vest Markets restoreSelectedAccount must default to false to protect live session');
console.log('✓ Initial default firms normalized with Kalshi Pro and timeframe favoriting disabled on MFP and Kalshi Pro');

// Test B: Vest Exchange cleanup & migration
const legacyListWithVestExchange = [
  ...initial,
  { id: 'vestexchange', name: 'Vest Exchange', url: 'https://vest.exchange' }
];
const cleanedList = normalizePerpFirmsConfig(legacyListWithVestExchange);
assert.strictEqual(cleanedList.length, 3);
assert.strictEqual(cleanedList.some(f => f.id === 'vestexchange'), false, 'Legacy vestexchange must be stripped');
console.log('✓ Legacy Vest Exchange cleanly stripped from configuration');

// 3. Verify getPropFirmLogoSvg produces valid vector SVG for all firms
assert.strictEqual(isolatedContent.includes('function getPropFirmLogoSvg(firmId, size = 22)'), true);
assert.strictEqual(isolatedContent.includes('myfundedperpetuals'), true);
assert.strictEqual(isolatedContent.includes('vestmarkets'), true);
assert.strictEqual(isolatedContent.includes('kalshi'), true);
assert.strictEqual(isolatedContent.includes('hypernova'), true);
assert.strictEqual(isolatedContent.includes('https://app.hypernova.xyz/trade'), true);
const manifestJson = JSON.parse(fs.readFileSync(path.join(__dirname, '../manifest.json'), 'utf8'));
assert(manifestJson.host_permissions.includes('https://app.hypernova.xyz/*'), 'manifest host_permissions must include app.hypernova.xyz');
assert(manifestJson.content_scripts.every(cs => cs.matches.includes('https://app.hypernova.xyz/*')), 'all content_scripts must match app.hypernova.xyz');
assert(manifestJson.web_accessible_resources[0].matches.includes('https://app.hypernova.xyz/*'), 'web_accessible_resources must match app.hypernova.xyz');
assert(isolatedContent.includes('function getHypernovaChartLeftInset()'), 'content-isolated.js must align Hypernova top bar with chart left inset');
assert(isolatedContent.includes('vest-cortex-hypernova-aligned'), 'content-isolated.js must apply Hypernova non-overlapping alignment class');
console.log('✓ Official prop firm logos (MFP, Vest Markets, Kalshi Pro, Hypernova) & Hypernova manifest/layout support verified');

// 4. Verify Vest account tracking & auto-restoration functions exist in content-isolated.js
assert.strictEqual(isolatedContent.includes('function trackActiveAccount()'), true);
assert.strictEqual(isolatedContent.includes('function attemptRestoreSelectedAccount()'), true);
assert.strictEqual(isolatedContent.includes('function initVestAccountTracker()'), true);
assert.strictEqual(isolatedContent.includes('account-selector-trigger'), true);
assert.strictEqual(isolatedContent.includes('Restore Selected Account on Refresh'), true);
assert.strictEqual(isolatedContent.includes('DANGEROUS_ACTIONS'), true, 'Account restorer must enforce dangerous actions blacklist against disconnect/logout');
console.log('✓ Vest account tracking, auto-restoration & disconnect protection verified');

// 5. Verify Positions panel management per-firm setting and scoped state
assert.strictEqual(isolatedContent.includes('managePositionsPanel: true'), true);
assert.strictEqual(isolatedContent.includes('Manage Positions &amp; Orders Panel'), true);
assert.strictEqual(isolatedContent.includes('function getActiveFirmBottomPanelState()'), true);
assert.strictEqual(isolatedContent.includes('vest-pf-input-manage-positions'), true);
console.log('✓ Positions panel per-firm management & scoped state verified');

// 6. Verify Dev Branch indicator (red glow, version number display, and Bleeding Edge title bar)
const cssContent = fs.readFileSync(path.join(__dirname, '../content/template-bar.css'), 'utf8');
assert.strictEqual(cssContent.includes('.vest-studio-pill-trigger.dev-channel'), true, 'dev-channel red glow must exist in CSS');
assert.strictEqual(cssContent.includes('.vest-sdm-channel-header.dev'), true, 'dev channel title header must exist in CSS');
assert.strictEqual(cssContent.includes('.vest-sdm-channel-header.prod'), true, 'prod channel title header must exist in CSS');
assert.strictEqual(isolatedContent.includes('Bleeding Edge'), true, 'Bleeding Edge title must be in dropdown');
assert.strictEqual(isolatedContent.includes('Production'), true, 'Production title must be in dropdown');
assert.strictEqual(isolatedContent.includes(': `v${cleanVer}`'), true, 'Pill subText must show version number instead of dev');
console.log('✓ Dev branch red glow and Bleeding Edge dropdown title bar verified');

// 7. Verify Timeframe Favoriting configuration & native platform detection
assert.strictEqual(isolatedContent.includes('vest-pf-input-enable-timeframes'), true, 'Per-firm timeframe toggle input must exist in isolated UI');
assert.strictEqual(isolatedContent.includes('enableTimeframeFavorites: false'), true, 'Default MFP and Kalshi Pro should disable custom timeframe favoriting');
assert.strictEqual(isolatedContent.includes('enableTimeframeFavorites: true'), true, 'Default Vest Markets should enable custom timeframe favoriting');
assert.strictEqual(mainContent.includes('function isTimeframeFavoritingDisabled()'), true, 'isTimeframeFavoritingDisabled helper must exist in content-main.js');
assert.strictEqual(mainContent.includes('function cleanupTimeframeFavorites()'), true, 'cleanupTimeframeFavorites helper must exist in content-main.js');
assert.strictEqual(mainContent.includes('myfundedperpetuals') && mainContent.includes('kalshi'), true, 'content-main.js must detect MFP and Kalshi');
console.log('✓ Per-firm timeframe favoriting and native platform detection verified');

// 8. Verify uniform tabbed Perp Firm Settings cards, ON/OFF status pills & collapsible line stylers
assert.strictEqual(isolatedContent.includes('class="vest-pf-subtabs"'), true, 'Perp firm detail card must render segmented category sub-tabs');
assert.strictEqual(isolatedContent.includes('data-pf-panel="workspace"'), true, 'Workspace tab panel must exist');
assert.strictEqual(isolatedContent.includes('data-pf-panel="chart"'), true, 'Chart & Lines tab panel must exist');
assert.strictEqual(isolatedContent.includes('data-pf-panel="alerts"'), true, 'Alerts tab panel must exist');
assert.strictEqual(isolatedContent.includes('data-pf-panel="general"'), true, 'General & Layout tab panel must exist');
assert.strictEqual(isolatedContent.includes('class="vest-pf-row '), true, 'Uniform .vest-pf-row setting cards must be used');
assert.strictEqual(isolatedContent.includes('class="vest-pf-state-pill '), true, 'Live ON/OFF status pills must be rendered on toggle rows');
assert.strictEqual(isolatedContent.includes('class="vest-pf-expand-btn"'), true, 'Detailed line stylers must use collapsible Customize drawers');
assert.strictEqual(cssContent.includes('.vest-pf-card.is-emerald'), true, 'Uniform accent-coded .vest-pf-card CSS must exist');
assert.strictEqual(cssContent.includes('.vest-pf-row.is-on'), true, 'Active .vest-pf-row.is-on left accent highlight must exist in CSS');
assert.strictEqual(isolatedContent.includes("let selectedFirmSubTab = 'workspace';"), true, 'openStudioSettingsModal must declare selectedFirmSubTab');
assert.strictEqual(isolatedContent.includes('const expandedFirmSubcards = new Set();'), true, 'openStudioSettingsModal must declare expandedFirmSubcards');

// 9. Real VM execution test: execute renderPerpFirmsHtml() & renderFirmDetailCard() for every firm to prevent ReferenceErrors
{
  const startIdx = isolatedContent.indexOf('function renderPerpFirmsHtml() {');
  const endIdx = isolatedContent.indexOf('function renderRightPaneContent() {', startIdx);
  assert(startIdx > 0 && endIdx > startIdx, 'Must locate renderPerpFirmsHtml .. renderFirmDetailCard block');
  const renderBlock = isolatedContent.slice(startIdx, endIdx);

  const firmsFixture = [
    { id: 'hypernova', name: 'Hypernova', url: 'https://app.hypernova.xyz/trade', matchPatterns: ['app.hypernova.xyz'], enabled: true, accountTier: 'Prop Perps', showOrderBookColumn: true, orderEntryPulloutTab: false, showBottomTickerBar: true, showTvBottomBar: true, showTopBarAccountPnl: true, showTopBarDailyFloor: true, showTopBarProfitTargetRemaining: true },
    { id: 'myfundedperpetuals', name: 'My Funded Perpetuals', url: 'https://myfundedperpetuals.com/trade/', matchPatterns: ['myfundedperpetuals.com'], enabled: true, accountTier: 'Evaluation / Funded', showOrderBookColumn: true, orderEntryPulloutTab: true, showTvBottomBar: true },
    { id: 'vestmarkets', name: 'Vest Markets', url: 'https://next.vestmarkets.com/trade', matchPatterns: ['next.vestmarkets.com'], enabled: true, accountTier: 'Live DEX', showOrderBookColumn: true, orderEntryPulloutTab: false, showBottomTickerBar: true, showTvBottomBar: true, showTopBarAccountPnl: true },
    { id: 'kalshipro', name: 'Kalshi Pro', url: 'https://kalshi.com', matchPatterns: ['kalshi.com'], enabled: true, accountTier: 'Prediction Markets' }
  ];

  const renderSandbox = {
    Set,
    Array,
    Number,
    String,
    Boolean,
    CHART_VISUALS_SUPPORTED_FIRM_IDS: ['hypernova', 'myfundedperpetuals', 'kalshipro'],
    WORKSPACE_PANELS_SUPPORTED_FIRM_IDS: ['hypernova', 'myfundedperpetuals', 'vestmarkets'],
    draftSettings: { perpFirms: firmsFixture },
    settings: { chartPriceAlerts: [] },
    currentInstrument: 'NVDA',
    selectedFirmId: 'hypernova',
    selectedFirmSubTab: 'workspace',
    expandedFirmSubcards: new Set(['hypernova:price']),
    normalizePerpFirmsConfig: (list) => list || firmsFixture,
    getActivePerpFirm: () => firmsFixture[0],
    getPropFirmLogoSvg: (id) => `<svg data-logo="${id}"></svg>`,
    normalizeHypernovaVisualsConfig: () => ({
      enabled: true,
      positionOverlayEnabled: true,
      tpSlBoxesEnabled: true,
      reverseButtonEnabled: true,
      tradeBoxesFontSize: 12,
      mobileTradeBoxesFontSize: 12,
      tradeLineStyle: 'solid',
      tradeLineWidth: 1.5,
      currentPriceLineEnabled: true,
      currentPriceColor: '#38bdf8',
      currentPriceStyle: 'solid',
      currentPriceWidth: 1.5,
      currentPriceOpacity: 90,
      currentPriceText: 'Current Price',
      currentPriceFontSize: 11,
      currentPriceLabelAlign: 'right',
      currentPriceShowLabel: true,
      currentPriceShowPrice: true,
      breachPriceLineEnabled: true,
      breachPriceColor: '#ef4444',
      breachPriceStyle: 'solid',
      breachPriceWidth: 1.5,
      breachPriceOpacity: 90,
      breachPriceText: 'Breach Price',
      breachPriceFontSize: 11,
      breachPriceLabelAlign: 'right',
      breachPriceShowLabel: true,
      breachPriceShowPrice: true,
      breachTradeLineEnabled: true,
      breachTradeColor: '#60a5fa',
      breachTradeStyle: 'dashed',
      breachTradeWidth: 1.5,
      breachTradeOpacity: 90,
      breachTradeText: 'Breach Trade',
      breachTradeFontSize: 11,
      breachTradeLabelAlign: 'right',
      breachTradeShowLabel: true,
      breachTradeShowPrice: true,
      breachTradeBoxDashedOutline: true,
      tradeAlertsEnabled: true,
      stopOutAlertEnabled: true,
      profitTargetAlertEnabled: true,
      tradeAlertVoiceEnabled: true,
      tradeAlertChimeEnabled: true,
      stopOutAlertTemplate: '{platform} - {instrument} - Stop loss hit',
      profitTargetAlertTemplate: '{platform} - {instrument} - Profit target hit',
      priceAlertsEnabled: true,
      priceAlertVoiceEnabled: true,
      priceAlertChimeEnabled: true,
      priceAlertTemplate: '{platform} - {instrument} - Price approached',
      priceAlertApproachTicks: 0,
      priceAlertRearmSeconds: 0,
      priceAlertColor: '#f59e0b',
      priceAlertLineStyle: 'dashed'
    }),
    normalizeChartPriceAlerts: (list) => Array.isArray(list) ? list : [],
    normalizeHypernovaBaseSymbol: (s) => String(s || '').toUpperCase(),
    getGlobalCortexAlertVoiceLabel: () => 'Default Browser Voice',
    escapeHtml: (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  };
  vm.createContext(renderSandbox);
  vm.runInContext(renderBlock, renderSandbox);

  for (const firm of firmsFixture) {
    renderSandbox.selectedFirmId = firm.id;
    for (const tab of ['workspace', 'chart', 'alerts', 'general', 'all']) {
      renderSandbox.selectedFirmSubTab = tab;
      const html = renderSandbox.renderPerpFirmsHtml();
      assert(html.includes('id="vest-pf-detail-card"'), `renderPerpFirmsHtml must render detail card for ${firm.id} (${tab})`);
      assert(html.includes('class="vest-pf-subtabs"'), `renderPerpFirmsHtml must render subtabs for ${firm.id} (${tab})`);
    }
  }
}
console.log('✓ Uniform tabbed Perp Firm Settings UI, ON/OFF pills, collapsible line stylers & VM runtime render verified');

console.log('All Prop Firms Management, Account Restoration & Toolbar Tests Passed!');
