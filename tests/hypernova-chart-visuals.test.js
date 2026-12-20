const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

console.log('Running Hypernova Chart Visuals & Interactive Trade Controls Tests...');

const isolatedSrc = fs.readFileSync(path.join(__dirname, '../content/content-isolated.js'), 'utf8');
const mainSrc = fs.readFileSync(path.join(__dirname, '../content/content-main.js'), 'utf8');

function extractBlock(src, startMarker, endMarker) {
  const start = src.indexOf(startMarker);
  assert.notStrictEqual(start, -1, `Could not find start marker: ${startMarker}`);
  const end = src.indexOf(endMarker, start);
  assert.notStrictEqual(end, -1, `Could not find end marker: ${endMarker}`);
  return src.slice(start, end);
}

// 1. Test DEFAULT_HYPERNOVA_VISUALS & normalizeHypernovaVisualsConfig from content-isolated.js
{
  const block = extractBlock(
    isolatedSrc,
    'const DEFAULT_HYPERNOVA_VISUALS =',
    'const DEFAULT_PERP_FIRMS ='
  );
  const ctx = {};
  vm.runInNewContext(
    `${block}\nthis.DEFAULT_HYPERNOVA_VISUALS = DEFAULT_HYPERNOVA_VISUALS;\nthis.normalizeHypernovaVisualsConfig = normalizeHypernovaVisualsConfig;`,
    ctx
  );

  // Defaults must all be ON by default with "Current Price" label text and 11px font sizes
  const def = ctx.normalizeHypernovaVisualsConfig();
  assert.strictEqual(def.enabled, true, 'Hypernova visuals master toggle must default to ON');
  assert.strictEqual(def.positionOverlayEnabled, true, 'Position Entry box toggle must default to ON');
  assert.strictEqual(def.tpSlBoxesEnabled, true, 'Green TP / Red SL boxes toggle must default to ON');
  assert.strictEqual(def.tradeBoxesFontSize, 11, 'Default Trade & TP/SL box font size must be 11');
  assert.strictEqual(def.mobileTradeBoxesFontSize, 12, 'Default Mobile Trade Boxes & Pull-Out Pills size must be 12');
  assert.strictEqual(def.currentPriceLineEnabled, true, 'Custom Current Price line toggle must default to ON');
  assert.strictEqual(def.currentPriceText, 'Current Price', 'Default Current Price label text must be "Current Price"');
  assert.strictEqual(def.currentPriceFontSize, 11, 'Default Current Price label font size must be 11');
  assert.strictEqual(def.currentPriceShowLabel, true);
  assert.strictEqual(def.currentPriceShowPrice, true);

  // Explicit false opt-outs and sanitization/clamping
  const custom = ctx.normalizeHypernovaVisualsConfig({
    enabled: false,
    positionOverlayEnabled: false,
    tpSlBoxesEnabled: true,
    tradeBoxesFontSize: 30,
    mobileTradeBoxesFontSize: 40,
    currentPriceLineEnabled: false,
    currentPriceColor: '#ff00aa',
    currentPriceStyle: 'dotted',
    currentPriceWidth: 99,
    currentPriceOpacity: 5,
    currentPriceText: 'Live Mark',
    currentPriceFontSize: 4,
    currentPriceShowLabel: false,
    currentPriceShowPrice: false,
    currentPriceLabelAlign: 'left'
  });
  assert.strictEqual(custom.enabled, false);
  assert.strictEqual(custom.positionOverlayEnabled, false);
  assert.strictEqual(custom.tpSlBoxesEnabled, true);
  assert.strictEqual(custom.tradeBoxesFontSize, 24, 'Trade boxes font size should clamp to max 24');
  assert.strictEqual(custom.mobileTradeBoxesFontSize, 24, 'Mobile trade boxes & pull-out pills size should clamp to max 24');
  assert.strictEqual(custom.currentPriceLineEnabled, false);
  assert.strictEqual(custom.currentPriceColor, '#ff00aa');
  assert.strictEqual(custom.currentPriceStyle, 'dotted');
  assert.strictEqual(custom.currentPriceWidth, 4, 'Line width should clamp to max 4');
  assert.strictEqual(custom.currentPriceOpacity, 15, 'Line opacity should clamp to min 15');
  assert.strictEqual(custom.currentPriceText, 'Live Mark');
  assert.strictEqual(custom.currentPriceFontSize, 8, 'Current Price label font size should clamp to min 8');
  assert.strictEqual(custom.currentPriceShowLabel, false);
  assert.strictEqual(custom.currentPriceShowPrice, false);
  assert.strictEqual(custom.currentPriceLabelAlign, 'left');

  // Invalid inputs fall back safely
  const sanitized = ctx.normalizeHypernovaVisualsConfig({
    currentPriceColor: 'not-a-color',
    currentPriceStyle: 'zigzag',
    currentPriceLabelAlign: 'diagonal'
  });
  assert.strictEqual(sanitized.currentPriceColor, ctx.DEFAULT_HYPERNOVA_VISUALS.currentPriceColor);
  assert.strictEqual(sanitized.currentPriceStyle, 'dashed');
  assert.strictEqual(sanitized.currentPriceLabelAlign, 'right');
  console.log('✓ DEFAULT_HYPERNOVA_VISUALS defaults (all ON) & normalization/clamping verified');
}

// 2. Test Hypernova TP/SL dollar PnL calculations & formatting from content-main.js
{
  const fnBlock = extractBlock(
    mainSrc,
    'function normalizeHypernovaMainSymbol(raw)',
    'const EMPTY_NATIVE_LINE_RENDERER ='
  );
  const ctx = { latestChartMarketPrice: 60000 };
  vm.runInNewContext(
    `${fnBlock}
     this.normalizeHypernovaMainSymbol = normalizeHypernovaMainSymbol;
     this.formatHypernovaDisplayPrice = formatHypernovaDisplayPrice;
     this.formatHypernovaDollarAmount = formatHypernovaDollarAmount;
     this.formatHypernovaQty = formatHypernovaQty;
     this.computeHypernovaTargetPnlUsd = computeHypernovaTargetPnlUsd;`,
    ctx
  );

  // Symbol normalization (Hypernova, My Funded Perps, and Kalshi Pro KX*PERP tickers)
  assert.strictEqual(ctx.normalizeHypernovaMainSymbol('HYPERNOVA:BTC-USD'), 'BTC');
  assert.strictEqual(ctx.normalizeHypernovaMainSymbol('ETH-PERP'), 'ETH');
  assert.strictEqual(ctx.normalizeHypernovaMainSymbol('SOLUSDT'), 'SOL');
  assert.strictEqual(ctx.normalizeHypernovaMainSymbol('KXTSMPERP'), 'TSM');
  assert.strictEqual(ctx.normalizeHypernovaMainSymbol('KXHYPEPERP'), 'HYPE');
  assert.strictEqual(ctx.normalizeHypernovaMainSymbol('KXUSTECH100PERP'), 'USTECH100');
  assert.strictEqual(ctx.normalizeHypernovaMainSymbol('BTC-USD perpetual'), 'BTC');

  // Long TP & SL dollar amounts + Breakeven
  const longPos = { side: 'long', entryPrice: 60000, sizeQty: 0.5 };
  assert.strictEqual(ctx.computeHypernovaTargetPnlUsd(longPos, 61000), 500);
  assert.strictEqual(ctx.formatHypernovaDollarAmount(ctx.computeHypernovaTargetPnlUsd(longPos, 61000)), '+$500.00');
  assert.strictEqual(ctx.computeHypernovaTargetPnlUsd(longPos, 59500), -250);
  assert.strictEqual(ctx.formatHypernovaDollarAmount(ctx.computeHypernovaTargetPnlUsd(longPos, 59500)), '-$250.00');
  assert.strictEqual(ctx.formatHypernovaDollarAmount(ctx.computeHypernovaTargetPnlUsd(longPos, 60000)), '$0.00');

  // Short TP & SL dollar amounts
  const shortPos = { side: 'short', entryPrice: 60000, sizeQty: 0.25 };
  assert.strictEqual(ctx.computeHypernovaTargetPnlUsd(shortPos, 59000), 250);
  assert.strictEqual(ctx.formatHypernovaDollarAmount(ctx.computeHypernovaTargetPnlUsd(shortPos, 59000)), '+$250.00');
  assert.strictEqual(ctx.computeHypernovaTargetPnlUsd(shortPos, 60800), -200);
  assert.strictEqual(ctx.formatHypernovaDollarAmount(ctx.computeHypernovaTargetPnlUsd(shortPos, 60800)), '-$200.00');

  // Fallback qty inference from notionalUsd when sizeQty is missing
  const notionalPos = { side: 'long', entryPrice: 100, notionalUsd: 500 };
  assert.strictEqual(ctx.computeHypernovaTargetPnlUsd(notionalPos, 110), 50);

  // Qty formatting
  assert.strictEqual(ctx.formatHypernovaQty(0.1471), '0.1471');
  assert.strictEqual(ctx.formatHypernovaQty(2.5000), '2.5');
  console.log('✓ Long/Short TP/SL dollar PnL math, Breakeven ($0.00), symbol normalization & qty formatting verified');
}

// 3. Structural checks: Hypernova settings UI toggles & trade action handlers in content-isolated.js
{
  const requiredIsolatedTokens = [
    'id="vest-pf-hn-enabled"',
    'id="vest-pf-hn-pos-overlay"',
    'id="vest-pf-hn-tpsl-boxes"',
    'id="vest-pf-hn-boxes-font-size"',
    'id="vest-pf-hn-mobile-boxes-font-size"',
    'id="vest-pf-hn-price-line"',
    'id="vest-pf-hn-price-color"',
    'id="vest-pf-hn-price-style"',
    'id="vest-pf-hn-price-width"',
    'id="vest-pf-hn-price-opacity"',
    'id="vest-pf-hn-price-text"',
    'id="vest-pf-hn-price-font-size"',
    'id="vest-pf-hn-price-align"',
    'id="vest-pf-hn-price-show-label"',
    'id="vest-pf-hn-price-show-price"',
    'Hypernova Chart Visuals',
    'VEST_TV_HYPERNOVA_POSITIONS_UPDATE',
    'VEST_TV_HYPERNOVA_SET_TP_SL',
    'VEST_TV_HYPERNOVA_CLEAR_TP_SL',
    'VEST_TV_HYPERNOVA_CLOSE_POSITION',
    'VEST_TV_HYPERNOVA_TP_SL_RESULT',
    'positions-row-',
    'position-tpsl',
    'tpsl-tp-price-input',
    'tpsl-sl-price-input',
    'tpsl-confirm',
    'tpsl-cancel',
    'close-position-menu-trigger',
    'row-short',
    '_valueTracker'
  ];
  for (const token of requiredIsolatedTokens) {
    assert.strictEqual(isolatedSrc.includes(token), true, `content-isolated.js missing required Hypernova token: ${token}`);
  }

  // Test Hypernova 5-significant-figure order price formatter
  const fmtBlock = extractBlock(
    isolatedSrc,
    'function getHypernovaDecimalPlaces(text)',
    'function setReactNativeInputValue('
  );
  const fmtCtx = {};
  vm.runInNewContext(
    `${fmtBlock}
     this.getHypernovaDecimalPlaces = getHypernovaDecimalPlaces;
     this.formatHypernovaOrderPrice = formatHypernovaOrderPrice;`,
    fmtCtx
  );
  assert.strictEqual(fmtCtx.getHypernovaDecimalPlaces('$62.632'), 3);
  assert.strictEqual(fmtCtx.getHypernovaDecimalPlaces('$60,648'), 0);
  assert.strictEqual(fmtCtx.formatHypernovaOrderPrice(60648.37, 0, 'hypernova'), '60648');
  assert.strictEqual(fmtCtx.formatHypernovaOrderPrice(60648.37, null, 'hypernova'), '60648');
  assert.strictEqual(fmtCtx.formatHypernovaOrderPrice(62.6324, 3, 'hypernova'), '62.632');
  assert.strictEqual(fmtCtx.formatHypernovaOrderPrice(3124.56, 1, 'hypernova'), '3124.6');
  assert.strictEqual(fmtCtx.formatHypernovaOrderPrice(184.256, 2, 'hypernova'), '184.26');
  assert.strictEqual(fmtCtx.formatHypernovaOrderPrice(0.084216, 5, 'hypernova'), '0.08422');
  // My Funded Perps & Kalshi Pro respect exact displayed row precision
  assert.strictEqual(fmtCtx.formatHypernovaOrderPrice(60648.37, 2, 'myfundedperpetuals'), '60648.37');
  assert.strictEqual(fmtCtx.formatHypernovaOrderPrice(0.642, 2, 'kalshipro'), '0.64');

  // Verify rollout to Hypernova, My Funded Perpetuals, and Kalshi Pro (with Vest Markets excluded)
  assert.strictEqual(isolatedSrc.includes("const CHART_VISUALS_SUPPORTED_FIRM_IDS = ['hypernova', 'myfundedperpetuals', 'goatfundedperpetuals', 'kalshipro'];"), true);
  assert.strictEqual(isolatedSrc.includes('#take-profit-price'), true);
  assert.strictEqual(isolatedSrc.includes('#stop-loss-price'), true);
  assert.strictEqual(isolatedSrc.includes('isChartVisualsHost()'), true);
  assert.strictEqual(isolatedSrc.includes('data-perps-blotter="true"'), true);
  assert.strictEqual(isolatedSrc.includes('perps-blotter__market-name'), true);
  assert.strictEqual(isolatedSrc.includes('data-tpsl-focus="take_profit"'), true);
  assert.strictEqual(isolatedSrc.includes('data-tpsl-focus="stop_loss"'), true);
  assert.strictEqual(isolatedSrc.includes('#perps-tpsl-tp-price'), true);
  assert.strictEqual(isolatedSrc.includes('#perps-tpsl-sl-price'), true);
  assert.strictEqual(isolatedSrc.includes('VEST_TV_API_POSITIONS_CAPTURED'), true);
  assert.strictEqual(isolatedSrc.includes('function isPositionsEmptyStateVisibleInDom()'), true);
  assert.strictEqual(isolatedSrc.includes('function isCurrentChartOrderTicketFlat()'), true);
  assert.strictEqual(isolatedSrc.includes('lastApiCapturedPositions = [];'), true);
  assert.strictEqual(mainSrc.includes('if (incoming.length === 0) {') && mainSrc.includes('delete hypernovaManualTpSlBySymbol[sym];'), true);

  // Test extractSymbolFromCellText (ignores leverage badges like 5x / 10x and Long/Short labels)
  const symCellBlock = extractBlock(
    isolatedSrc,
    'function normalizeHypernovaBaseSymbol(raw)',
    'function parseHypernovaNumber('
  );
  const symCellCtx = {};
  vm.runInNewContext(
    `${symCellBlock}
     this.normalizeHypernovaBaseSymbol = normalizeHypernovaBaseSymbol;
     this.extractSymbolFromCellText = extractSymbolFromCellText;`,
    symCellCtx
  );
  assert.strictEqual(symCellCtx.normalizeHypernovaBaseSymbol('KXTSMPERP'), 'TSM');
  assert.strictEqual(symCellCtx.normalizeHypernovaBaseSymbol('KXHYPEPERP'), 'HYPE');
  assert.strictEqual(symCellCtx.normalizeHypernovaBaseSymbol('KXUSTECH100PERP'), 'USTECH100');
  assert.strictEqual(symCellCtx.extractSymbolFromCellText('5x BTC-USD'), 'BTC');
  assert.strictEqual(symCellCtx.extractSymbolFromCellText('HYPE 2x'), 'HYPE');
  assert.strictEqual(symCellCtx.extractSymbolFromCellText('USTECH100 Short'), 'USTECH100');
  assert.strictEqual(symCellCtx.extractSymbolFromCellText('10x 1000PEPE-USD'), '1000PEPE');

  // Test passive API open-position extraction in content-main.js (supports MFP Accounts tab & Kalshi Pro)
  const apiPosBlock = extractBlock(
    mainSrc,
    'function extractOpenPositionsFromApiPayload(',
    'function scanReactFiberForOpenPositions()'
  );
  const normSymBlock = extractBlock(
    mainSrc,
    'function normalizeHypernovaMainSymbol(raw)',
    'function formatHypernovaDisplayPrice('
  );
  const apiPosCtx = {};
  vm.runInNewContext(
    `${normSymBlock}\n${apiPosBlock}\nthis.extractOpenPositionsFromApiPayload = extractOpenPositionsFromApiPayload;`,
    apiPosCtx
  );
  const mockApiRes = {
    data: {
      openPositions: [
        { symbol: 'NVDA-USD', side: 'LONG', entryPrice: 130.59, size: 10, unrealizedPnl: 12.5, stopLossPrice: 128.0, takeProfitPrice: 138.0 },
        { symbol: 'KXHYPEPERP', szi: -0.7, avgEntryPrice: 62.42, markPrice: 62.10, stopLoss: 65.5 },
        { symbol: 'ETH-USD', side: 'LONG', entryPrice: 2500, exitPrice: 2550, size: 1, status: 'closed' }
      ]
    }
  };
  const extractedApiPos = apiPosCtx.extractOpenPositionsFromApiPayload(mockApiRes, '/api/v1/account/positions');
  assert.strictEqual(extractedApiPos.length, 2, 'Should extract 2 live open positions and skip the closed trade');
  assert.strictEqual(extractedApiPos[0].symbol, 'NVDA');
  assert.strictEqual(extractedApiPos[0].side, 'long');
  assert.strictEqual(extractedApiPos[0].slPrice, 128);
  assert.strictEqual(extractedApiPos[0].tpPrice, 138);
  assert.strictEqual(extractedApiPos[1].symbol, 'HYPE');
  assert.strictEqual(extractedApiPos[1].side, 'short');
  assert.strictEqual(extractedApiPos[1].sizeQty, 0.7);
  assert.strictEqual(extractedApiPos[1].slPrice, 65.5);
  assert.strictEqual(apiPosCtx.extractOpenPositionsFromApiPayload(mockApiRes, '/api/v1/trade/history').length, 0, 'Should ignore history endpoints');

  // Test getChartVisualsMainWorldFirmId across all 4 venues
  const hostFnBlock = extractBlock(
    mainSrc,
    'function getChartVisualsMainWorldFirmId()',
    'function isHypernovaMainWorldHost()'
  );
  const runHostCheck = (hostname) => {
    const c = { window: { top: { location: { hostname } }, location: { hostname, href: `https://${hostname}/trade` } } };
    vm.runInNewContext(`${hostFnBlock}\nthis.res = getChartVisualsMainWorldFirmId();`, c);
    return c.res;
  };
  assert.strictEqual(runHostCheck('app.hypernova.xyz'), 'hypernova');
  assert.strictEqual(runHostCheck('myfundedperpetuals.com'), 'myfundedperpetuals');
  assert.strictEqual(runHostCheck('pro.kalshi.com'), 'kalshipro');
  assert.strictEqual(runHostCheck('next.vestmarkets.com'), null, 'Vest Markets should remain excluded');
  console.log('✓ Multi-venue Chart Visuals rollout (Hypernova, My Funded Perps, Kalshi Pro), Kalshi blotter & KX symbol mapping, passive API position capture & tick formatting verified');
}

// 4. Test native TradingView Current Price line styling helpers (modifies existing native line, no duplicate)
{
  const nativeBlock = extractBlock(
    mainSrc,
    'function hypernovaHexToRgba(hex, opacityPct)',
    'function findNativeSeriesPriceLinePaneViews('
  );
  const ctx = {};
  vm.runInNewContext(
    `${nativeBlock}
     this.hypernovaHexToRgba = hypernovaHexToRgba;
     this.hypernovaStyleToTvLineStyle = hypernovaStyleToTvLineStyle;
     this.applyHypernovaStyleToPriceLineRenderer = applyHypernovaStyleToPriceLineRenderer;`,
    ctx
  );

  assert.strictEqual(ctx.hypernovaHexToRgba('#38bdf8', 100), '#38bdf8');
  assert.strictEqual(ctx.hypernovaHexToRgba('#38bdf8', 50), 'rgba(56, 189, 248, 0.50)');
  assert.strictEqual(ctx.hypernovaStyleToTvLineStyle('solid'), 0);
  assert.strictEqual(ctx.hypernovaStyleToTvLineStyle('dotted'), 1);
  assert.strictEqual(ctx.hypernovaStyleToTvLineStyle('dashed'), 2);

  const mockRenderer = { _data: { y: 240, color: '#22c55e', linewidth: 1, linestyle: 1 } };
  const ok = ctx.applyHypernovaStyleToPriceLineRenderer(mockRenderer, 'rgba(56, 189, 248, 0.85)', 2.5, 0);
  assert.strictEqual(ok, true);
  assert.strictEqual(mockRenderer._data.color, 'rgba(56, 189, 248, 0.85)');
  assert.strictEqual(mockRenderer._data.linewidth, 2.5);
  assert.strictEqual(mockRenderer._data.linestyle, 0);
  console.log('✓ Native TradingView Current Price line styling helpers verified');
}

// 5. Structural checks: 2-row Long/Short entry box (BE/TP/SL/X), Green TP / Red SL boxes, native price line styling & font scaling in content-main.js
{
  const requiredMainTokens = [
    'vest-hn-position-box',
    'vest-hn-entry-top',
    'vest-hn-entry-bottom',
    'vest-hn-side-badge',
    'vest-hn-qty-val',
    'vest-hn-pnl-val',
    'vest-hn-entry-price',
    'vest-hn-ctrl-btn be-btn',
    'vest-hn-ctrl-btn tp-btn',
    'vest-hn-ctrl-btn sl-btn',
    'vest-hn-ctrl-btn close-btn',
    'vest-hn-tp-box',
    'vest-hn-sl-box',
    'syncHypernovaNativeCurrentPriceLine(model, mainSeries, hnCfg, liveCurY)',
    'restoreHypernovaNativeCurrentPriceLine',
    '--hn-fs',
    '--hn-scale',
    'startHypernovaTpSlDrag',
    'renderHypernovaChartVisuals(ctx, targetCanvas, symbolKey, extracted.model, mainSeries, priceToY, hypernovaYToPrice, cssWidth, cssHeight)',
    'removeHypernovaOverlayWidgets();',
    "case 'VEST_TV_HYPERNOVA_POSITIONS_UPDATE':",
    "case 'VEST_TV_HYPERNOVA_TP_SL_RESULT':"
  ];
  for (const token of requiredMainTokens) {
    assert.strictEqual(mainSrc.includes(token), true, `content-main.js missing required Hypernova token: ${token}`);
  }
  // Ensure Current Price section does NOT draw a duplicate horizontal line over TradingView's native current price line
  const currentPriceBlock = extractBlock(
    mainSrc,
    'function renderHypernovaChartVisuals(',
    '// 1b. Hypernova Live "Breach Price"'
  );
  assert.strictEqual(currentPriceBlock.includes('ctx.lineTo(cssWidth'), false, 'Current Price section must modify the existing native price line instead of drawing a duplicate canvas line over it');
  console.log('✓ 2-row Long/Short BE/TP/SL/X box, Green TP / Red SL boxes, native price line modifier & font scaling verified in content-main.js');
}

// 6. Hypernova Live Breach Price Line & Box (settings defaults, clamping, DOM scraping, priority & canvas rendering)
{
  const block = extractBlock(
    isolatedSrc,
    'const DEFAULT_HYPERNOVA_VISUALS =',
    'const DEFAULT_PERP_FIRMS ='
  );
  const ctx = {};
  vm.runInNewContext(
    `${block}\nthis.DEFAULT_HYPERNOVA_VISUALS = DEFAULT_HYPERNOVA_VISUALS;\nthis.normalizeHypernovaVisualsConfig = normalizeHypernovaVisualsConfig;`,
    ctx
  );

  const def = ctx.normalizeHypernovaVisualsConfig();
  assert.strictEqual(def.breachPriceLineEnabled, true, 'Breach Price line must default to ON');
  assert.strictEqual(def.breachPriceColor, '#ef4444', 'Breach Price line must default to red (#ef4444)');
  assert.strictEqual(def.breachPriceStyle, 'dashed');
  assert.strictEqual(def.breachPriceWidth, 1.5);
  assert.strictEqual(def.breachPriceOpacity, 90);
  assert.strictEqual(def.breachPriceText, 'Breach Price');
  assert.strictEqual(def.breachPriceFontSize, 11);
  assert.strictEqual(def.breachPriceShowLabel, true);
  assert.strictEqual(def.breachPriceShowPrice, true);
  assert.strictEqual(def.breachPriceLabelAlign, 'right');

  const clamped = ctx.normalizeHypernovaVisualsConfig({
    breachPriceLineEnabled: false,
    breachPriceColor: 'not-a-color',
    breachPriceStyle: 'dotted',
    breachPriceWidth: 99,
    breachPriceOpacity: 5,
    breachPriceText: 'Account Breach',
    breachPriceFontSize: 40,
    breachPriceShowLabel: false,
    breachPriceShowPrice: false,
    breachPriceLabelAlign: 'left'
  });
  assert.strictEqual(clamped.breachPriceLineEnabled, false);
  assert.strictEqual(clamped.breachPriceColor, '#ef4444');
  assert.strictEqual(clamped.breachPriceStyle, 'dotted');
  assert.strictEqual(clamped.breachPriceWidth, 4);
  assert.strictEqual(clamped.breachPriceOpacity, 15);
  assert.strictEqual(clamped.breachPriceText, 'Account Breach');
  assert.strictEqual(clamped.breachPriceFontSize, 22);
  assert.strictEqual(clamped.breachPriceShowLabel, false);
  assert.strictEqual(clamped.breachPriceShowPrice, false);
  assert.strictEqual(clamped.breachPriceLabelAlign, 'left');

  // Verify Hypernova DOM selectors & Settings UI IDs in content-isolated.js
  const requiredIsoBreachTokens = [
    '[data-testid="order-details-breach-price"]',
    'td[data-testid$="-breach"]',
    'function ensureHypernovaBreachObserver()',
    'function scrapeHypernovaOrderTicketBreachPrice()',
    'id="vest-pf-hn-breach-line"',
    'id="vest-pf-hn-breach-color"',
    'id="vest-pf-hn-breach-style"',
    'id="vest-pf-hn-breach-width"',
    'id="vest-pf-hn-breach-opacity"',
    'id="vest-pf-hn-breach-text"',
    'id="vest-pf-hn-breach-font-size"',
    'id="vest-pf-hn-breach-align"',
    'id="vest-pf-hn-breach-show-label"',
    'id="vest-pf-hn-breach-show-price"'
  ];
  for (const token of requiredIsoBreachTokens) {
    assert.strictEqual(isolatedSrc.includes(token), true, `content-isolated.js missing required Breach Price token: ${token}`);
  }

  // Verify resolveActiveHypernovaBreachPrice priority logic in VM
  const resolveBlock = extractBlock(
    mainSrc,
    'function resolveActiveHypernovaBreachPrice(',
    'function ensureHypernovaVisualStyles('
  );
  const normSymBlock = extractBlock(
    mainSrc,
    'function normalizeHypernovaMainSymbol(',
    'function extractNativeHypernovaChartLines('
  );
  const breachCtx = {
    firmId: 'hypernova',
    liveHypernovaOrderTicketBreach: null
  };
  vm.runInNewContext(
    `
      function getChartVisualsMainWorldFirmId() { return firmId; }
      ${normSymBlock}
      ${resolveBlock}
      this.resolveActiveHypernovaBreachPrice = resolveActiveHypernovaBreachPrice;
    `,
    breachCtx
  );

  // Shows Order Ticket live breach price ONLY when NO position is open yet
  breachCtx.liveHypernovaOrderTicketBreach = { price: 32.279, decimals: 3, symbol: 'HYPE', source: 'order-ticket' };
  const fromTicketWhenFlat = breachCtx.resolveActiveHypernovaBreachPrice('HYPE/USDC', null);
  assert.strictEqual(fromTicketWhenFlat.price, 32.279);
  assert.strictEqual(fromTicketWhenFlat.source, 'order-ticket');

  // MUST NOT show Breach Price when a position IS open (even if order ticket or position row has a breach price!)
  assert.strictEqual(
    breachCtx.resolveActiveHypernovaBreachPrice('HYPE/USDC', { symbol: 'HYPE', side: 'long', entryPrice: 58, breachPrice: 64.478, priceDecimals: 3 }),
    null,
    'Breach Price must be hidden whenever a position is already open'
  );

  // Returns null when flat and order ticket is N/A
  breachCtx.liveHypernovaOrderTicketBreach = null;
  assert.strictEqual(breachCtx.resolveActiveHypernovaBreachPrice('HYPE/USDC', null), null);

  // Returns null on non-Hypernova venues
  breachCtx.firmId = 'kalshipro';
  breachCtx.liveHypernovaOrderTicketBreach = { price: 32.279, decimals: 3, symbol: 'HYPE', source: 'order-ticket' };
  assert.strictEqual(breachCtx.resolveActiveHypernovaBreachPrice('HYPE/USDC', null), null);

  // Verify canvas rendering block draws red Breach Price line, box, and off-screen Above/Below chart badges
  const breachRenderBlock = extractBlock(
    mainSrc,
    '// 1b. Hypernova Live "Breach Price"',
    '// 2. Active Position Overlay'
  );
  assert.strictEqual(breachRenderBlock.includes('ctx.lineTo(cssWidth, clampedBreachY)'), true, 'Must draw horizontal Breach Price line across chart');
  assert.strictEqual(breachRenderBlock.includes('▲ Above chart ·'), true, 'Must render clamped Above chart badge when breach price is above viewport');
  assert.strictEqual(breachRenderBlock.includes('▼ Below chart ·'), true, 'Must render clamped Below chart badge when breach price is below viewport');
  console.log('✓ Hypernova live Breach Price red line, badge box, off-screen clamp, settings controls & priority verified');
}

// 7. Right-click / Escape / pointercancel cancellation during TP/SL drag
{
  const dragBlock = extractBlock(
    mainSrc,
    'function startHypernovaTpSlDrag(',
    'function renderHypernovaChartVisuals('
  );

  function createDragHarness() {
    const viewListeners = {};
    const docListeners = {};
    const posted = [];
    let renderCalls = 0;

    const makeEmitter = (map) => ({
      addEventListener(type, fn) {
        if (!map[type]) map[type] = [];
        map[type].push(fn);
      },
      removeEventListener(type, fn) {
        if (!map[type]) return;
        const idx = map[type].indexOf(fn);
        if (idx >= 0) map[type].splice(idx, 1);
      },
      emit(type, evt) {
        const list = [...(map[type] || [])];
        list.forEach(fn => fn(evt));
      }
    });

    const view = makeEmitter(viewListeners);
    const ownerDoc = makeEmitter(docListeners);
    ownerDoc.defaultView = view;

    const ctx = {
      window: {
        top: { postMessage(msg) { posted.push(msg); } }
      },
      activeHypernovaDrag: null,
      latestHypernovaYToPriceFn: (y) => 100 - y * 0.1,
      latestHypernovaPaneRect: { top: 0, height: 500 },
      hypernovaManualTpSlBySymbol: {},
      computeHypernovaTargetPnlUsd: () => -50,
      formatHypernovaDollarAmount: (v) => `-$${Math.abs(v).toFixed(2)}`,
      scheduleIctSessionsRender: () => { renderCalls++; },
      setTimeout,
      Date
    };
    vm.runInNewContext(`${dragBlock}\nthis.startHypernovaTpSlDrag = startHypernovaTpSlDrag;`, ctx);
    return { ctx, view, ownerDoc, posted, getRenderCalls: () => renderCalls };
  }

  const pos = { symbol: 'HYPE', side: 'long', entryPrice: 60, sizeQty: 10, notionalUsd: 600, unrealizedPnl: 0 };
  const makeEvt = (overrides = {}) => {
    let prevented = false;
    let stopped = false;
    return {
      button: 0,
      buttons: 1,
      pointerId: 1,
      clientY: 200,
      currentTarget: { setPointerCapture() {}, releasePointerCapture() {} },
      preventDefault() { prevented = true; },
      stopPropagation() { stopped = true; },
      stopImmediatePropagation() { stopped = true; },
      get prevented() { return prevented; },
      get stopped() { return stopped; },
      ...overrides
    };
  };

  // 7a. Chorded right-click during drag (W3C Pointer Events: pointermove with buttons===3 / button===2) cancels without submitting AND swallows trailing contextmenu
  {
    const h = createDragHarness();
    h.ctx.startHypernovaTpSlDrag(makeEvt({ button: 0, clientY: 200 }), 'sl', pos, h.ownerDoc);
    assert.ok(h.ctx.activeHypernovaDrag, 'Drag must start on left pointerdown');
    h.view.emit('pointermove', makeEvt({ button: -1, buttons: 1, clientY: 250 }));
    assert.strictEqual(h.ctx.activeHypernovaDrag.previewPrice, 75);

    const rightChordMove = makeEvt({ button: 2, buttons: 3, clientY: 250 });
    h.view.emit('pointermove', rightChordMove);
    assert.strictEqual(h.ctx.activeHypernovaDrag, null, 'Chorded right-click must immediately cancel drag');
    assert.strictEqual(rightChordMove.prevented, true);

    const trailingCm = makeEvt({ button: 2 });
    h.view.emit('contextmenu', trailingCm);
    assert.strictEqual(trailingCm.prevented, true, 'Trailing contextmenu after right-click cancel must be suppressed');

    // Releasing left button after cancel must NOT submit SL
    h.view.emit('pointerup', makeEvt({ button: 0, buttons: 0, clientY: 250 }));
    assert.strictEqual(h.posted.length, 0, 'Right-click cancelled drag must NEVER post VEST_TV_HYPERNOVA_SET_TP_SL');
    assert.strictEqual(h.ctx.hypernovaManualTpSlBySymbol.HYPE, undefined, 'Right-click cancelled drag must NOT mutate manual TP/SL cache');
  }

  // 7b. Right-button mousedown cancels TP drag without submitting
  {
    const h = createDragHarness();
    h.ctx.startHypernovaTpSlDrag(makeEvt({ button: 0, clientY: 150 }), 'tp', pos, h.ownerDoc);
    h.ownerDoc.emit('mousedown', makeEvt({ button: 2, buttons: 2 }));
    assert.strictEqual(h.ctx.activeHypernovaDrag, null, 'Right mousedown must cancel TP drag');
    h.view.emit('pointerup', makeEvt({ button: 0, buttons: 0, clientY: 120 }));
    assert.strictEqual(h.posted.length, 0, 'Cancelled TP drag must NEVER submit');
  }

  // 7c. Escape key and pointercancel both cancel without submitting
  {
    const h = createDragHarness();
    h.ctx.startHypernovaTpSlDrag(makeEvt({ button: 0, clientY: 200 }), 'sl', pos, h.ownerDoc);
    h.view.emit('keydown', makeEvt({ key: 'Escape' }));
    assert.strictEqual(h.ctx.activeHypernovaDrag, null, 'Escape must cancel drag');
    assert.strictEqual(h.posted.length, 0);

    h.ctx.startHypernovaTpSlDrag(makeEvt({ button: 0, clientY: 200 }), 'tp', pos, h.ownerDoc);
    h.view.emit('pointercancel', makeEvt());
    assert.strictEqual(h.ctx.activeHypernovaDrag, null, 'pointercancel must cancel drag without submitting');
    assert.strictEqual(h.posted.length, 0);
  }

  // 7d. Normal left-button drag + release still submits TP/SL properly
  {
    const h = createDragHarness();
    h.ctx.startHypernovaTpSlDrag(makeEvt({ button: 0, clientY: 200 }), 'sl', pos, h.ownerDoc);
    h.view.emit('pointermove', makeEvt({ button: -1, buttons: 1, clientY: 260 }));
    h.view.emit('pointerup', makeEvt({ button: 0, buttons: 0, clientY: 260 }));
    assert.strictEqual(h.ctx.activeHypernovaDrag, null);
    assert.strictEqual(h.posted.length, 1, 'Normal left-button release must submit VEST_TV_HYPERNOVA_SET_TP_SL');
    assert.strictEqual(h.posted[0].type, 'VEST_TV_HYPERNOVA_SET_TP_SL');
    assert.strictEqual(h.posted[0].payload.type, 'sl');
    assert.strictEqual(h.posted[0].payload.price, 74);
  }
  console.log('✓ Right-click, Escape, and pointercancel TP/SL drag cancellation verified');
}

// 8. Real-time Entry Indicator PnL synchronization with live Positions table
{
  const pnlBlock = extractBlock(
    mainSrc,
    'function computeLiveHypernovaUnrealizedPnl(',
    'function resolveActiveHypernovaPosition('
  );
  const parseBlock = extractBlock(
    isolatedSrc,
    'function parseHypernovaNumber(',
    'function getHypernovaDecimalPlaces('
  );
  const ctx = {};
  vm.runInNewContext(
    `${pnlBlock}\n${parseBlock}\nthis.computeLiveHypernovaUnrealizedPnl = computeLiveHypernovaUnrealizedPnl;\nthis.parseHypernovaNumber = parseHypernovaNumber;`,
    ctx
  );

  // Exact GOLD screenshot case: Positions table shows $124.07 at Mark $3,568.7 while chart last candle is $3,568.9
  const liveDomMatch = { symbol: 'GOLD', side: 'short', entryPrice: 3573.1, markPrice: 3568.7, unrealizedPnl: 124.07, source: 'dom' };
  const pnlFromLiveDom = ctx.computeLiveHypernovaUnrealizedPnl(liveDomMatch, null, 'short', 3573.1, 27.9158, 3568.9);
  assert.strictEqual(pnlFromLiveDom, 124.07, 'Entry box PnL must match live Positions table PnL ($124.07) to the cent');

  // Negative PnL & Unicode minus parsing
  assert.strictEqual(ctx.parseHypernovaNumber('$124.07 (1.24%)'), 124.07);
  assert.strictEqual(ctx.parseHypernovaNumber('-$42.50 (-0.42%)'), -42.5);
  assert.strictEqual(ctx.parseHypernovaNumber('\u2212$18.25 (-0.18%)'), -18.25);

  // When Positions tab is hidden (source: 'cached'), project live chart price delta from cached Mark Price
  const cachedMatch = { symbol: 'GOLD', side: 'short', entryPrice: 3573.1, markPrice: 3568.7, unrealizedPnl: 124.07, source: 'cached' };
  const projectedPnl = ctx.computeLiveHypernovaUnrealizedPnl(cachedMatch, null, 'short', 3573.1, 27.9158, 3567.7);
  assert.ok(Math.abs(projectedPnl - (124.07 + 27.9158)) < 0.001, 'Cached PnL must project live price delta when Positions tab is hidden');

  // Fallback when no Positions PnL is present yet
  const fallbackPnl = ctx.computeLiveHypernovaUnrealizedPnl(null, null, 'long', 100, 5, 104);
  assert.strictEqual(fallbackPnl, 20);

  // Verify live MutationObserver is wired on Positions tbody in content-isolated.js
  assert.strictEqual(isolatedSrc.includes('function ensureHypernovaPositionsTableObserver()'), true);
  assert.strictEqual(isolatedSrc.includes("source: 'dom'"), true);
  assert.strictEqual(isolatedSrc.includes("source: 'cached'"), true);
  console.log('✓ Real-time Positions table PnL priority, live MutationObserver & cached delta projection verified');
}

// 9. Replacing (suppressing duplicate) native TradingView SL, TP & Position boxes in-place without touching Breach or Limit orders
{
  const nativeBlock = extractBlock(
    mainSrc,
    'const EMPTY_NATIVE_LINE_RENDERER =',
    'function computeLiveHypernovaUnrealizedPnl('
  );
  const ctx = {
    isHypernovaMainWorldHost: () => true,
    latestHypernovaYToPriceFn: null,
    cfg: { enabled: true, tpSlBoxesEnabled: true, positionOverlayEnabled: true }
  };
  vm.runInNewContext(
    `
      function getHypernovaVisualsConfig() { return cfg; }
      ${nativeBlock}
      this.extractNativeHypernovaChartLines = extractNativeHypernovaChartLines;
      this.syncHypernovaNativeTradeLineSuppression = syncHypernovaNativeTradeLineSuppression;
      this.EMPTY_NATIVE_LINE_RENDERER = EMPTY_NATIVE_LINE_RENDERER;
    `,
    ctx
  );

  const origSlRenderer = { _data: { text: 'SL', quantityText: '11.9226 +$12.39', bodyBackgroundColor: '#ef4444', cancelButtonBackgroundColor: '#ef4444', lineColor: '#ef4444' }, draw() {} };
  const origTpRenderer = { _data: { text: 'TP', quantityText: '11.9226 +$48.50', bodyBackgroundColor: '#10b981', cancelButtonBackgroundColor: '#10b981', lineColor: '#10b981' }, draw() {} };
  const origPosRenderer = { _data: { text: 'LONG +$30.09', quantityText: '11.9226', bodyBackgroundColor: '#10b981', closeButtonBackgroundColor: '#10b981', lineColor: '#10b981' }, draw() {} };
  const origBreachRenderer = { _data: { text: 'Breach', bodyBackgroundColor: '#ef4444', lineColor: '#ef4444' }, draw() {} };
  const origLimitRenderer = { _data: { text: 'Buy Limit', quantityText: '5.0', bodyBackgroundColor: '#3b82f6', cancelButtonBackgroundColor: '#3b82f6', lineColor: '#3b82f6' }, draw() {} };

  const slPv = { renderer() { return { _renderers: [origSlRenderer] }; } };
  const tpPv = { renderer() { return { _renderers: [origTpRenderer] }; } };
  const posPv = { renderer() { return { _renderers: [origPosRenderer] }; } };
  const breachPv = { renderer() { return { _renderers: [origBreachRenderer] }; } };
  const limitPv = { renderer() { return { _renderers: [origLimitRenderer] }; } };

  // Minified sources with mangled constructors, rendering via topPaneViews(pane)
  const slSrc = { _price: 3575.2, topPaneViews() { return [slPv]; } };
  const tpSrc = { _price: 3590.0, topPaneViews() { return [tpPv]; } };
  const posSrc = { _price: 3574.2, topPaneViews() { return [posPv]; } };
  const breachSrc = { _price: 3571.43, topPaneViews() { return [breachPv]; } };
  const limitSrc = { _price: 3560.0, topPaneViews() { return [limitPv]; } };
  const rectDrawingSrc = { toolname: 'LineToolRectangle', _price: 3575.2, paneViews() { return [slPv]; } };

  let updateViewsCalls = 0;
  let lightUpdateCalls = 0;
  const pane = { orderedSources: () => [slSrc, tpSrc, posSrc, breachSrc, limitSrc, rectDrawingSrc] };
  const model = {
    mainSeries: () => ({}),
    panes: () => [pane],
    updateAllViews: () => { updateViewsCalls++; },
    lightUpdate: () => { lightUpdateCalls++; }
  };

  const domHint = { entryPrice: 3574.2, slPrice: 3575.2, tpPrice: 3590.0 };
  const extracted = ctx.extractNativeHypernovaChartLines(model, domHint);
  assert.strictEqual(extracted.slLines.length, 1, 'Must detect minified native SL OrderLine');
  assert.strictEqual(extracted.tpLines.length, 1, 'Must detect minified native TP OrderLine');
  assert.strictEqual(extracted.positionLines.length, 1, 'Must detect minified native PositionLine');
  assert.strictEqual(extracted.slLine.pnlUsd, 12.39, 'Must parse exact native SL dollar PnL (+$12.39)');
  assert.strictEqual(extracted.tpLine.pnlUsd, 48.5, 'Must parse exact native TP dollar PnL (+$48.50)');

  // Suppress duplicates when our visuals are ON
  ctx.syncHypernovaNativeTradeLineSuppression(model, extracted, ctx.cfg);
  assert.strictEqual(slPv.renderer(), ctx.EMPTY_NATIVE_LINE_RENDERER, 'Native SL box renderer must be suppressed when tpSlBoxesEnabled is ON');
  assert.strictEqual(tpPv.renderer(), ctx.EMPTY_NATIVE_LINE_RENDERER, 'Native TP box renderer must be suppressed when tpSlBoxesEnabled is ON');
  assert.strictEqual(posPv.renderer(), ctx.EMPTY_NATIVE_LINE_RENDERER, 'Native Position box renderer must be suppressed when positionOverlayEnabled is ON');
  assert.notStrictEqual(breachPv.renderer(), ctx.EMPTY_NATIVE_LINE_RENDERER, 'Native Breach line must NEVER be suppressed');
  assert.notStrictEqual(limitPv.renderer(), ctx.EMPTY_NATIVE_LINE_RENDERER, 'Native Buy Limit order must NEVER be suppressed');
  assert.ok(updateViewsCalls >= 1 && lightUpdateCalls >= 1, 'Suppressing native views must trigger TradingView repaint');

  // Re-extraction on subsequent frame after suppression MUST still recognize suppressed sources cleanly!
  const extractedFrame2 = ctx.extractNativeHypernovaChartLines(model, domHint);
  assert.strictEqual(extractedFrame2.slLines.length, 1, 'Frame 2 extraction must still recognize wrapped SL OrderLine');
  assert.strictEqual(extractedFrame2.tpLines.length, 1, 'Frame 2 extraction must still recognize wrapped TP OrderLine');
  assert.strictEqual(extractedFrame2.positionLines.length, 1, 'Frame 2 extraction must still recognize wrapped PositionLine');

  // Turning tpSlBoxesEnabled OFF immediately restores native SL & TP boxes without touching Position suppression!
  ctx.cfg = { enabled: true, tpSlBoxesEnabled: false, positionOverlayEnabled: true, tradeLineStyle: 'solid', tradeLineWidth: 1.5 };
  ctx.syncHypernovaNativeTradeLineSuppression(model, extractedFrame2, ctx.cfg);
  assert.notStrictEqual(slPv.renderer(), ctx.EMPTY_NATIVE_LINE_RENDERER, 'Native SL renderer must restore when tpSlBoxesEnabled is OFF');
  assert.notStrictEqual(tpPv.renderer(), ctx.EMPTY_NATIVE_LINE_RENDERER, 'Native TP renderer must restore when tpSlBoxesEnabled is OFF');
  assert.strictEqual(posPv.renderer(), ctx.EMPTY_NATIVE_LINE_RENDERER, 'Native Position renderer stays suppressed while positionOverlayEnabled is ON');

  // 9b. Exact Hypernova TradingView LineToolOrder / LineToolPosition + _adapter overwrite (solid default, configurable style, lazy _setPaneViews)
  {
    ctx.cfg = { enabled: true, tpSlBoxesEnabled: true, positionOverlayEnabled: true, tradeLineStyle: 'solid', tradeLineWidth: 2 };
    const makeTvProp = (initial) => {
      let val = initial;
      return { value: () => val, setValue: (v) => { val = v; } };
    };
    const makeTvLineTool = ({ toolname, price, bodyText, tooltip, initialStyle = 2, lazyPaneView = false }) => {
      const props = { lineStyle: makeTvProp(initialStyle), lineWidth: makeTvProp(1) };
      let cancelCalled = false;
      const pv = { renderer: () => ({ draw() {} }) };
      const src = {
        toolname,
        _paneViews: lazyPaneView ? [] : [pv],
        points: () => [{ price }],
        properties: () => props,
        paneViews: () => src._paneViews,
        _setPaneViews(views) { src._paneViews = views; },
        adapter: () => src._adapter
      };
      src._adapter = {
        _line: src,
        _data: { bodyText, quantityText: '' },
        getPrice: () => price,
        getText: () => bodyText,
        getQuantity: () => '',
        getLineColor: () => '#ef4444',
        getLineStyle: () => props.lineStyle.value(),
        setLineStyle: (v) => { props.lineStyle.setValue(v); return src._adapter; },
        getLineWidth: () => props.lineWidth.value(),
        setLineWidth: (v) => { props.lineWidth.setValue(v); return src._adapter; },
        getCancelTooltip: () => tooltip,
        callCancelCallback: () => { cancelCalled = true; },
        setCancelButtonBackgroundColor: () => src._adapter
      };
      return { src, pv, props, wasCancelled: () => cancelCalled };
    };

    const hnSl = makeTvLineTool({ toolname: 'LineToolOrder', price: 3569.0, bodyText: 'SL 27.7440  +$29.41', tooltip: 'Cancel SL', initialStyle: 2, lazyPaneView: true });
    const hnTp = makeTvLineTool({ toolname: 'LineToolOrder', price: 3550.0, bodyText: 'TP 27.7440  +$557.65', tooltip: 'Cancel TP', initialStyle: 2 });
    const hnPos = makeTvLineTool({ toolname: 'LineToolOrder', price: 3570.1, bodyText: '27.7440  +$100.97', tooltip: 'Close position', initialStyle: 0 });
    const hnBreach = makeTvLineTool({ toolname: 'LineToolPosition', price: 3571.3, bodyText: 'Breach', tooltip: '', initialStyle: 2 });
    const hnPass = makeTvLineTool({ toolname: 'LineToolPosition', price: 3530.0, bodyText: 'Pass', tooltip: '', initialStyle: 2 });
    const hnLimit = makeTvLineTool({ toolname: 'LineToolOrder', price: 3560.0, bodyText: 'Buy Limit', tooltip: 'Cancel order', initialStyle: 2 });

    const hnModel = {
      mainSeries: () => ({}),
      panes: () => [{ dataSources: () => [hnSl.src, hnTp.src, hnPos.src, hnBreach.src, hnPass.src, hnLimit.src] }],
      updateAllViews: () => {},
      lightUpdate: () => {}
    };

    const hint = { side: 'short', entryPrice: 3570.1, slPrice: 3569.0, tpPrice: 3550.0 };
    const hnExtracted = ctx.extractNativeHypernovaChartLines(hnModel, hint);
    assert.strictEqual(hnExtracted.slLines.length, 1, 'Must match Hypernova LineToolOrder SL box ("SL 27.7440  +$29.41")');
    assert.strictEqual(hnExtracted.slLine.pnlUsd, 29.41, 'Must parse Hypernova SL dollar PnL (+$29.41)');
    assert.strictEqual(hnExtracted.tpLines.length, 1, 'Must match Hypernova LineToolOrder TP box');
    assert.strictEqual(hnExtracted.positionLines.length, 1, 'Must match Hypernova Position Entry LineToolOrder ("Close position")');

    ctx.syncHypernovaNativeTradeLineSuppression(hnModel, hnExtracted, ctx.cfg);

    // Overwritten native line code enforces solid (0) even if Hypernova calls setLineStyle(2) (dashed) again!
    assert.strictEqual(hnSl.props.lineStyle.value(), 0, 'SL native LineToolOrder must be overwritten to solid (0)');
    assert.strictEqual(hnSl.props.lineWidth.value(), 2, 'SL native LineToolOrder width must match tradeLineWidth');
    hnSl.src._adapter.setLineStyle(2);
    assert.strictEqual(hnSl.props.lineStyle.value(), 0, 'Hypernova re-applying dashed (2) must stay overwritten to solid (0)');
    assert.strictEqual(hnSl.src._adapter.getLineStyle(), 0);

    // Lazy async OrderPaneView mounted via _setPaneViews gets immediately suppressed!
    hnSl.src._setPaneViews([hnSl.pv]);
    assert.strictEqual(hnSl.pv.renderer(), ctx.EMPTY_NATIVE_LINE_RENDERER, 'Lazily mounted OrderPaneView for SL must be immediately suppressed');
    assert.strictEqual(hnTp.pv.renderer(), ctx.EMPTY_NATIVE_LINE_RENDERER, 'TP OrderPaneView must be suppressed');
    assert.strictEqual(hnPos.pv.renderer(), ctx.EMPTY_NATIVE_LINE_RENDERER, 'Position Entry OrderPaneView must be suppressed');

    // Breach, Pass, and Limit orders stay completely untouched!
    assert.strictEqual(hnBreach.props.lineStyle.value(), 2, 'Breach line must remain untouched');
    assert.strictEqual(hnPass.props.lineStyle.value(), 2, 'Pass line must remain untouched');
    assert.strictEqual(hnLimit.props.lineStyle.value(), 2, 'Buy Limit order must remain untouched');
    assert.notStrictEqual(hnBreach.pv.renderer(), ctx.EMPTY_NATIVE_LINE_RENDERER);
    assert.notStrictEqual(hnPass.pv.renderer(), ctx.EMPTY_NATIVE_LINE_RENDERER);
    assert.notStrictEqual(hnLimit.pv.renderer(), ctx.EMPTY_NATIVE_LINE_RENDERER);

    // Switching configured tradeLineStyle to 'dotted' (1) updates the overwritten line style immediately!
    ctx.cfg = { enabled: true, tpSlBoxesEnabled: true, positionOverlayEnabled: true, tradeLineStyle: 'dotted', tradeLineWidth: 2.5 };
    ctx.syncHypernovaNativeTradeLineSuppression(hnModel, hnExtracted, ctx.cfg);
    assert.strictEqual(hnSl.props.lineStyle.value(), 1, 'Configured dotted style must overwrite native LineToolOrder to 1');
    assert.strictEqual(hnSl.props.lineWidth.value(), 2.5);

    // Disabling restores original dashed (2) style and native box renderer!
    ctx.cfg = { enabled: false, tpSlBoxesEnabled: true, positionOverlayEnabled: true, tradeLineStyle: 'solid', tradeLineWidth: 1.5 };
    ctx.syncHypernovaNativeTradeLineSuppression(hnModel, hnExtracted, ctx.cfg);
    assert.strictEqual(hnSl.props.lineStyle.value(), 2, 'Disabling visuals must restore original dashed style (2)');
    assert.notStrictEqual(hnSl.pv.renderer(), ctx.EMPTY_NATIVE_LINE_RENDERER, 'Disabling visuals must restore native SL box');

    // Verify 3-line high TP/SL box markup and Settings dropdown in source
    assert.strictEqual(mainSrc.includes('vest-hn-tpsl-row-top'), true, '3-line high TP/SL box must include row-top');
    assert.strictEqual(mainSrc.includes('vest-hn-tpsl-row-mid'), true, '3-line high TP/SL box must include row-mid');
    assert.strictEqual(mainSrc.includes('vest-hn-tpsl-row-bot'), true, '3-line high TP/SL box must include row-bot');
    assert.strictEqual(isolatedSrc.includes('id="vest-pf-hn-trade-line-style"'), true, 'Settings must expose configurable tradeLineStyle dropdown');
    assert.strictEqual(isolatedSrc.includes('id="vest-pf-hn-trade-line-width"'), true, 'Settings must expose configurable tradeLineWidth slider');
  }
  console.log('✓ In-place native LineToolOrder/LineToolPosition overwrite, 3-line box, configurable solid line style & clean toggle restore verified');
}

// 10. Mobile Hypernova Positions Card Scraping (`positions-mobile-list`) & Native Position Line Live PnL Sync (`PnL: $XX.XX` / `PnL: -$XX.XX`)
{
  // 10a. VM test for `scrapeHypernovaMobilePositions()` on both collapsed & expanded mobile cards
  const helpersBlock = extractBlock(
    isolatedSrc,
    'function normalizeHypernovaBaseSymbol(',
    'function formatHypernovaOrderPrice('
  );
  const mobileScrapeBlock = extractBlock(
    isolatedSrc,
    'function scrapeHypernovaMobilePositions(',
    'function scrapeVenueOpenPositionsWithMeta('
  );

  const makeMockNode = (text, attrs = {}, childrenBySel = {}) => ({
    innerText: text,
    textContent: text,
    className: attrs.className || '',
    getBoundingClientRect: () => ({ width: 360, height: 56 }),
    getAttribute: (k) => (k in attrs ? attrs[k] : null),
    querySelector: (sel) => childrenBySel[sel] || null
  });

  // Collapsed mobile card (no -entry row mounted yet!): GOLD LONG, Size 13.9842, PnL -$18.18 (-0.36%)
  const collapsedCard = makeMockNode('', { 'data-side': 'long', 'data-testid': 'positions-mobile-row-abc' }, {
    '[data-testid="symbol-text"]': makeMockNode('GOLD'),
    '[data-testid$="-size"]': makeMockNode('Size\n13.9842'),
    '[data-testid$="-pnl"]': makeMockNode('PnL (RoE%)\n-$18.18 (-0.36%)')
  });
  // Expanded mobile card with positive unsigned PnL ($24.50), Entry, Mark, Breach, TP/SL
  const expandedCard = makeMockNode('', { 'data-side': 'short', 'data-testid': 'positions-mobile-row-def' }, {
    '[data-testid="symbol-text"]': makeMockNode('ETH'),
    '[data-testid$="-size"]': makeMockNode('Size\n2.5'),
    '[data-testid$="-pnl"]': makeMockNode('PnL (RoE%)\n$24.50 (1.12%)'),
    '[data-testid$="-entry"]': makeMockNode('Entry Price\n$3,100.50', {}, { '.trade-positions-mobile-detail-value': makeMockNode('$3,100.50') }),
    '[data-testid$="-mark"]': makeMockNode('Mark Price\n$3,090.70', {}, { '.trade-positions-mobile-detail-value': makeMockNode('$3,090.70') }),
    '[data-testid$="-breach"]': makeMockNode('Breach Price\n$3,155.00', {}, { '.trade-positions-mobile-detail-value': makeMockNode('$3,155.00') }),
    '[data-testid="position-tpsl"]': makeMockNode('$3,050.00 / $3,120.00')
  });

  const mobileListEl = makeMockNode('', { 'data-testid': 'positions-mobile-list' });
  const scrapeCtx = {
    document: {
      querySelector: (sel) => (sel.includes('positions-mobile-list') ? mobileListEl : null),
      querySelectorAll: (sel) => (sel.includes('positions-mobile-row-') ? [collapsedCard, expandedCard] : [])
    }
  };
  vm.runInNewContext(
    `${helpersBlock}\n${mobileScrapeBlock}\nthis.scrapeHypernovaMobilePositions = scrapeHypernovaMobilePositions;`,
    scrapeCtx
  );

  const mobileRes = scrapeCtx.scrapeHypernovaMobilePositions();
  assert.strictEqual(mobileRes.foundTable, true, 'Mobile positions list must set foundTable: true');
  assert.strictEqual(mobileRes.positions.length, 2, 'Must scrape both collapsed and expanded mobile cards');

  assert.strictEqual(mobileRes.positions[0].symbol, 'GOLD');
  assert.strictEqual(mobileRes.positions[0].side, 'long');
  assert.strictEqual(mobileRes.positions[0].sizeQty, 13.9842);
  assert.strictEqual(mobileRes.positions[0].unrealizedPnl, -18.18, 'Collapsed mobile card must capture exact live negative PnL');
  assert.strictEqual(mobileRes.positions[0].entryPrice, null, 'Collapsed card preserves entryPrice: null for native-line fallback');

  assert.strictEqual(mobileRes.positions[1].symbol, 'ETH');
  assert.strictEqual(mobileRes.positions[1].side, 'short');
  assert.strictEqual(mobileRes.positions[1].sizeQty, 2.5);
  assert.strictEqual(mobileRes.positions[1].unrealizedPnl, 24.5, 'Expanded mobile card must capture exact unsigned positive PnL ($24.50)');
  assert.strictEqual(mobileRes.positions[1].entryPrice, 3100.5);
  assert.strictEqual(mobileRes.positions[1].markPrice, 3090.7);
  assert.strictEqual(mobileRes.positions[1].breachPrice, 3155);
  assert.strictEqual(mobileRes.positions[1].tpPrice, 3050);
  assert.strictEqual(mobileRes.positions[1].slPrice, 3120);

  // 10b. VM test for Hypernova native Position Line (`PnL: -$18.18`, unsigned `PnL: $24.50`, privacy `PnL: ••••`, & live `setText` repaint trigger)
  const nativeAndPnlBlock = extractBlock(
    mainSrc,
    'const EMPTY_NATIVE_LINE_RENDERER =',
    'function resolveActiveHypernovaPosition('
  );
  let repaintCalls = 0;
  const pnlSyncCtx = {
    isHypernovaMainWorldHost: () => true,
    latestHypernovaYToPriceFn: null,
    scheduleIctSessionsRender: () => { repaintCalls++; },
    getHypernovaVisualsConfig: () => ({ enabled: true, tpSlBoxesEnabled: true, positionOverlayEnabled: true, tradeLineStyle: 'solid', tradeLineWidth: 1.5 })
  };
  vm.runInNewContext(
    `${nativeAndPnlBlock}
     this.extractNativeHypernovaChartLines = extractNativeHypernovaChartLines;
     this.syncHypernovaNativeTradeLineSuppression = syncHypernovaNativeTradeLineSuppression;
     this.computeLiveHypernovaUnrealizedPnl = computeLiveHypernovaUnrealizedPnl;`,
    pnlSyncCtx
  );

  const makeNativePosLine = (bodyText, lineColor = '#10b981') => {
    let curText = bodyText;
    const pv = { renderer: () => ({ draw() {} }) };
    const src = {
      toolname: 'LineToolOrder',
      _paneViews: [pv],
      points: () => [{ price: 3570.1 }],
      properties: () => ({ lineStyle: { value: () => 0, setValue() {} }, lineWidth: { value: () => 1, setValue() {} } }),
      paneViews: () => src._paneViews,
      _setPaneViews(v) { src._paneViews = v; },
      adapter: () => src._adapter
    };
    src._adapter = {
      _line: src,
      _data: { bodyText: curText, quantityText: '' },
      getPrice: () => 3570.1,
      getText: () => curText,
      setText: (next) => { curText = next; src._adapter._data.bodyText = next; return src._adapter; },
      getQuantity: () => '',
      getLineColor: () => lineColor,
      getLineStyle: () => 0,
      setLineStyle: () => src._adapter,
      getLineWidth: () => 1,
      setLineWidth: () => src._adapter,
      getCancelTooltip: () => 'Close position',
      setCancelButtonBackgroundColor: () => src._adapter
    };
    return src;
  };

  // Negative PnL on a GREEN LONG position must NOT misread -$18.18 as sizeQty=18.18 or side='short'!
  const negLongSrc = makeNativePosLine('PnL: -$18.18', '#10b981');
  const mockModel = { mainSeries: () => ({}), panes: () => [{ dataSources: () => [negLongSrc] }], updateAllViews: () => {}, lightUpdate: () => {} };
  const extNeg = pnlSyncCtx.extractNativeHypernovaChartLines(mockModel, null);
  assert.strictEqual(extNeg.positionLines.length, 1);
  assert.strictEqual(extNeg.position.side, 'long', 'Negative PnL text must NEVER flip a green LONG position to short');
  assert.strictEqual(extNeg.position.sizeQty, null, 'PnL dollar amount must NEVER be misread as sizeQty');
  assert.strictEqual(extNeg.position.unrealizedPnl, -18.18);
  assert.strictEqual(extNeg.position.isExplicitPnlText, true);

  // Live computeLiveHypernovaUnrealizedPnl uses exact -$18.18 from native Position Line even if candle last price differs!
  assert.strictEqual(
    pnlSyncCtx.computeLiveHypernovaUnrealizedPnl(null, extNeg.position, 'long', 3570.1, 13.9842, 3571.5),
    -18.18,
    'Explicit native Position Line PnL must beat stale/candle math on mobile'
  );

  // Hook adapter.setText -> updating to unsigned positive "PnL: $24.50" triggers immediate repaint and parses +24.50!
  pnlSyncCtx.syncHypernovaNativeTradeLineSuppression(mockModel, extNeg, pnlSyncCtx.getHypernovaVisualsConfig());
  const beforeRepaints = repaintCalls;
  negLongSrc._adapter.setText('PnL: $24.50');
  assert.ok(repaintCalls > beforeRepaints, 'adapter.setText PnL tick must schedule immediate overlay repaint');
  const extPos = pnlSyncCtx.extractNativeHypernovaChartLines(mockModel, null);
  assert.strictEqual(extPos.position.unrealizedPnl, 24.5, 'Unsigned Hypernova positive "PnL: $24.50" must parse as +24.50');
  assert.strictEqual(extPos.position.isExplicitPnlText, true);
  assert.strictEqual(extPos.position.sizeQty, null);

  // Privacy-masked "PnL: ••••" parses as null and falls back cleanly to live mobile DOM card PnL!
  negLongSrc._adapter.setText('PnL: ••••');
  const extMasked = pnlSyncCtx.extractNativeHypernovaChartLines(mockModel, null);
  assert.strictEqual(extMasked.position.unrealizedPnl, null);
  assert.strictEqual(extMasked.position.isExplicitPnlText, false);
  assert.strictEqual(
    pnlSyncCtx.computeLiveHypernovaUnrealizedPnl({ symbol: 'GOLD', side: 'long', unrealizedPnl: -18.18, source: 'dom' }, extMasked.position, 'long', 3570.1, 13.9842, 3571.5),
    -18.18,
    'Privacy-masked native line must fall back cleanly to live mobile Positions DOM PnL'
  );

  // Verify mobile observer target is wired in content-isolated.js
  assert.strictEqual(isolatedSrc.includes('[data-testid="positions-mobile-list"]'), true);
  console.log('✓ Mobile positions-mobile-list card scraping, unsigned PnL: $XX.XX parsing, 0ms setText repaint & side/qty isolation verified');
}

// 11. Hypernova In-Trade "Breach Trade" Blue Dashed Line & Dashed-Outline Box (add-on sizing preview)
{
  const defaultsBlock = extractBlock(
    isolatedSrc,
    'const DEFAULT_HYPERNOVA_VISUALS =',
    'const DEFAULT_PERP_FIRMS ='
  );
  const cfgCtx = {};
  vm.runInNewContext(
    `${defaultsBlock}
     this.DEFAULT_HYPERNOVA_VISUALS = DEFAULT_HYPERNOVA_VISUALS;
     this.normalizeHypernovaVisualsConfig = normalizeHypernovaVisualsConfig;`,
    cfgCtx
  );

  // Verify blue dashed defaults & dashed box outline
  assert.strictEqual(cfgCtx.DEFAULT_HYPERNOVA_VISUALS.breachTradeLineEnabled, true);
  assert.strictEqual(cfgCtx.DEFAULT_HYPERNOVA_VISUALS.breachTradeColor, '#3b82f6');
  assert.strictEqual(cfgCtx.DEFAULT_HYPERNOVA_VISUALS.breachTradeStyle, 'dashed');
  assert.strictEqual(cfgCtx.DEFAULT_HYPERNOVA_VISUALS.breachTradeText, 'Breach Trade');
  assert.strictEqual(cfgCtx.DEFAULT_HYPERNOVA_VISUALS.breachTradeBoxDashedOutline, true);

  const normBt = cfgCtx.normalizeHypernovaVisualsConfig({
    breachTradeColor: 'invalid-color',
    breachTradeStyle: 'wavy',
    breachTradeWidth: 99,
    breachTradeOpacity: 5,
    breachTradeFontSize: 40,
    breachTradeBoxDashedOutline: false
  });
  assert.strictEqual(normBt.breachTradeColor, '#3b82f6');
  assert.strictEqual(normBt.breachTradeStyle, 'dashed');
  assert.strictEqual(normBt.breachTradeWidth, 4);
  assert.strictEqual(normBt.breachTradeOpacity, 15);
  assert.strictEqual(normBt.breachTradeFontSize, 22);
  assert.strictEqual(normBt.breachTradeBoxDashedOutline, false);

  // Verify all Settings UI controls exist in content-isolated.js
  for (const token of [
    'id="vest-pf-hn-breach-trade-line"',
    'id="vest-pf-hn-breach-trade-color"',
    'id="vest-pf-hn-breach-trade-style"',
    'id="vest-pf-hn-breach-trade-width"',
    'id="vest-pf-hn-breach-trade-opacity"',
    'id="vest-pf-hn-breach-trade-text"',
    'id="vest-pf-hn-breach-trade-font-size"',
    'id="vest-pf-hn-breach-trade-align"',
    'id="vest-pf-hn-breach-trade-show-label"',
    'id="vest-pf-hn-breach-trade-show-price"',
    'id="vest-pf-hn-breach-trade-box-dashed"'
  ]) {
    assert.strictEqual(isolatedSrc.includes(token), true, `content-isolated.js missing Breach Trade control: ${token}`);
  }

  // Verify resolveActiveHypernovaBreachTradePrice VM behavior (ONLY when in a trade AND Order Ticket has breach price)
  const resolveBlock = extractBlock(
    mainSrc,
    'function resolveActiveHypernovaBreachPrice(',
    'function ensureHypernovaVisualStyles('
  );
  const normSymBlock = extractBlock(
    mainSrc,
    'function normalizeHypernovaMainSymbol(',
    'function extractNativeHypernovaChartLines('
  );
  const btCtx = { firmId: 'hypernova', liveHypernovaOrderTicketBreach: null };
  vm.runInNewContext(
    `function getChartVisualsMainWorldFirmId() { return firmId; }
     ${normSymBlock}
     ${resolveBlock}
     this.resolveActiveHypernovaBreachPrice = resolveActiveHypernovaBreachPrice;
     this.resolveActiveHypernovaBreachTradePrice = resolveActiveHypernovaBreachTradePrice;`,
    btCtx
  );

  const openPos = { symbol: 'GOLD', side: 'short', entryPrice: 3570.1, sizeQty: 27.744 };
  btCtx.liveHypernovaOrderTicketBreach = { price: 3574.5, decimals: 1, symbol: 'GOLD', source: 'order-ticket' };

  // When FLAT: Red pre-trade Breach shows, Blue in-trade Breach Trade stays hidden
  assert.strictEqual(btCtx.resolveActiveHypernovaBreachPrice('GOLD/USDC', null).price, 3574.5);
  assert.strictEqual(btCtx.resolveActiveHypernovaBreachTradePrice('GOLD/USDC', null), null, 'In-trade Breach Trade must be hidden while flat');

  // When IN A TRADE + sizing an add-on order: Red pre-trade hides, Blue in-trade Breach Trade shows!
  assert.strictEqual(btCtx.resolveActiveHypernovaBreachPrice('GOLD/USDC', openPos), null, 'Pre-trade red Breach must stay hidden while in a trade');
  const inTradeBreach = btCtx.resolveActiveHypernovaBreachTradePrice('GOLD/USDC', openPos);
  assert.ok(inTradeBreach, 'In-trade Breach Trade must show when in a trade and sizing an add-on order');
  assert.strictEqual(inTradeBreach.price, 3574.5);
  assert.strictEqual(inTradeBreach.source, 'order-ticket-add');

  // When IN A TRADE + Order Ticket is N/A (0 amount): stays hidden
  btCtx.liveHypernovaOrderTicketBreach = null;
  assert.strictEqual(btCtx.resolveActiveHypernovaBreachTradePrice('GOLD/USDC', openPos), null);

  // Non-Hypernova venue: stays hidden
  btCtx.firmId = 'kalshipro';
  btCtx.liveHypernovaOrderTicketBreach = { price: 3574.5, decimals: 1, symbol: 'GOLD', source: 'order-ticket' };
  assert.strictEqual(btCtx.resolveActiveHypernovaBreachTradePrice('GOLD/USDC', openPos), null);

  // Verify canvas rendering block draws blue dashed line AND dashed outline around the pill box
  const btRenderBlock = extractBlock(
    mainSrc,
    '// 1c. Hypernova Live In-Trade "Breach Trade"',
    '// 2. Active Position Overlay'
  );
  assert.strictEqual(btRenderBlock.includes('ctx.lineTo(cssWidth, clampedBtY)'), true, 'Must draw horizontal Breach Trade line across chart');
  assert.strictEqual(btRenderBlock.includes('ctx.setLineDash([4, 3])'), true, 'Must draw dashed outline around the Breach Trade pill box');
  assert.strictEqual(btRenderBlock.includes('hnCfg.breachTradeBoxDashedOutline'), true, 'Must honor breachTradeBoxDashedOutline setting');
  console.log('✓ Hypernova In-Trade "Breach Trade" blue dashed line, dashed-outline pill box, Settings UI & mutual exclusivity verified');
}

// 12. Audible Trade Outcome Alerts (SL/TP Hit) & On-Chart Price Alerts (Defaults, Classification, Phrase Templates, Trigger Engine & UI)
{
  // 12a. Config defaults & clamping
  const cfgBlock = extractBlock(
    isolatedSrc,
    'const DEFAULT_HYPERNOVA_VISUALS =',
    'const DEFAULT_PERP_FIRMS ='
  );
  const cfgCtx = {};
  vm.runInNewContext(
    `${cfgBlock}\nthis.DEFAULT_HYPERNOVA_VISUALS = DEFAULT_HYPERNOVA_VISUALS;\nthis.normalizeHypernovaVisualsConfig = normalizeHypernovaVisualsConfig;`,
    cfgCtx
  );
  const def = cfgCtx.normalizeHypernovaVisualsConfig();
  assert.strictEqual(def.tradeAlertsEnabled, true, 'Trade outcome alerts should default to ON');
  assert.strictEqual(def.stopOutAlertEnabled, true, 'Stop loss hit alert should default to ON');
  assert.strictEqual(def.profitTargetAlertEnabled, true, 'Profit target hit alert should default to ON');
  assert.strictEqual(def.tradeAlertChimeEnabled, true);
  assert.strictEqual(def.tradeAlertVoiceEnabled, true);
  assert.strictEqual(def.stopOutAlertTemplate, '{platform} - {instrument} - Stop loss hit {pnl}');
  assert.strictEqual(def.profitTargetAlertTemplate, '{platform} - {instrument} - Profit target hit {pnl}');
  assert.strictEqual(def.priceAlertsEnabled, true, 'On-chart price alerts should default to ON');
  assert.strictEqual(def.priceAlertTemplate, '{platform} - {instrument} - Price approached');
  assert.strictEqual(def.priceAlertApproachTicks, 3);
  assert.strictEqual(def.priceAlertColor, '#f59e0b');
  assert.strictEqual(def.priceAlertLineStyle, 'dashed');
  assert.strictEqual(def.priceAlertRearmSeconds, 0);

  const clamped = cfgCtx.normalizeHypernovaVisualsConfig({
    tradeAlertsEnabled: false,
    stopOutAlertEnabled: false,
    profitTargetAlertEnabled: false,
    priceAlertsEnabled: false,
    priceAlertApproachTicks: 999,
    priceAlertRearmSeconds: -50,
    priceAlertColor: 'bad-color',
    priceAlertLineStyle: 'wavy',
    stopOutAlertTemplate: '   ',
    priceAlertTemplate: 'Custom {platform} {instrument}'
  });
  assert.strictEqual(clamped.tradeAlertsEnabled, false);
  assert.strictEqual(clamped.stopOutAlertEnabled, false);
  assert.strictEqual(clamped.profitTargetAlertEnabled, false);
  assert.strictEqual(clamped.priceAlertsEnabled, false);
  assert.strictEqual(clamped.priceAlertApproachTicks, 100, 'Approach ticks should clamp to max 100');
  assert.strictEqual(clamped.priceAlertRearmSeconds, 0, 'Rearm seconds should clamp to min 0');
  assert.strictEqual(clamped.priceAlertColor, '#f59e0b', 'Invalid price alert color should fallback');
  assert.strictEqual(clamped.priceAlertLineStyle, 'dashed', 'Invalid price alert style should fallback');
  assert.strictEqual(clamped.stopOutAlertTemplate, '{platform} - {instrument} - Stop loss hit {pnl}', 'Blank template should fallback');
  assert.strictEqual(clamped.priceAlertTemplate, 'Custom {platform} {instrument}');

  // 12b. Spoken phrase formatting, chart alert normalization & trade outcome classifier (real VM execution from content-isolated.js)
  const symFnBlock = extractBlock(
    isolatedSrc,
    'function normalizeHypernovaBaseSymbol(raw)',
    'function parseHypernovaNumber('
  );
  const outcomeBlock = extractBlock(
    isolatedSrc,
    'function normalizeChartPriceAlerts(rawList)',
    'const trackedHypernovaPositionsForAlerts ='
  );
  const isoCtx = {};
  vm.runInNewContext(
    `${symFnBlock}
     function playWithAudioContext() {}
     ${outcomeBlock}
     this.normalizeChartPriceAlerts = normalizeChartPriceAlerts;
     this.formatHypernovaAlertInstrumentForSpeech = formatHypernovaAlertInstrumentForSpeech;
     this.formatHypernovaAlertPhrase = formatHypernovaAlertPhrase;
     this.classifyClosedPositionOutcome = classifyClosedPositionOutcome;`,
    isoCtx
  );

  // Spoken instrument & phrase templates
  assert.strictEqual(isoCtx.formatHypernovaAlertInstrumentForSpeech('BTC-USD'), 'Bitcoin');
  assert.strictEqual(isoCtx.formatHypernovaAlertInstrumentForSpeech('XYZ100'), 'Nasdaq');
  assert.strictEqual(isoCtx.formatHypernovaAlertInstrumentForSpeech('ETH-PERP'), 'Ethereum');
  assert.strictEqual(isoCtx.formatHypernovaAlertInstrumentForSpeech('NVDA'), 'Nvidia');
  assert.strictEqual(isoCtx.formatHypernovaAlertInstrumentForSpeech('HYPE'), 'Hype');
  assert.strictEqual(isoCtx.formatHypernovaAlertInstrumentForSpeech('AAVE'), 'AAVE');
  assert.strictEqual(
    isoCtx.formatHypernovaAlertPhrase('{platform} - {instrument} - Price approached', { platform: 'Hypernova', instrument: 'Bitcoin' }),
    'Hypernova - Bitcoin - Price approached'
  );
  assert.strictEqual(
    isoCtx.formatHypernovaAlertPhrase('{platform} - {instrument} - Stop loss hit {pnl}', { platform: 'Hypernova', instrument: 'Nasdaq', pnl: '-$125.00' }),
    'Hypernova - Nasdaq - Stop loss hit -$125.00'
  );
  assert.strictEqual(
    isoCtx.formatHypernovaAlertPhrase('{platform} - {instrument} - {label} - Price approached', { platform: 'Hypernova', instrument: 'Solana', label: '' }),
    'Hypernova - Solana - Price approached'
  );

  // normalizeChartPriceAlerts dedupes, filters invalid prices, normalizes symbols
  const normAlerts = isoCtx.normalizeChartPriceAlerts([
    { id: 'a1', firmId: 'hypernova', symbol: 'BTC-USD', price: 70500, label: 'Resistance' },
    { id: 'a1', firmId: 'hypernova', symbol: 'BTC-USD', price: 70600 }, // dup ID ignored
    { id: 'bad', firmId: 'hypernova', symbol: 'ETH', price: -5 }, // invalid price filtered
    { id: 'a2', firmId: 'kalshipro', symbol: 'KXHYPEPERP', price: 42.5, enabled: false }
  ]);
  assert.strictEqual(normAlerts.length, 2);
  assert.strictEqual(normAlerts[0].symbol, 'BTC');
  assert.strictEqual(normAlerts[0].price, 70500);
  assert.strictEqual(normAlerts[0].label, 'Resistance');
  assert.strictEqual(normAlerts[1].symbol, 'HYPE');
  assert.strictEqual(normAlerts[1].enabled, false);

  // classifyClosedPositionOutcome scenarios
  const now = 1_700_000_000_000;
  // Long stopped out at SL
  assert.strictEqual(
    isoCtx.classifyClosedPositionOutcome({ side: 'long', entryPrice: 100, slPrice: 95, tpPrice: 115, lastMarkPrice: 95.1 }, 94.9, now),
    'stop_out'
  );
  // Long hit Profit Target
  assert.strictEqual(
    isoCtx.classifyClosedPositionOutcome({ side: 'long', entryPrice: 100, slPrice: 95, tpPrice: 115, lastMarkPrice: 114.9 }, 115.1, now),
    'profit_target'
  );
  // Short stopped out at SL
  assert.strictEqual(
    isoCtx.classifyClosedPositionOutcome({ side: 'short', entryPrice: 26683, slPrice: 26694, tpPrice: 26650, lastMarkPrice: 26695 }, 26695, now),
    'stop_out'
  );
  // Short hit Profit Target
  assert.strictEqual(
    isoCtx.classifyClosedPositionOutcome({ side: 'short', entryPrice: 26683, slPrice: 26694, tpPrice: 26650, lastMarkPrice: 26649 }, 26649, now),
    'profit_target'
  );
  // Trailing SL in profit on a Long (SL trailed above entry to 108, TP at 115, exit at 107.9) -> still 'stop_out'
  assert.strictEqual(
    isoCtx.classifyClosedPositionOutcome({ side: 'long', entryPrice: 100, slPrice: 108, tpPrice: 115, lastMarkPrice: 108 }, 107.9, now),
    'stop_out'
  );
  // Account Breach hit when no SL was set -> 'stop_out'
  assert.strictEqual(
    isoCtx.classifyClosedPositionOutcome({ side: 'long', entryPrice: 100, slPrice: null, tpPrice: null, breachPrice: 92 }, 91.9, now),
    'stop_out'
  );
  // Manual close requested within 8s -> MUST suppress alert (null)
  assert.strictEqual(
    isoCtx.classifyClosedPositionOutcome({ side: 'long', entryPrice: 100, slPrice: 95, tpPrice: 115, manualCloseRequestedAt: now - 2500 }, 95, now),
    null,
    'Manual close within 8s must suppress SL/TP outcome alert'
  );
  // Mid-range close far from both SL and TP -> null
  assert.strictEqual(
    isoCtx.classifyClosedPositionOutcome({ side: 'long', entryPrice: 100, slPrice: 90, tpPrice: 120 }, 105, now),
    null,
    'Mid-range exit far from SL and TP must not guess outcome'
  );

  // 12c. On-Chart Price Alert trigger evaluation engine (real VM execution from content-main.js)
  const triggerBlock = extractBlock(
    mainSrc,
    'function evaluateChartPriceAlertTrigger(',
    'function hypernovaHexToRgba('
  );
  const trigCtx = {};
  vm.runInNewContext(`${triggerBlock}\nthis.evaluateChartPriceAlertTrigger = evaluateChartPriceAlertTrigger;`, trigCtx);

  const alertCfg3Ticks = { priceAlertApproachTicks: 3, priceAlertRearmSeconds: 0 };
  const tick = 1;
  const alertObj = { id: 'p1', price: 100, enabled: true, triggered: false, triggeredAt: 0 };

  // First tick outside band (110) initializes runtime without triggering
  let r = trigCtx.evaluateChartPriceAlertTrigger(alertObj, null, null, 110, tick, alertCfg3Ticks, now);
  assert.strictEqual(r.shouldTrigger, false);
  assert.strictEqual(r.nextRuntime.wasOutsideBand, true);

  // Move to 105 (still outside 3-tick approach band [97, 103]) -> no trigger
  r = trigCtx.evaluateChartPriceAlertTrigger(alertObj, r.nextRuntime, 110, 105, tick, alertCfg3Ticks, now + 500);
  assert.strictEqual(r.shouldTrigger, false);

  // Move to 103 (within 3 ticks of 100!) -> TRIGGERS!
  r = trigCtx.evaluateChartPriceAlertTrigger(alertObj, r.nextRuntime, 105, 103, tick, alertCfg3Ticks, now + 1000);
  assert.strictEqual(r.shouldTrigger, true, 'Price entering approach band from outside must trigger alert');

  // One-shot lock: subsequent tick at 100 must NOT double-trigger
  r = trigCtx.evaluateChartPriceAlertTrigger(alertObj, r.nextRuntime, 103, 100, tick, alertCfg3Ticks, now + 1500);
  assert.strictEqual(r.shouldTrigger, false, 'One-shot alert must remain locked after firing');

  // Created INSIDE the approach band (live=101, target=100, band=3) must NOT instant-fire on init or hover at 101.5
  let rIn = trigCtx.evaluateChartPriceAlertTrigger(alertObj, null, null, 101, tick, alertCfg3Ticks, now);
  assert.strictEqual(rIn.shouldTrigger, false);
  assert.strictEqual(rIn.nextRuntime.wasOutsideBand, false);
  rIn = trigCtx.evaluateChartPriceAlertTrigger(alertObj, rIn.nextRuntime, 101, 101.5, tick, alertCfg3Ticks, now + 500);
  assert.strictEqual(rIn.shouldTrigger, false, 'Alert placed inside approach band must not falsely fire while hovering');
  // Crossing the exact target price (101.5 -> 99.8) DOES trigger!
  rIn = trigCtx.evaluateChartPriceAlertTrigger(alertObj, rIn.nextRuntime, 101.5, 99.8, tick, alertCfg3Ticks, now + 1000);
  assert.strictEqual(rIn.shouldTrigger, true, 'Crossing exact alert price must trigger even if created inside band');

  // Exact touch mode (approachTicks = 0): 101 does NOT trigger, gap cross 101 -> 99 DOES trigger
  const exactCfg = { priceAlertApproachTicks: 0, priceAlertRearmSeconds: 0 };
  let rEx = trigCtx.evaluateChartPriceAlertTrigger(alertObj, null, null, 105, tick, exactCfg, now);
  rEx = trigCtx.evaluateChartPriceAlertTrigger(alertObj, rEx.nextRuntime, 105, 101, tick, exactCfg, now + 500);
  assert.strictEqual(rEx.shouldTrigger, false, '0-tick mode must not trigger 1 tick away');
  rEx = trigCtx.evaluateChartPriceAlertTrigger(alertObj, rEx.nextRuntime, 101, 99, tick, exactCfg, now + 1000);
  assert.strictEqual(rEx.shouldTrigger, true, '0-tick mode must trigger on cross');

  // Timed re-arm mode (30s cooldown + hysteresis exit)
  const rearmCfg = { priceAlertApproachTicks: 2, priceAlertRearmSeconds: 30 };
  let rRe = trigCtx.evaluateChartPriceAlertTrigger(alertObj, null, null, 110, tick, rearmCfg, now);
  rRe = trigCtx.evaluateChartPriceAlertTrigger(alertObj, rRe.nextRuntime, 110, 102, tick, rearmCfg, now + 1000);
  assert.strictEqual(rRe.shouldTrigger, true);
  // Leaves band to 108, re-enters at 10s (still in 30s cooldown) -> suppressed
  rRe = trigCtx.evaluateChartPriceAlertTrigger(alertObj, rRe.nextRuntime, 102, 108, tick, rearmCfg, now + 5000);
  rRe = trigCtx.evaluateChartPriceAlertTrigger(alertObj, rRe.nextRuntime, 108, 102, tick, rearmCfg, now + 10000);
  assert.strictEqual(rRe.shouldTrigger, false, 'Must stay suppressed during re-arm cooldown');
  // After 31s + exiting band + re-entering -> triggers again!
  rRe = trigCtx.evaluateChartPriceAlertTrigger(alertObj, rRe.nextRuntime, 102, 108, tick, rearmCfg, now + 32000);
  rRe = trigCtx.evaluateChartPriceAlertTrigger(alertObj, rRe.nextRuntime, 108, 101.5, tick, rearmCfg, now + 33000);
  assert.strictEqual(rRe.shouldTrigger, true, 'Auto re-arm must trigger again after cooldown and hysteresis exit');

  // Muted alert never triggers
  const mutedAlert = { ...alertObj, enabled: false };
  const rMuted = trigCtx.evaluateChartPriceAlertTrigger(mutedAlert, { initialized: true, wasOutsideBand: true, lastPrice: 105 }, 105, 100, tick, alertCfg3Ticks, now);
  assert.strictEqual(rMuted.shouldTrigger, false, 'Muted alert must never trigger');

  // 12d. Structural checks for Settings UI, Context Menu, Hotkey, Flat-Chart Rendering & Manual-Close Notice
  const requiredAlertIsoTokens = [
    'id="vest-pf-hn-trade-alerts-enabled"',
    'id="vest-pf-hn-stopout-alert"',
    'id="vest-pf-hn-tp-alert"',
    'id="vest-pf-hn-stopout-template"',
    'id="vest-pf-hn-tp-template"',
    'id="vest-pf-hn-test-stopout-btn"',
    'id="vest-pf-hn-test-tp-btn"',
    'id="vest-pf-hn-price-alerts-enabled"',
    'id="vest-pf-hn-price-alert-template"',
    'id="vest-pf-hn-test-price-alert-btn"',
    'id="vest-pf-hn-price-alert-ticks"',
    'id="vest-pf-hn-price-alert-rearm"',
    'id="vest-pf-hn-price-alert-color"',
    'id="vest-pf-hn-price-alert-style"',
    'id="vest-pf-hn-open-voice-settings-btn"',
    'id="vest-pf-hn-add-alert-btn"',
    'function getGlobalCortexAlertVoiceURI(',
    'VEST_TV_CHART_PRICE_ALERT_UPSERT',
    'VEST_TV_CHART_PRICE_ALERT_REMOVE',
    'VEST_TV_CHART_PRICE_ALERT_TRIGGERED',
    'VEST_TV_HYPERNOVA_MANUAL_CLOSE_NOTICE'
  ];
  for (const token of requiredAlertIsoTokens) {
    assert.strictEqual(isolatedSrc.includes(token), true, `content-isolated.js missing audible alert token: ${token}`);
  }
  // Ensure ALL spoken alerts use the single global Cortex Voice audio setting (no duplicate per-feature dropdowns)
  assert.strictEqual(isolatedSrc.includes('id="vest-pf-hn-alert-voice-uri"'), false, 'Hypernova settings must not render a duplicate voice dropdown');
  assert.strictEqual(isolatedSrc.includes('id="vest-ob-voice-uri"'), false, 'Order Blocks settings must not render a duplicate voice dropdown');
  assert.strictEqual(isolatedSrc.includes('speakCortexVoicePhrase(phrase, visCfg.tradeAlertVoiceURI)'), false, 'Hypernova alerts must use global Cortex Voice');
  assert.strictEqual(isolatedSrc.includes('speakCortexVoicePhrase(phrase, obConfig.voiceURI)'), false, 'Order Block alerts must use global Cortex Voice');
  assert.strictEqual(isolatedSrc.includes('speakCortexVoicePhrase(phrase, rdConfig.voiceURI)'), false, 'Range Detector alerts must use global Cortex Voice');

  // VM test: speakCortexVoicePhrase defaults to global Cortex Alerts & Voice setting (signalAlertVoiceURI)
  const voiceBlock = extractBlock(
    isolatedSrc,
    'const CORTEX_IRISH_VOICE_PRESET =',
    'function speakCortexSignalAlert('
  );
  const spokenUtterances = [];
  const mockVoices = [
    { voiceURI: 'sys-default', name: 'System Default', lang: 'en-US', default: true },
    { voiceURI: 'custom-uk', name: 'British Voice', lang: 'en-GB', default: false },
    { voiceURI: 'irish-ie', name: 'Moira', lang: 'en-IE', default: false }
  ];
  const voiceCtx = {
    settings: { cortexIndicator: { signalAlertVoiceURI: 'custom-uk' } },
    normalizeCortexIndicatorConfig: (c) => ({ signalAlertVoiceURI: (c && c.signalAlertVoiceURI) || '' }),
    escapeHtml: (s) => String(s),
    SpeechSynthesisUtterance: function(text) { this.text = text; },
    window: {
      speechSynthesis: {
        getVoices: () => mockVoices,
        speak: (u) => spokenUtterances.push(u)
      }
    }
  };
  vm.runInNewContext(
    `${voiceBlock}
     this.getGlobalCortexAlertVoiceURI = getGlobalCortexAlertVoiceURI;
     this.getGlobalCortexAlertVoiceLabel = getGlobalCortexAlertVoiceLabel;
     this.speakCortexVoicePhrase = speakCortexVoicePhrase;`,
    voiceCtx
  );
  assert.strictEqual(voiceCtx.getGlobalCortexAlertVoiceURI(), 'custom-uk');
  assert.strictEqual(voiceCtx.getGlobalCortexAlertVoiceLabel(), 'British Voice (en-GB)');
  assert.strictEqual(voiceCtx.speakCortexVoicePhrase('Hypernova - Bitcoin - Price approached'), true);
  assert.strictEqual(spokenUtterances.length, 1);
  assert.strictEqual(spokenUtterances[0].voice.voiceURI, 'custom-uk', 'Unqualified speakCortexVoicePhrase must use global Cortex Voice');
  voiceCtx.settings.cortexIndicator.signalAlertVoiceURI = '__cortex_female_irish__';
  assert.strictEqual(voiceCtx.speakCortexVoicePhrase('Hypernova - Nasdaq - Profit target hit', voiceCtx.getGlobalCortexAlertVoiceURI()), true);
  assert.strictEqual(spokenUtterances[1].voice.voiceURI, 'irish-ie');
  assert.strictEqual(spokenUtterances[1].pitch, 1.1);

  const requiredAlertMainTokens = [
    'function tryInjectPriceAlertMenuItem(',
    'function createOnChartPriceAlert(',
    'function startHypernovaPriceAlertDrag(',
    'Add Cortex Alert at $',
    'vest-hn-price-alert-box',
    '// 1d. On-Chart Price Alerts',
    'VEST_TV_CHART_PRICE_ALERT_TRIGGERED',
    'VEST_TV_HYPERNOVA_MANUAL_CLOSE_NOTICE'
  ];
  for (const token of requiredAlertMainTokens) {
    assert.strictEqual(mainSrc.includes(token), true, `content-main.js missing price alert token: ${token}`);
  }
  const idx1d = mainSrc.indexOf('// 1d. On-Chart Price Alerts');
  const idxPos = mainSrc.indexOf('// 2. Active Position Overlay');
  assert.ok(idx1d > 0 && idxPos > idx1d, '1d. On-Chart Price Alerts must execute BEFORE 2. Active Position Overlay so alerts work while flat');

  // 12e. Mobile Long-Hold Context Menu & TradingView '+' Drawer / Menu (Copy Price + Set Cortex Alert)
  const copyParseBlock = extractBlock(
    mainSrc,
    'function formatChartPriceForCopy(',
    'function copyChartPriceToClipboard('
  );
  const fmtDisplayBlock = extractBlock(
    mainSrc,
    'function formatHypernovaDisplayPrice(',
    'function formatHypernovaDollarAmount('
  );
  const mobilePriceCtx = {};
  vm.runInNewContext(
    `${fmtDisplayBlock}
     ${copyParseBlock}
     this.formatChartPriceForCopy = formatChartPriceForCopy;
     this.parsePriceFromTradingViewMenuText = parsePriceFromTradingViewMenuText;`,
    mobilePriceCtx
  );
  assert.strictEqual(mobilePriceCtx.parsePriceFromTradingViewMenuText('Draw Horizontal Line at 3,659.05'), 3659.05);
  assert.strictEqual(mobilePriceCtx.parsePriceFromTradingViewMenuText('Draw Horizontal Line at $68,500'), 68500);
  assert.strictEqual(mobilePriceCtx.parsePriceFromTradingViewMenuText('Add alert at 0.08422'), 0.08422);
  assert.strictEqual(mobilePriceCtx.parsePriceFromTradingViewMenuText('Reset chart view'), null);
  assert.strictEqual(mobilePriceCtx.formatChartPriceForCopy(3659.05), '3659.05', 'Copied price must omit commas for clean pasting into numeric order inputs');
  assert.strictEqual(mobilePriceCtx.formatChartPriceForCopy(68500), '68500.00');

  const requiredMobileMenuTokens = [
    "activeChartApi.subscribe('onPlusClick'",
    'function openMobileLongHoldPriceMenu(',
    'function copyChartPriceToClipboard(',
    'vest-tv-mobile-price-menu',
    'data-mpm-action="copy"',
    'data-mpm-action="alert"',
    'li[class*="item-"]',
    'data-vest-copy-price-cmi',
    'Copy Price $',
    'VEST_TV_COPY_PRICE_CLIPBOARD'
  ];
  for (const token of requiredMobileMenuTokens) {
    assert.strictEqual(mainSrc.includes(token), true, `content-main.js missing mobile menu / plus-drawer token: ${token}`);
  }
  assert.strictEqual(isolatedSrc.includes("type === 'VEST_TV_COPY_PRICE_CLIPBOARD'"), true, 'content-isolated.js must handle VEST_TV_COPY_PRICE_CLIPBOARD');
  console.log('✓ Audible Trade Outcome Alerts (SL/TP), On-Chart Price Alerts, Mobile Long-Hold Menu & TradingView "+" Drawer actions verified');
}

// 13. Mobile Right-Edge Collapsible Pull-Out Tabs (Entry PnL-only collapsed pill + TP/SL pull-out tabs)
{
  const pulloutBlock = extractBlock(
    mainSrc,
    'function classifyMobilePulloutGesture(',
    'function handleMobilePulloutPointerDown('
  );
  let renderCalls = 0;
  const pullCtx = {
    mobileTradeTabExpanded: { entry: false, tp: false, sl: false },
    scheduleIctSessionsRender: () => { renderCalls++; }
  };
  vm.runInNewContext(
    `${pulloutBlock}
     this.classifyMobilePulloutGesture = classifyMobilePulloutGesture;
     this.setMobileTradeTabExpanded = setMobileTradeTabExpanded;`,
    pullCtx
  );

  // Gesture classification
  assert.strictEqual(pullCtx.classifyMobilePulloutGesture(-18, 2, false, false), 'expand', 'Swipe left on collapsed tab must expand');
  assert.strictEqual(pullCtx.classifyMobilePulloutGesture(18, 3, true, false), 'collapse', 'Swipe right on expanded tab must collapse');
  assert.strictEqual(pullCtx.classifyMobilePulloutGesture(-20, 1, true, false), 'none', 'Swipe left when already expanded is a no-op');
  assert.strictEqual(pullCtx.classifyMobilePulloutGesture(20, 1, false, false), 'none', 'Swipe right when already collapsed is a no-op');
  assert.strictEqual(pullCtx.classifyMobilePulloutGesture(2, -12, false, true), 'vertical_drag', 'Vertical drag on collapsed TP/SL tab must hand off to TP/SL drag');
  assert.strictEqual(pullCtx.classifyMobilePulloutGesture(-3, 14, true, true), 'vertical_drag', 'Vertical drag on expanded TP/SL tab must hand off to TP/SL drag');
  assert.strictEqual(pullCtx.classifyMobilePulloutGesture(1, -15, false, false), 'none', 'Entry tab must not start vertical drag');
  assert.strictEqual(pullCtx.classifyMobilePulloutGesture(-4, 3, false, true), 'none', 'Tiny movement must stay none so pointerup handles tap');

  // Independent tab state toggles & re-render scheduling
  pullCtx.setMobileTradeTabExpanded('entry', true);
  assert.strictEqual(pullCtx.mobileTradeTabExpanded.entry, true);
  assert.strictEqual(pullCtx.mobileTradeTabExpanded.tp, false);
  assert.strictEqual(pullCtx.mobileTradeTabExpanded.sl, false);
  assert.strictEqual(renderCalls, 1);
  pullCtx.setMobileTradeTabExpanded('sl', true);
  assert.strictEqual(pullCtx.mobileTradeTabExpanded.sl, true);
  assert.strictEqual(renderCalls, 2);
  pullCtx.setMobileTradeTabExpanded('entry', false);
  assert.strictEqual(pullCtx.mobileTradeTabExpanded.entry, false);
  assert.strictEqual(renderCalls, 3);

  // Structural assertions: collapsed entry pill shows ONLY PnL (+ chevron), desktop untouched, flush right edge on mobile
  assert.strictEqual(mainSrc.includes('const mobileTradeTabExpanded = { entry: false, tp: false, sl: false };'), true, 'Mobile trade tabs must default to collapsed');
  const entryHtmlBlock = extractBlock(
    mainSrc,
    'entryBox.innerHTML = `',
    '`;'
  );
  const entryCollapsedBlock = extractBlock(
    entryHtmlBlock,
    '<div class="vest-hn-tab-collapsed-pill"',
    '</div>'
  );
  assert.strictEqual(entryCollapsedBlock.includes('vest-hn-collapsed-pnl'), true, 'Collapsed entry pill must show live PnL');
  assert.strictEqual(entryCollapsedBlock.includes('vest-hn-side-badge'), false, 'Collapsed entry pill must show PnL only (no side badge)');
  assert.strictEqual(entryCollapsedBlock.includes('vest-hn-qty-val'), false, 'Collapsed entry pill must show PnL only (no qty)');
  assert.strictEqual(entryCollapsedBlock.includes('vest-hn-entry-price'), false, 'Collapsed entry pill must show PnL only (no entry price)');
  assert.strictEqual(entryCollapsedBlock.includes('vest-hn-ctrl-btn'), false, 'Collapsed entry pill must show PnL only (no action buttons)');

  const requiredPulloutTokens = [
    '.vest-hn-chart-box.is-mobile-pullout',
    '.vest-hn-chart-box.is-mobile-pullout.is-collapsed',
    '.vest-hn-chart-box.is-mobile-pullout.is-expanded',
    '.vest-hn-tab-handle',
    '.vest-hn-tab-body',
    'vest-hn-collapsed-tag',
    'vest-hn-collapsed-usd',
    'vest-hn-collapsed-drag-px',
    'is-offset-left',
    'const entryRightEdge = isEntryPullout ? 0 : 14;',
    'let rightEdgeOffset = isTpSlPullout ? 0 : 14;',
    'handleMobilePulloutPointerDown('
  ];
  for (const token of requiredPulloutTokens) {
    assert.strictEqual(mainSrc.includes(token), true, `content-main.js missing mobile pull-out tab token: ${token}`);
  }
  console.log('✓ Mobile right-edge collapsible pull-out tabs (Entry PnL-only pill + TP/SL tabs + swipe/drag gestures) verified');
}

// 14. Auto-collapse mobile Positions card after Cortex temporarily expands it to submit TP/SL or Close
{
  const collapseBlock = extractBlock(
    isolatedSrc,
    'async function collapseAutoExpandedMobilePositionCard(',
    'async function submitHypernovaTpSlModalValue('
  );
  let cardExpanded = true;
  let clickCount = 0;
  let restoredScrollY = null;
  const mockToggleBtn = {
    getAttribute: (k) => (k === 'aria-expanded' ? (cardExpanded ? 'true' : 'false') : null)
  };
  const collapseCtx = {
    setTimeout,
    window: { scrollTo: (x, y) => { restoredScrollY = y; } },
    findHypernovaPositionRowBySymbol: () => ({
      isMobileCard: true,
      tpSlTrigger: cardExpanded ? {} : null,
      closeTrigger: cardExpanded ? {} : null,
      mobileExpandBtn: mockToggleBtn
    }),
    dispatchHypernovaClick: () => {
      clickCount++;
      // Simulate first click absorbed during modal teardown, second click collapses card cleanly
      if (clickCount >= 2) cardExpanded = false;
    },
    waitForHypernovaCondition: async (fn) => Boolean(fn())
  };
  vm.runInNewContext(`${collapseBlock}\nthis.collapseAutoExpandedMobilePositionCard = collapseAutoExpandedMobilePositionCard;`, collapseCtx);

  Promise.resolve(collapseCtx.collapseAutoExpandedMobilePositionCard('NVDA', 120)).then(() => {
    assert.strictEqual(cardExpanded, false, 'Auto-expanded mobile position card must be collapsed back after TP/SL submission');
    assert.strictEqual(clickCount, 2, 'Should retry collapse click if modal teardown absorbed the first click');
    assert.strictEqual(restoredScrollY, 120, 'Should restore mobile viewport scroll position after collapsing');
    // Verify already-collapsed card is a no-op (never accidentally re-expands!)
    return collapseCtx.collapseAutoExpandedMobilePositionCard('NVDA', 120).then(() => {
      assert.strictEqual(clickCount, 2, 'Already-collapsed mobile card must not be clicked again');
      assert.strictEqual(isolatedSrc.includes('if (didAutoExpandMobileCard) {') && isolatedSrc.includes('await collapseAutoExpandedMobilePositionCard(symbol, savedScrollY);'), true, 'submitHypernovaTpSlModalValue finally block must auto-collapse mobile card');
      console.log('✓ Mobile position card auto-collapse after TP/SL submission (with retry + scroll restore) verified');

      // 15. My Funded Perps native DOM label suppression ([data-funding-perps-chart-labels]) + Reverse Position (⇄) button & handler
      const mfpBlock = extractBlock(
        mainSrc,
        'function syncMfpNativeChartLabelSuppression(',
        'function resolveActiveHypernovaPosition('
      );
      const classSet = new Set();
      let reverseClicked = false;
      let closeClicked = false;
      let tpCancelClicked = false;
      let slCancelClicked = false;
      const mockTpHorzSrc = { toolname: 'LineToolHorzLine', showInObjectTree: () => false, points: () => [{ price: 147.25 }] };
      const mockSlHorzSrc = { toolname: 'LineToolHorzLine', showInObjectTree: () => false, points: () => [{ price: 152.80 }] };
      const mockPosHorzSrc = { toolname: 'LineToolHorzLine', showInObjectTree: () => false, points: () => [{ price: 150.26 }] };
      const mockUserHorzSrc = { toolname: 'LineToolHorzLine', showInObjectTree: () => true, points: () => [{ price: 147.25 }] };
      const mockModel = { sources: () => [mockUserHorzSrc, mockPosHorzSrc, mockTpHorzSrc, mockSlHorzSrc] };
      // Linear priceToY: 155 -> 0px, 145 -> 400px (40px per $1), paneTop = 40px
      const priceToY = (p) => (155 - p) * 40;
      const yToPrice = (y) => 155 - (y / 40);
      const paneRect = { top: 40, height: 400 };
      const makeLabelEl = (yCenterLocal, pnlText, extra = {}) => ({
        getBoundingClientRect: () => ({ top: paneRect.top + yCenterLocal - 12, height: 24, width: 110 }),
        querySelector: (sub) => {
          if (sub === '[data-chart-trading-label-value="true"]') return { innerText: pnlText };
          if (sub === '[data-chart-trading-label-reverse="true"]' && extra.onReverse) return { click: extra.onReverse };
          if (sub === '[data-chart-trading-label-close="true"]' && extra.onClose) return { click: extra.onClose };
          return null;
        }
      });
      const mockPortal = {
        querySelector: (sel) => {
          if (sel === '[data-chart-trading-label="position"]') {
            return makeLabelEl(priceToY(150.26), '+$3.50', { onReverse: () => { reverseClicked = true; }, onClose: () => { closeClicked = true; } });
          }
          if (sel === '[data-chart-trading-label="take_profit"]') {
            return makeLabelEl(priceToY(147.25), '+$42.74', { onClose: () => { tpCancelClicked = true; } });
          }
          if (sel === '[data-chart-trading-label="stop_loss"]') {
            return makeLabelEl(priceToY(152.80), '-$36.07', { onClose: () => { slCancelClicked = true; } });
          }
          if (sel === '[data-chart-trading-label="position"] [data-chart-trading-label-reverse="true"]') {
            return { click: () => { reverseClicked = true; } };
          }
          if (sel === '[data-chart-trading-label="position"] [data-chart-trading-label-close="true"]') {
            return { click: () => { closeClicked = true; } };
          }
          if (sel === '[data-chart-trading-label="take_profit"] [data-chart-trading-label-close="true"]') {
            return { click: () => { tpCancelClicked = true; } };
          }
          if (sel === '[data-chart-trading-label="stop_loss"] [data-chart-trading-label-close="true"]') {
            return { click: () => { slCancelClicked = true; } };
          }
          return null;
        }
      };
      const mockDoc = {
        documentElement: {
          classList: {
            toggle: (cls, on) => { if (on) classSet.add(cls); else classSet.delete(cls); }
          }
        },
        querySelector: (sel) => (sel === '[data-funding-perps-chart-labels]' ? mockPortal : null)
      };
      const mfpCtx = {
        firmId: 'myfundedperpetuals',
        document: mockDoc,
        mfpCachedChartTpSlBySymbol: {},
        latestHypernovaTickSize: 0.01,
        collectModelChartSources: (m) => m.sources()
      };
      vm.runInNewContext(
        `function getChartVisualsMainWorldFirmId() { return firmId; }
         ${mfpBlock}
         this.syncMfpNativeChartLabelSuppression = syncMfpNativeChartLabelSuppression;
         this.extractMfpDomChartPositionInfo = extractMfpDomChartPositionInfo;`,
        mfpCtx
      );

      // Fail-closed suppression: MUST NOT hide MFP TP or SL pills unless Cortex actually resolved TP / SL prices!
      mfpCtx.syncMfpNativeChartLabelSuppression(mockDoc, { enabled: true, positionOverlayEnabled: true, tpSlBoxesEnabled: true }, { hasPos: true, hasTp: false, hasSl: false });
      assert.strictEqual(classSet.has('vest-hn-suppress-mfp-pos'), true, 'MFP native position pill must be suppressed when position is resolved');
      assert.strictEqual(classSet.has('vest-hn-suppress-mfp-tp'), false, 'MFP native TP pill must stay visible if TP price was not resolved');
      assert.strictEqual(classSet.has('vest-hn-suppress-mfp-sl'), false, 'MFP native SL pill must stay visible if SL price was not resolved');

      // When TP & SL prices ARE resolved: both native MFP pills are suppressed cleanly
      mfpCtx.syncMfpNativeChartLabelSuppression(mockDoc, { enabled: true, positionOverlayEnabled: true, tpSlBoxesEnabled: true }, { hasPos: true, hasTp: true, hasSl: true });
      assert.strictEqual(classSet.has('vest-hn-suppress-mfp-tp'), true, 'MFP native TP pill must be suppressed once Cortex TP renders');
      assert.strictEqual(classSet.has('vest-hn-suppress-mfp-sl'), true, 'MFP native SL pill must be suppressed once Cortex SL renders');

      // When disabled: suppression classes are cleanly removed so original MFP pills return immediately
      mfpCtx.syncMfpNativeChartLabelSuppression(mockDoc, { enabled: false, positionOverlayEnabled: true, tpSlBoxesEnabled: true }, { hasPos: true, hasTp: true, hasSl: true });
      assert.strictEqual(classSet.has('vest-hn-suppress-mfp-pos'), false, 'Disabling Chart Visuals must restore MFP native position pill');
      assert.strictEqual(classSet.has('vest-hn-suppress-mfp-tp'), false, 'Disabling Chart Visuals must restore MFP native TP pill');
      assert.strictEqual(classSet.has('vest-hn-suppress-mfp-sl'), false, 'Disabling Chart Visuals must restore MFP native SL pill');

      // Live PnL + exact TP/SL prices & matching hidden LineToolHorzLine + native Reverse/Close/Cancel bridges
      const domInfo = mfpCtx.extractMfpDomChartPositionInfo(mockDoc, mockModel, priceToY, yToPrice, paneRect, 'NVDA');
      assert.ok(domInfo, 'Must extract MFP DOM portal position info');
      assert.strictEqual(domInfo.livePnl, 3.5, 'Must parse live PnL from MFP data-chart-trading-label-value');
      assert.strictEqual(domInfo.entryPrice, 150.26, 'Must match exact entry price from hidden LineToolHorzLine');
      assert.strictEqual(domInfo.tpPrice, 147.25, 'Must extract exact full-precision TP price from MFP DOM label + hidden LineToolHorzLine');
      assert.strictEqual(domInfo.slPrice, 152.80, 'Must extract exact full-precision SL price from MFP DOM label + hidden LineToolHorzLine');
      assert.strictEqual(domInfo.tpPnlUsd, 42.74, 'Must parse TP dollar PnL');
      assert.strictEqual(domInfo.slPnlUsd, -36.07, 'Must parse SL dollar PnL');
      assert.strictEqual(domInfo.tpHorzLineSrc, mockTpHorzSrc, 'Must identify hidden MFP TP LineToolHorzLine (never user drawing)');
      assert.strictEqual(domInfo.slHorzLineSrc, mockSlHorzSrc, 'Must identify hidden MFP SL LineToolHorzLine');
      assert.strictEqual(domInfo.nativeReverseFn(), true);
      assert.strictEqual(reverseClicked, true, 'nativeReverseFn must click MFP data-chart-trading-label-reverse');
      assert.strictEqual(domInfo.nativeCloseFn(), true);
      assert.strictEqual(closeClicked, true, 'nativeCloseFn must click MFP data-chart-trading-label-close');
      assert.strictEqual(domInfo.tpNativeCancelFn(), true);
      assert.strictEqual(tpCancelClicked, true, 'tpNativeCancelFn must click MFP TP close button');
      assert.strictEqual(domInfo.slNativeCancelFn(), true);
      assert.strictEqual(slCancelClicked, true, 'slNativeCancelFn must click MFP SL close button');

      // Structural checks for Reverse button config, UI toggle, Entry bar button & isolated-world handler
      assert.strictEqual(isolatedSrc.includes('reverseButtonEnabled: true'), true, 'reverseButtonEnabled must default to true');
      assert.strictEqual(isolatedSrc.includes('id="vest-pf-hn-reverse-btn"'), true, 'Settings must expose Reverse Position Button toggle');
      assert.strictEqual(isolatedSrc.includes("type === 'VEST_TV_HYPERNOVA_REVERSE_POSITION'"), true, 'Isolated world must handle VEST_TV_HYPERNOVA_REVERSE_POSITION');
      assert.strictEqual(isolatedSrc.includes('[data-testid="position-reverse"]'), true, 'Isolated world must support MFP position-reverse button');
      assert.strictEqual(isolatedSrc.includes('[data-testid="position-tp-sl"]'), true, 'Isolated world must support MFP position-tp-sl button');
      assert.strictEqual(mainSrc.includes('vest-hn-ctrl-btn rev-btn'), true, 'Entry box must include Reverse (⇄) button');
      assert.strictEqual(mainSrc.includes('VEST_TV_HYPERNOVA_REVERSE_POSITION'), true, 'Entry box Reverse button must post VEST_TV_HYPERNOVA_REVERSE_POSITION fallback');
      assert.strictEqual(mainSrc.includes('html.vest-hn-suppress-mfp-pos [data-funding-perps-chart-labels] [data-chart-trading-label="position"]'), true, 'CSS must hide MFP native position pill when active');
      console.log('✓ My Funded Perps native DOM pill replacement (Net Pos / TP / SL) & Reverse Position (⇄) button verified');

      // 16. Cross-Asset Pair Trade Isolation (e.g. "HYPE/SKY Pair" must NEVER collide with single-asset "HYPE/USD")
      const pairSymIsoBlock = extractBlock(
        isolatedSrc,
        'function normalizeHypernovaBaseSymbol(raw)',
        'function parseHypernovaNumber(text)'
      );
      const pairSymMainBlock = extractBlock(
        mainSrc,
        'function normalizeHypernovaMainSymbol(raw)',
        'function formatHypernovaDisplayPrice(price)'
      );
      const resolvePosBlock = extractBlock(
        mainSrc,
        'function resolveActiveHypernovaPosition(',
        'function resolveActiveHypernovaBreachPrice('
      );
      const pairCtx = {
        liveHypernovaPositions: [
          { symbol: 'HYPE/SKY', side: 'long', entryPrice: 1315.9, sizeQty: 0.07575, notionalUsd: 99.61, unrealizedPnl: -0.12, tpPrice: 1342.2, slPrice: 64.9, isPair: true, source: 'dom' },
          { symbol: 'HYPE', side: 'short', entryPrice: 64.705, markPrice: 64.594, sizeQty: 11.5, notionalUsd: 742.83, unrealizedPnl: 1.28, breachPrice: 69.191, tpPrice: null, slPrice: null, isPair: false, source: 'dom' }
        ],
        hypernovaManualTpSlBySymbol: {},
        mfpCachedChartTpSlBySymbol: {},
        extractNativeHypernovaChartLines: (model) => model.__native || { position: null, tpLine: null, slLine: null, positionLines: [], tpLines: [], slLines: [] },
        extractMfpDomChartPositionInfo: () => null,
        computeLiveHypernovaUnrealizedPnl: (domMatch, nativePos) => (nativePos && nativePos.unrealizedPnl !== undefined ? nativePos.unrealizedPnl : (domMatch ? domMatch.unrealizedPnl : null))
      };
      vm.runInNewContext(
        `${pairSymIsoBlock}
         ${pairSymMainBlock}
         ${resolvePosBlock}
         this.normalizeHypernovaBaseSymbol = normalizeHypernovaBaseSymbol;
         this.extractSymbolFromCellText = extractSymbolFromCellText;
         this.normalizeHypernovaMainSymbol = normalizeHypernovaMainSymbol;
         this.resolveActiveHypernovaPosition = resolveActiveHypernovaPosition;`,
        pairCtx
      );

      // Symbol normalization & cell text extraction must distinguish cross-asset pairs from USD perps
      assert.strictEqual(pairCtx.extractSymbolFromCellText('HYPE/SKY Pair'), 'HYPE/SKY');
      assert.strictEqual(pairCtx.extractSymbolFromCellText('HYPE 2x'), 'HYPE');
      assert.strictEqual(pairCtx.extractSymbolFromCellText('HYPE/USD'), 'HYPE');
      assert.strictEqual(pairCtx.extractSymbolFromCellText('HYPE 2x 11.50 $742.83 TP/SL Close'), 'HYPE');
      assert.strictEqual(pairCtx.extractSymbolFromCellText('ETH/BTC Pair'), 'ETH/BTC');
      assert.strictEqual(pairCtx.extractSymbolFromCellText('1000PEPE/1000BONK Pair'), '1000PEPE/1000BONK');
      assert.strictEqual(pairCtx.normalizeHypernovaMainSymbol('HYPERLIQUID:HYPE/SKY'), 'HYPE/SKY');
      assert.strictEqual(pairCtx.normalizeHypernovaMainSymbol('HYPE/SKY Pair'), 'HYPE/SKY');
      assert.strictEqual(pairCtx.normalizeHypernovaMainSymbol('HYPE-SKY'), 'HYPE/SKY');
      assert.strictEqual(pairCtx.normalizeHypernovaMainSymbol('HYPE/USD'), 'HYPE');
      assert.strictEqual(pairCtx.normalizeHypernovaMainSymbol('HYPE-PERP'), 'HYPE');

      // On HYPE/USD chart: must resolve HYPE Short @ 64.705 (NOT HYPE/SKY Pair @ 1315.9!)
      const hypePos = pairCtx.resolveActiveHypernovaPosition('HYPE/USD', {}, 64.594);
      assert.ok(hypePos, 'Must resolve single-asset HYPE position on HYPE/USD chart');
      assert.strictEqual(hypePos.symbol, 'HYPE');
      assert.strictEqual(hypePos.side, 'short');
      assert.strictEqual(hypePos.entryPrice, 64.705);
      assert.strictEqual(hypePos.sizeQty, 11.5);
      assert.strictEqual(hypePos.tpPrice, null, 'Must never bleed HYPE/SKY TP into HYPE/USD');
      assert.strictEqual(hypePos.slPrice, null, 'Must never bleed HYPE/SKY SL into HYPE/USD');

      // On HYPE/SKY pair chart: must resolve HYPE/SKY Pair @ 1315.9 with its own TP/SL
      const pairPos = pairCtx.resolveActiveHypernovaPosition('HYPE/SKY', {}, 1312.7);
      assert.ok(pairPos, 'Must resolve HYPE/SKY pair position on HYPE/SKY chart');
      assert.strictEqual(pairPos.symbol, 'HYPE/SKY');
      assert.strictEqual(pairPos.entryPrice, 1315.9);
      assert.strictEqual(pairPos.tpPrice, 1342.2);
      assert.strictEqual(pairPos.slPrice, 64.9);

      // Defense-in-depth: if a bogus DOM row shares a symbol but deviates >15% from the chart's native position line, reject the DOM row
      pairCtx.liveHypernovaPositions = [
        { symbol: 'HYPE', side: 'long', entryPrice: 1315.9, sizeQty: 0.07575, tpPrice: 1342.2, slPrice: 64.9, isPair: false, source: 'dom' }
      ];
      const guardedPos = pairCtx.resolveActiveHypernovaPosition('HYPE/USD', {
        __native: {
          position: { entryPrice: 64.705, side: 'short', sizeQty: 11.5, unrealizedPnl: 1.28, isExplicitPnlText: true },
          tpLine: null, slLine: null, positionLines: [], tpLines: [], slLines: []
        }
      }, 64.594);
      assert.ok(guardedPos, 'Must fall back cleanly to native chart position when DOM row entry price mismatches >15%');
      assert.strictEqual(guardedPos.entryPrice, 64.705);
      assert.strictEqual(guardedPos.side, 'short');
      assert.strictEqual(guardedPos.tpPrice, null);
      console.log('✓ Cross-asset Pair Trade isolation (HYPE/SKY Pair vs HYPE/USD) & >15% entry sanity guard verified');

      // 17. Multi-Venue Workspace Panels (Hypernova, MFP, Vest): Order Book Toggle, Order Entry Pull-Out Tab, Bottom Ticker, TV Bottom Bar & Top-Bar Account Stats
      const cssSrc = fs.readFileSync(path.join(__dirname, '..', 'content', 'template-bar.css'), 'utf8');
      const wsBlock = extractBlock(
        isolatedSrc,
        'const HN_ORDER_DRAWER_TAB_ID =',
        'function ensureCortexTopBar()'
      );
      const parseNumBlock = extractBlock(
        isolatedSrc,
        'function parseHypernovaNumber(text)',
        'function getHypernovaDecimalPlaces(text)'
      );
      const wsClasses = new Set();
      const wsStyles = {};
      const wsStorage = {};
      const tvIframeClasses = new Set();
      let tvIframeResizeCount = 0;
      let resizeCount = 0;
      let hasGrid = true;
      let mountedTab = null;
      let currentFirmIdMock = 'hypernova';
      let activeFirmMock = {
        id: 'hypernova',
        enabled: true,
        showOrderBookColumn: true,
        orderEntryPulloutTab: false,
        showBottomTickerBar: true,
        showTvBottomBar: true,
        showTopBarAccountPnl: true,
        showTopBarDailyFloor: true,
        showTopBarProfitTargetRemaining: true
      };
      const chevronNode = { textContent: '‹' };
      const makeMockNode = (tag = 'div') => {
        const nodeClasses = new Set();
        const attrs = {};
        const children = [];
        const node = {
          tagName: tag.toUpperCase(),
          id: '',
          type: '',
          className: '',
          style: {},
          title: '',
          textContent: '',
          innerHTML: '',
          children,
          parentElement: null,
          previousElementSibling: null,
          get nextSibling() {
            if (!node.parentElement) return null;
            const idx = node.parentElement.children.indexOf(node);
            return idx >= 0 && idx + 1 < node.parentElement.children.length ? node.parentElement.children[idx + 1] : null;
          },
          get lastElementChild() {
            return children.length ? children[children.length - 1] : null;
          },
          classList: {
            add: (c) => nodeClasses.add(c),
            remove: (c) => nodeClasses.delete(c),
            toggle: (c, f) => { if (f === undefined ? !nodeClasses.has(c) : Boolean(f)) nodeClasses.add(c); else nodeClasses.delete(c); },
            contains: (c) => nodeClasses.has(c)
          },
          setAttribute: (k, v) => { attrs[k] = String(v); },
          getAttribute: (k) => (k in attrs ? attrs[k] : null),
          hasAttribute: (k) => k in attrs,
          appendChild: (ch) => {
            if (ch.parentElement) {
              const oldIdx = ch.parentElement.children.indexOf(ch);
              if (oldIdx >= 0) ch.parentElement.children.splice(oldIdx, 1);
            }
            ch.parentElement = node;
            children.push(ch);
            return ch;
          },
          insertBefore: (ch, ref) => {
            if (ch.parentElement) {
              const oldIdx = ch.parentElement.children.indexOf(ch);
              if (oldIdx >= 0) ch.parentElement.children.splice(oldIdx, 1);
            }
            ch.parentElement = node;
            const refIdx = ref ? children.indexOf(ref) : -1;
            if (refIdx >= 0) children.splice(refIdx, 0, ch);
            else children.push(ch);
            return ch;
          },
          remove: () => {
            if (mountedTab === node) mountedTab = null;
            if (node.parentElement) {
              const idx = node.parentElement.children.indexOf(node);
              if (idx >= 0) node.parentElement.children.splice(idx, 1);
              node.parentElement = null;
            }
          },
          querySelector: (sel) => {
            if (sel === '.vest-hn-od-chevron') return chevronNode;
            for (const c of children) {
              if (sel.startsWith('#') && c.id === sel.slice(1)) return c;
              const attrEqM = sel.match(/^\[([a-z0-9-]+)="([^"]*)"\]$/i);
              if (attrEqM && c.getAttribute(attrEqM[1]) === attrEqM[2]) return c;
              if (sel.startsWith('.') && c.className && c.className.split(/\s+/).includes(sel.slice(1))) return c;
              const sub = c.querySelector ? c.querySelector(sel) : null;
              if (sub) return sub;
            }
            return null;
          },
          querySelectorAll: (sel) => {
            const out = [];
            const attrOnlyM = sel.match(/^\[([a-z0-9-]+)\]$/i);
            for (const c of children) {
              if (attrOnlyM && c.getAttribute(attrOnlyM[1])) out.push(c);
            }
            return out;
          },
          getBoundingClientRect: () => ({ top: 400, bottom: 508, left: 1592, right: 1620, width: 28, height: 108 }),
          addEventListener: (ev, fn) => { node._listeners[ev] = fn; },
          _listeners: {},
          _attrs: attrs,
          _classes: nodeClasses
        };
        return node;
      };
      const metricsBarMock = makeMockNode('div');
      const hnFundingChildMock = makeMockNode('div');
      hnFundingChildMock.className = 'symbol-toolbar-metric';
      hnFundingChildMock.textContent = 'Funding / Countdown -0.0010% / 32:02';

      // MFP top symbol bar & account mocks
      const mfpTopBarSectionMock = makeMockNode('section');
      const mfpSymChild = makeMockNode('span'); mfpSymChild.textContent = 'NVDA-USD 2x';
      const mfpVolChild = makeMockNode('div'); mfpVolChild.textContent = '24h Volume $1.8B';
      const mfpRightCtrlChild = makeMockNode('div'); mfpRightCtrlChild.className = 'ml-auto flex';
      mfpTopBarSectionMock.appendChild(mfpSymChild);
      mfpTopBarSectionMock.appendChild(mfpVolChild);
      mfpTopBarSectionMock.appendChild(mfpRightCtrlChild);
      const mfpHeaderMock = makeMockNode('header');
      mfpHeaderMock.textContent = 'My Funded Perps Elite 3% DLL $5K Evaluation Equity $4,709.56';
      const mfpPositionsMock = makeMockNode('div');
      mfpPositionsMock.textContent = 'Positions 2 Total Net Open PnL +$1.36';

      // Vest top symbol bar & #account-health mocks
      const vestStatsStripMock = makeMockNode('div');
      const vestVolColMock = makeMockNode('div');
      const vestVolValMock = makeMockNode('div');
      vestVolValMock.setAttribute('data-testid', 'market-volume24h');
      vestVolValMock.textContent = '$170.05M';
      vestVolColMock.appendChild(vestVolValMock);
      const vestPreMarketMock = makeMockNode('div');
      vestPreMarketMock.textContent = 'Pre-Market Hours';
      vestStatsStripMock.appendChild(vestVolColMock);
      vestStatsStripMock.appendChild(vestPreMarketMock);
      const vestAccountHealthMock = makeMockNode('div');
      vestAccountHealthMock.id = 'account-health';
      const vestUpnlNode = makeMockNode('p'); vestUpnlNode.setAttribute('data-testid', 'account-upnl'); vestUpnlNode.textContent = '+$0.08';
      const vestEqNode = makeMockNode('span'); vestEqNode.setAttribute('data-testid', 'account-value'); vestEqNode.textContent = '$1.30';
      const vestHealthNode = makeMockNode('p'); vestHealthNode.setAttribute('data-testid', 'account-health'); vestHealthNode.textContent = '100%';
      const vestLevNode = makeMockNode('span'); vestLevNode.setAttribute('data-testid', 'account-leverage'); vestLevNode.textContent = '4.69x';
      vestAccountHealthMock.appendChild(vestUpnlNode);
      vestAccountHealthMock.appendChild(vestEqNode);
      vestAccountHealthMock.appendChild(vestHealthNode);
      vestAccountHealthMock.appendChild(vestLevNode);
      const mfpBookSplitterMock = makeMockNode('div');
      mfpBookSplitterMock.setAttribute('data-slot', 'resizable-handle');
      const mfpBookMock = makeMockNode('div');
      mfpBookMock.previousElementSibling = mfpBookSplitterMock;
      const mfpRailSplitterMock = makeMockNode('div');
      mfpRailSplitterMock.setAttribute('data-slot', 'resizable-handle');
      const mfpOuterGroupMock = makeMockNode('div');
      mfpOuterGroupMock.getBoundingClientRect = () => ({ top: 109, bottom: 928, width: 1600, height: 819 });
      const mfpRailRightMock = makeMockNode('div');
      mfpRailRightMock.parentElement = mfpOuterGroupMock;
      mfpRailRightMock.previousElementSibling = mfpRailSplitterMock;

      const vestWorkspaceMock = makeMockNode('div');
      vestWorkspaceMock.getBoundingClientRect = () => ({ top: 53, bottom: 926, width: 1600, height: 873 });
      const vestOrderColMock = makeMockNode('div');
      vestOrderColMock.parentElement = vestWorkspaceMock;
      const vestOrderFormMock = makeMockNode('div');
      vestOrderFormMock.parentElement = vestOrderColMock;
      const vestBookCardMock = makeMockNode('div');
      const vestBookTabBtnMock = { closest: () => vestBookCardMock };
      const vestFooterMock = makeMockNode('footer');
      vestFooterMock.querySelector = (s) => (s.includes('animate-scroll-banner') ? {} : null);

      const mockTvIframeDoc = {
        documentElement: {
          classList: {
            toggle: (c, f) => { if (f === undefined ? !tvIframeClasses.has(c) : Boolean(f)) tvIframeClasses.add(c); else tvIframeClasses.delete(c); },
            contains: (c) => tvIframeClasses.has(c)
          }
        },
        head: { appendChild: () => {} },
        getElementById: () => null,
        createElement: (t) => makeMockNode(t)
      };
      const mockTvIframe = {
        contentDocument: mockTvIframeDoc,
        contentWindow: { dispatchEvent: (ev) => { if (ev && ev.type === 'resize') tvIframeResizeCount++; } }
      };
      const mockPortfolioSummary = {
        querySelector: (sel) => {
          const map = {
            '[data-testid="account-value"]': { textContent: '$4,867.44', getAttribute: () => null },
            '[data-testid="daily-pnl"]': { textContent: '-$182.56', getAttribute: () => 'negative' },
            '[data-testid="meter-breach"]': { textContent: '$4,850', getAttribute: () => null },
            '[data-testid="meter-start"]': { textContent: '$5,000', getAttribute: () => null },
            '[data-testid="meter-target"]': { textContent: '$5,450', getAttribute: () => null },
            '[data-testid="profit-target-amount"]': { textContent: '$0', getAttribute: () => null },
            '[data-testid="profit-target-limit"]': { textContent: '/ $450', getAttribute: () => null },
            '[data-testid="daily-loss-amount"]': { textContent: '$132.56', getAttribute: () => null },
            '[data-testid="daily-loss-limit"]': { textContent: '/ $150', getAttribute: () => null },
            '[data-testid="unrealized-pnl"]': { textContent: '+$1.66', getAttribute: () => 'positive' }
          };
          return map[sel] || null;
        }
      };

      const wsWinListeners = {};
      const wsCtx = {
        isTopWindow: true,
        WORKSPACE_PANELS_SUPPORTED_FIRM_IDS: ['hypernova', 'myfundedperpetuals', 'vestmarkets'],
        Event: function (t) { this.type = t; },
        setTimeout: () => 1,
        setInterval: () => 1,
        requestAnimationFrame: (fn) => { fn(); return 1; },
        getChartVisualsHostFirmId: () => currentFirmIdMock,
        getActivePerpFirm: () => activeFirmMock,
        window: {
          innerHeight: 1000,
          innerWidth: 1620,
          localStorage: {
            getItem: (k) => (k in wsStorage ? wsStorage[k] : null),
            setItem: (k, v) => { wsStorage[k] = String(v); }
          },
          dispatchEvent: (ev) => { if (ev && ev.type === 'resize') resizeCount++; },
          addEventListener: (ev, fn) => { wsWinListeners[ev] = fn; },
          removeEventListener: (ev) => { delete wsWinListeners[ev]; }
        },
        document: {
          documentElement: {
            classList: {
              toggle: (c, f) => { if (f === undefined ? !wsClasses.has(c) : Boolean(f)) wsClasses.add(c); else wsClasses.delete(c); },
              remove: (...cs) => cs.forEach(c => wsClasses.delete(c)),
              contains: (c) => wsClasses.has(c)
            },
            style: {
              setProperty: (k, v) => { wsStyles[k] = v; },
              removeProperty: (k) => { delete wsStyles[k]; }
            }
          },
          body: {
            appendChild: (el) => { mountedTab = el; return el; }
          },
          getElementById: (id) => {
            if (mountedTab && mountedTab.id === id) return mountedTab;
            if (id === 'account-health' && currentFirmIdMock === 'vestmarkets') return vestAccountHealthMock;
            return null;
          },
          createElement: (t) => makeMockNode(t),
          querySelector: (sel) => {
            if (sel === '.symbol-toolbar-metrics') return currentFirmIdMock === 'hypernova' ? metricsBarMock : null;
            if (sel === '[data-testid="portfolio-summary"], .portfolio-summary-root, .account-overview') {
              return currentFirmIdMock === 'hypernova' ? mockPortfolioSummary : null;
            }
            if (sel === 'header') return currentFirmIdMock === 'myfundedperpetuals' ? mfpHeaderMock : null;
            if (sel === '[data-testid="positions"], #positions, [data-testid="market"], #market') {
              return currentFirmIdMock === 'myfundedperpetuals' ? mfpPositionsMock : null;
            }
            if (sel === '[data-testid="market-volume24h"]') {
              return currentFirmIdMock === 'vestmarkets' ? vestVolValMock : null;
            }
            if (!hasGrid) return null;
            if (sel === '.trade-page .trade-grid') {
              return currentFirmIdMock === 'hypernova' ? { getBoundingClientRect: () => ({ top: 46, bottom: 966, width: 1550, height: 920 }) } : null;
            }
            if (sel === '.trade-page .trade-right-column') {
              return currentFirmIdMock === 'hypernova' ? { getBoundingClientRect: () => ({ top: 46, bottom: 966, width: 300, height: 920 }) } : null;
            }
            if (sel === '[data-testid="rail-right"], #rail-right') {
              return currentFirmIdMock === 'myfundedperpetuals' ? mfpRailRightMock : null;
            }
            if (sel === '[data-testid="book"], #book') {
              return currentFirmIdMock === 'myfundedperpetuals' ? mfpBookMock : null;
            }
            if (sel === '[data-testid="order-form"]') {
              return currentFirmIdMock === 'vestmarkets' ? vestOrderFormMock : null;
            }
            if (sel === '[data-testid="activity-tab-order-book"]') {
              return currentFirmIdMock === 'vestmarkets' ? vestBookTabBtnMock : null;
            }
            return null;
          },
          querySelectorAll: (sel) => {
            if (sel === 'iframe[title="Financial Chart"], iframe[id^="tradingview_"]') return [mockTvIframe];
            if (sel === '[data-vest-hn-topbar-node]') {
              return [
                ...metricsBarMock.querySelectorAll(sel),
                ...mfpTopBarSectionMock.querySelectorAll(sel),
                ...vestStatsStripMock.querySelectorAll(sel)
              ];
            }
            if (sel === 'main section, section') return currentFirmIdMock === 'myfundedperpetuals' ? [mfpTopBarSectionMock] : [];
            if (sel === 'footer') return currentFirmIdMock === 'vestmarkets' ? [vestFooterMock] : [];
            return [];
          },
          addEventListener: () => {}
        }
      };
      vm.runInNewContext(
        `${parseNumBlock}
         ${wsBlock}
         this.computeHypernovaAccountMetrics = computeHypernovaAccountMetrics;
         this.applyHypernovaWorkspacePanelsLayout = applyHypernovaWorkspacePanelsLayout;
         this.setHypernovaOrderDrawerOpen = setHypernovaOrderDrawerOpen;`,
        wsCtx
      );

      // 17a. Verify exact Hypernova Assessment Account PnL, Daily Loss Floor & Profit Target Remaining math
      const mA14 = wsCtx.computeHypernovaAccountMetrics({
        accountValue: 4867.44,
        dailyPnl: -182.56,
        meterBreach: 4850,
        meterStart: 5000,
        meterTarget: 5450,
        profitTargetAmount: 0,
        profitTargetLimit: 450,
        dailyLossAmount: 132.56,
        dailyLossLimit: 150,
        unrealizedPnl: 1.66
      });
      assert.ok(Math.abs(mA14.overallPnl - (-132.56)) < 0.01, 'Overall Account PnL must equal Account Value - Start (-$132.56)');
      assert.ok(Math.abs(mA14.dailyFloor - 4850) < 0.01, 'Daily Floor must equal $4,850.00');
      assert.ok(Math.abs(mA14.dailyBuffer - 17.44) < 0.01, 'Daily Buffer remaining must equal $17.44');
      assert.strictEqual(mA14.isDailyTight, true, 'Buffer <= 25% of daily limit must flag tight warning');
      assert.ok(Math.abs(mA14.profitTargetRemaining - 582.56) < 0.01, 'Remaining to Profit Target must equal $582.56 ($5,450 - $4,867.44)');

      const mGreen = wsCtx.computeHypernovaAccountMetrics({
        accountValue: 5120,
        dailyPnl: 120,
        meterBreach: 4850,
        meterStart: 5000,
        meterTarget: 5450,
        dailyLossAmount: 0,
        dailyLossLimit: 150
      });
      assert.ok(Math.abs(mGreen.overallPnl - 120) < 0.01);
      assert.ok(Math.abs(mGreen.dailyFloor - 4850) < 0.01);
      assert.ok(Math.abs(mGreen.dailyBuffer - 270) < 0.01);
      assert.strictEqual(mGreen.isDailyTight, false);
      assert.ok(Math.abs(mGreen.profitTargetRemaining - 330) < 0.01);

      const mHit = wsCtx.computeHypernovaAccountMetrics({ accountValue: 5460, meterStart: 5000, meterTarget: 5450 });
      assert.strictEqual(mHit.profitTargetRemaining, 0, 'Target remaining must clamp to 0 once target is hit');

      // 17b. Hypernova default + all toggles active (Order Book hide, Order Entry drawer, Bottom Ticker hide, TV Bottom Bar hide, Top-Bar stats + copied divider AFTER Funding / Countdown)
      wsCtx.applyHypernovaWorkspacePanelsLayout();
      assert.strictEqual(wsClasses.has('vest-hn-hide-orderbook'), false);
      assert.strictEqual(wsClasses.has('vest-hn-order-drawer-enabled'), false);
      assert.strictEqual(wsClasses.has('vest-hn-hide-bottom-ticker'), false);
      assert.strictEqual(tvIframeClasses.has('vest-cortex-hide-tv-bottom-bar'), false);
      assert.strictEqual(metricsBarMock.children.length, 6, 'Must inject 3 copied .symbol-toolbar-divider + 3 metric nodes (Account PnL, Daily Floor, Target Left)');
      assert.strictEqual(metricsBarMock.children[0].className, 'symbol-toolbar-divider', 'First injected node after Funding/Countdown must be native .symbol-toolbar-divider');

      // Simulate React asynchronously appending Funding / Countdown AFTER our injected nodes (v1.1.182 regression test!)
      metricsBarMock.appendChild(hnFundingChildMock);
      assert.strictEqual(metricsBarMock.children[metricsBarMock.children.length - 1], hnFundingChildMock);
      wsCtx.applyHypernovaWorkspacePanelsLayout();
      assert.strictEqual(metricsBarMock.children[0], hnFundingChildMock, 'Funding / Countdown must remain BEFORE injected Account PnL / Daily Floor / Target Left');
      assert.strictEqual(metricsBarMock.children[1].className, 'symbol-toolbar-divider', 'Native divider must sit immediately after Funding / Countdown');
      assert.strictEqual(metricsBarMock.children[metricsBarMock.children.length - 1].getAttribute('data-vest-hn-topbar-node'), 'metric-target-left');

      activeFirmMock = {
        id: 'hypernova',
        enabled: true,
        showOrderBookColumn: false,
        orderEntryPulloutTab: true,
        showBottomTickerBar: false,
        showTvBottomBar: false,
        showTopBarAccountPnl: true,
        showTopBarDailyFloor: false,
        showTopBarProfitTargetRemaining: true
      };
      wsCtx.applyHypernovaWorkspacePanelsLayout();
      assert.strictEqual(wsClasses.has('vest-hn-hide-orderbook'), true);
      assert.strictEqual(wsClasses.has('vest-hn-order-drawer-enabled'), true);
      assert.strictEqual(wsClasses.has('vest-hn-hide-bottom-ticker'), true, 'Turning OFF bottom ticker must add vest-hn-hide-bottom-ticker');
      assert.strictEqual(tvIframeClasses.has('vest-cortex-hide-tv-bottom-bar'), true, 'Turning OFF TradingView bottom bar must add vest-cortex-hide-tv-bottom-bar on chart iframe');
      assert.ok(tvIframeResizeCount >= 1, 'Toggling TradingView bottom bar must dispatch resize inside chart iframe');
      assert.strictEqual(metricsBarMock.querySelectorAll('[data-vest-hn-topbar-node]').length, 4, 'Disabling Daily Floor must leave 2 dividers + 2 metrics (Account PnL & Target Left)');
      assert.strictEqual(metricsBarMock.children[0], hnFundingChildMock, 'Funding / Countdown must still precede injected metrics after toggle');
      assert.ok(mountedTab && mountedTab.id === 'vest-hn-order-drawer-tab');
      assert.strictEqual(wsStyles['--vest-hn-drawer-top'], '46px');
      assert.strictEqual(wsStyles['--vest-hn-drawer-bottom'], '34px');

      // Click the tab -> opens drawer; click again -> closes drawer (Left-edge default: open = '‹', closed = '›')
      mountedTab._listeners.pointerdown({ button: 0, pointerType: 'mouse', clientY: 450, stopPropagation: () => {} });
      wsWinListeners.pointerup({ preventDefault: () => {} });
      assert.strictEqual(wsClasses.has('vest-hn-order-drawer-open'), true);
      assert.strictEqual(chevronNode.textContent, '‹');
      assert.strictEqual(wsStorage.__trading_cortex_hn_order_drawer_open__, '1');

      mountedTab._listeners.pointerdown({ button: 0, pointerType: 'mouse', clientY: 450, stopPropagation: () => {} });
      wsWinListeners.pointerup({ preventDefault: () => {} });
      assert.strictEqual(wsClasses.has('vest-hn-order-drawer-open'), false);
      assert.strictEqual(chevronNode.textContent, '›');

      // 17c. My Funded Perps: Order Book hide (including vertical splitter), Order Entry pull-out drawer, TV bottom bar hide & Top Symbol Bar Account Stats
      currentFirmIdMock = 'myfundedperpetuals';
      activeFirmMock = { id: 'myfundedperpetuals', enabled: true, showOrderBookColumn: false, orderEntryPulloutTab: true, showTvBottomBar: false, showTopBarAccountPnl: true, showTopBarDailyFloor: true, showTopBarProfitTargetRemaining: true };
      wsCtx.applyHypernovaWorkspacePanelsLayout();
      assert.strictEqual(wsClasses.has('vest-hn-hide-orderbook'), true);
      assert.strictEqual(wsClasses.has('vest-hn-order-drawer-enabled'), true);
      assert.strictEqual(mfpBookSplitterMock._classes.has('vest-cortex-ob-splitter'), true, 'MFP must tag Order Book vertical splitter for clean collapse');
      assert.strictEqual(mfpRailSplitterMock._classes.has('vest-cortex-oe-splitter'), true, 'MFP must tag Order Entry vertical splitter for clean collapse');
      assert.strictEqual(wsStyles['--vest-hn-drawer-top'], '109px');
      assert.strictEqual(tvIframeClasses.has('vest-cortex-hide-tv-bottom-bar'), true);
      const mfpInjected = mfpTopBarSectionMock.querySelectorAll('[data-vest-hn-topbar-node]');
      assert.strictEqual(mfpInjected.length, 6, 'MFP must inject 3 dividers + 3 stats (Account PnL, Daily Limit, Account Equity) into top symbol strip');
      assert.strictEqual(mfpTopBarSectionMock.children[mfpTopBarSectionMock.children.length - 1], mfpRightCtrlChild, 'MFP stats must stay cleanly before the right-aligned .ml-auto controls');
      assert.strictEqual(mfpInjected[1].querySelector('.vest-hn-topbar-val-main').textContent, '-$290.44', 'MFP Account PnL must equal $4,709.56 - $5,000 = -$290.44');
      assert.strictEqual(mfpInjected[3].querySelector('.vest-hn-topbar-val-main').textContent, '$150.00', 'MFP 3% DLL on $5K must equal $150.00');

      // 17d. Vest Markets: Order Book hide, Order Entry pull-out drawer, Bottom Ticker hide, TV bottom bar hide & Top Symbol Bar Account Stats
      currentFirmIdMock = 'vestmarkets';
      activeFirmMock = { id: 'vestmarkets', enabled: true, showOrderBookColumn: false, orderEntryPulloutTab: true, showBottomTickerBar: false, showTvBottomBar: false, showTopBarAccountPnl: true, showTopBarDailyFloor: true, showTopBarProfitTargetRemaining: true };
      wsCtx.applyHypernovaWorkspacePanelsLayout();
      assert.strictEqual(wsClasses.has('vest-hn-hide-orderbook'), true);
      assert.strictEqual(wsClasses.has('vest-hn-order-drawer-enabled'), true);
      assert.strictEqual(wsClasses.has('vest-hn-hide-bottom-ticker'), true);
      assert.strictEqual(vestBookCardMock._classes.has('vest-cortex-ob-panel'), true, 'Vest must tag Book/Trades card');
      assert.strictEqual(vestOrderColMock._classes.has('vest-cortex-oe-drawer'), true, 'Vest must tag Order Entry + Account Health column');
      assert.strictEqual(vestWorkspaceMock._classes.has('vest-cortex-oe-drawer-ancestor'), true, 'Vest must tag Order Entry drawer ancestor chain to break out of lower stacking contexts');
      assert.strictEqual(vestFooterMock._classes.has('vest-cortex-bottom-ticker'), true, 'Vest must tag bottom marquee footer');
      assert.strictEqual(wsStyles['--vest-hn-drawer-top'], '53px');
      const vestInjected = vestStatsStripMock.querySelectorAll('[data-vest-hn-topbar-node]');
      assert.strictEqual(vestInjected.length, 6, 'Vest must inject 3 dividers + 3 stats (Account PnL, Account Health, Account Value) into horizontal stats bar');
      assert.strictEqual(vestStatsStripMock.children[0], vestVolColMock, 'Vest 24h Volume column must precede injected stats');
      assert.strictEqual(vestStatsStripMock.children[vestStatsStripMock.children.length - 1], vestPreMarketMock, 'Vest Pre-Market Hours must remain after injected stats');
      assert.strictEqual(vestInjected[1].querySelector('.vest-hn-topbar-val-main').textContent, '+$0.08');
      assert.strictEqual(vestInjected[3].querySelector('.vest-hn-topbar-val-main').textContent, '100%');
      assert.strictEqual(vestInjected[5].querySelector('.vest-hn-topbar-val-main').textContent, '$1.30');

      // Disabling Cortex restores all classes & removes tab/injected metrics cleanly
      activeFirmMock = { id: 'vestmarkets', enabled: false, showOrderBookColumn: false, orderEntryPulloutTab: true, showBottomTickerBar: false, showTvBottomBar: false };
      wsCtx.applyHypernovaWorkspacePanelsLayout();
      assert.strictEqual(wsClasses.has('vest-hn-hide-orderbook'), false);
      assert.strictEqual(wsClasses.has('vest-hn-order-drawer-enabled'), false);
      assert.strictEqual(wsClasses.has('vest-hn-hide-bottom-ticker'), false);
      assert.strictEqual(tvIframeClasses.has('vest-cortex-hide-tv-bottom-bar'), false);
      assert.strictEqual(mountedTab, null);

      // 17e. Anti-lockup re-entrancy & collapsed-wrapper oscillation regression test (v1.1.181)
      let reentrantResizeCalls = 0;
      const origDispatch = wsCtx.window.dispatchEvent;
      wsCtx.window.dispatchEvent = (ev) => {
        origDispatch(ev);
        if (ev && ev.type === 'resize') {
          reentrantResizeCalls++;
          assert.ok(reentrantResizeCalls <= 4, 'Synthetic resize must NEVER cause recursive/infinite layout loop');
          // Simulate window.addEventListener("resize", () => ensureCortexTopBar() -> applyHypernovaWorkspacePanelsLayout())
          wsCtx.applyHypernovaWorkspacePanelsLayout();
        }
      };
      // Simulate a wrapper whose rect collapses to 0x0 as soon as order drawer turns position:fixed
      const origQuerySel = wsCtx.document.querySelector;
      wsCtx.document.querySelector = (sel) => {
        if (sel === '.trade-page .trade-grid' && wsClasses.has('vest-hn-order-drawer-enabled')) {
          return { getBoundingClientRect: () => ({ top: 0, bottom: 0, width: 0, height: 0 }) };
        }
        return origQuerySel(sel);
      };
      currentFirmIdMock = 'hypernova';
      activeFirmMock = { id: 'hypernova', enabled: true, showOrderBookColumn: false, orderEntryPulloutTab: true, showBottomTickerBar: false, showTvBottomBar: false };
      wsCtx.applyHypernovaWorkspacePanelsLayout();
      assert.strictEqual(wsClasses.has('vest-hn-order-drawer-enabled'), true, 'Collapsed wrapper rect must fall back to viewport bounds without oscillating drawerEnabled off');
      assert.ok(reentrantResizeCalls <= 2, `Expected bounded resize dispatches (<= 2), got ${reentrantResizeCalls}`);
      wsCtx.window.dispatchEvent = origDispatch;
      wsCtx.document.querySelector = origQuerySel;

      // 17f. Mobile Top Bar Account Stats (#vest-mobile-dock-stats) & Hypernova Mobile Strip Scraping (v1.1.183)
      {
        const mobileDockMock = makeMockNode('div');
        mobileDockMock.id = 'vest-cortex-mobile-dock';
        mobileDockMock.isConnected = true;
        mobileDockMock.contains = (child) => {
          let cur = child;
          while (cur) {
            if (cur === mobileDockMock) return true;
            cur = cur.parentElement;
          }
          return false;
        };
        mobileDockMock.getBoundingClientRect = () => ({
          top: 0,
          left: 0,
          width: 390,
          height: mobileDockMock.children.some(c => c.id === 'vest-mobile-dock-stats') ? 66 : 36
        });

        let mobileStripEquity = '$5,003.68';
        let mobileStripToday = 'Today +$3.68';
        let mobileStripTone = 'positive';
        let mobileMarkerLeft = 'left: 50.4089%;';
        let useDesktopSummary = false;
        let hideMfpDesktopBar = false;
        let hideVestDesktopBar = false;
        let lastPushedDockH = 0;
        const toastedMessages = [];

        const mockMobileStrip = {
          querySelector: (sel) => {
            if (sel === '[data-testid="portfolio-summary-strip-value"]') return { textContent: mobileStripEquity };
            if (sel === '[data-testid="portfolio-summary-strip-today"]') {
              return { textContent: mobileStripToday, getAttribute: (k) => (k === 'data-tone' ? mobileStripTone : null) };
            }
            if (sel === '[data-testid="account-meter-marker"]') {
              return { getAttribute: (k) => (k === 'style' ? mobileMarkerLeft : null), style: {} };
            }
            return null;
          }
        };

        const mobStorage = {};
        const mobMetricsBar = makeMockNode('div');
        const mobFundingChild = makeMockNode('div');
        mobFundingChild.className = 'symbol-toolbar-metric';
        mobFundingChild.textContent = 'Funding / Countdown -0.0031% / 52:22';
        mobMetricsBar.appendChild(mobFundingChild);

        const mobCtx = {
          isTopWindow: true,
          WORKSPACE_PANELS_SUPPORTED_FIRM_IDS: ['hypernova', 'myfundedperpetuals', 'vestmarkets'],
          CORTEX_MOBILE_DOCK_ID: 'vest-cortex-mobile-dock',
          CORTEX_MOBILE_DOCK_DEFAULT_HEIGHT: 36,
          lastMobileTopDockHeight: 36,
          syncMobileTopDockLayoutPush: (h) => { lastPushedDockH = h; mobCtx.lastMobileTopDockHeight = h; },
          showToast: (msg) => toastedMessages.push(msg),
          Event: function (t) { this.type = t; },
          setTimeout: () => 1,
          setInterval: () => 1,
          requestAnimationFrame: (fn) => { fn(); return 1; },
          getChartVisualsHostFirmId: () => currentFirmIdMock,
          getActivePerpFirm: () => activeFirmMock,
          window: {
            innerHeight: 844,
            innerWidth: 390,
            localStorage: {
              getItem: (k) => (k in mobStorage ? mobStorage[k] : null),
              setItem: (k, v) => { mobStorage[k] = String(v); }
            },
            dispatchEvent: () => {},
            addEventListener: () => {},
            removeEventListener: () => {}
          },
          document: {
            documentElement: {
              classList: { toggle: () => {}, remove: () => {}, contains: () => false },
              style: { setProperty: () => {}, removeProperty: () => {} }
            },
            body: { appendChild: (el) => el },
            getElementById: (id) => {
              if (id === 'vest-cortex-mobile-dock') return mobileDockMock;
              if (id === 'vest-mobile-dock-stats') return mobileDockMock.children.find(c => c.id === 'vest-mobile-dock-stats') || null;
              if (id === 'account-health' && currentFirmIdMock === 'vestmarkets') return vestAccountHealthMock;
              return null;
            },
            createElement: (t) => makeMockNode(t),
            querySelector: (sel) => {
              if (sel === '[data-testid="account-selector-trigger"], button[data-testid*="account-selector"]') return { textContent: 'A16' };
              if (sel === '.symbol-toolbar-metrics') return currentFirmIdMock === 'hypernova' ? mobMetricsBar : null;
              if (sel === '[data-testid="portfolio-summary"], .portfolio-summary-root, .account-overview') {
                return (currentFirmIdMock === 'hypernova' && useDesktopSummary) ? mockPortfolioSummary : null;
              }
              if (sel === '[data-testid="portfolio-summary-strip"], .portfolio-summary-strip') {
                return currentFirmIdMock === 'hypernova' ? mockMobileStrip : null;
              }
              if (sel === 'header') return currentFirmIdMock === 'myfundedperpetuals' ? mfpHeaderMock : null;
              if (sel === '[data-testid="positions"], #positions, [data-testid="market"], #market') {
                return currentFirmIdMock === 'myfundedperpetuals' ? mfpPositionsMock : null;
              }
              if (sel === '[data-testid="market-volume24h"]') {
                return (currentFirmIdMock === 'vestmarkets' && !hideVestDesktopBar) ? vestVolValMock : null;
              }
              return null;
            },
            querySelectorAll: (sel) => {
              if (sel === '[data-vest-hn-topbar-node]') return mobMetricsBar.querySelectorAll(sel);
              if (sel === 'main section, section') return (currentFirmIdMock === 'myfundedperpetuals' && !hideMfpDesktopBar) ? [mfpTopBarSectionMock] : [];
              return [];
            },
            addEventListener: () => {}
          }
        };
        vm.runInNewContext(
          `${parseNumBlock}
           ${wsBlock}
           this.handleHypernovaEvalRulesCaptured = handleHypernovaEvalRulesCaptured;
           this.applyHypernovaWorkspacePanelsLayout = applyHypernovaWorkspacePanelsLayout;
           this.computeHypernovaAccountMetrics = computeHypernovaAccountMetrics;`,
          mobCtx
        );

        // 17f-1. Cold start (zero cache, zero API yet): infers $5,000 start & $5,450 target from meter marker geometry
        currentFirmIdMock = 'hypernova';
        activeFirmMock = { id: 'hypernova', enabled: true, showTopBarAccountPnl: true, showTopBarDailyFloor: true, showTopBarProfitTargetRemaining: true };
        mobileStripEquity = '$5,006.83';
        mobileStripToday = 'Today +$6.83';
        mobileStripTone = 'positive';
        mobileMarkerLeft = 'left: 50.7589%;';
        mobCtx.applyHypernovaWorkspacePanelsLayout();
        let mobStatsEl = mobCtx.document.getElementById('vest-mobile-dock-stats');
        assert.ok(mobStatsEl, 'Mobile dock stats ribbon must render on cold Hypernova mobile load');
        assert.strictEqual(lastPushedDockH, 66, 'Mounting mobile dock stats must push top-pinned site headers down to 66px');
        assert.strictEqual(mobStatsEl.children[0].querySelector('.vest-hn-topbar-val-main').textContent, '+$6.83', 'Cold geometric fallback must compute +$6.83 Account PnL');

        // 17f-2. Passive EvaluationService API capture arrives -> exact Daily Floor ($4,850), Buffer ($153.68 left), and Target Left ($446.32)
        mobileStripEquity = '$5,003.68';
        mobileStripToday = 'Today +$3.68';
        mobileStripTone = 'positive';
        mobCtx.handleHypernovaEvalRulesCaptured({
          activePortfolioId: '01a212a1-bd1b-719e-9b0d-84a8df57de88',
          activeRules: { meterStart: 5000, meterBreach: 4850, meterTarget: 5450, dailyLossLimit: 150, profitTargetLimit: 450 },
          rulesByAccountId: { '01a212a1-bd1b-719e-9b0d-84a8df57de88': { meterStart: 5000, meterBreach: 4850, meterTarget: 5450, dailyLossLimit: 150, profitTargetLimit: 450 } }
        });
        mobStatsEl = mobCtx.document.getElementById('vest-mobile-dock-stats');
        const mobMetricBtns = mobStatsEl.children.filter(c => (c.getAttribute('data-vest-mobile-stat-node') || '').startsWith('metric-'));
        assert.strictEqual(mobMetricBtns.length, 3, 'Mobile dock must render all 3 metrics (Account PnL, Daily Floor, Target Left)');
        assert.strictEqual(mobMetricBtns[0].querySelector('.vest-hn-topbar-val-main').textContent, '+$3.68');
        assert.strictEqual(mobMetricBtns[1].querySelector('.vest-hn-topbar-val-main').textContent, '$4,850');
        assert.strictEqual(mobMetricBtns[1].querySelector('.vest-hn-topbar-val-sub').textContent, ' / $153.68 left');
        assert.strictEqual(mobMetricBtns[2].querySelector('.vest-hn-topbar-val-main').textContent, '$446.32');
        assert.strictEqual(mobMetricBtns[2].querySelector('.vest-hn-topbar-val-sub').textContent, ' / $5,450');
        // Tapping a metric on mobile opens the full breakdown toast
        mobMetricBtns[1]._listeners.click({ stopPropagation: () => {} });
        assert.strictEqual(toastedMessages.length, 1);
        assert.ok(toastedMessages[0].includes('$4,850.00'), 'Tapping mobile stat cell must toast full Daily Floor breakdown');
        // Hypernova Mobile expanded Details strip ALSO gets the 3 desktop-identical metrics right after Funding / Countdown
        assert.strictEqual(mobMetricsBar.children[0], mobFundingChild, 'Mobile Details Funding / Countdown must remain before injected metrics');
        assert.strictEqual(mobMetricsBar.querySelectorAll('[data-vest-hn-topbar-node]').length, 6, 'Mobile Details strip must also inject 3 dividers + 3 metrics');

        // 17f-3. Red day on mobile (dailyLossAmount unmounted): start-of-day floor stays $4,850 ($100 left, NOT $4,800!)
        mobileStripEquity = '$4,950.00';
        mobileStripToday = 'Today -$50.00';
        mobileStripTone = 'negative';
        mobCtx.applyHypernovaWorkspacePanelsLayout();
        assert.strictEqual(mobMetricBtns[0].querySelector('.vest-hn-topbar-val-main').textContent, '-$50.00');
        assert.strictEqual(mobMetricBtns[1].querySelector('.vest-hn-topbar-val-main').textContent, '$4,850');
        assert.strictEqual(mobMetricBtns[1].querySelector('.vest-hn-topbar-val-sub').textContent, ' / $100 left');
        assert.strictEqual(mobMetricBtns[2].querySelector('.vest-hn-topbar-val-main').textContent, '$500.00');

        // 17f-4. MFP & Vest mobile dock stats render cleanly even when desktop symbol strips are absent
        hideMfpDesktopBar = true;
        currentFirmIdMock = 'myfundedperpetuals';
        activeFirmMock = { id: 'myfundedperpetuals', enabled: true, showTopBarAccountPnl: true, showTopBarDailyFloor: true, showTopBarProfitTargetRemaining: true };
        mobCtx.applyHypernovaWorkspacePanelsLayout();
        const mfpMobMetrics = mobCtx.document.getElementById('vest-mobile-dock-stats').children.filter(c => (c.getAttribute('data-vest-mobile-stat-node') || '').startsWith('metric-'));
        assert.strictEqual(mfpMobMetrics.length, 3, 'MFP mobile dock must render Account PnL, Daily Limit, and Account Equity even without desktop symbol bar');
        assert.strictEqual(mfpMobMetrics[0].querySelector('.vest-hn-topbar-val-main').textContent, '-$290.44');

        hideVestDesktopBar = true;
        currentFirmIdMock = 'vestmarkets';
        activeFirmMock = { id: 'vestmarkets', enabled: true, showTopBarAccountPnl: true, showTopBarDailyFloor: true, showTopBarProfitTargetRemaining: true };
        mobCtx.applyHypernovaWorkspacePanelsLayout();
        const vestMobMetrics = mobCtx.document.getElementById('vest-mobile-dock-stats').children.filter(c => (c.getAttribute('data-vest-mobile-stat-node') || '').startsWith('metric-'));
        assert.strictEqual(vestMobMetrics.length, 3, 'Vest mobile dock must render Account PnL, Account Health, and Account Value even without desktop symbol bar');
        assert.strictEqual(vestMobMetrics[0].querySelector('.vest-hn-topbar-val-main').textContent, '+$0.08');

        // 17f-5. Turning all 3 toggles OFF removes mobile dock stats ribbon and shrinks top push-down back to 36px
        activeFirmMock = { id: 'vestmarkets', enabled: true, showTopBarAccountPnl: false, showTopBarDailyFloor: false, showTopBarProfitTargetRemaining: false };
        mobCtx.applyHypernovaWorkspacePanelsLayout();
        assert.strictEqual(mobCtx.document.getElementById('vest-mobile-dock-stats'), null, 'Turning all 3 toggles OFF must remove #vest-mobile-dock-stats');
        assert.strictEqual(lastPushedDockH, 36, 'Removing mobile dock stats must shrink dock push-down cleanly back to 36px');
      }

      // Structural UI, main-world & CSS checks
      assert.strictEqual(isolatedSrc.includes("const WORKSPACE_PANELS_SUPPORTED_FIRM_IDS = ['hypernova', 'myfundedperpetuals', 'goatfundedperpetuals', 'vestmarkets', 'kalshipro']"), true);
      assert.strictEqual(isolatedSrc.includes('let isApplyingWorkspaceLayout = false;'), true, 'Workspace layout must have re-entrancy guard');
      assert.strictEqual(isolatedSrc.includes('let isDispatchingSyntheticResize = false;'), true, 'Synthetic resize dispatch must be guarded against feedback loops');
      assert.strictEqual(isolatedSrc.includes('id="vest-pf-hn-show-orderbook"'), true);
      assert.strictEqual(isolatedSrc.includes('id="vest-pf-hn-order-entry-pullout"'), true);
      assert.strictEqual(isolatedSrc.includes('id="vest-pf-hn-show-bottom-ticker"'), true);
      assert.strictEqual(isolatedSrc.includes('id="vest-pf-hn-show-tv-bottom-bar"'), true);
      assert.strictEqual(isolatedSrc.includes('id="vest-pf-hn-topbar-account-pnl"'), true);
      assert.strictEqual(isolatedSrc.includes('id="vest-pf-hn-topbar-daily-floor"'), true);
      assert.strictEqual(isolatedSrc.includes('id="vest-pf-hn-topbar-target-left"'), true);
      assert.strictEqual(mainSrc.includes('VEST_HN_EVAL_RULES_CAPTURED'), true, 'Main world must passively capture Hypernova EvaluationService rules for mobile');
      assert.strictEqual(isolatedSrc.includes('function syncMobileTopDockAccountMetrics('), true, 'Isolated world must render live account stats in mobile top dock');
      assert.strictEqual(mainSrc.includes('function syncTradingViewBottomBarMainWorld()'), true, 'Main world must also support hiding TradingView bottom bar inside blob/chart iframes');
      assert.strictEqual(cssSrc.includes('html.vest-hn-hide-bottom-ticker .trade-page .bottom-bar'), true);
      assert.strictEqual(cssSrc.includes('html.vest-hn-order-drawer-enabled [data-testid="rail-right"]'), true);
      assert.strictEqual(cssSrc.includes('html.vest-hn-order-drawer-enabled .vest-cortex-oe-drawer'), true);
      assert.strictEqual(cssSrc.includes('html.vest-hn-order-drawer-enabled.vest-hn-order-drawer-open .vest-cortex-oe-drawer-ancestor'), true, 'Open Order Entry drawer must lift ancestor stacking contexts');
      assert.strictEqual(cssSrc.includes('z-index: 2147483500 !important;'), true, 'Order Entry drawer must render strictly top-most when pulled out');
      assert.strictEqual(cssSrc.includes('z-index: 2147483600 !important;'), true, 'Real Radix popovers/modals must still render cleanly above the pulled-out drawer');
      console.log('✓ Multi-Venue Workspace Panels (Hypernova, MFP, Vest: Order Book, Order Drawer, Ticker, TV Bottom Bar, Desktop & Mobile Top-Bar Account Stats & Anti-Lockup Guards) verified');

      // 18. Regression: Hypernova Refresh with Spike Guard Enabled + Open Position Entry/TP/SL Lines & Safe Native Suppression
      {
        assert.strictEqual(
          mainSrc.includes('ensureHypernovaOverlayStyles'),
          false,
          'content-main.js must NEVER reference undefined ensureHypernovaOverlayStyles (caused Entry/TP/SL lines to vanish on refresh when Spike Guard or Standalone AT was active)'
        );

        const visualsStart = mainSrc.indexOf('function normalizeHypernovaMainSymbol(raw)');
        const visualsEnd = mainSrc.indexOf('// === CORTEX AUTO-TRAIL STOP ENGINE ===');
        assert.ok(visualsStart > 0 && visualsEnd > visualsStart, 'Must locate Hypernova visuals block');
        const visualsBlock = mainSrc.slice(visualsStart, visualsEnd);
        const spikeBlock = extractBlock(
          mainSrc,
          '// === CORTEX SPIKE FLATTEN GUARD ENGINE ===',
          '// === END CORTEX SPIKE FLATTEN GUARD ENGINE ==='
        );

        const createdEls = [];
        const makeDomEl = (tag) => {
          const classes = new Set();
          const styleProps = {};
          const children = [];
          const el = {
            tagName: String(tag || 'DIV').toUpperCase(),
            id: '',
            className: '',
            textContent: '',
            title: '',
            isConnected: false,
            parentElement: null,
            children,
            offsetWidth: 180,
            offsetHeight: 42,
            style: new Proxy(styleProps, {
              get: (t, k) => {
                if (k === 'setProperty') return (p, v) => { t[p] = v; };
                return t[k] || '';
              },
              set: (t, k, v) => { t[k] = v; return true; }
            }),
            classList: {
              add: (c) => classes.add(c),
              remove: (c) => classes.delete(c),
              toggle: (c, force) => (force === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (force ? classes.add(c) : classes.delete(c))),
              contains: (c) => classes.has(c)
            },
            addEventListener: () => {},
            removeEventListener: () => {},
            appendChild(child) {
              child.parentElement = el;
              child.isConnected = true;
              children.push(child);
              return child;
            },
            remove() {
              el.isConnected = false;
              if (el.parentElement) {
                const idx = el.parentElement.children.indexOf(el);
                if (idx >= 0) el.parentElement.children.splice(idx, 1);
                el.parentElement = null;
              }
            },
            querySelector(sel) {
              if (!this._subCache) this._subCache = new Map();
              if (!this._subCache.has(sel)) {
                this._subCache.set(sel, makeDomEl('span'));
              }
              return this._subCache.get(sel);
            },
            querySelectorAll: () => []
          };
          Object.defineProperty(el, 'innerHTML', {
            get: () => el._html || '',
            set: (v) => { el._html = String(v || ''); }
          });
          createdEls.push(el);
          return el;
        };

        const paneParent = makeDomEl('div');
        paneParent.isConnected = true;
        const headEl = makeDomEl('head');
        headEl.isConnected = true;
        const ownerDoc = {
          head: headEl,
          documentElement: makeDomEl('html'),
          defaultView: { getComputedStyle: () => ({ position: 'relative' }) },
          getElementById: (id) => headEl.children.find(c => c.id === id) || null,
          createElement: (tag) => makeDomEl(tag),
          querySelector: () => null,
          querySelectorAll: () => []
        };
        const targetCanvas = {
          ownerDocument: ownerDoc,
          parentElement: paneParent,
          getBoundingClientRect: () => ({ left: 0, top: 0, width: 1100, height: 600 })
        };

        const strokeLines = [];
        const mockCanvasCtx = {
          save: () => {},
          restore: () => {},
          setLineDash: () => {},
          beginPath: () => { mockCanvasCtx._curPath = []; },
          moveTo: (x, y) => { mockCanvasCtx._curPath = [{ x, y }]; },
          lineTo: (x, y) => {
            if (mockCanvasCtx._curPath && mockCanvasCtx._curPath.length === 1) {
              strokeLines.push({ x1: mockCanvasCtx._curPath[0].x, y1: mockCanvasCtx._curPath[0].y, x2: x, y2: y, color: mockCanvasCtx.strokeStyle });
            }
          },
          stroke: () => {},
          fill: () => {},
          roundRect: () => {},
          arc: () => {},
          fillText: () => {},
          measureText: (s) => ({ width: String(s || '').length * 6.5 }),
          strokeStyle: '',
          fillStyle: '',
          lineWidth: 1,
          globalAlpha: 1,
          shadowColor: '',
          shadowBlur: 0,
          font: '',
          textBaseline: 'middle'
        };

        const origPosRenderer = { draw() {}, hitTest() { return null; } };
        const origSlRenderer = { draw() {}, hitTest() { return null; } };
        const posPv = { renderer: () => origPosRenderer };
        const slPv = { renderer: () => origSlRenderer };
        const mockPosSrc = {
          toolname: 'LineToolOrder',
          adapter: () => ({
            getPrice: () => 51806,
            getText: () => '+$61.69',
            getQuantity: () => '',
            getCancelTooltip: () => 'Close position',
            getLineColor: () => '#f43f5e',
            onCancel: () => {}
          }),
          paneViews: () => [posPv]
        };
        const mockSlSrc = {
          toolname: 'LineToolOrder',
          adapter: () => ({
            getPrice: () => 51916,
            getText: () => 'SL 0.18283 -$20.11',
            getQuantity: () => '',
            getCancelTooltip: () => 'Cancel SL',
            getLineColor: () => '#ef4444',
            onCancel: () => {}
          }),
          paneViews: () => [slPv]
        };
        let updateViewsCalls = 0;
        const mockModel = {
          mainSeries: () => ({}),
          panes: () => [{ dataSources: () => [mockPosSrc, mockSlSrc] }],
          sources: () => [mockPosSrc, mockSlSrc],
          updateAllViews: () => { updateViewsCalls++; },
          lightUpdate: () => {}
        };

        const baselineBars = Array.from({ length: 16 }, (_, i) => ({
          timeSec: 1700000000 + i * 60,
          open: 51400,
          high: 51440,
          low: 51380,
          close: 51406
        }));

        const priceToY = (px) => 300 - (px - 51406) * 0.4;
        const yToPrice = (y) => 51406 + (300 - y) / 0.4;

        const regCtx = {
          Date, Math, Number, String, Boolean, Array, Object, JSON, Set, Map, Infinity, isFinite, parseFloat, console,
          document: ownerDoc,
          window: {
            top: { innerWidth: 1440, postMessage: () => {} },
            matchMedia: () => ({ matches: false })
          },
          currentSettings: {
            spikeGuard: { enabled: true, autoArmOnOpenTrade: true, sizeMultiplier: 2.0, lookbackBars: 14, speedWindowSec: 15, pullbackPct: 10, showChartPill: true, showTriggerLine: true },
            autoTrail: { enabled: false, showAtButton: true },
            chartPriceAlerts: []
          },
          ictSessionsCanvas: targetCanvas,
          latestChartMarketPrice: 51406,
          latestAutoTrailChartBars: baselineBars,
          latestAutoTrailBarIntervalSec: 60,
          activeTradingAccount: { firmId: 'hypernova', accountId: 'A17', accountLabel: 'A17' },
          liveHypernovaPositions: [{
            symbol: 'BTC',
            side: 'short',
            entryPrice: 51806,
            markPrice: 51435,
            sizeQty: 0.18283,
            notionalUsd: 9383.67,
            unrealizedPnl: 61.69,
            tpPrice: null,
            slPrice: 51916,
            breachPrice: 52884,
            source: 'dom'
          }],
          liveHypernovaOrderTicketBreach: null,
          hypernovaManualTpSlBySymbol: {},
          mfpCachedChartTpSlBySymbol: {},
          activeHypernovaDrag: null,
          activePriceAlertDrag: null,
          latestHypernovaVisualPillRects: [],
          latestHypernovaYToPriceFn: null,
          latestHypernovaCanvasEl: null,
          latestHypernovaPaneRect: null,
          latestHypernovaSymbolKey: '',
          latestHypernovaMainSeries: null,
          latestHypernovaTickSize: 0.1,
          hypernovaOverlayEls: { entry: null, tp: null, sl: null },
          hypernovaPriceAlertEls: new Map(),
          prevChartPriceForAlertsByKey: new Map(),
          chartPriceAlertRuntimeById: new Map(),
          mobileTradeTabExpanded: { entry: false, tp: false, sl: false },
          isHypernovaMainWorldHost: () => true,
          getChartVisualsMainWorldFirmId: () => 'hypernova',
          getAutoTrailMainWorldFirmId: () => 'hypernova',
          isAutoTrailSupportedMainWorldHost: () => true,
          getHypernovaVisualsConfig: () => ({
            enabled: true,
            positionOverlayEnabled: true,
            tpSlBoxesEnabled: true,
            reverseButtonEnabled: true,
            tradeBoxesFontSize: 11,
            mobileTradeBoxesFontSize: 12,
            tradeLineStyle: 'solid',
            tradeLineWidth: 1.5,
            currentPriceLineEnabled: true,
            currentPriceColor: '#38bdf8',
            currentPriceShowLabel: true,
            currentPriceShowPrice: true,
            currentPriceText: 'Current Price',
            currentPriceFontSize: 11,
            currentPriceLabelAlign: 'right',
            breachPriceLineEnabled: true,
            breachTradeLineEnabled: true,
            priceAlertsEnabled: true
          }),
          getAutoTrailConfig: () => ({ enabled: false, showAtButton: true, showPreviewLine: true }),
          hasPersistedAutoTrailForPosition: () => false,
          runAutoTrailForActivePosition: () => null,
          clearAutoTrailStateForSymbol: () => {},
          makeAutoTrailPositionKey: (p) => `${p.symbol}:${p.side}:${p.entryPrice}`,
          resolveAutoTrailTickSize: () => 0.1,
          syncHypernovaNativeCurrentPriceLine: () => {},
          restoreHypernovaNativeCurrentPriceLine: () => {},
          removeHypernovaPriceAlertWidgets: () => {},
          hypernovaHexToRgba: (hex) => hex,
          scheduleIctSessionsRender: () => {}
        };

        vm.runInNewContext(
          `${visualsBlock}
           ${spikeBlock}
           this.renderHypernovaChartVisuals = renderHypernovaChartVisuals;
           this.EMPTY_NATIVE_LINE_RENDERER = EMPTY_NATIVE_LINE_RENDERER;`,
          regCtx
        );

        // Execute renderHypernovaChartVisuals with Spike Guard ENABLED on BTC short ($51,806 entry / $51,916 SL)
        regCtx.renderHypernovaChartVisuals(mockCanvasCtx, targetCanvas, 'BTC/USD', mockModel, {}, priceToY, yToPrice, 1100, 600);

        const mountedIds = paneParent.children.map(c => c.id);
        assert.ok(mountedIds.includes('vest-cortex-spike-guard-pill'), 'Spike Guard pill must mount without crashing');
        assert.ok(mountedIds.includes('vest-hn-position-box'), 'Cortex Position Entry box must render even when Spike Guard is enabled');
        assert.ok(mountedIds.includes('vest-hn-sl-box'), 'Cortex SL box must render even when Spike Guard is enabled');
        assert.strictEqual(strokeLines.length >= 2, true, 'Must draw BOTH Entry and SL horizontal lines across chart canvas');
        assert.strictEqual(posPv.renderer(), regCtx.EMPTY_NATIVE_LINE_RENDERER, 'Native Position line must be suppressed after Cortex renders Entry box');
        assert.strictEqual(slPv.renderer(), regCtx.EMPTY_NATIVE_LINE_RENDERER, 'Native SL line must be suppressed after Cortex renders SL box');

        // Defense-in-depth: if priceToY fails (returns null) so Cortex cannot draw lines, native lines MUST immediately un-suppress!
        regCtx.renderHypernovaChartVisuals(mockCanvasCtx, targetCanvas, 'BTC/USD', mockModel, {}, () => null, yToPrice, 1100, 600);
        assert.strictEqual(posPv.renderer(), origPosRenderer, 'Native Position line must auto-restore if Cortex cannot draw coordinates');
        assert.strictEqual(slPv.renderer(), origSlRenderer, 'Native SL line must auto-restore if Cortex cannot draw coordinates');
        assert.ok(updateViewsCalls >= 2, 'Model views must refresh when suppression state changes');
        console.log('✓ Regression verified: Hypernova Entry/TP/SL & Spike Guard render together on refresh + native lines never stuck hidden');
      }

      // 20. Regression: X'ing TP or SL removes it immediately and NEVER resurrects after 3.5s / tab switch until refresh
      {
        // 20a. Isolated World: getMergedVenueOpenPositions() must NOT resurrect cleared SL/TP from lastKnownDomPositions or lastApiCapturedPositions
        const mergeStart = isolatedSrc.indexOf('function clearCachedVenuePositionTpSl(');
        const mergeEnd = isolatedSrc.indexOf('let observedHypernovaBreachEl =', mergeStart);
        assert.ok(mergeStart !== -1 && mergeEnd > mergeStart, 'Must locate clearCachedVenuePositionTpSl & getMergedVenueOpenPositions');
        const mergeBlock = isolatedSrc.slice(mergeStart, mergeEnd);

        let mockDomTableState = {
          foundTable: true,
          positions: [{
            symbol: 'BTC', side: 'short', entryPrice: 51460, markPrice: 51668,
            sizeQty: 0.00097, notionalUsd: 50.12, breachPrice: 54373,
            tpPrice: null, slPrice: 51900, tpSlAuthoritative: true, tpSlBusy: false, priceDecimals: 1
          }]
        };
        const mergeCtx = {
          Set, Map, Array, Number, Boolean, String, Date,
          lastKnownDomPositions: [],
          lastApiCapturedPositions: [{
            symbol: 'BTC', side: 'short', entryPrice: 51460, markPrice: 51668,
            tpPrice: 50500, slPrice: 51900, breachPrice: 54373
          }],
          lastApiPositionsCapturedAt: Date.now(),
          trackedHypernovaPositionsForAlerts: new Map([['BTC', { symbol: 'BTC', tpPrice: 50500, slPrice: 51900 }]]),
          normalizeHypernovaBaseSymbol: (s) => String(s || '').replace(/\/USD$/i, '').toUpperCase(),
          scrapeVenueOpenPositionsWithMeta: () => mockDomTableState,
          ensureHypernovaPositionsTableObserver: () => {},
          getChartVisualsHostFirmId: () => 'hypernova',
          isCurrentChartOrderTicketFlat: () => false,
          getCurrentTopChartSymbolForFlatCheck: () => 'BTC',
          document: { querySelectorAll: () => [] }
        };
        vm.runInNewContext(
          `${mergeBlock}
           this.clearCachedVenuePositionTpSl = clearCachedVenuePositionTpSl;
           this.getMergedVenueOpenPositions = getMergedVenueOpenPositions;
           this.getState = () => ({ lastKnownDomPositions, lastApiCapturedPositions, tracked: trackedHypernovaPositionsForAlerts.get('BTC') });`,
          mergeCtx
        );

        // Tick 1: SL $51,900 is present, TP is "--" -> authoritative DOM says tpPrice=null, slPrice=51900
        const t1 = mergeCtx.getMergedVenueOpenPositions();
        assert.strictEqual(t1[0].tpPrice, null, 'Authoritative DOM "--" for TP must NOT resurrect stale API TP $50,500');
        assert.strictEqual(t1[0].slPrice, 51900, 'Live SL $51,900 must be preserved');

        // Tick 2: User X's SL -> Hypernova Positions table updates to "-- / --" (tpPrice=null, slPrice=null, tpSlAuthoritative=true)
        mockDomTableState = {
          foundTable: true,
          positions: [{
            symbol: 'BTC', side: 'short', entryPrice: 51460, markPrice: 51668,
            sizeQty: 0.00097, notionalUsd: 50.12, breachPrice: 54373,
            tpPrice: null, slPrice: null, tpSlAuthoritative: true, tpSlBusy: false, priceDecimals: 1
          }]
        };
        const t2 = mergeCtx.getMergedVenueOpenPositions();
        assert.strictEqual(t2[0].slPrice, null, 'Authoritative DOM "-- / --" MUST clear SL to null (never resurrect prev $51,900!)');
        assert.strictEqual(mergeCtx.getState().lastKnownDomPositions[0].slPrice, null, 'lastKnownDomPositions must drop cleared SL');
        assert.strictEqual(mergeCtx.getState().lastApiCapturedPositions[0].slPrice, null, 'lastApiCapturedPositions must drop cleared SL so tab switching never resurrects it');

        // Tick 3: User switches to Open Orders tab (foundTable=false) -> cached fallback MUST STILL have slPrice=null!
        mockDomTableState = { foundTable: false, positions: [] };
        const t3 = mergeCtx.getMergedVenueOpenPositions();
        assert.strictEqual(t3[0].slPrice, null, 'Switching to Open Orders tab must NOT resurrect cleared SL');

        // Tick 4: clearCachedVenuePositionTpSl immediately wipes all 3 caches even before table updates
        mergeCtx.lastKnownDomPositions = [{ symbol: 'BTC', slPrice: 51900, tpPrice: 50500 }];
        mergeCtx.lastApiCapturedPositions = [{ symbol: 'BTC', slPrice: 51900, tpPrice: 50500 }];
        mergeCtx.clearCachedVenuePositionTpSl('BTC/USD', 'sl');
        const st4 = mergeCtx.getState();
        assert.strictEqual(st4.lastKnownDomPositions[0].slPrice, null);
        assert.strictEqual(st4.lastApiCapturedPositions[0].slPrice, null);
        assert.strictEqual(st4.tracked.slPrice, null);
        assert.strictEqual(st4.lastKnownDomPositions[0].tpPrice, 50500, 'Clearing SL must NOT touch TP');

        // 20b. Main World: resolveActiveHypernovaPosition() respects authoritative DOM "-- / --" AND live native lines on Open Orders tab
        const resStart = mainSrc.indexOf('function resolveActiveHypernovaPosition(');
        const resEnd = mainSrc.indexOf('function resolveActiveHypernovaBreachPrice(', resStart);
        assert.ok(resStart !== -1 && resEnd > resStart, 'Must locate resolveActiveHypernovaPosition');
        const resBlock = mainSrc.slice(resStart, resEnd);

        let mockNativeLines = {
          position: { entryPrice: 51460, side: 'short', sizeQty: 0.00097 },
          tpLine: null,
          slLine: { price: 51900 },
          positionLines: [], tpLines: [], slLines: []
        };
        const resCtx = {
          Array, Number, Boolean, String, Math, Date,
          liveHypernovaPositions: [{
            symbol: 'BTC', side: 'short', entryPrice: 51460, sizeQty: 0.00097,
            source: 'dom', tpPrice: null, slPrice: null, tpSlAuthoritative: true, tpSlBusy: false
          }],
          hypernovaManualTpSlBySymbol: {},
          mfpCachedChartTpSlBySymbol: {},
          normalizeHypernovaMainSymbol: (s) => String(s || '').replace(/\/USD$/i, '').toUpperCase(),
          extractNativeHypernovaChartLines: () => mockNativeLines,
          extractMfpDomChartPositionInfo: () => null,
          computeLiveHypernovaUnrealizedPnl: () => -0.20,
          getChartVisualsMainWorldFirmId: () => 'hypernova'
        };
        vm.runInNewContext(`${resBlock}\nthis.resolveActiveHypernovaPosition = resolveActiveHypernovaPosition;`, resCtx);

        // Even if TradingView still has a stale native SL line at $51,900, authoritative DOM "-- / --" MUST win!
        const pAuth = resCtx.resolveActiveHypernovaPosition('BTC/USD', {}, 51668);
        assert.strictEqual(pAuth.slPrice, null, 'Authoritative DOM "-- / --" must prevent stale native SL line from resurrecting box');

        // User is on Open Orders tab (source: 'cached' still has old 51900) and X'd SL there -> Hypernova native slLine is null -> MUST clear!
        resCtx.liveHypernovaPositions = [{
          symbol: 'BTC', side: 'short', entryPrice: 51460, sizeQty: 0.00097,
          source: 'cached', tpPrice: null, slPrice: 51900, tpSlAuthoritative: true, tpSlBusy: false
        }];
        mockNativeLines = {
          position: { entryPrice: 51460, side: 'short', sizeQty: 0.00097 },
          tpLine: null,
          slLine: null,
          positionLines: [], tpLines: [], slLines: []
        };
        const pCachedCleared = resCtx.resolveActiveHypernovaPosition('BTC/USD', {}, 51668);
        assert.strictEqual(pCachedCleared.slPrice, null, 'Live Hypernova nativeLines (slLine=null) must override stale cached DOM SL on Open Orders tab');

        // Verify clearBtn.onclick always posts VEST_TV_HYPERNOVA_CLEAR_TP_SL (including cacheOnly: true when nativeCancel succeeds) and calls removeHypernovaOverlayWidgets
        assert.strictEqual(mainSrc.includes('cacheOnly: Boolean(cancelledNative)'), true, 'clearBtn.onclick must notify isolated world to clear caches even when nativeCancel succeeds');
        assert.strictEqual(mainSrc.includes('removeHypernovaOverlayWidgets(kind);'), true, 'clearBtn.onclick must remove TP/SL overlay widget immediately on click');

        console.log('✓ Regression verified: X-cancelled TP/SL disappears immediately and NEVER resurrects from DOM/API/native caches');
      }

      // 21. Regression: Cross-instrument isolation + TradingView JSON symbol unwrapping (Entry/TP/SL pills must NEVER vanish!)
      {
        const normSymStart = mainSrc.indexOf('function normalizeHypernovaMainSymbol(raw)');
        const normSymEnd = mainSrc.indexOf('function formatHypernovaDisplayPrice(', normSymStart);
        const resStart = mainSrc.indexOf('function resolveActiveHypernovaPosition(');
        const resEnd = mainSrc.indexOf('function ensureHypernovaVisualStyles(', resStart);
        assert.ok(normSymStart !== -1 && resStart !== -1 && resEnd > resStart, 'Must locate normalizeHypernovaMainSymbol & resolveActiveHypernovaPosition');
        const normSymBlock = mainSrc.slice(normSymStart, normSymEnd);
        const resBlock = mainSrc.slice(resStart, resEnd);

        const symKeyStart = mainSrc.indexOf('function unwrapTvRawSymbol(');
        const symKeyEnd = mainSrc.indexOf('function extractSeriesBarsFromModel(', symKeyStart);
        const getKeyStart = mainSrc.indexOf('function getCurrentChartSymbolKey(');
        const getKeyEnd = mainSrc.indexOf('function getCurrentChartResolutionKey(', getKeyStart);
        assert.ok(symKeyStart !== -1 && getKeyStart !== -1);

        let mockNative = {
          position: { entryPrice: 51948, side: 'long', sizeQty: 0.00048 },
          tpLine: null,
          slLine: { price: 51756 },
          positionLines: [{ entryPrice: 51948 }],
          tpLines: [],
          slLines: [{ price: 51756 }]
        };
        const isoCtx = {
          Array, Number, Boolean, String, Math, Date, JSON,
          lastPositionsDomAuthoritativeMain: true,
          previousChartNormalizedSymbol: '',
          lastChartSymbolSwitchAt: 0,
          latestChartMarketPrice: 2500, // Currently viewing ETH @ $2,500
          liveHypernovaPositions: [{
            symbol: 'BTC', side: 'long', entryPrice: 51948, sizeQty: 0.00048,
            source: 'dom', tpPrice: null, slPrice: 51756, breachPrice: 49947, tpSlAuthoritative: true
          }],
          liveHypernovaOrderTicketBreach: { symbol: '', price: 49947, decimals: 0 },
          hypernovaManualTpSlBySymbol: {},
          mfpCachedChartTpSlBySymbol: {},
          activeChart: { symbol: () => 'BTC/USD' }, // Stale activeChart still reporting BTC!
          cachedSessionsChartModel: null,
          lastTrackedInstrument: 'BTC/USD',
          getInternalChartModel: () => null,
          findMainSeriesFromModel: () => null,
          extractNativeHypernovaChartLines: () => ({
            ...mockNative,
            position: mockNative.position ? { ...mockNative.position } : null,
            tpLine: mockNative.tpLine ? { ...mockNative.tpLine } : null,
            slLine: mockNative.slLine ? { ...mockNative.slLine } : null
          }),
          extractMfpDomChartPositionInfo: () => null,
          computeLiveHypernovaUnrealizedPnl: () => 0.10,
          getChartVisualsMainWorldFirmId: () => 'hypernova'
        };
        vm.runInNewContext(
          `${normSymBlock}
           ${resBlock}
           ${mainSrc.slice(symKeyStart, symKeyEnd)}
           ${mainSrc.slice(getKeyStart, getKeyEnd)}
           this.normalizeHypernovaMainSymbol = normalizeHypernovaMainSymbol;
           this.resolveActiveHypernovaPosition = resolveActiveHypernovaPosition;
           this.resolveActiveHypernovaBreachPrice = resolveActiveHypernovaBreachPrice;
           this.resolveActiveHypernovaBreachTradePrice = resolveActiveHypernovaBreachTradePrice;
           this.getCurrentChartSymbolKey = getCurrentChartSymbolKey;`,
          isoCtx
        );

        // 21a. TradingView JSON-encoded mainSeries.symbol() MUST unwrap cleanly (never produce "24X7" or ""!)
        assert.strictEqual(isoCtx.normalizeHypernovaMainSymbol('={"symbol":"BTC","session":"24x7"}'), 'BTC', 'Must unwrap TradingView JSON symbol with trailing session');
        assert.strictEqual(isoCtx.normalizeHypernovaMainSymbol('={"symbol":"Hypernova:BTC","currency-id":"USD"}'), 'BTC', 'Must unwrap TradingView JSON symbol with exchange prefix & currency-id');
        assert.strictEqual(isoCtx.normalizeHypernovaMainSymbol('={"adjustment":"splits","session":"regular","symbol":"NVDA-USD-PERP"}'), 'NVDA', 'Must unwrap TradingView JSON symbol for NVDA-USD-PERP');

        // getCurrentChartSymbolKey(liveMainSeries) must prefer symbolInfo().ticker/name AND unwrap JSON mainSeries.symbol()
        const tvJsonSeriesWithInfo = {
          symbol: () => '={"symbol":"Hypernova:BTC","currency-id":"USD"}',
          symbolInfo: () => ({ ticker: 'ETH/USD', name: 'ETH/USD' })
        };
        assert.strictEqual(isoCtx.getCurrentChartSymbolKey(tvJsonSeriesWithInfo, null), 'ETH/USD', 'Must prefer clean resolved symbolInfo() over raw mainSeries.symbol()');
        const tvJsonSeriesNoInfo = { symbol: () => '={"symbol":"Hypernova:BTC","session":"24x7"}' };
        assert.strictEqual(isoCtx.getCurrentChartSymbolKey(tvJsonSeriesNoInfo, null), 'HYPERNOVA:BTC', 'Must unwrap raw TradingView JSON symbol cleanly');
        const ethSeries = { symbol: () => 'ETH/USD' };
        assert.strictEqual(isoCtx.getCurrentChartSymbolKey(ethSeries, null), 'ETH/USD', 'Must use rendered mainSeries symbol (ETH) instead of stale activeChart (BTC)');

        // 21b. On ETH @ $2,500 with stale BTC native lines ($51,948 / SL $51,756) still lingering in TradingView model -> MUST return null!
        const ethWithLeakedBtc = isoCtx.resolveActiveHypernovaPosition('ETH/USD', {}, 2500);
        assert.strictEqual(ethWithLeakedBtc, null, 'Leaked BTC native lines ($51,948 / $51,756) MUST NOT render on ETH ($2,500) chart');

        // 21c. Even if symbolKey lagged 1 frame as stale "BTC/USD" while candles are already ETH @ $2,500 -> price-scale guard MUST reject BTC DOM & native lines!
        const staleSymOnEth = isoCtx.resolveActiveHypernovaPosition('BTC/USD', {}, 2500);
        assert.strictEqual(staleSymOnEth, null, 'BTC ($51,948) DOM/native lines MUST NOT render when chart livePrice is $2,500 (ETH)');

        // 21d. Similar-priced instruments immediately after a genuine switch (SOL -> NVDA) -> MUST reject leaked SOL native line!
        isoCtx.latestChartMarketPrice = 144;
        isoCtx.previousChartNormalizedSymbol = 'SOL';
        isoCtx.lastChartSymbolSwitchAt = Date.now();
        isoCtx.liveHypernovaPositions = [{
          symbol: 'SOL', side: 'long', entryPrice: 145.0, sizeQty: 1,
          source: 'dom', tpPrice: null, slPrice: 142.0, tpSlAuthoritative: true
        }];
        mockNative = {
          position: { entryPrice: 145.0, side: 'long', sizeQty: 1 },
          tpLine: null,
          slLine: { price: 142.0 },
          positionLines: [{ entryPrice: 145.0 }],
          tpLines: [],
          slLines: [{ price: 142.0 }]
        };
        const nvdaWithLeakedSol = isoCtx.resolveActiveHypernovaPosition('NVDA/USD', {}, 144);
        assert.strictEqual(nvdaWithLeakedSol, null, 'Recent SOL -> NVDA switch must reject leaked SOL native line on similar-priced NVDA chart');

        // 21d-2. Steady-state symbol alias (e.g. Positions table says "KPEPE", chart says "PEPE", NO recent switch) -> MUST KEEP Entry/TP/SL pills alive!
        isoCtx.previousChartNormalizedSymbol = '';
        isoCtx.lastChartSymbolSwitchAt = 0;
        isoCtx.latestChartMarketPrice = 0.0085;
        isoCtx.liveHypernovaPositions = [{
          symbol: 'KPEPE', side: 'long', entryPrice: 0.0084, sizeQty: 1000,
          source: 'dom', tpPrice: 0.0092, slPrice: 0.0080, tpSlAuthoritative: true
        }];
        mockNative = {
          position: { entryPrice: 0.0084, side: 'long', sizeQty: 1000 },
          tpLine: { price: 0.0092 },
          slLine: { price: 0.0080 },
          positionLines: [{ entryPrice: 0.0084 }],
          tpLines: [{ price: 0.0092 }],
          slLines: [{ price: 0.0080 }]
        };
        const aliasPos = isoCtx.resolveActiveHypernovaPosition('PEPE/USD', {}, 0.0085);
        assert.ok(aliasPos, 'Steady-state symbol alias (KPEPE vs PEPE) must NEVER kill real Entry/TP/SL pills');
        assert.strictEqual(aliasPos.entryPrice, 0.0084);
        assert.strictEqual(aliasPos.tpPrice, 0.0092);
        assert.strictEqual(aliasPos.slPrice, 0.0080);

        // 21e. BTC Breach Price ($49,947) with empty ticketSym MUST NOT bleed onto ETH ($2,500) chart!
        isoCtx.latestChartMarketPrice = 2500;
        const leakedBreach = isoCtx.resolveActiveHypernovaBreachPrice('ETH/USD', null);
        assert.strictEqual(leakedBreach, null, 'BTC Breach Price ($49,947) must NEVER render on ETH ($2,500) chart even if ticketSym is empty');

        // 21f. Legitimate BTC position on BTC @ $52,231 (even with TradingView JSON symbolKey!) MUST resolve with exact entry, TP & SL!
        isoCtx.latestChartMarketPrice = 52231;
        isoCtx.liveHypernovaPositions = [{
          symbol: 'BTC', side: 'long', entryPrice: 51948, sizeQty: 0.00048,
          source: 'dom', tpPrice: 53000, slPrice: 51756, breachPrice: 49947, tpSlAuthoritative: true
        }];
        mockNative = {
          position: { entryPrice: 51948, side: 'long', sizeQty: 0.00048 },
          tpLine: { price: 53000 },
          slLine: { price: 51756 },
          positionLines: [{ entryPrice: 51948 }],
          tpLines: [{ price: 53000 }],
          slLines: [{ price: 51756 }]
        };
        const realBtc = isoCtx.resolveActiveHypernovaPosition('={"symbol":"Hypernova:BTC","session":"24x7"}', {}, 52231);
        assert.ok(realBtc, 'Real BTC position with TradingView JSON symbolKey must resolve normally');
        assert.strictEqual(realBtc.symbol, 'BTC');
        assert.strictEqual(realBtc.entryPrice, 51948);
        assert.strictEqual(realBtc.tpPrice, 53000);
        assert.strictEqual(realBtc.slPrice, 51756);

        // 21g. Verify handleInstrumentOrChartSwitch ONLY wipes trade overlays on isGenuineSymbolChange (NOT interval_changed!) and requests state resync
        const swStart = mainSrc.indexOf('function handleInstrumentOrChartSwitch(');
        const swEnd = mainSrc.indexOf('function attachDirectScaleListeners(', swStart);
        const swBlock = mainSrc.slice(swStart, swEnd);
        const idxGenuine = swBlock.indexOf('if (isGenuineSymbolChange)');
        const idxRemove = swBlock.indexOf('removeHypernovaOverlayWidgets();');
        assert.ok(idxGenuine !== -1 && idxRemove > idxGenuine, 'removeHypernovaOverlayWidgets() must be gated inside if (isGenuineSymbolChange) so timeframe switches never wipe pills');
        assert.strictEqual(swBlock.includes("type: 'VEST_TV_REQUEST_STATE_RESYNC'"), true, 'Genuine symbol switch must request immediate state resync from isolated world');

        console.log('✓ Regression verified: TradingView JSON symbols unwrap cleanly, real Entry/TP/SL pills stay intact, and BTC lines never leak onto other instruments');
      }

      console.log('All Hypernova Chart Visuals tests passed!');
    });
  }).catch(err => {
    console.error(err);
    process.exit(1);
  });
}
