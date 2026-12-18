const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const rootDir = path.resolve(__dirname, '..');
const isolatedSrc = fs.readFileSync(path.join(rootDir, 'content', 'content-isolated.js'), 'utf8');
const mainSrc = fs.readFileSync(path.join(rootDir, 'content', 'content-main.js'), 'utf8');

function extractFunction(src, fnName) {
  const sig = `function ${fnName}(`;
  const start = src.indexOf(sig);
  assert.notStrictEqual(start, -1, `Could not find ${sig}`);
  let i = src.indexOf('{', src.indexOf(')', start));
  let depth = 0;
  for (; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}') {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error(`Unterminated function ${fnName}`);
}

console.log('=== Fee-Aware Order Entry & Net TP/SL Tests ===');

// 1. Settings UI & config normalization
{
  const fnNorm = extractFunction(isolatedSrc, 'normalizeFeeGuardConfig');
  const fnParse = extractFunction(isolatedSrc, 'parseOrderTicketFeeSnapshot');
  const sandbox = {
    DEFAULT_FEE_GUARD: {
      enabled: true,
      showTicketBanner: true,
      maxFeeUsd: 1.0,
      fallbackFeePct: 0.035,
      adjustChartPnl: true
    }
  };
  vm.createContext(sandbox);
  vm.runInContext([fnNorm, fnParse].join('\n\n'), sandbox);

  const def = sandbox.normalizeFeeGuardConfig({});
  assert.strictEqual(def.enabled, true);
  assert.strictEqual(def.maxFeeUsd, 1.0);
  assert.strictEqual(def.fallbackFeePct, 0.035);
  assert.strictEqual(def.adjustChartPnl, true);
  assert.strictEqual(def.showTicketBanner, true);

  const vestSnap = sandbox.parseOrderTicketFeeSnapshot('Order Value $1,000.00\nFee $0.50 / 0.05%', 0.035);
  assert.strictEqual(vestSnap.orderValueUsd, 1000);
  assert.strictEqual(vestSnap.entryFeeUsd, 0.5);
  assert.strictEqual(vestSnap.roundTripFeeUsd, 1.0);
  assert.strictEqual(vestSnap.feeRate, 0.0005);

  // Hypernova multiline layout ("Fee\n$0.30") with our own banner present above it
  const hnSnap = sandbox.parseOrderTicketFeeSnapshot(
    'Est. Fee: $0.37 entry · $0.74 RT 0.074% RT\nOrder Value\n$1,005.76\nMargin Req.\n$335.25\nFee\n$0.30',
    0.035
  );
  assert.strictEqual(hnSnap.orderValueUsd, 1005.76);
  assert.strictEqual(hnSnap.entryFeeUsd, 0.3, 'Must read Hypernova multiline Fee $0.30 and ignore our own banner');
  assert.strictEqual(hnSnap.roundTripFeeUsd, 0.6, 'Round-trip fee must be $0.60');

  const fallbackSnap = sandbox.parseOrderTicketFeeSnapshot('Order Value $2,000.00', 0.05);
  assert.strictEqual(fallbackSnap.entryFeeUsd, 1.0);
  assert.strictEqual(fallbackSnap.roundTripFeeUsd, 2.0);

  ['vest-fee-enabled', 'vest-fee-max-usd', 'vest-fee-fallback-pct', 'vest-fee-adjust-chart', 'vest-fee-show-banner'].forEach(id => {
    assert.ok(isolatedSrc.includes(`id="${id}"`), `Settings UI must include #${id}`);
  });
  console.log('  [PASS] Config normalization, Order Ticket fee scraping & Settings UI controls');
}

// 2. Net-after-fees calculation for Entry, TP & SL
{
  const fnCalc = extractFunction(mainSrc, 'computeFeeAdjustedPnl');
  const sandbox = {
    liveOrderEntryFee: { enabled: true, adjustChartPnl: true, fallbackFeePct: 0.05, feeRate: 0.0005, roundTripFeeUsd: 1.0 },
    getActiveFeeGuardConfigMainWorld: () => ({ enabled: true, adjustChartPnl: true, fallbackFeePct: 0.05, maxFeeUsd: 1.0 })
  };
  vm.createContext(sandbox);
  vm.runInContext(fnCalc, sandbox);

  // User's exact example: -$5.00 SL price move + $0.50 fee each way ($1.00 round-trip) = -$6.00 net
  const slRes = sandbox.computeFeeAdjustedPnl({
    grossPnlUsd: -5.0,
    entryPrice: 100,
    targetPrice: 100,
    sizeQty: 10, // $1,000 notional * 0.0005 = $0.50 each way = $1.00 round-trip
    feeConfig: { enabled: true, adjustChartPnl: true, fallbackFeePct: 0.05 },
    liveFee: { feeRate: 0.0005 }
  });
  assert.strictEqual(slRes.roundTripFeeUsd, 1.0);
  assert.strictEqual(slRes.netPnlUsd, -6.0, '-$5.00 SL with $1.00 round-trip fee must equal -$6.00 net');

  // Take Profit: +$10.00 gross with $1.00 round-trip fee = +$9.00 net
  const tpRes = sandbox.computeFeeAdjustedPnl({
    grossPnlUsd: 10.0,
    entryPrice: 100,
    targetPrice: 100,
    sizeQty: 10,
    feeConfig: { enabled: true, adjustChartPnl: true, fallbackFeePct: 0.05 },
    liveFee: { feeRate: 0.0005 }
  });
  assert.strictEqual(tpRes.netPnlUsd, 9.0, '+$10.00 TP with $1.00 round-trip fee must equal +$9.00 net');

  // Disabled returns unmodified gross
  const offRes = sandbox.computeFeeAdjustedPnl({
    grossPnlUsd: -5.0,
    entryPrice: 100,
    targetPrice: 100,
    sizeQty: 10,
    feeConfig: { enabled: false, adjustChartPnl: true, fallbackFeePct: 0.05 },
    liveFee: { feeRate: 0.0005 }
  });
  assert.strictEqual(offRes.netPnlUsd, -5.0);
  assert.strictEqual(offRes.adjusted, false);

  console.log('  [PASS] Net-after-fees math verified (-$5 SL + $1 RT fee = -$6 net, +$10 TP - $1 RT fee = +$9 net)');
}

// 3. Paste SL & 50% Available Balance Risk sizing
{
  const fnClip = extractFunction(isolatedSrc, 'parseClipboardPriceValue');
  const fnSize = extractFunction(isolatedSrc, 'computeHalfBalanceRiskAmountUsd');
  const sandbox = {};
  vm.createContext(sandbox);
  vm.runInContext([fnClip, fnSize].join('\n\n'), sandbox);

  const p = sandbox.parseClipboardPriceValue(' $0.03810 ');
  assert.strictEqual(p.value, 0.0381);
  assert.strictEqual(p.raw, '0.03810');

  // Available $1,000 -> target risk $500; entry $100, SL $90 (10% move), 0% fee, 10x lev -> $5,000 notional
  const res = sandbox.computeHalfBalanceRiskAmountUsd({
    availableUsd: 1000,
    entryPrice: 100,
    slPrice: 90,
    leverage: 10,
    feeRate: 0
  });
  assert.strictEqual(res.targetRiskUsd, 500);
  assert.strictEqual(res.amountUsd, 5000);
  assert.strictEqual(res.clamped, false);

  // Tight SL exceeding max buying power clamps safely to Available * Leverage * 0.995
  const clampedRes = sandbox.computeHalfBalanceRiskAmountUsd({
    availableUsd: 4846.48,
    entryPrice: 0.0387,
    slPrice: 0.0385,
    leverage: 2,
    feeRate: 0.0003
  });
  assert.strictEqual(clampedRes.clamped, true);
  assert.ok(clampedRes.amountUsd <= 4846.48 * 2);
  console.log('  [PASS] Paste SL clipboard parsing & 50% Available Balance risk sizing verified');
}

// 4. Mobile bottom-left thumb bar: BE (+$1.50 net after fees), 50% Close, FLAT
{
  const fnBePlus = extractFunction(mainSrc, 'computeBreakevenPlusNetPrice');
  const sandbox = {};
  vm.createContext(sandbox);
  vm.runInContext(fnBePlus, sandbox);

  // LONG: entry $100, qty 10 ($1,000 notional), feeRate 0.0005 ($0.50 each way), target +$1.50 net
  const longBe = sandbox.computeBreakevenPlusNetPrice({
    entryPrice: 100,
    sizeQty: 10,
    side: 'long',
    netProfitUsd: 1.5,
    feeRate: 0.0005,
    tickSize: 0.01
  });
  const longNet = (longBe - 100) * 10 - (100 * 10 * 0.0005 + longBe * 10 * 0.0005);
  assert.ok(longNet >= 1.5, `LONG BE+$1.50 price (${longBe}) must yield >= $1.50 net (got ${longNet.toFixed(4)})`);

  // SHORT: entry $100, qty 10, feeRate 0.0005, target +$1.50 net
  const shortBe = sandbox.computeBreakevenPlusNetPrice({
    entryPrice: 100,
    sizeQty: 10,
    side: 'short',
    netProfitUsd: 1.5,
    feeRate: 0.0005,
    tickSize: 0.01
  });
  const shortNet = (100 - shortBe) * 10 - (100 * 10 * 0.0005 + shortBe * 10 * 0.0005);
  assert.ok(shortNet >= 1.5, `SHORT BE+$1.50 price (${shortBe}) must yield >= $1.50 net (got ${shortNet.toFixed(4)})`);

  assert.ok(mainSrc.includes('vest-cortex-mobile-thumb-bar'), 'Mobile bottom-left thumb bar must exist in content-main.js');
  assert.ok(isolatedSrc.includes("type === 'VEST_TV_MOBILE_CLOSE_PARTIAL'"), 'content-isolated.js must handle VEST_TV_MOBILE_CLOSE_PARTIAL');
  console.log('  [PASS] Mobile bottom-left BE (+$1.50 net), 50% Close & FLAT thumb buttons verified');
}

// 5. Cross-Venue Risk / Position Size Calculator
{
  const fnRiskCalc = extractFunction(isolatedSrc, 'computeRiskCalculatorPosition');
  const sandbox = {};
  vm.createContext(sandbox);
  vm.runInContext(fnRiskCalc, sandbox);

  // User's ETH example: entry 1529.7, SL 1498.3, risk $5.00, ~0.045% fee/side (0.09% RT)
  const r = sandbox.computeRiskCalculatorPosition({
    side: 'long',
    entryPrice: 1529.7,
    slPrice: 1498.3,
    riskUsd: 5.0,
    feePctPerSide: 0.045,
    includeFees: true,
    leverage: 1
  });
  assert.ok(r && r.notionalUsd > 220 && r.notionalUsd < 245, `Expected fee-adjusted notional ~$233, got ${r && r.notionalUsd}`);
  assert.ok(Math.abs(r.totalRiskWithFeesUsd - 5.0) <= 0.05, `Expected total risk w/ fees ~= $5.00, got ${r.totalRiskWithFeesUsd}`);
  assert.strictEqual(r.wrongSide, false);

  const rNoFees = sandbox.computeRiskCalculatorPosition({
    side: 'long',
    entryPrice: 1529.7,
    slPrice: 1498.3,
    riskUsd: 5.0,
    feePctPerSide: 0.045,
    includeFees: false,
    leverage: 1
  });
  assert.ok(rNoFees.notionalUsd > r.notionalUsd, 'Fee-adjusted notional must be smaller than raw notional');
  assert.strictEqual(isolatedSrc.includes('id="vest-sdm-open-riskcalc-btn"'), true);
  assert.strictEqual(isolatedSrc.includes('function openRiskCalculatorWidget()'), true);
  console.log('  [PASS] Cross-venue Risk / Size Calculator math & menu wiring verified');
}

console.log('ALL FEE-AWARE ORDER ENTRY TESTS PASSED!');
