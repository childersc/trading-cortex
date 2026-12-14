Trading Cortex v1.1.235 — Fix Concatenated GOAT `TRUMPCORE` / `GOLDXYZ` Symbol Matching

- **Dot-less GOAT Suffix Fix (`v1.1.235`)**:
  - Stripped concatenated `CORE`/`XYZ` suffixes (`TRUMPCORE` → `TRUMP`, `GOLDXYZ` → `GOLD`, `XYZ100XYZ` → `XYZ100`) so `FLAT`, `×` Close, and `Add` TP/SL locate GOAT's Positions row even when TradingView strips dots first.

Trading Cortex v1.1.234 — Fix GOAT `.CORE` / `.XYZ` Symbol Matching (`TRUMP.CORE` → `TRUMP`)

- **GOAT `.CORE` / `.XYZ` / `.HIP3` Suffix Stripping (`v1.1.234`)**:
  - Stripped GOAT's `.CORE` and other dot-suffixes from TradingView ticker names so `TRUMP.CORE` cleanly matches `TRUMP` in GOAT's Positions table for exact `Size`, TP/SL `Add`, and `Close`/`FLAT`.

Trading Cortex v1.1.233 — Bulletproof GOAT Close/TP-SL Row Finder & Instant SL Card Dismiss

- **GOAT `Close` & `Add` Row Finder (`v1.1.233`)**:
  - Added a DOM-agnostic `Close`-button row finder so `FLAT`, `×`, and `Add` TP/SL work reliably on GOAT Funded Perpetuals regardless of table/grid nesting.
- **Instant SL/TP Card Clear (`v1.1.233`)**:
  - Clicking `×` on an unsubmitted/optimistic SL or TP card now clears both normalized and raw symbol keys immediately.

Trading Cortex v1.1.232 — Fix GOAT Flex-Grid Positions Table, TP/SL `Add` & Close

- **GOAT Funded Perpetuals Positions & TP/SL Fix (`v1.1.232`)**:
  - Added flex/grid Positions table detection (`div` rows without `<table>`) and matched GOAT's **`Add`** TP/SL button so setting TP/SL, clicking **`FLAT`** / **`×`**, and reading exact contract `Size` (`0.136 GOLD`, `0.008 XYZ100`) work cleanly on Desktop and Mobile.

Trading Cortex v1.1.231 — Fix GOAT `.xyz` Qty/Fees/Close & Add Vest Bottom-Left Quick Action Bar

- **GOAT Funded Perpetuals Fixes (`v1.1.231`)**:
  - Fixed `XYZ100.xyz` → `XYZ100` symbol matching so GOAT's Positions table (`0.008 XYZ100`) properly binds to the chart — fixing Entry/TP/SL net PnL & fee calculations (including GOAT's `0.0225%` commission) and making both **`FLAT`** and **`×`** close buttons work reliably.
- **Vest Markets Bottom-Left Action Bar (`v1.1.231`)**:
  - Added the **`BE +$1.50`**, **`50% CLOSE`**, and **`FLAT MKT`** quick action buttons to **Vest Markets** on both Desktop (single-click) and Mobile (double-tap guard).

Trading Cortex v1.1.230 — Added Goat Funded Perpetuals (`trade.goatfundedperpetuals.com/terminal`)

- **Goat Funded Perpetuals Integration (`v1.1.230`)**:
  - Added **Goat Funded Perpetuals** (`https://trade.goatfundedperpetuals.com/terminal`) as a built-in perp firm across Chrome Extension, Chrome Web Store zip, and Safari Mobile Userscript with full Chart Visuals, Workspace Panels, Auto-Trail, Fee-Aware Order Entry, and Hide Marks on Bars support.

Trading Cortex v1.1.229 — Bottom-Left `BE +$1.50`, `50%`, `FLAT` on Desktop & Mobile (Double-Tap Guard on Mobile)

- **All Charts (Desktop & Mobile) (`v1.1.229`)**:
  - The bottom-left 3-button quick action bar (`BE +$1.50`, `50% CLOSE`, `FLAT MKT`) now appears on **both Desktop and Mobile** whenever a position is open.
  - **Mobile Double-Tap Guard**: On Mobile, the first tap arms the button (`TAP 2×` with a gold highlight ring for `2.2s`) and the second tap executes — preventing accidental thumb taps while Desktop remains instant single-click.

Trading Cortex v1.1.228 — Strictly Mobile `Paste SL · 50% Risk` Button Fix

- **Mobile-Only & Reliably Mounted on Mobile Bottom Sheet (`v1.1.228`)**:
  - Removed `📋 Paste SL · 50% Risk` from Desktop and added mobile bottom-sheet detection (`findMobileOrderEntrySheet`) so it appears cleanly inside the mobile Order Entry drawer on iPhone/iPad.

Trading Cortex v1.1.227 — Mobile Bottom-Left Thumb Action Bar (`BE +$1.50`, `50%`, `FLAT`)

- **3 Square Thumb Buttons When a Position Is Open on Mobile (`v1.1.227`)**:
  - Appears at the bottom-left of the chart on mobile whenever you have an open position:
    - **`BE (+$1.50)`**: Moves Stop Loss to lock in **+$1.50 net profit after round-trip fees**.
    - **`50% (CLOSE)`**: Closes 50% of the open position.
    - **`FLAT (MKT)`**: Immediately market-closes 100% of the position.

Trading Cortex v1.1.226 — One-Tap `Paste SL · 50% Risk` Button in Order Entry (Mobile & Desktop)

- **Paste Copied SL & Auto-Size to 50% Available Balance Risk (`v1.1.226`)**:
  - Added a **`📋 Paste SL · 50% Risk`** button right inside the Order Entry panel (Mobile & Desktop) that pastes your clipboard Stop Loss price into the SL field and automatically sizes `Amount (USD)` so your risk equals **50% of your `Available` balance** (clamped safely to max buying power).

Trading Cortex v1.1.225 — Fix Hypernova Multiline Fee Scraping (`$0.30` → `$0.60` RT)

- **Exact Live Exchange Fee Parsing (`v1.1.225`)**:
  - Fixed `parseOrderTicketFeeSnapshot()` to read Hypernova's multiline `Fee\n$0.30` row accurately and ignore Cortex's own fee banner text, so both the Order Entry banner and chart Entry/TP/SL net PnL reflect the exact exchange fee.

Trading Cortex v1.1.224 — Fee-Aware Order Entry, High-Fee Alerts & Net-After-Fees Entry / TP / SL

- **Order Entry Fee Banner & High-Fee Alert (`v1.1.224`)**:
  - Shows live **entry + round-trip fees** directly inside the Order Entry ticket (Desktop & Mobile) and flashes a **`⚠ HIGH FEE`** warning whenever round-trip fees exceed your configured dollar limit (configurable under **Settings → Floor Protection**).
- **Net-After-Fees Entry, Take Profit & Stop Loss on Chart (`v1.1.224`)**:
  - Chart **Entry**, **Take Profit**, **Stop Loss**, and **Order-Ticket TP/SL previews** now account for entry + exit fees automatically so you see your exact take-home profit or true max loss (e.g. a -$5.00 SL move with $1.00 round-trip fees displays **-$6.00 net**).

Trading Cortex v1.1.223 — Fix Missing Long Fail Price

- **Restored Long Fail Price Reliability (`v1.1.223`)**:
  - Fixed single-account `Long` / `Short` fail price scraping being skipped when `Show Prices` wasn't present, and normalized open-position side matching case-insensitively on Desktop and Mobile.

Trading Cortex v1.1.222 — Remove Synthetic Click on `Show Prices` (Fix Cortex Pill & Menu Dismissal)

- **Zero Click-Outside Interference (`v1.1.222`)**:
  - Removed the synthetic `trigger.click()` fallback from `keepVestShowPricesOpen()` so it uses hover events only and can never close the Cortex pill menu, Market Selector, or any other dropdown.

Trading Cortex v1.1.221 — Fix Cortex Pill Menu Closing While Keeping `Show Prices` Open

- **Never Dismiss the Cortex Pill Dropdown (`v1.1.221`)**:
  - `isAnotherUiOverlayOrInputActive()` now also detects `#vest-studio-dropdown-menu`, Cortex settings, and account switcher menus so the Cortex pill dropdown stays open cleanly on both Desktop and Mobile.

Trading Cortex v1.1.220 — Fix Market Selector / Dropdowns Closing While Keeping `Show Prices` Open

- **Never Dismiss Active Menus or Search Boxes (`v1.1.220`)**:
  - `keepVestShowPricesOpen()` now pauses whenever an input/search field is focused or any other dropdown/popover/modal (such as Vest's Market Selector) is open, preventing accidental dismissal on Desktop and Mobile.

Trading Cortex v1.1.219 — Keep Vest `Show Prices` (`Est. Fail / Liq. Prices`) Toggled Open

- **Always-Open Multi-Account Fail Prices (`v1.1.219`)**:
  - Automatically opens Vest's **`Show Prices`** (`Est. Fail / Liq. Prices`) popover on both **Desktop** and **Mobile** and prevents hover-leave/blur from closing it, keeping every account's live fail price visible in the order ticket and continuously synced to the chart.

Trading Cortex v1.1.218 — Position-Side Fail Price Filtering (Desktop & Mobile)

- **Only Show Your Open Position's Fail Price (`v1.1.218`)**:
  - When you are **Long**, Cortex now shows only the **Long** fail price(s); when you are **Short**, it shows only the **Short** fail price(s) — across both single-account and multi-account modes on Desktop and Mobile. When flat, both sides display as before.

Trading Cortex v1.1.217 — Vest Multi-Account Fail Lines Cleanup (Desktop & Mobile)

- **No `Add Stop Loss` on Multi-Account Fail Lines (`v1.1.217`)**:
  - Removed the `Add Stop Loss` button from multi-account fail price lines to keep them clean and compact.
- **No Main Account Fail Price / Combat Zone Cover When Multi-Account Is Selected (`v1.1.217`)**:
  - When multiple accounts are selected on Vest (`Using N Accounts` / `Show Prices`), the main account's fail price and combat zone cover are automatically suppressed on both Desktop and Mobile.

Trading Cortex v1.1.216 — Vest Multi-Account Per-Account Fail Price Lines (Desktop & Mobile)

- **Vest Multi-Account Fail Prices on Chart (`v1.1.216`)**:
  - Updated Vest Markets fail price scraping (Desktop & Mobile) to read Vest's new **`Est. Fail / Liq. Prices`** multi-account breakdown.
  - **Combined Identical Prices**: When two or more accounts share the exact same fail price, they are combined onto a single line showing all affected account numbers (e.g., `Long Fail (130, 128)`).
  - **Red / Blue Offset for Close Lines**: Adjacent fail prices that sit close together automatically alternate between **Red** and **Blue** animated lines & pills so every level stays clearly readable.
  - **Animated Line Only (No Warzone Cover)**: Multi-account fail prices render as clean animated marching-ants lines without the warzone fill cover.

Trading Cortex v1.1.215 — Per-Perp Option to Hide Marks on Bars

- **Hide Marks on Bars Per Perp (`v1.1.215`)**:
  - Added a per-perp **Hide Marks on Bars (Buy/Sell & Event Markers)** toggle under **Settings → Perp Firms → [Perp] → Workspace → Panels & Bars** across **Hypernova**, **Vest Markets**, **My Funded Perps**, **Kalshi Pro**, and custom perp firms.
  - Turning it on/off takes effect live and is stored independently for each perp, hiding Buy/Sell execution & bar marks via TradingView's Chart API, reversible paneView suppression, and DOM CSS without touching order/position lines, drawings, or indicators.

Trading Cortex v1.1.214 — Auto-Trail Direct Bars-Back & Hold Previous Bar High/Low on 15m Sweep

- **Direct Bars-Back Control for Auto-Trail (`v1.1.214`)**:
  - Added a direct **Bars Back (`1–50`)** field right at the top of **Settings → Auto-Trail → By Timeframe Bar Highs & Lows**, staying synced with the per-timeframe grid below.
- **Keep Stop Loss at Previous Bar High / Low Even If Prior 15m Bar Was Taken Out (`v1.1.214`)**:
  - New **Keep SL at Previous Bar High / Low on 15m Sweep** toggle keeps your stop loss anchored at the previous bar's high (Short) or low (Long) across your configured bars-back lookback whenever a previous `15m` bar is taken out, instead of tightening prematurely into the swept bar's close/body.

Trading Cortex v1.1.213 — Clean Breach & Pass Bar Reset on Account Switch

- **No More Lingering Breach / Pass Bars When Switching Accounts (`v1.1.213`)**:
  - Switching accounts on **Hypernova**, **Vest Markets**, **My Funded Perps**, or **Kalshi Pro** (via either Cortex's Quick Account Switcher or the exchange's native switcher) now immediately wipes previous-account Breach/Pass zones, Fail Price lines, cached positions, account metrics, and orphaned overlay layers before hydrating the newly selected account cleanly.
  - Fixed `readAndBroadcastFailPrices()` freezing stale Fail Prices when switching to an account without Fail Prices, added post-switch settle protection and confirmed-flat stale native line suppression, and filtered hidden/destroyed TradingView line sources so previous-account breach bars never remain stuck on the chart.

Trading Cortex v1.1.212 — Working BUY / SELL Slide-Out Tab (Full-Bleed Angled Divider) & Hypernova Chart `×` Close Fix

- **Slide-Out Order Entry Pull-Out Tab Fixed + Full-Bleed Angled Divider (`v1.1.212`)**:
  - Fixed the Left-edge slide-out drawer CSS specificity bug that kept the drawer off-screen when clicking the tab, and added a native `click` fallback + `pointercancel` pull recovery so clicking or pulling the tab works reliably on both Desktop and iPhone Safari.
  - Upgraded the **`BUY / SELL`** edge tab to full-bleed vibrant green on top and full-bleed vibrant red on bottom meeting at a crisp **angled diagonal divider** (no bulky center circle breaking up the color bars).
- **Fixed Hypernova On-Chart Position `×` Close Button (`v1.1.212`)**:
  - Clicking **`×`** on the on-chart Position box now reliably closes live trades on **Hypernova** (Desktop & Mobile): checks actual bound TradingView callbacks, auto-confirms Hypernova's **`Market Close`** confirmation modal (`[data-testid="close-position-modal"]`), and seamlessly falls back to Hypernova's Radix `Close` menu → `.close-position-menu` `Market Close` button without double-toggling the menu.

Trading Cortex v1.1.211 — BUY / SELL Slide-Out Order Entry, Order Entry Color & Opacity, Hypernova Progress Bar & Bottom Range Bar

- **Left (or Right) Slide-Out Order Entry Drawer with Half-Green `BUY` / Half-Red `SELL` Vertical Pull Tab (`v1.1.211`)**:
  - Upgraded the Order Entry pull-out drawer across **Hypernova**, **Vest Markets**, **My Funded Perps**, and **Kalshi Pro** (Desktop & Mobile) to a **Left-Edge Slide-Out** by default (configurable to Left or Right under **Settings → Perp Firms → [Venue] → Workspace → Panels & Bars**).
  - Features a half-green **`BUY`** / half-red **`SELL`** vertical edge tab: pull it out horizontally (or tap) to slide out your Order Entry window, push back (or tap) to tuck it away, and drag vertically to reposition anywhere along the edge.
- **Custom Order Entry Color & Opacity (All Venues — Desktop & Mobile) (`v1.1.211`)**:
  - Customize the Order Entry background color and opacity (`15%–100%`, with automatic frosted glass blur below `100%` and smart dark/light text contrast — including taming bright white mobile sheets like Vest Markets while keeping green Buy / red Sell buttons vibrant).
- **Hide Hypernova Red & Green Account Progress Bar (`v1.1.211`)**:
  - New **Show Account Progress Bar (Red / Green Meter)** toggle under **Settings → Perp Firms → Hypernova → Workspace → Panels & Bars** hides Hypernova's red-to-green equity progress bar on Mobile & Desktop while keeping Cortex's live Top-Bar stats and Breach/Pass zones running smoothly.
- **Hide Very Bottom Chart Range Bar (`Date Range ▾ | UTC | % log auto`) on Mobile & Desktop (`v1.1.211`)**:
  - Strengthened **Show Chart Bottom Range Bar** (`showTvBottomBar`) to reliably catch late-hydrating mobile Safari `blob:` TradingView iframes across all venues.

Trading Cortex v1.1.210 — Hypernova Auto-Close "Search Markets" Menu on Refresh

- **Auto-Close Hypernova's "Search Markets" Popup on Page Refresh (`v1.1.210`)**:
  - Added a new toggle under **Settings → Perp Firms → Hypernova → Workspace → Panels & Bars**: **Auto-Close "Search Markets" Menu on Refresh**.
  - When enabled, automatically dismisses Hypernova's `"Search markets"` overlay whenever you load or refresh the page (on both **Safari Mobile** and **Desktop**), blurs the search field so mobile keyboards don't pop up, and shuts down right after dismissal — while staying completely out of the way whenever you open the market selector manually later.

Trading Cortex v1.1.209 — In-Page Update Center Modal (Zero New Tabs)

- **Update Center Right Over Your Chart (`v1.1.209`)**:
  - Clicking **Update Ready / Dev Update Ready** in the `CORTEX` menu, **Settings → About → Open Update Center**, or **Update Center** in the Chrome toolbar popup now opens a sleek, draggable **in-page Update Center modal** directly over your active trading screen instead of opening a standalone browser tab.
  - Powered securely by the background service worker (`background/service-worker.js`) using your private extension folder handle — streaming live 4-stage deployment progress, file counts, and Sync Console logs right inside the modal while keeping your local folder completely isolated from exchange page origins.
  - Only when Chrome needs a folder pick or one-time write permission confirmation does a compact centered authorization prompt open briefly, resume deployment inside your chart modal automatically, and close itself when finished (tip: pick Chrome's *"Allow on every visit"* once for 100% zero-popup updates).

Trading Cortex v1.1.208 — Desktop Hypernova Quick Account Switcher

- **1-Click Desktop Hypernova Account Switcher (`v1.1.208`)**:
  - Brought Cortex's instant, zero-flash **Quick Account Switcher** (`#vest-desktop-hn-acct-btn`) directly to the desktop version of **Hypernova** (`app.hypernova.xyz`), docked cleanly beside the floating **`CORTEX`** pill (`[ ⋮⋮ CORTEX ▾ ] [ ● A23 ▾ ]`) so it travels wherever you place your Cortex pill.
  - Clicking the pill opens a viewport-aware **Switch Account** popover anchored right beneath it (auto-clamping inside screen edges and flipping above if dragged near the bottom), listing every active Hypernova assessment/funded/demo account with live plan, balance & open PnL details, **`✓ ACTIVE`** indicator, **`↻ Refresh List`**, and **`Open Site Switcher`**.
  - Powered by enhanced Main-World React Fiber discovery (including nested `<bO>`/`<vO>` children and a chronological active-only `tradingAccounts` fallback that excludes failed/closed accounts) for instant 1-click zero-flash switching right on the live chart, with automatic Radix DOM fallback and strict mobile-dock mutual exclusion.

Trading Cortex v1.1.207 — Animated Breach & Pass Zones Across All Prop Firms

- **Animated Neon Breach & Passing Target Zones (`v1.1.207`)**:
  - Upgraded existing **Breach**, **Fail Price**, and **Passing Target** flags across **Vest Markets**, **Hypernova**, **My Funded Perps**, and **Kalshi Pro** with 5 pure GPU-composited CSS/SVG animations:
    - **Marching Ants Neon Glow Lines**: Flowing SVG dashed lines layered over a blurred emerald/crimson glow aura.
    - **Animated Diagonal Hatch Zone Fills**: Translucent green (Passing Target) and red (Account Breach / Fail Price) gradient zones with drifting diagonal barber-pole stripes (auto-flipping direction for LONG vs SHORT trades).
    - **Glass Shimmer Pills with Breathing Neon Aura & Radar Beacon Dots**: Sleek pills (`● 🏆 Passing Target | $134.76 +1.30%`, `● 🛡️ Account Breach | $130.53 -1.89%`) with a diagonal glint sweep every ~3.2s, breathing border glow, live radar ping dot, and matching neon price badges on the right price axis.
  - Preserves Vest Markets' clickable **`Add Stop Loss`** buttons, cleanly replaces plain native exchange breach/pass lines without duplicates, auto-projects live Account Breach & Passing Target levels during open trades, and automatically pauses motion when OS **`prefers-reduced-motion`** is enabled (plus quick toggles in **Settings → Prop Firms → Chart & Lines**).

Trading Cortex v1.1.206 — Fixed Wrong-Symbol Phantom Trade Timers & Short/Long Detection

- **No More Phantom Timers on Other Open Positions (`v1.1.206`)**:
  - Fixed a bug on **Hypernova** and multi-position accounts where opening a new trade (e.g., **`STRK`**) could trigger or accidentally arm a timer on a different pre-existing open position (e.g., **`ANT`**) when the Positions table mounted late or an API snapshot mismatched a SHORT position's side.
  - Pre-existing positions now always seed silently on the first authoritative Positions table load, non-authoritative API snapshots can no longer fire false reversal popups, and the active chart's symbol is always prioritized first using the live exchange market header.
- **Accurate SHORT / LONG Detection & Modal Target Safeguards (`v1.1.206`)**:
  - Added mathematical side verification (Breach price vs Entry, Mark-vs-Entry PnL sign, and Stop Loss vs Mark) across DOM scraping and API/React state capture so SHORT positions (like **`ANT` SHORT**) are never misclassified as LONG or shown with a green dot.
  - The Trade Timer modal now prints the exact instrument right on the action button (e.g., **`⚡ Start & Arm STRK (5m)`**), includes 1-click position switcher chips when opened manually with multiple open trades, avoids stealing focus while typing in an order ticket, and ignores stray `Enter` presses outside the modal or within 450ms of opening.

Trading Cortex v1.1.205 — Cross-Instrument Trade Timer Tracking & Exact-Symbol Auto-Flatten

- **Follows Open Trades Across Instrument Switches (`v1.1.205`)**:
  - Switching charts (e.g., opening a trade on **`NVDA-PERP`** and switching to **`BTC-PERP`**) now keeps every open timed trade actively tracked, ticking, and updating its **live unrealized PnL** right inside the floating countdown pill (`↗` indicator marks off-chart trades).
  - Protected against false timer cancellation during chart switches, "Current Market Only" filters, or virtualized off-screen position rows (`Positions (N)` tab-count check).
- **Safe Cross-Instrument Auto-Flatten (`v1.1.205`)**:
  - When an armed timer for another instrument hits `00:00`, Cortex automatically activates the Positions tab, clears any current-market filter if needed, refreshes that trade's exact live PnL, locates and Market-Closes **that exact instrument's row** (never touching the active chart's instrument or other open trades), updates your Running Tally, and pops the Profit / Loss Result Modal.

Trading Cortex v1.1.204 — Trade Timer Profit / Loss Result Modal & Running Tally

- **Post-Flatten Profit / Loss Result Modal (`v1.1.204`)**:
  - Right after **Trade Timer** flattens your position, a sleek non-blocking **Profit / Loss Result Modal** pops up showing that specific trade's dollar **Profit** (green) or **Loss** (red), entry → exit move, elapsed time, and an inline **`✎ Edit PnL`** adjuster for exact fees/slippage.
  - Plays distinct Win vs Loss chimes and announces the dollar result via Cortex Voice (when enabled), with a safe **`🏆 Preview P/L Modal`** button inside **Settings → Trade Timer**.
- **Persistent Running Tally (Wins, Losses, Win Rate & Overall PnL) (`v1.1.204`)**:
  - Automatically tracks every timer-flattened trade in a persistent running tally across refreshes and browser restarts: **Wins**, **Losses**, **Win Rate %**, **Overall PnL ($)**, **Win/Loss Streak**, and a scrollable trade history log with per-row remove and **Reset Tally**.
  - Includes a compact draggable **Floating Tally Pill** on screen (`⏱ 7W · 3L (70%) · +$184.25`, toggleable in **Settings → Trade Timer**) plus a full **Running Trade Timer Tally** dashboard card inside Settings.

Trading Cortex v1.1.203 — Trade Timer (Auto-Flatten Countdown Modal & Floating HUD)

- **Trade Timer Popup Modal & Auto-Flatten Countdown (`v1.1.203`)**:
  - Added an optional **Trade Timer** feature (**Cortex Menu → Trade Timer (Auto-Flatten)...** or **Settings → Trade Timer**) across **Vest Markets**, **Hypernova**, **My Funded Perps**, and **Kalshi Pro** (Desktop & Safari Mobile).
  - As soon as you open a new trade (when enabled), a compact non-blocking popup modal asks how long you want to stay in the trade with 1-tap presets (`1m`–`1h`), custom `Minutes` & `Seconds` fields (`Enter` to start, `Esc` to skip), and an **Arm Auto-Flatten at 00:00** switch.
  - Starts a draggable live countdown HUD pill with `MM:SS` timer, progress bar, pre-expiry warning alert (default `30s`), 1-tap **`⚡ ARM` / `🔔 OFF`** toggle, **`+1m`** extend, edit, and cancel — persisting across page refreshes without false-popping on pre-existing trades or account switches.
  - When **armed** and the timer hits `00:00`, Cortex verifies the trade is still open on the matching account and immediately executes a zero-prompt Market Close (native chart close bridge + DOM Positions-table fallback). When **unarmed**, it chimes/notifies and surfaces a 1-click **`⚡ Flatten`** button instead.

Trading Cortex v1.1.202 — Fixed Inflated Tick Counts on BTC & High-Price Perps

- **Accurate Live Tick Size Detection (`v1.1.202`)**:
  - Fixed an issue on **My Funded Perps** (`BTC-USD`) and similar venues where TradingView's datafeed sets `pricescale: 100` (`$0.01`) purely for `.00` axis display even though BTC trades in **`$1` ticks** — which caused a `68 pt` BTC move (`$43,629 → $43,561`) to display **`6,800 ticks`** instead of **`68 ticks`**.
  - Cortex now verifies the real exchange tick step directly against live candle OHLC increments (auto-detecting `$1` on Hyperliquid BTC, `$0.10` on ETH, `$0.01` / `$0.005` on NVDA-PERP, `$0.25` on ES/NQ, and `1e-8` on memecoins) across all TP/SL pills, Vest Markets active TP/SL pills, and Auto-Trail Stop while still honoring any manual **Custom Tick Size** override.

Trading Cortex v1.1.201 — Ticks & Points on Stop Loss / Take Profit Pills + Vest Markets Active TP/SL Pills

- **Ticks & Points on Every Stop Loss & Take Profit (`v1.1.201`)**:
  - All **Take Profit**, **Stop Loss**, and **Trailing Stop Loss** preview pills now display the exact distance in **points and ticks** (e.g., **`Take Profit · $135.82 · 2 pts · 200 ticks`** / **`Stop Loss · $132.82 · 1 pt · 100 ticks`**), automatically reading each instrument's exact tick size from TradingView (`minmov / pricescale`, or your custom tick override) and measuring from your **Limit entry price** on Limit orders or live market price on Market orders.
  - Active position **TP** and **SL** floating boxes on Hypernova, My Funded Perps, and Kalshi Pro now include a dedicated **points & ticks** row that updates live as you drag.
- **Vest Markets Existing Stop Loss & Take Profit Pills (`v1.1.201`)**:
  - Existing open-position **Stop Loss** and **Take Profit** lines on **Vest Markets** now get sleek non-blocking chart pills right beside the price scale showing exact **points & ticks** (e.g., **`TP · 2 pts · 200 ticks`**, **`SL · 1.25 pts · 125 ticks`**, including numbered partial legs like **`TP 1`** / **`TP 2`**) — tracking Vest's native lines live as you drag without blocking Vest's native drag handles or `[×]` cancel buttons.

Trading Cortex v1.1.200 — Restored Entry, Take Profit & Stop Loss Chart Pills (TradingView Symbol Fix)

- **Fixed Entry, Take Profit & Stop Loss Pills Suddenly Disappearing (`v1.1.200`)**:
  - Fixed a regression introduced in `v1.1.199` where reading TradingView's internal `mainSeries.symbol()` directly returned JSON-encoded symbol strings (e.g., `={"symbol":"BTC","session":"24x7"}`), which caused symbol normalization to mismatch your live position and hide your **Entry**, **Take Profit**, **Stop Loss**, and pre-order TP/SL pills (and also prevented timeframe switches from clearing active preview pills).
  - Cortex now reads TradingView's clean resolved `mainSeries.symbolInfo()` first, unwraps JSON-serialized TradingView symbol strings safely, keeps cross-instrument BTC isolation active without false-positive suppression, and automatically re-syncs live positions & TP/SL previews on symbol changes.

Trading Cortex v1.1.199 — Strict Cross-Instrument Isolation for Position, TP/SL & Order Lines

- **Fixed BTC / Other-Instrument Order Lines Appearing on Different Instruments (`v1.1.199`)**:
  - Fixed cross-instrument bleed where switching away from an instrument with an open position or order (e.g., switching from **BTC** to **ETH**, **SOL**, **NVDA**, or **HYPE**, or using multi-pane charts) could leave the previous instrument's **Entry, TP, SL, Breach, or Order-Ticket preview lines and boxes** visible on the new chart.
  - Cortex now binds symbol resolution directly to the active chart's live `mainSeries` (and `.trade-chart-pane-active` on multi-pane Hypernova), immediately clears all previous-instrument overlay boxes and canvas lines on symbol switch, rejects any cross-instrument DOM/native/preview/breach/fail lines that don't match the current chart's symbol and price scale, and reads Hypernova's live toolbar symbol cleanly on every switch.

Trading Cortex v1.1.198 — Fixed X'd Stop Loss / Take Profit Staying Stuck on Chart Until Refresh

- **Fixed Cancelled Stop Loss & Take Profit Boxes Not Disappearing Until Page Refresh (`v1.1.198`)**:
  - Fixed a cache bug where clicking **`×`** to cancel an active **Stop Loss** or **Take Profit** (or cancelling it in the Positions modal / Open Orders tab) caused Cortex's position cache (`lastKnownDomPositions` / `lastApiCapturedPositions`) to resurrect the deleted TP or SL back onto the chart ~3.5 seconds later even though the Positions table already showed **`-- / --`**.
  - Clicking **`×`** now removes the TP/SL line and box **instantly on click**, syncs the clear across all DOM, API, and chart caches (Hypernova desktop & mobile, My Funded Perps, Kalshi Pro, Vest Markets), and respects live `-- / --` Positions table updates and live Open Orders cancellations without ever requiring a refresh.

Trading Cortex v1.1.197 — Fixed Hypernova Stop Loss Chart Price Mismatch & Short Side Detection

- **Fixed Stop Loss / Take Profit Chart Line Showing Wrong Price on Short Tickets (`v1.1.197`)**:
  - Fixed a dual bug on Hypernova's inline Order Entry TP/SL rows where Cortex was reading the `- %` stepper instead of your typed `$` price field AND misdetecting **Short** tickets as **Long** (because Hypernova's inactive `Long` button uses class `order-panel-side-button-inactive`, which matched the substring `active`!).
  - Cortex now reads Hypernova's direct inline `tpsl-row-tp-price-input` / `tpsl-row-sl-price-input` fields directly (so typing `$51,888.8` prints the Stop Loss pill at **`$51,888.8`** above current price for a Short, never back-calculated below entry), prevents sibling `%` steppers from tainting direct `$ price` inputs on any venue, and fixes **Floor Protection Guard** side & SL price detection so Short orders accurately show `(SHORT)` and the true breach distance and SL dollar risk.

Trading Cortex v1.1.196 — Built-In Pine Script Editor & Live Chart Runtime (v4 / v5 / v6)

- **Built-In Pine Script Editor & In-Browser Runtime (`v1.1.196`)**:
  - Open **Cortex Menu → 🌲 Pine Script Editor...** (or pop out the resizable **⚡ Live Chart Drawer** at the bottom of your screen) to write, paste, save, and run **Pine Script v4/v5/v6** indicators live on your charts across **Vest Markets**, **Hypernova**, **My Funded Perps**, and **Kalshi Pro** (Desktop Chrome & Safari Mobile Userscript!).
  - Includes a 100% CSP-safe pure-JS interpreter (`ta.*`, `plot()`, `fill()`, `hline()`, `plotshape()`, `plotchar()`, `bgcolor()`, `barcolor()`, `line/box/label/table.new()`, HTF `request.security()`, `alert()` wired to Cortex Voice/Chime alerts), **stacked lower sub-panes** for `overlay=false` oscillators (RSI, MACD), **auto-generated `input.*` settings forms**, live line/column syntax & runtime diagnostics, and **6 one-click starter templates**.

Trading Cortex v1.1.195 — Fixed Missing Entry, TP & SL Chart Lines Upon Refresh

- **Fixed Missing Position Entry, TP, SL & Order-Ticket Chart Lines on Refresh (`v1.1.195`)**:
  - Fixed a `ReferenceError` inside `renderSpikeGuardPill()` and `renderStandaloneAutoTrailPill()` (`ensureHypernovaOverlayStyles` → `ensureHypernovaVisualStyles`) that caused `renderHypernovaChartVisuals()` to abort right after suppressing native Hypernova lines whenever **Spike Flatten Guard** (or the standalone Auto-Trail pill) was active on an open trade — leaving only the right-axis price tags and **Current Price** pill while hiding the Entry, TP, SL, and Order-Ticket preview lines.
  - Added fault isolation around Spike Guard, Auto-Trail, Hypernova Visuals, and Order-Ticket Preview rendering, and deferred native-line suppression until after Cortex finishes drawing its Entry/TP/SL overlays (with automatic fallback restoration if coordinates are unavailable).

Trading Cortex v1.1.194 — My Funded Perpetuals Pre-Order Trailing Stop Loss Dotted Pill & Estimated Loss

- **My Funded Perpetuals — Trailing Stop Loss Chart Pill (`v1.1.194`)**:
  - When **Trailing stop loss** is selected in My Funded Perpetuals' order ticket, Cortex now prints a **dotted horizontal line** with a **dashed-outline pill** at MFP's exact **`Starts at`** price displaying **`Trailing Stop Loss · $51,639.92 · Est. -$56.02`** — automatically calculating the estimated dollar loss (net of trading fees) from your `Size`, `Estimated Price` / live price, and `Starts at` level (supporting both USD and coin size denominations, plus full color, thickness, and solid/dashed/dotted customization under **Perp Firm Settings → 📈 Chart & Lines**).

Trading Cortex v1.1.193 — Fixed Pre-Order TP & SL Preview Lines on Vest Markets, Hypernova & Pull-Out Order Drawer

- **Fixed Pre-Order TP & SL Preview Lines Not Rendering (`v1.1.193`)**:
  - Fixed the root cause where Cortex's own host-panel layout classes (`.vest-cortex-oe-drawer` from Order Entry Pull-Out Tab and `.vest-panel-managed`) caused `isCortexOwnedElement()` to mistakenly skip the entire Order Entry panel on **Vest Markets**, **Hypernova**, and **My Funded Perps**.
  - Added direct TP/SL input discovery (works even when the right-edge pull-out Order Entry drawer is slid closed), fixed Vest 2.0 `In %` / `In $` colon-formatted estimate parsing (`Est. fill price: $...`), added `keyup` + mid-typing decimal support (`"155."`), and fixed Vest `"Perpetual Future"` / `'DEFAULT'` symbol matching so dotted TP/SL lines and dashed-outline pills display immediately as soon as you type a TP or SL before entering an order.

Trading Cortex v1.1.192 — Hypernova Disable Chart-Click Limit Switch + All-Networks Order-Ticket TP & SL Preview Pills

- **Hypernova — Disable Chart-Click Limit Order Switch (`v1.1.192`)**:
  - Added a **Disable Chart-Click Limit Order Switch** toggle under **Perp Firm Settings → Hypernova → Workspace → Panels & Bars**. Turning it ON stops clicking anywhere on the chart from pushing Hypernova's Order Entry window over to Limit orders (disabling Hypernova's `chartClickSetsPrice` preference + cancelling chart-click `price:selected` events cleanly while keeping Order Book clicks and manual Limit orders untouched).
- **All-Networks Order-Ticket TP & SL Preview Lines & Dashed-Outline Pills (`v1.1.192`)**:
  - Anytime you fill in a **Take Profit** or **Stop Loss** in the order ticket on **any network** (**Hypernova**, **Vest Markets**, **My Funded Perps**, **Kalshi Pro**, or custom firms — desktop & mobile, price OR `%` modes!), Cortex now prints a **Current-Price-style pill with a dashed outline** and a **dotted horizontal line** right on the chart (**green** for Take Profit, **red** for Stop Loss) with smart anti-overlap & off-screen clamping.
  - Customize **Colors**, **Line Sizing (`1px–4px`)**, **Line Style (`Solid` / `Dashed` / `Dotted`)**, **Dashed Pill Outline**, **Opacity**, **Font Size**, and **Label Text/Position** independently for Take Profit and Stop Loss under **Perp Firm Settings → 📈 Chart & Lines** on any firm!

Trading Cortex v1.1.191 — True 1-Tap Account Switching (Vest 2.0 Zustand v5 Store Extraction + Guaranteed Native Auto-Click on Vest & Hypernova)

- **Instant 1-Tap Account Switching Without Making You Tap the Site Menu (`v1.1.191`)**:
  - **Vest 2.0 (`next.vestmarkets.com`)**: Cortex now reads Vest's live Zustand v5 store APIs (`V`, `Pe`, `yr`) directly from React's `useCallback` deps and calls `V.getState().setActiveAccountId(uuid)` immediately in place (even on mobile `/trade/...` where Vest hides its desktop header with `max-md:hidden`), switching your active account on the very first tap with zero drawer flash and zero `/portfolio` redirect.
  - **Tier 2 DOM Fallback (Vest & Hypernova)**: Extracts exact account UUIDs from real Vest/Hypernova DOM testIds (`personal-risk-controls-open-<UUID>`, `dashboard-card-profit-<UUID>`, `account-item-<UUID>`), fixes Hypernova's duplicate `"Active Assessment"` title collision so `A16`/`A17`/`F1` never collapse, skips Vest avatar badges (`110`/`F`/`P`), prevents double-toggling slow mobile drawers, and automatically clicks the target row itself (with pointer + `Enter` fallback) instead of leaving the site switcher open for you to tap.

Trading Cortex v1.1.190 — Fixed Mobile & Desktop Account Switching End-to-End (Vest 2.0 React Fiber + Vaul Drawer / Radix Fixes & Hypernova)

- **Fixed Account Discovery & 1-Tap Switching on Vest 2.0 & Hypernova (`v1.1.190`)**: Resolved all four root causes verified against Vest 2.0's live production bundle (`next.vestmarkets.com`) and Hypernova (`app.hypernova.xyz`):
  1. Added **Main-World React Fiber passive discovery & instant switching** so every active account (`Account 108`, `Account 110`, `Account 111`, `Funded`, `Primary Account`, Hypernova `A16`/`F1`, etc.) loads immediately in the Cortex Top Bar switcher with exact UUIDs and zero drawer flash.
  2. Fixed Vest 2.0's **mobile Vaul Drawer (`#mobile-account-selector`)** where full account cards (250–450 chars with stats) were previously discarded as too long, all evaluation accounts shared the identical `data-testid="account-item-eval"`, and the outer wrapper `<div>` was inert while the real switch handler lived on the inner `<a href="/portfolio">` (now clicked with navigation prevented so you stay right on your live Trade chart!).
  3. Fixed Vest 2.0's **Radix `DropdownMenuTrigger`** to open via `pointerdown` / `ArrowDown` first (instead of ignored `.click()` calls).

Trading Cortex v1.1.189 — Fixed Mobile Account Selector Names, Duplicates & Switching (Vest 2.0 / Hypernova / MFP)

- **Fixed Mobile Account Selector (`v1.1.189`)**: Fixed garbled Vest 2.0 concatenated names (e.g. `110Account 110Instant` → clean **`Acc 110`** / **`Account 110`**), eliminated duplicate active rows and stale closed ghost accounts, and fixed Radix/iOS Safari toggle-bounce & outside-dismiss timing so tapping any account in the Cortex Mobile Top Bar switcher swaps cleanly on the first tap.

Trading Cortex v1.1.188 — Floor Protection Guard (Pre-Trade Rapid Breach Warning & Blocking Popup on Desktop & Mobile)

- **Pre-Trade Floor Protection Guard (`v1.1.188`)**: Added **Floor Protection Guard** across **Hypernova**, **Vest Markets**, and **My Funded Perps** on **Desktop & Mobile**. Warns you **live inside the order ticket** as you size up AND intercepts `Buy/Long` / `Sell/Short` / `Place Order` right **before the trade executes** with a bold **Floor Protection Warning** popup (`Cancel Order` vs `Proceed Anyway`, plus optional Cortex Voice warning) whenever your Breach/Fail Price is within `<= 0.5%` (or `<= 1.5×` avg candle), your Stop Loss + fees risk `>= 80%` of remaining Daily Floor, or your Daily Floor cushion is critically low (`<= $25`). Customize anytime under **Cortex → Floor Protection Guard...**.

Trading Cortex v1.1.187 — Fixed Market Structure (BOS/MSS/CHoCH) Lines + Mobile Cortex Bar Account Selector

- **Fixed Market Structure (`BOS` / `MSS` / `CHoCH`) Lines (`v1.1.187`)**: Fixed the bug preventing Market Structure lines from rendering on the chart (`renderMarketStructureOnCanvas` was passing timestamps into `barToX`'s `barIndex` parameter, projecting every line off-screen), added double-top/equal-high & equal-low swing support, fixed `BOS Only` / `CHoCH Only` label filtering, clamped badges cleanly onto visible line segments, and wired the chart boot gate & live slider readouts.
- **Mobile Cortex Bar Quick Account Selector (`v1.1.187`)**: Added a compact 1-tap **Account Selector pill** (e.g. `A16 ▾`, `Acc 108 ▾`) directly inside the **Cortex Mobile Top Bar** across **Hypernova**, **My Funded Perps**, and **Vest Markets** so you can quickly swap accounts on mobile with automatic refresh of live Account PnL, Daily Floor, Target Left, and open positions.

Trading Cortex v1.1.186 — Spike Flatten Guard (Instant Rapid-Bar Pullback Auto-Flatten on Desktop & Mobile)

- **Automatic Rapid-Bar Pullback Flatten (`v1.1.186`)**: Added **Spike Flatten Guard** across **Hypernova**, **My Funded Perps**, **Kalshi Pro**, and **Vest Markets** on **Desktop & Mobile**. When enabled, Cortex auto-arms on every open trade, monitors the active candle in real time, and when a rapid large bar (`>= 2.0×` recent 14-bar average within `<= 15s`, fully configurable) forms in your trade direction and pulls back `10%` from its peak, Cortex **immediately Market-Closes your position with zero confirmation prompt** (automatically confirming any exchange close modal and announcing via Cortex Voice).
- **Live On-Chart Pill, Trigger Line & Mobile Top Bar Chip (`v1.1.186`)**: Displays live bar expansion ratio (`⚡ SG 2.4x · 4%/10%`) and a dashed orange **`⚡ FLATTEN 10%`** trigger line on the chart, plus a 1-tap pause/re-arm **`⚡SG`** chip right inside the **Mobile Top Bar** and full configuration under **Cortex → Spike Flatten Guard...**.

Trading Cortex v1.1.185 — Pulled-Out Order Entry Drawer Always Top-Most Over Overlays & Bottom Panels

- **Order Entry Pull-Out Drawer Strictly Top-Most (`v1.1.185`)**: Fixed stacking-context layering across **Vest Markets**, **Hypernova**, and **My Funded Perps** so pulling out the right-hand Order Entry box renders 100% solid and strictly on top of chart overlays, companion extension pills, and the bottom Positions panel (while keeping real modals & dropdowns like Leverage, TIF, and Cortex Settings cleanly clickable on top of the drawer).

Trading Cortex v1.1.184 — Standalone Auto-Trail (AT) Pill Next to External Position Pills (Vest Markets & Multi-Venue)

- **Compact Standalone `AT` Pill (`v1.1.184`)**: Added a dedicated compact Cortex **`AT`** pill right next to external/third-party on-chart position pills (e.g. when another app renders its own `LONG / BE TP SL` pill on **Vest Markets**, or whenever Cortex's own Position Entry overlay is disabled). It auto-snaps `6px` to the left of the active position pill with live armed/waiting glow + dotted Auto-Trail preview line, supports horizontal drag-to-nudge (right-click to reset), and never duplicates the `AT` button when Cortex's full Entry Box is already shown.
- **Full Vest Markets Auto-Trail Integration (`v1.1.184`)**: Enabled **Auto-Trail Stop** end-to-end on **Vest Markets**—including the **Auto-Trail Stop...** Cortex dropdown shortcut, live position detection across Vest's native `Active Positions` table, passive API, and companion overlays, and automatic Stop Loss updates through Vest's TP/SL modal.

Trading Cortex v1.1.183 — Mobile Top Bar Live Account PnL, Daily Floor & Target Left (Hypernova, MFP & Vest)

- **Mobile Top Menu Account Stats Ribbon (`v1.1.183`)**: Brought the exact desktop Top Symbol Bar Account Stats (**Active Account PnL**, **Daily Loss Floor / Limit / Health**, and **Profit Target Remaining / Equity**) directly into the **Cortex Mobile Top Bar** at the very top of the screen across **Hypernova**, **My Funded Perps**, and **Vest Markets**—controlled by the same 3 per-firm switches, with automatic header push-down (zero overlap) and tap-to-view full breakdown toast.
- **Hypernova Mobile Live Scraping & `Details` Bar (`v1.1.183`)**: Fixed Hypernova mobile where `[data-testid="portfolio-summary"]` is unmounted by scraping live Equity + Today's PnL from the mobile strip and passively capturing exact assessment rules (`startingBalance`, `dailyLossLimit`, `maxDrawdown`, `profitTarget`) from Hypernova's `EvaluationService` API (plus per-account caching & red-day daily floor math). Hypernova Mobile's expanded **`Details`** row also now shows the exact metrics right after **Funding / Countdown** with smooth horizontal swipe.

Trading Cortex v1.1.182 — Hypernova Stats Strictly After Funding/Countdown + Full MFP & Vest Top-Bar Account Status

- **Hypernova Top-Bar Placement Fixed (`v1.1.182`)**: Account PnL, Daily Floor, and Target Left now stay strictly **after Funding / Countdown** (with a matching native vertical divider) even when Hypernova's React app mounts Funding / Countdown asynchronously after page load.
- **My Funded Perps Top Symbol Bar Account Status (`v1.1.182`)**: Added the **Top Symbol Bar Account Stats** card to **Perp Firm Settings → My Funded Perpetuals → Workspace** and live injection right after **`24h Volume`** showing **Active Account PnL** (overall PnL + Open PnL), **Daily Loss Limit / Floor (DLL)**, and **Account Equity & Phase** (`Evaluation` / `Funded`).
- **Vest Markets Top Symbol Bar Account Status (`v1.1.182`)**: Fixed top-bar anchoring into the horizontal stats strip right after **`24h Volume`** (before `Pre-Market Hours`), switched to exact `#account-health` `data-testid` scraping, and exposed all three toggles (**Active Account PnL**, **Account Health Status**, and **Account Value / Equity**) in **Perp Firm Settings → Vest Markets → Workspace**.

Trading Cortex v1.1.181 — Fixed Browser Lockup When Toggling New Workspace Settings

- **Fixed Browser Freeze on New Workspace Toggles (`v1.1.181`)**: Eliminated the resize re-entrancy / `MutationObserver` / `ResizeObserver` feedback loops that could lock up the tab when enabling or disabling the new Order Book, Order Entry Pull-Out Tab, Bottom Ticker, TradingView Bottom Bar, and Top-Bar Account Stats switches across Hypernova, My Funded Perps, and Vest Markets:
  - Guarded all synthetic chart-reflow `resize` dispatches with re-entrancy locks and timer cancellation (scheduled asynchronously on `requestAnimationFrame` instead of synchronously during toggle clicks).
  - Switched workspace toggles to a fast live-apply path (firing once on `change`, without rebuilding the header pill or unrelated chart boxes), filtered all Cortex-owned nodes out of `panelObserver`, and memoized CSS variable / DOM tag updates.
  - Removed CSS `!important` overrides that fought TradingView's `.chart-container` height observer and My Funded Perps' `react-resizable-panels` flex observer, and replaced `document.body.innerText` on Vest Markets (also fixing Vest's top-bar Account PnL alignment beside `24h Volume`).

Trading Cortex v1.1.180 — Fixed Perp Firm Settings Tab Not Opening in Settings Dialog

- **Fixed Unclickable Perp Firm Settings Tab (`v1.1.180`)**: Fixed a `ReferenceError` (`selectedFirmSubTab` / `expandedFirmSubcards` undeclared) introduced in `v1.1.178` that prevented clicking **Perp Firm Settings** in the Settings dialog from switching to the Perp Firms pane. Added a full Node VM render test across all firms and category sub-tabs.

Trading Cortex v1.1.179 — Fixed Duplicate Update Flash After Updating Once

- **No More Double Update Flashes (`v1.1.179`)**: Fixed the bug where updating once on the `dev` channel reloaded cleanly to the new version, then flashed "Dev ready" a second time 5 seconds later requiring a second update with no version change:
  - **Actual Deployed Version Saved**: The updater now reads the new version directly from the downloaded `manifest.json` instead of saving the pre-update `manifest.version` into `installedVersionOverride`.
  - **Never Downgrade Reloaded Version**: The 5-second update checker, Update Center, and popup now ignore and auto-clean any stale `installedVersionOverride` older than the currently loaded `manifest.version` (so even this upgrade from `v1.1.178` → `v1.1.179` won't flash twice).
  - **Zero-Cache Commit-Pinned Downloads & SHA Self-Healing**: Dev file syncs now pin directly to the exact Git commit SHA (preventing stale Raw CDN files) and no longer save placeholder `'dev-lat'` SHAs during GitHub API rate limits.

Trading Cortex v1.1.178 — Clean, Uniform Perp Firm Settings Redesign

- **Scannable, Uniform Perp Firm Settings (`v1.1.178`)**: Rebuilt the Perp Firms detail settings panel so every option stands out clearly at a glance:
  - **Segmented Category Sub-Tabs**: Switch cleanly between **Workspace**, **Chart & Lines**, **Alerts** (with active alert count), **General & Layout**, or **All** in 1 click without losing any unsaved changes.
  - **Uniform Accent-Coded Cards & Live ON/OFF Pills**: Every section now uses a consistent elevated card with an icon badge, bold header, and color-coded left accent stripe, and every toggle row displays an unmistakable live **`ON` / `OFF`** status pill + active left bar highlight.
  - **Collapsible Line Stylers**: Current Price, Breach Price, and Breach Trade line customization grids fold neatly behind a **`Customize ▾`** button so your switches stay super tidy and easy to scan.

Trading Cortex v1.1.177 — Top-Bar Account PnL / Daily Floor / Target Left, Ticker & TV Bar Toggles + Full MFP & Vest Rollout

- **Hypernova Top Symbol Bar Account Stats (`v1.1.177`)**: Placed cleanly after a copied native divider right past `Funding / Countdown` (individually toggleable in Hypernova site settings, live even when Order Entry is tucked away):
  - **Active Account PnL**: Overall account PnL (+ Today / Open sub-readout).
  - **Daily Loss Floor**: Exact daily equity floor not to hit today + remaining dollar cushion left.
  - **Profit Target Remaining**: Exact dollar amount remaining until your assessment profit target is reached.
- **Bottom Market Ticker Bar & TradingView Bottom Bar Toggles (`v1.1.177`)**:
  - Toggle the scrolling **Bottom Market Ticker Bar** on/off in **Hypernova** and **Vest Markets** settings.
  - Toggle TradingView's bottom **`5y / 1d / UTC / % log auto`** toolbar on/off across **Hypernova**, **My Funded Perps**, and **Vest Markets** (reclaiming the full `39px` chart height cleanly).
- **Order Book Hide & Order Entry Pull-Out Tab Everywhere (`v1.1.177`)**: Rolled out the exact same **Show Order Book & Trades Column** toggle and **Order Entry Right-Edge Pull-Out Tab (`ORDER`)** to **My Funded Perps** and **Vest Markets** (plus live **Account PnL** in Vest's top symbol bar).

Trading Cortex v1.1.176 — Hypernova Order Book Column Toggle & Order Entry Right-Edge Pull-Out Tab

- **Hypernova Workspace Panels (`v1.1.176`)**: Added two new controls inside **Perp Firms → Hypernova** site settings:
  - **Show Order Book & Trades Column**: Enable or disable the left Order Book / Trades column next to Order Entry to instantly reclaim `~308px` of chart width.
  - **Order Entry Right-Edge Pull-Out Tab**: Turns the right Order Entry window into a smooth slide-out drawer with a protruding right-edge **`ORDER`** tab so you can open or close it anytime without losing chart space (and drag the tab vertically along the right edge to put it wherever you like).

Trading Cortex v1.1.175 — Fixed Pair Trade Symbol Collision Hijacking Entry / TP / SL Labels

- **Fixed Wrong Chart Labels When Holding Pair Trades (`v1.1.175`)**: Fixed a bug where cross-asset Pair Trades in the Positions table (like `HYPE/SKY Pair` at `1,315.9`) were truncated to the first ticker (`HYPE`) and matched instead of your single-asset perp (`HYPE/USD` at `$64.705`), causing Entry, TP, and SL labels to jump to completely wrong prices and routing SL/TP drags to the Pair row. Trading Cortex now keeps cross-asset Pair symbols distinct (`HYPE/SKY` vs `HYPE`), isolates Pair rows from single-asset rows across both chart overlays and TP/SL/BE/Close/Reverse actions, and rejects any table row whose entry price deviates by >15% from the chart's native position line.

Trading Cortex v1.1.174 — Fixed Missing Stop Loss & Take Profit Lines/Pills on My Funded Perps

- **Restored & Replaced Stop Loss / Take Profit Lines + Pills (`v1.1.174`)**: Fixed an issue on My Funded Perps where hiding MFP's native TP/SL DOM pills before reading their prices caused Stop Loss and Take Profit lines and pills to disappear. Trading Cortex now extracts exact full-precision TP & SL prices and dollar PnL directly from MFP's mounted chart pills + hidden horizontal lines (including off-screen retention), renders our green TP and red SL lines + draggable pills cleanly in their place, and uses fail-closed per-element suppression so a native pill is never hidden unless ours is actively rendering.

Trading Cortex v1.1.173 — Clean My Funded Perps Entry Bar Replacement & Reverse Position (`⇄`) Button

- **Clean Entry Bar Replacement on My Funded Perps (`v1.1.173`)**: Fixed My Funded Perps' original `Net Pos` pill drawing on top of Trading Cortex's Entry Bar. Trading Cortex now cleanly hides MFP's native `[data-funding-perps-chart-labels]` position, TP, and SL pills (plus matching hidden horizontal lines) whenever Chart Visuals are enabled—and restores them immediately if toggled off—while reading 0ms live PnL and wiring instant native Close, Reverse, and TP/SL cancel directly into our Entry Bar.
- **Reverse Position (`⇄`) Button (`v1.1.173`)**: Added a 1-click amber **`⇄`** Reverse button directly to the Position Entry Bar (`BE | TP | SL | AT | ⇄`) with a toggle under **Perp Firms → Chart Visuals** (`Reverse Position Button (⇄) on Entry Bar`, ON by default) so you can flip Long ↔ Short directly from the chart.

Trading Cortex v1.1.172 — Fixed Mobile Position Card Staying Open After Moving SL / TP

- **Auto-Collapse Mobile Position Card (`v1.1.172`)**: Fixed an issue on mobile where dragging your Stop Loss, Take Profit, or clicking Breakeven expanded Hypernova's bottom position details card and left it open over the chart. Trading Cortex now automatically collapses the mobile position card right back down (and restores scroll position) as soon as your SL/TP update finishes, while leaving cards you expanded manually untouched.

Trading Cortex v1.1.171 — Larger Box & Mobile Pull-Out Pill Sizing (Up to `24px`)

- **Size Boxes & Pull-Out Pills Much Bigger (`v1.1.171`)**: Added a dedicated **`Mobile Boxes & Pull-Out Pills Size`** slider (`8–24px`, default `12px`) alongside **`Trade & TP/SL Box Size (Desktop)`** (raised to `8–24px`) under **Perp Firms → Hypernova → Chart Visuals**. Removed the old `9.5px` mobile cap and switched all collapsed Entry PnL pills, SL/TP pull-out tabs, expanded `BE / TP / SL / AT / ×` buttons, collapse handles (`›`), and chart price/alert pills to full proportional scaling (up to `2.25×`) so they're super readable and easy to tap on mobile.

Trading Cortex v1.1.170 — Mobile Right-Edge Collapsible Pull-Out Tabs (Entry PnL-Only Pill, SL & TP)

- **Mobile Right-Edge Pull-Out Tabs (`v1.1.170`)**: On mobile viewports, the Entry Bar, Stop Loss, and Take Profit boxes now collapse flush against the right edge of the chart as pull-out tabs so your candles stay completely clear (desktop layout untouched):
  - **Entry Bar (PnL-Only Collapsed Pill)**: Collapses down to just `‹` + your live color-coded **PnL** (`+$14.50` / `-$9.86`). Tap or swipe left anytime to pull out the full Entry controls (`BE | TP | SL | AT | ×`), and tap `›` or swipe right to collapse it back.
  - **Stop Loss & Take Profit Tabs**: Collapse down to compact single-line right-edge tabs (`‹ SL -$11.83` / `‹ TP +$24.50`). Tap or swipe left to pull out full details & `×` clear, tap `›` or swipe right to tuck away, or drag vertically up/down right from the tab to move SL/TP anytime.

Trading Cortex v1.1.169 — Mobile Long-Hold Context Menu & Price-Axis `+` Button (Copy Price & Set Alert)

- **Mobile Long-Hold Chart Menu (`v1.1.169`)**: Touch & hold anywhere on the chart canvas (`~0.5s`) to pop up a mobile action menu right at that price with **Copy Price** (clean numeric clipboard copy ready to paste into Limit/TP/SL inputs, iOS Safari-safe) and **Set Alert Here** (drops an audible Cortex Price Alert at that exact level).
- **Native `+` Icon Support (`v1.1.169`)**: Tapping TradingView's crosshair **`+`** icon on the right price axis now also adds **`Add Cortex Alert at $...`** and **`Copy Price $...`** directly inside TradingView's native mobile bottom-sheet drawer (and desktop `+` popup) right alongside *Draw Horizontal Line*.

Trading Cortex v1.1.168 — Unified Global Cortex Voice Across All Spoken Alerts

- **One Global Voice Setting for Everything (`v1.1.168`)**: Every spoken alert across Trading Cortex — Cortex Indicator signals, Hypernova / Perp Firm Stop Loss & Profit Target hits, On-Chart Price Alerts, Order Blocks, and Range Detector (plus all Test Alert preview buttons) — now uses your single selected voice from **Cortex Settings → Alerts & Voice Settings**. Removed redundant per-feature voice dropdowns and added 1-click **Alerts & Voice Settings →** links inside Hypernova, Order Blocks, and Range Detector settings.

Trading Cortex v1.1.167 — Audible Trade Outcome Alerts (Stop Loss / Profit Target) & On-Chart Price Alerts

- **Audible Stop Loss & Profit Target Alerts (`v1.1.167`)**: Under **Perp Firms → Hypernova → Chart Visuals** (and My Funded Perpetuals / Kalshi Pro), enable spoken voice + distinct chime alerts whenever a live trade is stopped out or hits your profit target, with customizable phrase templates (`{platform}`, `{instrument}`, `{price}`, `{pnl}`, `{side}`), browser voice selection, **Test SL / Test TP** buttons, and automatic manual-close & account-switch suppression.
- **On-Chart Price Alerts (`v1.1.167`)**: Right-click any price level on the chart → **`Add Cortex Alert at $...`** (or press **`Alt + A`** at your cursor) to drop a draggable horizontal alert line & pill right on the chart. When price approaches within your configured tick distance (default `3` ticks, or `0` for exact touch/cross), Cortex speaks your customizable alert phrase (default: **`"{platform} - {instrument} - Price approached"`**) with a chime, and supports one-shot or timed auto re-arm (`30s` / `60s` / `5m`), double-click custom notes, `↻` Re-arm, `×` Delete, and a full alert manager in Settings.

Trading Cortex v1.1.166 — Exact Per-Instrument & Per-Timeframe Viewport Memory

- **Exact Per-Timeframe & Per-Instrument Viewports (`v1.1.166`)**: Every `(venue, instrument, timeframe)` combination now independently saves and restores your exact zoom (`barSpacing`), horizontal pan/scroll (`rightOffset`, including historical scroll back in time and right-side whitespace), vertical price scale (`autoScale` or manual dragged `priceRange`), and Log/Percentage/Inverted mode whenever you click between timeframes, switch instruments, or refresh. Fixed the mouse-release abort bug on timeframe button clicks, added pre-switch flushing so quick adjustments are never lost, added multi-pass + `onDataLoaded` re-application so TradingView bar loads never overwrite your restored view, and added a **Clear Saved Viewports** control in **Settings → Chart Memory**.

Trading Cortex v1.1.165 — Fixed Missing Cortex Pill on My Funded Perpetuals (Header-Aware Stacking Above `z-50` Navbars)

- **Visible Cortex Pill on My Funded Perpetuals (`v1.1.165`)**: Fixed the Cortex pill disappearing behind My Funded Perpetuals' sticky `z-50` top `<header>` (`myfundedperpetuals.com`). Trading Cortex now dynamically detects each venue's top navbar stacking layer (`computeHeaderSafePillZIndex`) and positions the floating Cortex pill and mobile top dock cleanly above `z-50` headers while still dropping immediately to `z-index: 1` behind native exchange modals (`body.vest-site-modal-open`). Also added `myfundedperps.com` match patterns for the Safari Mobile userscript.

Trading Cortex v1.1.164 — Auto-Trail Candle Close Anchor & Ticks Behind Candle (`0` = Exact Close)

- **Ticks Behind Candle & Candle Anchor (`v1.1.164`)**: Under **Auto-Trail Stop → Timeframe Bar Highs & Lows**, added a **Candle Anchor Point** selector (**Candle Close** [default], **Candle High / Low (Wick)**, or **Candle Body Edge**) paired with **Ticks Behind Candle (`0 = exact`)** — set `0` to place the stop right at the close of the candle, or `1+` to place the stop that many ticks behind it (below for Long, above for Short).

Trading Cortex v1.1.163 — On-Chart "AT" Immediate Stop Button, Per-Timeframe Bars-Back & Persistent Multi-Account Trail Memory

- **1-Tap `"AT"` Button on Price Entry Panel (`v1.1.163`)**: Added the **`AT`** button (`BE | TP | SL | AT`, visible by default) right on the chart Position Entry panel. Clicking **`AT`** arms Auto-Trail and immediately sets your Stop Loss to the pre-defined trail level (or holds in amber waiting mode if your configured profit activation trigger hasn't been reached yet; clicking again disarms).
- **Per-Timeframe Bars-Back Grid & Profit Activation (`v1.1.163`)**: Configure how many bars back (`1–50`) independently for **each** timeframe (`Chart TF`, `1m`, `3m`, `5m`, `15m`, `30m`, `1h`, `4h`, `1d`), plus **Start Trailing When In Profit** by **Price Units**, **$ USD**, **Ticks**, **Points**, or **% Move** so trailing never starts if price never went into profit.
- **Persistent Per-Account & Instrument Trail Memory (`v1.1.163`)**: Remembers every trailed `(Account, Instrument, Side, Entry, Status, Peak, Last SL)` in persistent storage across page refreshes and multi-account switches (using Hypernova's exact selected account ID + badge). Switching accounts preserves other accounts' trails, and refreshing or switching back to a trailed account catches up from bars printed while away and immediately updates the Stop Loss. View or remove remembered trails anytime in **Settings → Auto-Trail Stop**.

Trading Cortex v1.1.162 — Configurable Auto-Trail Stop Loss Engine (Price, Ticks, Points, Dollars & Timeframe Bar Highs/Lows)

- **Configurable Auto-Trail Stop Loss (`v1.1.162`)**: Added a full Auto-Trail Stop Loss engine accessible from **Cortex Settings → Auto-Trail Stop** and the Cortex dropdown menu, with a 1-tap **`TRL`** arm/disarm button right on the chart Position Entry box (`BE | TP | SL | TRL`) and a live violet dotted Trail Target preview line.
- **All 5 Trail Modes (`v1.1.162`)**: Trail automatically by **Price Distance** (fixed price units or `%`), **Ticks** (auto-detected symbol tick size or custom override), **Points** (configurable point value), **Dollar Amount (`$`)** behind peak PnL, or **Specific Timeframe Bar Highs & Lows** (`Chart TF`, `1m`, `3m`, `5m`, `15m`, `30m`, `1h`, `4h`, `1d` with `1–20` bar lookback, Closed Bars Only toggle, and extra tick buffer).
- **Activation & Safety Guards (`v1.1.162`)**: Optional profit activation trigger (`+$`, `+ticks`, `+points`, `+%`) with optional **Snap to Breakeven on Activation**, **Only Tighten SL** ratchet, market-side protection (never crosses live market price), manual-drag pause, minimum step ticks, and configurable update cooldown (`1–60s`).

Trading Cortex v1.1.161 — Live In-Trade "Breach Trade" Blue Dashed Line & Dashed-Outline Box

- **In-Trade Add-On Breach Preview (`v1.1.161`)**: Added a dedicated blue dashed **Breach Trade** line & matching **dashed-outline blue pill box** on Hypernova whenever you are in an open trade and typing an add-on order size in the Order Ticket—so you can instantly see where your Breach Price will move to before adding into your position (hidden while flat or when Order Ticket amount is `0` / `N/A`). Fully customizable (color, line style, thickness, opacity, label text, font size, alignment, dashed outline toggle) under **Perp Firms → Hypernova → Chart Visuals** with full off-screen clamping, anti-overlap, and mobile-compact scaling.

Trading Cortex v1.1.160 — Fixed Mobile Entry Box PnL Mismatch (Exact Real-Time Sync With Mobile Positions Panel)

- **Exact Mobile Positions Panel PnL Sync (`v1.1.160`)**: Fixed the mobile chart Entry Box PnL not matching Hypernova's mobile Positions panel. Added native support + live `MutationObserver` for Hypernova's mobile position cards (`positions-mobile-list` / `positions-mobile-row-*` used below `1300px`, both collapsed and expanded), fixed parsing of Hypernova's native Position Line `"PnL: $XX.XX"` / `"PnL: -$XX.XX"` text (stopping negative PnL from being misread as size/side and handling unsigned positive values), hooked `adapter.setText` for 0ms real-time repaints on every WebSocket tick, and added auto-expand support when submitting BE / TP / SL / Close from mobile cards.

Trading Cortex v1.1.159 — Compact Mobile On-Chart Trade Boxes & Price Pills

- **Compact Mobile Position, SL / TP & Price Boxes (`v1.1.159`)**: Scaled down the on-chart Position Entry box, 3-line Stop Loss / Take Profit boxes, and Current Price / Breach Price pills specifically for mobile viewports (leaving desktop 100% untouched). Removes desktop `min-width` bloat and oversized touch-button padding, tightens margins/spacing, clamps mobile font sizes (`8–9.5px` on phones even if desktop uses larger synced fonts), trims verbose pill prefixes on narrow phones (`$3,567.10`, `Breach · $3,571.30`), hides redundant `%` on ultra-narrow SL/TP Row 3, and disables `backdrop-filter` on mobile boxes for crisp iOS Safari rendering.

Trading Cortex v1.1.158 — Truly Overwrote Platform SL/TP/Position Line Code, 3-Line High Box & Configurable Solid Line Style

- **Zero Duplicate Platform SL / TP / Position Boxes (`v1.1.158`)**: Fixed why Hypernova's native `SL 27.7440 +$29.41 ×` box was still appearing beside ours (`createOrderLine()` creates TradingView `LineToolOrder` sources with `src._adapter` and lazy `_setPaneViews`). Trading Cortex now directly overwrites the native `LineToolOrder` adapter & `OrderPaneView` code cleanly (leaving Breach, Pass, and Limit orders untouched, and restoring originals if toggled off).
- **3-Line High SL / TP Box (`v1.1.158`)**: Upgraded the Stop Loss and Take Profit box into a clean 3-line high box — Line 1: `SL`/`TP` badge + size qty + `×`, Line 2: bold signed dollar PnL (green for locked-in profit, red for loss), Line 3: exact price + `%` move.
- **Solid Line Default & Configurable Style (`v1.1.158`)**: Position, TP, and SL lines are now **solid** instead of dashed by default, and both **Line Style** (`Solid` / `Dashed` / `Dotted`) and **Line Thickness** (`1–4px`) are configurable with live preview in **Perp Firm Settings → Chart Visuals**.

Trading Cortex v1.1.157 — Locked Dark Theme Across Charting Indicator Tiles, Toggle Boxes & All Mobile Settings Cards

- **Zero White Boxes Inside Settings (`v1.1.157`)**: Extended high-specificity dark backgrounds, `-webkit-appearance: none` on all buttons/inputs (countering iOS Safari & Tailwind `appearance: button`), inline dark fallbacks, and a self-contained `<style id="vest-tvs-scoped-dark-lock">` inside `#vest-studio-settings-dialog` covering every Charting Indicator tile, drawer, toggle card, Perp Firm card, Diagnostics tile, and input control.

Trading Cortex v1.1.156 — Fixed White Settings Menu & Dropdown on Mobile Safari

- **Fixed White / Unreadable Mobile Settings Menu (`v1.1.156`)**: Fixed the Settings modal and Cortex dropdown menu appearing white on iOS Safari / mobile by adding native `GM.addStyle` WebExtension-level stylesheet injection + post-hydration `<head>` re-sync in `trading-cortex.user.js`, enforcing high-specificity ID dark backgrounds (`#0d121d` / `#111827` / `#090d16`), `color-scheme: dark`, `-webkit-appearance: none` on iOS buttons/inputs, and disabling `backdrop-filter` / `translate3d` on mobile modals to eliminate WebKit compositor white-box glitches.

Trading Cortex v1.1.155 — Native Safari "Userscripts" (Quoid) GM4 API & 1-Tap URL Install / Auto-Updates

- **Quoid `Userscripts` Native Support (`v1.1.155`)**: Added full async GM4 (`GM.getValue`, `GM.setValue`, `GM.xmlHttpRequest`) support with serialized storage writes specifically for Safari's **Userscripts** extension, plus published `userscript/trading-cortex.user.js` and `userscript/trading-cortex.meta.js` with `@updateURL` / `@downloadURL` so you can install with 1 tap in Safari Mobile and receive automatic updates directly in Userscripts.

Trading Cortex v1.1.154 — Safari Mobile Userscript Support & Mobile Docked Top Bar

- **Safari Mobile / Universal Userscript Build (`v1.1.154`)**: Added `scripts/build-userscript.ps1` to bundle Trading Cortex into a single `dist/trading-cortex.user.js` file compatible with iOS/iPadOS Safari (**Userscripts**, **Stay**, **Tampermonkey for Safari**) and Firefox Android, complete with a `chrome.*` storage/news compatibility shim and automatic same-origin `blob:` TradingView iframe injection.
- **Docked Mobile Top Bar With Clean Site Push-Down (`v1.1.154`)**: On mobile viewports for enabled sites, Trading Cortex replaces the desktop hovering pill with a sleek docked top bar (`#vest-cortex-mobile-dock`, notch/Dynamic-Island safe) that cleanly pushes the site and top-pinned headers down slightly, includes a 1-tap Settings shortcut, anchors menus below the bar, and makes Settings dialogs and TP/SL touch drags comfortable on phones and tablets (desktop hovering pill stays untouched).

Trading Cortex v1.1.153 — Replaced Existing Native SL / TP & Position Boxes In-Place (Single Clean Box Per Line)

- **No More Duplicate Stop Loss / Take Profit Boxes (`v1.1.153`)**: Instead of drawing a second SL or TP box next to the exchange's existing TradingView OrderLine box, Trading Cortex now cleanly replaces the native SL, TP, and Position canvas boxes in-place (preserving TradingView's right price-axis tags, leaving Breach and regular Limit orders untouched, and instantly restoring native boxes if toggled off in Settings). Settled SL/TP boxes also pull Hypernova's exact sub-tick dollar PnL when not dragging.

Trading Cortex v1.1.152 — Real-Time Entry Box PnL Synced 1:1 to Live Positions Table

- **Exact Real-Time Entry Box PnL (`v1.1.152`)**: Fixed the Position Entry Box PnL lagging behind or differing from the Positions table on Hypernova, Kalshi Pro, and My Funded Perps. The Entry Box now tracks the live Positions table's exact Mark-Price PnL in real time via a scoped `MutationObserver` (~100ms response) so both numbers match to the exact cent, while projecting live chart price deltas when the Positions tab is hidden.

Trading Cortex v1.1.151 — Right-Click (or Esc) Cancels Stop Loss / Take Profit Drag

- **Cancel TP / SL Drag on Right-Click (`v1.1.151`)**: While dragging a Stop Loss or Take Profit line on Hypernova, My Funded Perps, or Kalshi Pro, right-clicking (or pressing `Esc`) now immediately cancels the drag without setting or modifying the order and suppresses the trailing right-click context menu.

Trading Cortex v1.1.150 — Hypernova Breach Price Shown Pre-Trade Only (Hidden Once Position Is Open)

- **Pre-Trade Only Breach Price (`v1.1.150`)**: The live red Breach Price line & badge box on Hypernova now displays only while you are flat and previewing an order in the Order Ticket, and automatically hides whenever a position is open on the chart.

Trading Cortex v1.1.149 — Hypernova Live "Breach Price" Red Line & Customizable Box

- **Live Red "Breach Price" Line & Badge Box on Hypernova (`v1.1.149`)**: Draws a dynamic red horizontal line and matching pill box (`Breach Price · $XX.XXX`) on Hypernova's chart that moves in real time with both your Order Ticket preview (`[data-testid="order-details-breach-price"]`) as you adjust size/leverage/Long-Short AND your open position's Breach Price (`td[data-testid$="-breach"]`), including a clamped `▲ Above chart` / `▼ Below chart` red badge when zoomed inside the breach level and automatic anti-overlap against the Current Price pill.
- **Full Hypernova Settings (`v1.1.149`)**: Open **Perp Firms → Hypernova** (or **Hypernova Chart Visuals...** in the Cortex menu) to toggle the Breach Price line on/off and customize its color, line style (solid/dashed/dotted), thickness, opacity, label text, font/box sizing (`8–22px`), alignment, and price display with live preview.

Trading Cortex v1.1.148 — Emergency Stability Fix: Eliminated Cross-Frame Storage/Config Feedback Loop & Restored Instant Performance

- **Eliminated Browser Instability / Freeze Loop (`v1.1.148`)**: Fixed a cross-frame `localStorage` `storage` event ↔ `VEST_TV_CONFIG_UPDATE` ↔ `restoreSidebarSelections()` infinite feedback loop introduced in `v1.1.147` between the main trading page and same-origin `blob:` TradingView chart iframes.
- **Zero-Loop Sync & Safe Single-Pass Sidebar Restore (`v1.1.148`)**: Stopped `content-main.js` from echoing `__trading_cortex_isolated_settings__`, gated `storage` & `BroadcastChannel` listeners to the top window only, deduplicated identical settings/sidebar broadcasts (`getSubstantiveSettingsDigest`), removed React Fiber mutations and synthetic `Escape` dispatches during sidebar restore, locked sidebar restore to a single lightweight pass per page load with zero IPC broadcasts, and eliminated full-DOM layout scans in `scanDomSidebarGroupSlots()`.

Trading Cortex v1.1.147 — Fixed Drawing Tool Memory Not Saving & Stopped Line/Rectangle Pre-Selection on Refresh

- **No More Pre-Selected Line or Rectangle on Refresh (`v1.1.147`)**: Fixed `isElementActive()` falsely matching TradingView's `isInteractive-*` button class as active, fixed `drawing_tool_changed` and `saveCurrentSidebarState()` so finishing a drawing or pressing Escape accurately saves Crosshair (`cursor`), and ensured `restoreSidebarSelections()` always returns TradingView cleanly to **Crosshair** (clicking TradingView's actual `[data-name="linetool-group-cursors"]` Cross button + verifying `selectedLineTool()`) unless **Keep drawing** (`stayInDrawingMode`) is explicitly enabled.
- **Reliable Drawing Tool Group Slot Persistence (`v1.1.147`)**: Fixed sidebar group slots (e.g., Horizontal Ray, Rectangle, Magnet, Lock All Drawings, Keep Drawing/`drawginmode`) genuinely saving and restoring across refreshes via expanded TradingView toolbar storage keys, timestamp-aware `mergeSidebarState()`, single-frame ownership + shared restore locks (eliminating top-frame vs chart-iframe overwrites and double-toggles), boot-default protection, and a silent zero-flash flyout fallback for TradingView builds that ignore `selectLineTool()` slot updates.

Trading Cortex v1.1.146 — Immediately Clears Position Entry Box & Stop Loss / Take Profit Lines When Flat

- **Instant Flat Cleanup (`v1.1.146`)**: Fixed the Position Entry Box (`LONG`/`SHORT`) and Stop Loss / Take Profit boxes lingering on the chart after closing a trade on Hypernova, Kalshi Pro, and My Funded Perps. Now detects when the active `Positions` panel unmounts its table to show `"No Open Positions"`, when Hypernova's tab drops its `(1)` count badge, when the order ticket shows `Current Position: FLAT`, or when a live `/positions` API response returns `[]` — immediately wiping all cached positions, manual TP/SL overrides, and chart overlay boxes.

Trading Cortex v1.1.145 — Fixed Cortex Pill, Bars & Docks Appearing Above Exchange Modals

- **Always Stays Behind Exchange Modals (`v1.1.145`)**: Lowered all persistent Trading Cortex overlays (the floating **Cortex** pill, minimized taskbar pills `INSTRUMENT TRADES` / `CORTEX DIAG` / `UPCOMING NEWS`, top/bottom bars, Range/OB/Accounts Risk boxes, and detached Positions panel) from `z-index: 2147483640` into a modal-safe band (`z-index: 10`–`38`) and removed the legacy header `z-index: 1005` override.
- **Automatic Site-Modal Stacking Guard (`v1.1.145`)**: Added live detection of native exchange modals and full-screen dimmed backdrops (`body.vest-site-modal-open`) that automatically drops all persistent Cortex bars/pills to `z-index: 1` (and closes the Cortex dropdown) whenever an exchange modal opens — while Cortex's own Settings dialog still opens cleanly on top when requested.

Trading Cortex v1.1.144 — Fixed Kalshi Pro Positions/TP-SL Blotter & My Funded Perps Live Position Detection

- **Kalshi Pro Position Entry Box & Live TP/SL Submission (`v1.1.144`)**: Fixed `KX*PERP` chart symbol matching (`KXTSMPERP` → `TSM`, `KXHYPEPERP` → `HYPE`, `KXUSTECH100PERP` → `USTECH100`), added full support for both Kalshi Pro's Card & Desktop Table blotter layouts (`div[data-perps-blotter="true"]`), and wired Kalshi Pro's exact `Edit TP/SL` modal (`#perps-tpsl-tp-price`, `#perps-tpsl-sl-price`, `Delete`, `Confirm`) with an auto-fill guard so Kalshi's suggested +15%/-15% opposite field is never accidentally submitted.
- **My Funded Perps Tab-Independent Live Positions (`v1.1.144`)**: Added passive `fetch`/`XHR` + React Fiber live open-position capture so your 2-row Entry Box (`LONG`/`SHORT` + `BE`/`TP`/`SL`/`×`) and Green TP / Red SL boxes appear on My Funded Perps even when you're viewing the **Accounts** tab instead of **Positions**, stopped tab switches from wiping cached positions, fixed leverage-prefix ticker parsing (`5x BTC-USD`), and ensured newly recreated chart iframes hydrate immediately on coin switches.

Trading Cortex v1.1.143 — Rolled Out Interactive Chart Visuals & Trade Controls to My Funded Perpetuals & Kalshi Pro

- **Full Rollout to My Funded Perps & Kalshi Pro (`v1.1.143`)**: The 2-row **`LONG`/`SHORT` Position Entry Box** (`BE` / draggable `TP` / draggable `SL` / `×`), **Green TP & Red SL Dollar + Price Boxes**, direct native **"Current Price" Line styling + label**, and **live font size sliders** are now active (ON by default) across **My Funded Perpetuals**, **Kalshi Pro**, and **Hypernova**, with independent per-firm toggles in **Perp Firm Settings** and a quick **`<Venue> Chart Visuals...`** shortcut in the Cortex dropdown menu.
- **Multi-Venue Table & TP/SL Modal Wiring (`v1.1.143`)**: Added My Funded Perps Base UI table/dialog selectors (`table[data-slot="table"]`, `Side` column, `#take-profit-price`, `#stop-loss-price`, `[data-slot="dialog-content"]`) and Kalshi Pro contract/side support alongside Hypernova's exact `data-testid` order submission.

Trading Cortex v1.1.142 — Live Hypernova TP / SL / Breakeven & Close Order Submission

- **Real Hypernova TP/SL & Breakeven Submission (`v1.1.142`)**: Fixed dragging **SL**, dragging **TP**, clicking **BE**, and clearing TP/SL so they now open Hypernova's exact `[data-testid="position-tpsl"]` modal, populate `tpsl-sl-price-input` / `tpsl-tp-price-input` with Hypernova's 5-sig-fig tick precision and React `_valueTracker` sync, click `tpsl-confirm`, and verify submission — automatically reverting the chart line with a toast if Hypernova rejects an invalid price (e.g. SL on the wrong side of Mark Price).
- **Accurate Hypernova Position Side, PnL & Radix Close Wiring (`v1.1.142`)**: Reads Hypernova's exact `tr.trade-positions-row-short` / `long` row classes, `data-testid` cells (`symbol-text`, `-entry`, `-mark`, `-size`, `-pnl`, `position-tpsl`), and dispatches pointer events for Hypernova's Radix `close-position-menu-trigger`.

Trading Cortex v1.1.141 — Style Existing Hypernova Current Price Line Directly + Font Size Sliders

- **No More Duplicate Current Price Line (`v1.1.141`)**: Directly modifies Hypernova's existing native TradingView current price line (`priceLineColor`, `priceLineWidth`, `priceLineStyle`, and native `SeriesPriceLinePaneView` renderer) instead of drawing a second line on top of it, and cleanly restores the native line when toggled off.
- **Adjustable Font Sizing (`v1.1.141`)**: Added live **Label Font Size (`8px–22px`)** for the `"Current Price"` label pill and **Trade & TP/SL Box Font Size (`8px–18px`)** for the Position Entry Box and Green TP / Red SL boxes inside **Perp Firms → Hypernova**.

Trading Cortex v1.1.140 — Hypernova Chart Visuals: Interactive LONG/SHORT BE/TP/SL Box, Green TP & Red SL Boxes, and Customizable Current Price Line

- **Interactive 2-Row Position Entry Box (`LONG` / `SHORT`) (`v1.1.140`)**: On Hypernova, open trades now display a crisp 2-row floating box on your entry line with **`LONG`/`SHORT`**, size, live PnL, **`×`** close button, entry price, and 3 action buttons: **`BE`** (move SL to breakeven), **`TP`** (grab & drag vertically to set Take Profit), and **`SL`** (grab & drag vertically to set Stop Loss).
- **Green TP & Red SL Dollar + Price Boxes (`v1.1.140`)**: Take Profit renders in a glowing green box and Stop Loss in a glowing red box directly on their chart lines, showing both the **exact dollar amount (`+$XX.XX` / `-$XX.XX`)** and the **exact price**, with re-drag support and automatic anti-overlap shifting at breakeven.
- **Customizable "Current Price" Line (`v1.1.140`)**: Style your live current price line however you want (color, solid/dashed/dotted, thickness, opacity, label position, show/hide price) with custom label text defaulting to **`"Current Price"`**.
- **Toggleable in Hypernova Settings (All ON by Default) (`v1.1.140`)**: Open **Perp Firms → Hypernova** (or click **Hypernova Chart Visuals...** in the Cortex menu) to toggle any or all visual enhancements on/off with live chart preview.

Trading Cortex v1.1.139 — Permanently Fixed Chart Self-Resizing / Scale Snap-Back

- **Fixed All 4 Self-Resizing Root Causes (`v1.1.139`)**:
  1. Stopped the 1.5s maintenance loop from falsely triggering `handleInstrumentOrChartSwitch` when TradingView's `activeChart()` returns a new wrapper object (which was slamming `setAutoScale(true)` every 1.5s).
  2. Fixed `getLiveInstrument()` reading the live ticking price (`"59,501.4"`) from My Funded Perps's tab title as a symbol switch on every price tick.
  3. Restricted `setAutoScale(true)` to genuine symbol switches (`BTC` → `ETH`) only, ignoring formatting aliases (`BTC` vs `BTC-USD`).
  4. Stopped hijacking TradingView's internal `model.resetScroll()` and `resetPriceScale` calls.

Trading Cortex v1.1.138 — Instant Drop Settling for Draggable Cortex Pill

- **Zero Snap-Back Flash on Drop (`v1.1.138`)**: Commits and persists the pill's dropped coordinates immediately before releasing the drag state and shields against stale in-flight storage echoes for 3 seconds so releasing the **Cortex** pill stays locked right where you drop it.

Trading Cortex v1.1.137 — Silky Fast-Drag for Floating Cortex Pill Over Chart Iframes

- **Smooth Fast-Drag (`v1.1.137`)**: Added `setPointerCapture()`, a transparent full-screen iframe drag shield, and a mid-drag re-render guard so dragging the floating **Cortex** pill rapidly across TradingView chart iframes never drops or loses the drag.

Trading Cortex v1.1.136 — Fixed Blown-Up Candles & Clipped Price Scale on Timeframe Switch

- **Clean Timeframe Switching (`v1.1.136`)**: Stopped replaying stale `setVisibleRange` timestamps and locked `priceRange` across timeframe switches (which blew `1h` candles up into giant bars shooting off top/bottom of the chart), cancelled cross-timeframe save pollution during interval switches, enforced Auto-Scale on timeframe switch, and aborted delayed restore timers the instant you interact with or resize the chart.

Trading Cortex v1.1.135 — Floating, Draggable Cortex Pill (Top-Middle of Viewport)

- **Floating, Draggable Cortex Pill (`v1.1.135`)**: The **Cortex** pill now floats cleanly at the **top-middle of the viewport** (`top: 10px`) across Vest, My Funded Perps, Hypernova, and Kalshi — drag anywhere to move (saved per exchange), or double-click the 6-dot grip on the left to snap back to top-middle.

Trading Cortex v1.1.134 — Floating, Draggable Cortex Pill (Top-Middle of Viewport)

- **Floating, Draggable Cortex Pill (`v1.1.134`)**: Moved the **Cortex** pill to a clean floating, draggable pill aligned **top-middle of the viewport** by default — works identically across Vest, My Funded Perps, Hypernova, and Kalshi with zero toolbar overlap. Drag anywhere to reposition (saved per exchange), or double-click the left drag grip to snap back to top-middle.

Trading Cortex v1.1.133 — Fixed Chart Resize Snap-Back & Same-Iframe Overlay Clearance

- **Fixed Chart Resize Snap-Back (`v1.1.133`)**: Stopped the 1-second bottom-dock heartbeat from overwriting `style.flex` on `react-resizable-panels` (`[data-panel]`) splitters, kept the bottom dock strictly inside the chart panel, fixed recursive `model.resetScroll()` re-triggering, and checked live top-window focus so newly mounted iframes immediately save your zoom/scale adjustments.
- **Same-Iframe Overlay Clearance (`v1.1.133`)**: Extended Cortex pill occlusion clearance to handle overlays mounted either in the top document OR inside the TradingView chart iframe.

Trading Cortex v1.1.132 — Top-Document Overlay Clearance (TradeUnison) on Vest & My Funded Perps

- **Exact Same Bar as `Indicators` & `TradeUnison` (`v1.1.132`)**: Mounts `| CORTEX |` on TradingView's `Indicators` toolbar row on both **Vest** and **My Funded Perps**, and automatically detects floating top-document overlays (like `TradeUnison`) via `document.elementFromPoint()` to slide cleanly right past them with zero overlap (while sitting immediately after `Indicators` when no overlay is present).

Trading Cortex v1.1.131 — Visible My Funded Perps Chart Header Pill & Vest Toolbar Visibility Fix

- **My Funded Perps Visible Chart Header Pill (`v1.1.131`)**: Mounts `| CORTEX |` directly in My Funded Perps's visible chart header bar (`[NVDA 5m] [+] | CORTEX | ... [Alerts] [Price Chart]`) instead of the hidden TradingView iframe toolbar, while keeping minimized windows docked below the chart.
- **Vest Native Group Class & Occlusion Self-Check (`v1.1.131`)**: Copies TradingView's native `group-*` class onto `#vest-tv-cortex-toolbar-slot` with explicit visibility and an `elementFromPoint()` self-check so the pill stays 100% visible immediately after `Indicators` (or hops right past any covering sibling).

Trading Cortex v1.1.130 — Fixed Vest Cortex Pill Placement Immediately After Native Indicators

- **Vest Cortex Pill Fix (`v1.1.130`)**: Queries `#header-toolbar-indicators` / `[data-name="open-indicators-dialog"]` first in its own selector pass so earlier third-party buttons with `"indicator"` in their tooltip/aria-label (e.g. `TV`/`Vela` at `x = 211px`) can never hijack the anchor ahead of TradingView's native `Indicators` button (`x = 550px`).

Trading Cortex v1.1.129 — Fixed My Funded Perps Bottom Dock Covering Top Chart Toolbar & Cortex Pill

- **My Funded Perps Bottom Dock & Cortex Pill Fix (`v1.1.129`)**: Fixed `findChartBottomDockMountPoint()` to walk past `position: absolute` chart iframe wrappers to the in-flow `flex-column` container so minimized windows dock at the true bottom of the chart instead of stacking at `y = 0` over TradingView's top toolbar and hiding the `| CORTEX |` pill. Also cleans up stale empty toolbar slots across documents.

Trading Cortex v1.1.128 — Width-Verified Cortex Pill Placement & My Funded Perps Canvas Chart Fix

- **Exact `Indicators` Placement (`v1.1.128`)**: Replaced the fixed parent jump with a width-verified `toolbarRow` walk so `| CORTEX |` never overshoots into the outer wrapper behind `1m 4h`, and excluded `#vest-tv-cortex-toolbar-slot` from timeframe-favorites anchor scanning.
- **My Funded Perps Canvas Chart & Header Detection (`v1.1.128`)**: Added `<canvas>` chart viewport fallback to `findChartBottomDockMountPoint()` and widened `Price Chart` / `Alerts` header-bar detection so My Funded Perps mounts `| CORTEX |` in its chart header bar and moves minimized windows to the bottom dock.

Trading Cortex v1.1.127 — My Funded Perps Cortex Pill & Bottom Minimized Dock Fix

- **My Funded Perps Chart Header Support (`v1.1.127`)**: Added 3-tier chart toolbar detection (icon-only Indicators buttons, compact TradingView toolbars, and custom exchange chart header bars directly above the chart iframe like My Funded Perps) so the **`| CORTEX |`** pill mounts in the chart header bar and minimized windows move cleanly to the bottom dock below the chart.

Trading Cortex v1.1.126 — Right-Click Template Menu Groups (Collapsible Folders & Inline Picker)

- **Create & Organize Groups Right in the Right-Click Menu (`v1.1.126`)**: Added **`+ New Group...`**, collapsible `📁` group folders (with inline rename & delete), and a hover **`📁`** button on every template row to move templates between groups directly inside the right-click **Cortex Templates** flyout submenu — fully synced with the Template Manager.

Trading Cortex v1.1.125 — Sync Globally Venue Scope Modal & Index Price Warning

- **Venue-Scoped Global Sync (`v1.1.125`)**: Clicking **Sync globally** now prompts you to choose **Current Venue Only** (recommended, keeps exact venue pricing) or **All Venues (Cross-Exchange)** with a clear warning that different venues use different index prices and FVGs may not be identical across exchanges.

Trading Cortex v1.1.124 — Fixed Cortex Pill Placement Right After Indicators Group

- **Exact Toolbar Row Placement (`v1.1.124`)**: Inserts `| CORTEX |` directly into TradingView's `.inner-*` toolbar row immediately after the `Indicators` group (copying its flex `order` and using `z-index: 25`), matching the exact proven placement pattern of the favorite timeframes bar.

Trading Cortex v1.1.123 — Pinned Cortex Pill Immediately After `Indicators`

- **Exact `Indicators` Placement (`v1.1.123`)**: Mounted `| CORTEX |` directly adjacent to the `Indicators` button inside its own flex wrapper so it always sits immediately right after `Indicators` and never overlaps or hides behind timeframe buttons.

Trading Cortex v1.1.122 — 5-Second Auto-Update Polling

- **Instant 5-Second Update Detection (`v1.1.122`)**: Trading Cortex now automatically polls for new updates every 5 seconds while your chart tab is visible using the unthrottled raw manifest endpoint (with multi-tab deduplication and zero GitHub API rate-limit issues).

Trading Cortex v1.1.121 — Renamed Template Menu to "Cortex Templates"

- **Clearer Naming (`v1.1.121`)**: Renamed the right-click drawing menu item and drawing toolbar selector to **`Cortex Templates`** so it stands out clearly from TradingView's native `Template` item.

Trading Cortex v1.1.120 — Fixed Cortex Pill Visibility Inside TradingView Toolbar Iframe

- **Cortex Pill Now Always Visible After `Indicators` (`v1.1.120`)**: Injects self-contained pill/separator CSS directly into TradingView's chart iframe and inserts `| CORTEX |` at the top-level horizontal toolbar strip right after the `Indicators` group so it can never be hidden or clipped.

Trading Cortex v1.1.119 — Collapsible Template Groups in Right-Click Menu & Template Manager

- **Template Groups (`v1.1.119`)**: Create custom groups (e.g., `FVGs`, `Order Blocks`, `Inverted FVGs`) right from the chart's right-click **`Template ▸`** menu (`+ New Group...` and `📁` per template) or inside **Template Manager** (inline group dropdown, filter/delete chips, and editor Menu Group field). Groups expand/collapse right inside the right-click menu and remember their open/closed state.

Trading Cortex v1.1.118 — Fixed Updater Automatic Extension Reload & Browser Window Refresh

- **Automatic Post-Update Refresh Across All Trading Windows (`v1.1.118`)**: The updater now reloads the extension runtime immediately after syncing files and automatically refreshes all open trading browser windows/tabs (Vest Markets, Hypernova, MFP, Kalshi Pro, and custom firms) so every chart loads the new build automatically.

Trading Cortex v1.1.117 — Bottom-of-Chart Minimized Windows Dock (Right Below Chart Iframe)

- **Dedicated Bottom-of-Chart Minimized Dock (`v1.1.117`)**: Minimized Cortex windows (`INSTRUMENT TRADES`, `OB STATS`, `UPCOMING NEWS`, `CORTEX DIAG`, `RANGE DETECTOR`, `POSITIONS`) now dock in a sleek `38px` bar directly **below the chart viewport's iframe** (outside the chart). When nothing is minimized, the dock hides completely—reclaiming the full top header height across Vest, Hypernova, MFP, and Kalshi Pro.

Trading Cortex v1.1.116 — Cortex Pill Moved Into TradingView Top Chart Toolbar

- **Native TradingView Chart Toolbar Placement (`v1.1.116`)**: Moved the compact **CORTEX** pill directly into TradingView's top chart toolbar immediately after **Indicators**, framed by clean vertical separators (`| CORTEX |`), with cross-frame dropdown positioning so the menu always opens cleanly beneath it.

Trading Cortex v1.1.115 — Viewport-Clamped Big FVGs & Always-Visible Lower-Timeframe Labels

- **Big HTF FVG Labels Stay On-Screen on Lower Timeframes (`v1.1.115`)**: Extended or wide FVG rectangles (like `1H FVG` viewed on a `5m` or `1m` chart) now clamp cleanly to the right edge of the viewport (never past it) and automatically re-center their text inside the visible portion of the box on screen.

Trading Cortex v1.1.114 — Interactive Order Block Move/Resize & Adaptive OB Learning Engine

- **Move & Resize Order Blocks on Chart (`v1.1.114`)**: Drag the new **`✥`** handle beside `×` to move any Order Block to the exact candle/price, or hover and drag any of its 4 edges (Top, Bottom, Left, Right) to resize it—saved permanently across reloads.
- **Adaptive Learning From Moves, Resizes & `×` Removals (`v1.1.114`)**: Cortex now learns from every `×` dismissal (e.g., filtering out weak wick-only BOS or tiny-FVG setups) and every manual move/resize (e.g., body-only vs full-wick zones and candle shift preferences). Inspect active learned rules or reset anytime in **Settings → Charting Indicators → Order Blocks**.

Trading Cortex v1.1.113 — Fixed Hypernova Fixed-Header Overlap (Self-Measuring In-Flow Bar)

- **Clean Separation Below Hypernova's `Active Assessment` Header (`v1.1.113`)**: Self-measures the in-flow Cortex bar against Hypernova's fixed top header and left icon rail so it always sits cleanly **below** `Active Assessment` / `A1` and pushes the ticker & chart directly below it with zero overlap.

Trading Cortex v1.1.112 — Hypernova In-Flow Cortex Bar (Clean Top/Bottom Separation)

- **In-Flow Layout Container on Hypernova (`v1.1.112`)**: The Cortex black bar now mounts directly in normal document flow as its own flex row right between Hypernova's top header (`Active Assessment` / `A1`) and the ticker/chart workspace below—forcing top content above it and bottom content below it with zero overlap.

Trading Cortex v1.1.111 — Fixed Chart Viewport Snap-Back on Resize & Out-of-Focus Tab Fighting

- **Zero Chart Snap-Back on Resize (`v1.1.111`)**: Fixed child-iframe focus flips, cleared stale `lastChartSettingsMeta` replays after dispatch, and added a 15-second interaction/resize shield so resizing, zooming, or panning a chart never snaps back to an older position.
- **Strict Per-Exchange & Focus Isolation (`v1.1.111`)**: Scoped chart viewport sync by exchange hostname (so Vest Markets and Hypernova charts on the same ticker never overwrite each other) and stopped idle/out-of-focus charts from flushing stale viewports on blur.

Trading Cortex v1.1.110 — Hypernova Top Bar Chart Alignment & Zero Menu/Sidebar Overlap

- **Hypernova Chart Alignment (`v1.1.110`)**: The Cortex black top bar now aligns flush with the left edge of the Hypernova chart workspace (clearing the left icon rail).
- **No Overlap Over Menus, Dropdowns & Pull-Out Sidebars (`v1.1.110`)**: Adjusted layering (`z-index: 15`) on Hypernova for both the Cortex top bar and the Accounts & Risk pill so Hypernova's pull-out sidebar, dropdowns, and chart menus always appear cleanly on top.

Trading Cortex v1.1.109 — Added Hypernova (app.hypernova.xyz/trade) Support

- **Hypernova Built-In Support (`v1.1.109`)**: Trading Cortex now runs natively on `https://app.hypernova.xyz/trade` (`hypernova.xyz`), complete with a built-in **Hypernova** firm profile in Settings, custom SVG emblem, and venue recognition across alerts and overlays.

Trading Cortex v1.1.108 — Eliminated `AudioContext was not allowed to start` Chrome Extension Error

- **Fixed Web Audio Autoplay Error (`v1.1.108`)**: Switched Web Audio unlock listeners from `pointerdown`/`mousedown` to genuine gesture-completion events (`click`, `mouseup`, `pointerup`, `touchend`, `keydown`) with strict `isTrusted` and `navigator.userActivation` guards so Chrome never logs an `AudioContext` autoplay error in `chrome://extensions`.

Trading Cortex v1.1.107 — Dynamic Box-Fitted Order Block Text Sizing

- **Session-Box Style Auto-Fitted OB Text (`v1.1.107`)**: Order Block labels now center and dynamically scale to fit each box's visible width and height (just like Session Boxes), with your Text Size sliders (`8px–48px`) acting as the max cap and the `×` dismiss pill neatly tucked in the top-right corner.

Trading Cortex v1.1.106 — 1-Click Persistent Order Block Removal (×) & Restore

- **1-Click Remove Invalid Order Blocks (`v1.1.106`)**: Every Order Block label (native chart & MTF `5m`/`15m`/`1h`/`4h`) now includes a compact **`×`** button. Clicking it immediately hides the Order Block and saves its persistent key (`SYMBOL|TF|SIDE|TIME`) so it never redraws across page reloads, timeframe switches, or browser tabs.
- **Restore Removed Order Blocks (`v1.1.106`)**: View how many Order Blocks are hidden and click **`Restore All Removed OBs`** anytime in **Settings → Charting Indicators → Order Blocks**.

Trading Cortex v1.1.105 — Multi-Timeframe Order Blocks (5m / 15m / 1h / 4h) + Custom Colors & Text Sizing

- **5m, 15m, 1h & 4h Order Blocks on Any Chart (`v1.1.105`)**: Overlay `5m`, `15m`, `1h`, and `4h` Order Blocks on any active chart timeframe using TradingView's native datafeed, passive timeframe caching, instant resampling, and live forming-bar stitching—with left-edge clamping so active HTF zones stay visible on lower-timeframe charts.
- **Custom Per-Timeframe Colors, Opacity & Text Sizing (`v1.1.105`)**: Independently toggle `5m`, `15m`, `1h`, and `4h` Order Blocks, customize each timeframe's Bullish & Bearish colors and opacity, and adjust both standard and MTF Order Block label text sizes (`8px–20px`) in **Settings → Charting Indicators → Order Blocks**.

Trading Cortex v1.1.104 — Fixed Child-Iframe Clearing Loop & Price-Axis Compositor Flicker

- **Fixed Child-Iframe Overlay Fighting (`v1.1.104`)**: Added `isYieldingChartToTopWindow()` at the top of `renderIctSessionIndicators()` so child iframes yielding to `window.top` exit immediately instead of calling `clearAllChartOverlays()` on every tick.
- **Removed `will-change` Canvas Tearing (`v1.1.104`)**: Removed GPU layer hints (`will-change: contents`/`transform`) from price-axis session badges while keeping pooled DOM node reuse so labels stay rock-solid over TradingView's price axis canvas.

Trading Cortex v1.1.103 — Eliminated Session Line Price-Axis Label Flickering

- **Zero-Flicker Price-Axis Session Badges (`v1.1.103`)**: Replaced full `innerHTML` teardown on every price tick with persistent pooled badge nodes using GPU-composited `translate3d` positioning and owner-scoped cross-frame protection (`data-vest-owner`), eliminating flickering on session High/Low price scale labels.

Trading Cortex v1.1.102 — Eliminated Chart Flickering on Instrument & Account Switches

- **Zero Flicker on Instrument / Account Switches (`v1.1.102`)**: Stopped clearing overlays during transient empty-bar loading frames and preserved the cached chart canvas across `/trade` symbol changes.
- **Dirty-Checked Overlay Repainting (`v1.1.102`)**: Cached canvas/button styles and render signatures so the Accounts & Risk overlay only repaints when its data, symbol, config, or geometry actually changes instead of thrashing every frame.

Trading Cortex v1.1.101 — Fix Double Chart Overlay on Timeframe Switch & Portfolio Ghost Chart

- **Fixed Double Chart Overlays (`v1.1.101`)**: Excluded `#vest-accounts-risk-overlay-canvas` from `findMainChartPaneCanvas()` and validated TradingView container ancestry so timeframe switches can never self-target our overlay canvas or double-render candles/indicators.
- **Instant Cleanup on Portfolio & Non-Chart Screens (`v1.1.101`)**: Added SPA route detection and `clearAllChartOverlays()` so navigating to **Portfolio**, **Markets**, or other non-chart tabs immediately clears all chart candles, indicator overlays, and the Accounts & Risk drawing.

Trading Cortex v1.1.100 — Clearer Per-Trade Dollar Amount Badge & Open PnL Labels

- **Unmistakable Trade Amount Badge (`v1.1.100`)**: Flat/closed account rows now explicitly display **`USE / TRADE (X%)`** with the exact dollar amount highlighted inside a bold amber pill (`$4.90`), while open positions clearly prefix live values with **`PnL`** (`PnL +$2.59`).

Trading Cortex v1.1.99 — Accounts & Risk Font Size Control & 1-Click Minimize/Expand

- **Configurable Font Size (`v1.1.99`)**: Added a live **Font Size** slider (`8px – 18px`) in **Cortex → Accounts & Risk Box...** that scales all text, dollar values, and row spacing proportionally on the chart canvas.
- **1-Click Minimize / Expand (`v1.1.99`)**: Added a compact `—` button on the top-right of the drawing header to collapse the box into a tiny single-line pill (`▸ VEST MARKETS (6) · HYPE`) when you don't need it, and click anywhere on the pill to expand it back open.

Trading Cortex v1.1.98 — Filter Internal UUID/Hex Records & Top-Window Front-Most Canvas

- **Filtered Out Random UUID/Hex Rows (`v1.1.98`)**: Rejected internal UUID sub-objects (`6e6f946a-5a6e-4246-...`) and raw hex hashes from account discovery and automatically purged them from cache, leaving only your real named firm accounts (`Account 71`, `Account 73`, etc.).
- **Top-Window Front-Most Canvas (`v1.1.98`)**: Mounted the click-through overlay canvas on `window.top.document.body` so even host-page overlays like `↕ P&L` render behind the Accounts & Risk drawing.

Trading Cortex v1.1.97 — Front-Most Accounts & Risk Canvas Layer & Lower Top Offset

- **Front-Most Chart Layer (`v1.1.97`)**: Moved the Accounts & Risk drawing onto a dedicated click-through (`pointer-events: none`) top-most overlay canvas (`z-index: 2147483640`) so nothing on the chart (`↕ P&L`, position/order badges, legend buttons, or indicators) can cover over it.
- **Lower Top-Left Placement (`v1.1.97`)**: Nudged default `offsetY` down to `108px` (auto-migrating earlier defaults) so it sits cleanly below the top-left TradingView legend and indicator config controls.

Trading Cortex v1.1.96 — Clean Account Names, Deduplication & UI Noise Filtering

- **Clean Canonical Account Names (`v1.1.96`)**: Normalized concatenated Vest account strings (`76Account 76Instant`, `71Account 71Evaluati`) and bare numbers (`71`, `73`, `76`) into clean, deduplicated names (`Account 71`, `Account 73`, `Account 76`), with live `Account Value` prioritized over secondary balance fields.
- **Filtered Non-Account UI Rows (`v1.1.96`)**: Automatically strips and purges non-account labels (`Active Positions`, `Add Funded Account`, `PA`) from the chart overlay and cache.
- **Formatting & Clearance (`v1.1.96`)**: Fixed negative dollar formatting (`-$0.20`) and nudged default top offset (`76px`) below TradingView's `^` legend button.

Trading Cortex v1.1.95 — Non-Destructive In-Place Settings Sync (Fixes Scrollbar Push-Back)

- **Fixed Settings Scrollbar Pushing Back Up (`v1.1.95`)**: Replaced full modal DOM re-rendering on live settings events with non-destructive in-place DOM patching (`syncOpenModalControlsInPlace()`). Scrolling or dragging the Settings scrollbar is never interrupted or reset while switches/badges still sync live across browsers.

Trading Cortex v1.1.94 — Settings Scroll-Jump & Accounts Toggle Fix

- **Fixed Settings Modal Jumping Back to Top (`v1.1.94`)**: Eliminated unwanted modal re-renders triggered by background viewport/account storage writes and self-save echoes. Genuine cross-browser live updates now preserve exact scroll position and open indicator drawers.
- **Fixed Accounts & Risk Master Toggle Reverting (`v1.1.94`)**: Wired `accountsrisk` directly into the Indicator Hub master toggle handler and `commitDraftAndClose()` so toggling ON/OFF persists reliably.

Trading Cortex v1.1.93 — Native Chart Canvas Accounts & Risk Drawing + All-Firm Account Discovery

- **Non-Draggable Chart Canvas Drawing (`v1.1.93`)**: Replaced the floating draggable window with a native, click-through canvas drawing rendered directly onto the TradingView chart pane at top-left (right below the OHLC legend, inside the chart). Never blocks mouse interaction or drawing tools.
- **All Firm Accounts Discovery (`v1.1.93`)**: Automatically discovers **all** accounts for the active prop/perp firm (not just the currently selected account) by passively inspecting site API responses (`fetch`/`XHR`), React Fiber state, `localStorage`, and live DOM/cross-tab state.
- **Per-Instrument Open PnL & Configurable Risk % (`v1.1.93`)**: Each account row displays its current balance, live Open PnL if open on the current chart instrument, or exact dollar risk per trade (`Balance × Risk %`) when flat/closed on that instrument.

Trading Cortex v1.1.92 — On-Chart Accounts & Per-Trade Risk Box (Top-Left Chart Overlay)

- **Top-Left Chart Accounts & Risk Box (`v1.1.92`)**: Added a compact floating widget anchored inside the top-left of the TradingView chart (to the right of the drawing toolbar and below the OHLC legend). Draggable, pinnable, minimizable to the Cortex top bar, and synced across all open browsers.
- **Multi-Account Balances & Live Open PnL (`v1.1.92`)**: Displays all tracked accounts with their current balances and real-time Open PnL, automatically aggregating live account state across open tabs/windows and the account switcher dropdown.
- **Instrument-Aware Per-Trade Risk Calculator (`v1.1.92`)**: When an account has an open position on the current chart instrument, it shows live side and Open PnL; when flat/closed on that instrument, it displays the exact dollar amount to risk per trade based on a configurable percentage (adjustable inline right inside the box or via Settings presets).

Trading Cortex v1.1.91 — Web Audio Autoplay Hardening & Order Block Precision Tuning

- **Elimination of Chrome Extension AudioContext Errors (`v1.1.91`)**: Resolved the `The AudioContext was not allowed to start` error in `chrome://extensions` by strictly preventing `.resume()` or AudioContext creation outside user gestures. The AudioContext is safely initialized upon user interactions (`click`, `pointerdown`, `keydown`), and background alert chimes only execute when the context is in the `'running'` state.
- **Institutional Order Block Validation & False-Positive Elimination (`v1.1.91`)**: Fixed an issue on 1-hour NQ charts where minor continuation pauses during strong upward rallies were falsely identified as Bullish Order Blocks. Order blocks are now strictly sourced from confirmed swing low/high origins, and Break of Structure (BOS) requires breaking a preceding swing point formed prior to the swing origin.
- **Continuous Forward Invalidation Tracking (`v1.1.91`)**: Order blocks now continuously monitor price action past mitigation: if price breaks through the invalidation boundary (`close < ob.bottom` for Bullish OB, `close > ob.top` for Bearish OB), the block is marked invalidated and cleanly removed from the chart canvas.

Trading Cortex v1.1.90 — Real-Time Cross-Browser & Cross-Tab Settings Synchronization

- **Zero-Latency Cross-Tab Sync (`v1.1.90`)**: Multi-window setups now synchronize all configuration changes in real-time across all open browsers and monitors without needing a page refresh. Disabling or enabling any setting on Browser A applies to Browser B instantaneously.
- **Triple-Layer Transport Architecture (`v1.1.90`)**:
  - `BroadcastChannel('__trading_cortex_cross_tab_sync__')` delivers instant sub-millisecond updates across tabs and windows on the same origin.
  - Window `storage` event listener captures real-time `localStorage` changes.
  - `chrome.storage.onChanged` propagates settings across different domains (`vestmarkets.com`, `myfundedperpetuals.com`, `kalshi.com`) and popup menus.
- **Instant Reactive Component Re-application (`v1.1.90`)**: Disabling any indicator (Range Detector, Order Blocks, Market Structure, Sessions, FVG, Trades, News, Diagnostics) immediately hides on-chart floating boxes, removes minimized taskbar pills, and clears drawings from the TradingView canvas on all connected screens in real-time.
- **In-Dialog Live Synchronization (`v1.1.90`)**: If the Settings Dialog or Cortex menu is already open in another window, its master toggle switches, sliders, and badges update dynamically to reflect the change, preventing stale drafts from overwriting settings.

Trading Cortex v1.1.89 — DEX Session Logout Elimination & Web Audio Autoplay Hardening

- **Zero-Disruption Update Engine (`v1.1.89`)**: Removed forced `chrome.tabs.reload()` during self-updates. Active trading tabs on Vest Markets, My Funded Perpetuals, and Kalshi Pro remain open and active without reload interruptions, preventing severed Privy/Turnkey Web3 wallet session signers.
- **Account Switcher & Auto-Restoration Safety (`v1.1.89`)**: Changed default `restoreSelectedAccount` to `false` for all DEX/prop platforms and enforced a strict `DANGEROUS_ACTIONS` blacklist preventing automated menu scanners from ever clicking disconnect or log out buttons. Generic account labels are safely ignored.
- **Chrome Autoplay Policy Hardening (`v1.1.89`)**: Completely resolved `The AudioContext was not allowed to start` errors appearing in `chrome://extensions`. AudioContext instantiation and `.resume()` are strictly gated to user gestures (`pointerdown`, `keydown`, `click`), and background alert chimes only fire when the context is active and running.
- **Fail-Safe Alert Protection (`v1.1.89`)**: Wrapped voice synthesis (`SpeechSynthesis`) and Web Audio oscillators in protective boundary blocks to ensure background trading and price alerts never throw unhandled extension exceptions.

Trading Cortex v1.1.88 — Institutional Order Block On-Chart Performance Stats Screen (1:3 RR)

- **On-Chart Performance Stats Screen (`v1.1.88`)**: Added an interactive floating stats screen (`#vest-chart-ob-stats-box`) inside the TradingView chart viewport for the Institutional Order Blocks indicator.
- **1:3 Risk:Reward Win/Loss Tracking (`v1.1.88`)**: Automatically tracks every mitigated Order Block trade forward in time from entry:
  - Bullish OBs enter at `ob.top` with SL at `ob.bottom` and TP at `ob.top + 3 * risk`.
  - Bearish OBs enter at `ob.bottom` with SL at `ob.top` and TP at `ob.bottom - 3 * risk`.
  - Counts Winners, Losers, and Pending trades with Net R-multiple, Profit Factor, and Expectancy.
- **Directional Win/Loss Breakdown (`v1.1.88`)**: Displays separate win/loss records and win rates for Long Order Blocks vs Short Order Blocks.
- **Interactive Window Features (`v1.1.88`)**: Draggable with chart boundary clamping, sticky pin button (`#vest-cosb-pin-btn`), minimize-to-pill (`#vest-cosb-restore-btn`), and direct Settings navigation button (`#vest-cosb-btn-settings`).
- **Settings Drawer Controls (`v1.1.88`)**: Added toggle to show/hide the stats box, slider for target R:R ratio (1.0 to 10.0 RR), and a button to reset box position.

Trading Cortex v1.1.87 — Range Detector Directional Trending, Timeframe Switcher, 1m Support & Sticky Pin

- **Directional Trending (`v1.1.87`)**: Identifies whether the non-ranging market is **`▲ TRENDING LONG`** or **`▼ TRENDING SHORT`** across all monitored timeframes based on lookback moving averages, net displacement, and channel position.
- **Interactive Timeframe Switcher (`v1.1.87`)**: Clicking any timeframe row or chip in the Range Detector box switches the TradingView chart directly to that resolution.
- **1m Timeframe Support (`v1.1.87`)**: Added `'1m'` to default monitored timeframes (`['1m', '5m', '15m', '1h', '4h', '1D']`).
- **Sticky Pin Button (`v1.1.87`)**: Added sticky/pin button (`#vest-crb-pin-btn`) to the blue title bar to lock the widget in place across page refreshes.
- **Immediate Settings Routing (`v1.1.87`)**: Clicking the gear button (`⚙`) in the title bar opens the Settings Dialog directly on the Charting Indicators tab with the Range Detector drawer expanded and focused.

Trading Cortex v1.1.86 — Web Audio Autoplay Policy & AudioContext Extension Error Fix

- **Chrome Autoplay Policy Compliance (`v1.1.86`)**: Eliminated the Chrome extension error *"The AudioContext was not allowed to start. It must be resumed (or created) after a user gesture on the page"*. Web Audio context creation is guarded by `canPlayWebAudio()` and user activation status.
- **Shared Singleton AudioContext (`v1.1.86`)**: Replaced per-chime `new AudioContext()` instantiation with a shared singleton that passively unlocks on the first user interaction, preventing audio context exhaustion and memory leaks.

Trading Cortex v1.1.85 — Range Detector Audible Alerts Enhanced with Instrument, Venue & Timeframe

- **Full Context Voice Speech Announcement (`v1.1.85`)**: Voice synthesis alert triggered when entering a new consolidation range now explicitly states the **Instrument** (e.g. `HYPE Perpetual`, `NQ`), **Venue** (`Vest Markets`, `MyFundedPerpetuals`, `Kalshi Pro`), and **Timeframe** in natural speech (`"15 minute"`, `"1 hour"`, `"daily"`).
  - Example spoken alert: *"Range detected on HYPE on Vest Markets, 15 minute timeframe."*
- **Synchronized Visual Toast (`v1.1.85`)**: Screen toast notification updated to match the venue and natural timeframe format.

Trading Cortex v1.1.84 — Range Detector (Multi-Timeframe) with Glowing Blue Box & Audible Alerts

- **Multi-Timeframe Range Detector Engine (`v1.1.84`)**: Evaluates market consolidation vs. trending expansion across multiple timeframes (`5m`, `15m`, `1h`, `4h`, `1D`) using Choppiness Index (CHOP), ADX, and channel containment.
- **On-Chart Floating Range Detector Box (`v1.1.84`)**: Draggable widget featuring a **blue title bar with white text**, **slight blue glow halo**, and color-coded status pills (**green** for Ranging, **red** for Trending).
- **Audible Alerts on New Range Transitions (`v1.1.84`)**: Synthesized voice alert (*"Range detected on [Symbol] [Timeframe]"*) and chime tone when a new consolidation range begins.
- **Charting Indicators Hub Integration (`v1.1.84`)**: Dedicated indicator tile with master slider switch, expandable settings drawer, and quick Studio dropdown menu button.

Trading Cortex v1.1.83 — Institutional Order Block Color Validation & Range Capping

- **Strict Opposite-Color Candle Rule (`v1.1.83`)**: Enforces that Bullish Order Blocks must be down/bearish candles (`close <= open`) and Bearish Order Blocks must be up/bullish candles (`close >= open`), eliminating false order blocks on continuation candles during prolonged rallies/selloffs.
- **Anomalous Mega-Candle Range Capping (`v1.1.83`)**: Automatically caps outlier candles (> 3x average candle range, e.g. 560-point NQ drop) to the actual absorption zone, preventing oversized boxes from covering half the chart.
- **Cleaned Up Mid-Air Clustered Blocks (`v1.1.83`)**: Pure trend expansion candles with gaps without a preceding opposite-color base candle are rejected as continuation gaps rather than valid institutional order blocks.

Trading Cortex v1.1.82 — Order Block Strict Coordinate Anchoring & Zero Left/Right Drift

- **Zero Leftward Drift (`v1.1.82`)**: Fixed coordinate mapping in `barToX` to prioritize `timeToCoordinate(timeSec)` and harmonized internal array indices with TradingView `TimePointIndex`, completely eliminating the bug where order blocks stretched thousands of pixels to the left.
- **Strict Left Edge Locking (`v1.1.82`)**: Hard-anchored `boxLeft` directly to `rawStartX - halfBarW`, guaranteeing boxes never extend to the left of their origin bar.
- **New "On Candle Only" Extension Mode (`v1.1.82`)**: Added a 3rd option to **Zone Extension Mode** in the settings drawer allowing traders to display the Order Block exclusively over the origin candle itself without any left or right extension.
- **Full Settings Draft Syncing (`v1.1.82`)**: Wired Order Blocks and Market Structure controls directly into `syncCurrentPaneToDraft()` for persistent configuration across all drawer inputs.

Trading Cortex v1.1.81 — Exact Order Block Placement on Impulsive Moves

- **Accurate Impulsive Origin Placement (`v1.1.81`)**: Order blocks now consistently anchor to the true origin candle right before every impulsive displacement move (`obIdx = g - 1`) across all chart timeframes.
- **Immediate Swing Leg Structure Break (`v1.1.81`)**: Evaluates structure breaks against the immediate swing leg leading into the origin candle, eliminating the issue where major reversal pivots were ignored because price didn't break an ancient macro low from days ago.
- **Anti-Stacking Protection (`v1.1.81`)**: Prevents duplicate overlapping order blocks from cluttering the chart during multi-candle momentum runs.

Trading Cortex v1.1.80 — Strict Order Block Gap Anchor Alignment

- **Strict FVG Anchor Alignment (`v1.1.80`)**: Corrected `computeOrderBlocksFromBars` to strictly anchor Order Blocks to the candle immediately preceding the displacement candle that creates the Fair Value Gap (`obIdx = g - 1`).
- **Eliminated Disconnected Zones & Erroneous Badges (`v1.1.80`)**: Fixed downstream drift that drew Order Block zones on candles disconnected from the gap or during unrelated mid-trend consolidations, ensuring mitigation badges (`▲ BUY OB` / `▼ SELL OB`) fire accurately on true origin candle retests.

Trading Cortex v1.1.79 — Market Structure (BOS / MSS / CHoCH) & Order Block Origin Candle Fix

- **Market Structure Indicator (`v1.1.79`)**: Real-time Break of Structure (BOS) and Change of Character (CHoCH / MSS) on-chart indicator with configurable swing lookback (3–20 bars), close vs. wick break mode, label styles (BOS/CHoCH or BOS/MSS), dashed/solid lines, and custom colors.
- **Unified Hub & Shortcut Integration (`v1.1.79`)**: Fully integrated into Charting Indicators hub with live draft syncing, on-demand settings drawer, and quick Studio dropdown menu entry.
- **Fixed Order Block Origin Candle Selection (`v1.1.79`)**: Fixed swing peak origin selection in `computeOrderBlocksFromBars` to search backward for the true last up (bullish/green) candle before downward displacement, eliminating erroneous red candles marked as bearish order blocks.

Trading Cortex v1.1.78 — Update Center compareSemver & Double "vv" Fix

- **Resolved `compareSemver is not defined` (`v1.1.78`)**: Fixed a ReferenceError when the GitHub dev channel falls back to unmetered Raw CDN during API rate limits.
- **Eliminated Double `vv` Display (`v1.1.78`)**: Standardized version display formatting with `formatV` and updated `cleanVersion` to strip any extra leading `v` prefixes.

Trading Cortex v1.1.77 — Charting Indicators Tile Click: Toggle Settings When ON, Turn ON When OFF

- **Context-Aware Tile Click (`v1.1.77`)**: Clicking an indicator tile now toggles its settings drawer open/closed if the indicator is already ON. If the indicator is OFF, clicking it enables the indicator.
- **Accidental Disabling Protection (`v1.1.77`)**: Prevents clicking an indicator to configure it from inadvertently turning it off, while preserving the master toggle switch on the right for explicit on/off control.

Trading Cortex v1.1.76 — Settings Box 80% Default Sizing & 8-Directional Edge/Corner Resizing

- **80% Default Open Dimensions (`v1.1.76`)**: Settings box now opens at a full 80% of viewport size (`80vw` x `80vh`), removing restrictive pixel caps.
- **Drag-Resize From Any Side (`v1.1.76`)**: Added dedicated resize handles along all 4 edges (Top, Bottom, Left, Right) and all 4 corners (Top-Left, Top-Right, Bottom-Left, Bottom-Right) with smooth opposing-edge anchoring.

Trading Cortex v1.1.75 — Institutional Order Blocks (Smart Risk) with On-Chart Order Entry & Audible Alerts

- **Institutional Order Blocks Engine (`v1.1.75`)**: Built complete indicator adhering to the Smart Risk strategy rules (Origin candle selection + aggressive displacement + Fair Value Gap + BOS/ChoCH breakout).
- **On-Chart Order Entry Badges (`v1.1.75`)**: Visualizes real-time `▲ BUY OB` and `▼ SELL OB` order entry icons with projected opposite-wick Stop Loss and configurable Risk:Reward (default 1:2.0) Take Profit target lines.
- **Audible Alerts (`v1.1.75`)**: Dual-layer alert system featuring synthesized voice callouts (*"Bullish Order Block Mitigated. Enter Long."* / *"Bearish Order Block Mitigated. Enter Short."*) and Web Audio chimes.
- **Charting Indicators Hub (`v1.1.75`)**: Integrated into the unified indicators drawer with on-demand Settings button, unpersisted collapsed drawer state, test alert button, and full slider parameter customization.

Trading Cortex v1.1.74 — Charting Indicators On-Demand Settings Button & Transient Expansion

- **On-Demand Settings Button (`v1.1.74`)**: Toggling an indicator ON displays a sleek "Settings" button next to the master toggle slider instead of immediately dropping down the full settings form.
- **Click-to-Configure Settings Drawer (`v1.1.74`)**: Clicking the Settings button smoothly opens or closes the configuration drawer for that specific indicator.
- **Unpersisted Collapsed State (`v1.1.74`)**: All indicator drawers remain cleanly collapsed when opening the Settings dialog, returning to collapsed state whenever the dialog is closed and reopened.

Trading Cortex v1.1.73 — Settings Dialog Drag-Resizing, Glass Opacity Slider & Unload Violation Fix

- **Drag-Resizable Settings Box (`v1.1.73`)**: The settings dialog can now be made significantly smaller (`min-width: 440px`, `min-height: 320px`) with responsive layout scaling and a dedicated bottom-right drag grip handle (`.vest-tvs-resize-handle`).
- **Dialog Glass Opacity Slider (`v1.1.73`)**: Added a dynamic opacity slider (15% to 95%, default 78%) for the frosted glass backdrop under the About tab with live CSS variable updates and persistent storage.
- **Eliminated `unload` Permissions Policy Warning (`v1.1.73`)**: Guarded `window.addEventListener('unload')` in `content/content-main.js` to silence Chrome's deprecated unload permissions policy violation warning.

Trading Cortex v1.1.72 — Charting Indicators Trade Duration ReferenceError Fix

- **Resolved `formatTradeDurationHuman` ReferenceError (`v1.1.72`)**: Fixed an `Uncaught ReferenceError: formatTradeDurationHuman is not defined` that triggered when clicking the "Charting Indicators" tab if closed positions existed in the current session.
- **Unified Function Names & Compatibility Alias (`v1.1.72`)**: Standardized the duration formatting call to `formatTradeDuration(t.durationMs)` and exported `const formatTradeDurationHuman = formatTradeDuration` as a resilient alias.
- **VM Regression Test Suite (`v1.1.72`)**: Added end-to-end VM modal rendering tests with populated closed trades in `tests/charting-indicators-hub.test.js` to prevent any runtime indicator drawer crashes.

Trading Cortex v1.1.71 — Charting Indicators Tile Expansion & Master Toggle Lifecycle Fix

- **Event Listener Lifecycle Resolution (`v1.1.71`)**: Fixed an issue where master toggle sliders and tile header accordion clicks on the Charting Indicators panel did not respond due to listeners being queried during template rendering prior to DOM insertion.
- **Wired inside `wireDialogEvents()` (`v1.1.71`)**: Integrated tile header and master switch listeners directly into `wireDialogEvents()`, ensuring all 8 indicator tiles and sliders are immediately active upon navigation or dialog opening.
- **Drawer Auto-Expansion on Deep Link (`v1.1.71`)**: Opening an indicator via Cortex dropdown menu or deep link smoothly scrolls to the target tile, expands its settings drawer, and flashes the highlight glow.
- **Real-Time Badge & Drawer Reactivity (`v1.1.71`)**: Toggling indicators instantly updates the `ON`/`OFF` badge, sets the `.is-enabled` tile border, drops down or collapses the drawer, and updates draft settings.

Trading Cortex v1.1.70 — Multi-Window Chart Timeframe Isolation & Viewport Synchronization

- **Strict Timeframe Isolation Across Multi-Chart Setups (`v1.1.70`)**: Charts open on different timeframes (e.g., 15m on screen 1, 1m on screen 2, 5m on screen 3) maintain their own independent timeframes and will never be forced to match another tab's resolution.
- **Window Storage Event Guard (`v1.1.70`)**: Intercepts and drops incoming cross-tab storage events for `tradingview.chartproperties` and `IntervalWidget`, blocking TradingView's native cross-tab sync from hijacking background charts.
- **Cleaned Storage Pre-Hydration (`v1.1.70`)**: Stripped raw `tradingview.chartproperties` from localStorage persistence and pre-hydration so new and restored tabs mount with their native or URL timeframe.
- **Strict Resolution Matching for Viewport Sync (`v1.1.70`)**: Live cross-window viewport synchronization only applies if the receiving chart's active resolution matches the authoring chart's resolution (e.g. 15m $\rightarrow$ 15m). Background charts on 1m or 5m remain completely untouched.
- **Timeframe Switch Memory Restoration (`v1.1.70`)**: Switching a chart to 15m automatically retrieves and restores the last known focused settings for that specific timeframe (`viewportsByChart[symbol|15]`), making that chart the authoritative author for subsequent changes.

Trading Cortex v1.1.69 — Unified "Charting Indicators" Hub & Expandable Settings Tiles

- **Consolidated "Charting Indicators" Hub (`v1.1.69`)**: Moved all 8 on-chart indicators (`sessions`, `autofvg`, `news`, `trades`, `candleohlc`, `positionhud`, `faillines`, `cortexindicator`) from separate left sidebar tabs into a single unified navigation section titled "Charting Indicators".
- **Interactive Indicator Tile Boxes (`v1.1.69`)**: Each indicator is presented in an individual tile card featuring its accent color icon, title, description, live `ON` / `OFF` status badge, and a master toggle slider switch.
- **Dynamic Expandable Settings Drawers (`v1.1.69`)**: Toggled OFF indicators show a clean collapsed card with no clutter. Toggling an indicator ON smoothly drops down its complete settings box right below the title header with all configuration controls, sliders, and color pickers.
- **Header Click & Deep Linking (`v1.1.69`)**: Clicking anywhere on the tile header toggles the master switch. Deep links and menu actions smoothly scroll directly to that indicator tile and apply an accent glow.

Trading Cortex v1.1.68 — Native Timeframe Favoriting on MFP & Kalshi Pro

- **Native Timeframe Favoriting on MFP & Kalshi Pro (`v1.1.68`)**: Disabled injected timeframe buttons and star indicators on My Funded Perpetuals and Kalshi Pro so their native TradingView timeframe favorite stars and buttons work natively without duplicate buttons or event interception.
- **Deep Frame & Origin Detection (`v1.1.68`)**: Added multi-tier frame detection (including `ancestorOrigins`, `referrer`, and top origin inspection) ensuring nested chart iframes accurately inherit platform rules.
- **Per-Firm Timeframe Favorites Setting (`v1.1.68`)**: Added an explicit "Chart Timeframe Favoriting" toggle in Perp Firm Settings for every firm (default `false` on MFP and Kalshi Pro, `true` on Vest Markets).
- **DOM Cleanup & Preservation on Vest (`v1.1.68`)**: Existing injected timeframe containers are immediately removed from DOM when native favoriting is active, while full custom timeframe favoriting remains supported on Vest Markets.

Trading Cortex v1.1.67 — Kalshi Pro Integration & Perp Firm Settings Streamlining

- **Kalshi Pro Support (`v1.1.67`)**: Added full support for Kalshi Pro (`pro.kalshi.com`, `kalshi.com`), featuring Cortex bar top-anchoring below the navigation header, TradingView chart enhancement, and automatic market symbol detection.
- **Official Kalshi Pro Vector Branding (`v1.1.67`)**: Added custom Kalshi Pro SVG logo in signature `#00D26A` green across the firm grid and settings card.
- **Streamlined Interactive Tiles (`v1.1.67`)**: Removed "+ Add Perp Firm" and delete buttons. Users can seamlessly click any tile from any open browser window to configure its layout, offsets, margin, leverage, and account persistence.
- **Removed Legacy Vest Exchange (`v1.1.67`)**: Removed Vest Exchange from default configurations and cleansed stored settings.

Trading Cortex v1.1.66 — Left Drawing Toolbar Persistence & Desync Self-Healing

- **DOM Ground-Truth Visibility (`v1.1.66`)**: Rewrote toolbar visibility detection to check actual DOM container elements, magnet buttons, and group slots rather than internal TradingView JS state flags, eliminating false-positive reports in the dropdown menu.
- **Eliminated False Collapse Triggers (`v1.1.66`)**: Fixed selector collisions where "Hide Drawings" controls erroneously clicked TradingView's "Hide Drawing Tools" collapse button during startup restoration.
- **Multi-Tier Recovery & Action State Self-Healing (`v1.1.66`)**: Automatically detects when TradingView's internal toolbar state desynchronizes from the DOM and heals it via API commands, left-edge toggle clicks, and resynchronized action execution.
- **Accurate Dropdown Badge & Toggle (`v1.1.66`)**: The Cortex dropdown badge accurately indicates `VISIBLE` or `HIDDEN` based on DOM reality, and clicking toggles the toolbar directly.

Trading Cortex v1.1.65 — Bottom Panel Re-Docking & Height Restoration

- **Guaranteed Positions & Orders Re-Docking (`v1.1.65`)**: Fixed an issue where re-docking the bottom positions and orders panel from floating/detached or minimized mode collapsed the table container, showing only the tab bar and an empty void until browser refresh.
- **True Docked Height Preservation (`v1.1.65`)**: Captures and preserves the user's docked height (`panel.dataset.vestDockedHeight`) before detaching or minimizing, and restores explicit height, `min-height: 180px`, `flex: 0 0 auto`, and `display: flex; flex-direction: column;` when docked.
- **Chart Flex & Height Recovery (`v1.1.65`)**: Resolves chart container height override collision, ensuring chart elements properly release full-screen allocation and return to `flex: 1 1 0%`.
- **Virtualizer & React Tab Wake-Up (`v1.1.65`)**: Immediately dispatches scroll and resize events across inner containers and synchronizes active React tab state on re-dock so table headers and rows render instantly without requiring a page refresh.

Trading Cortex v1.1.64 — Viewport Bleed-Through Elimination & Dialog Glass Setting

- **Eliminated Viewport Bleed-Through on Dialogs (`v1.1.64`)**: Floating Positions & Orders window, settings dialog, template manager, and floating boxes feature 100% solid, fully opaque backdrops (`#0b0f19` / `#0d121d`) with `backdrop-filter: none !important;` by default. Viewport candlesticks, wicks, and chart lines can no longer bleed through.
- **Configurable Dialog Glass Effect (`v1.1.64`)**: Added a user-controllable *Dialog Glass Effect* switch in Cortex Settings under "Display & Dialog Appearance" and a 1-click quick-toggle directly in the Cortex dropdown menu. When enabled, dialogs feature a modern translucent frosted-glass aesthetic.
- **Isolated Stacking Context & Elevated Z-Index (`v1.1.64`)**: Detached Positions & Orders window has `isolation: isolate` and elevated `z-index: 2147483640` (and `2147483645` on active interaction/drag), ensuring all dialogs float firmly above all chart canvas, order lines, and fail lines.

Trading Cortex v1.1.60 — Dev Glow, Version Subtext, Bleeding Edge Title & Fixes

- **Dev Branch Red Glow & Version Number Subtext (`v1.1.60`)**: Replaced `'dev'` on the Cortex top bar pill with the active version number (`v1.1.60`). Dev branch is signified by a vibrant red outer glow (`rgba(239, 68, 68, 0.35)`), red border, and red-tinted icon and subtext.
- **Bleeding Edge / Production Dropdown Title Bar (`v1.1.60`)**: Added a title bar directly above "Template Manager..." displaying "Bleeding Edge" (with red glowing dot and `DEV` badge) on dev builds, or "Production" (with blue glowing dot and `RELEASE` badge) on production builds, plus the version number.
- **Dynamic Taskbar Slot Allocation (`v1.1.60`)**: Minimized windows and detached/minimized Positions panel allocate sequential slots dynamically like the Windows taskbar.
- **Prop Firms Management & Account Restoration (`v1.1.60`)**: Delete any prop firm, view official vector logos, and auto-restore selected trading account on refresh.
- **Bug Fixes**: Resolved `SyntaxError: Identifier 'isDev' has already been declared`, `ReferenceError: renderPerpFirmsHtml is not defined`, and removed stale `version_name` so updates cleanly report the true latest version.

Trading Cortex v1.1.44 — Cortex Top Bar Relocation, Diagnostics Suite & Dev Channel Updater

- **Dev Branch Update Channel (`v1.1.44`)**: Switch between Stable and Dev (Bleeding Edge) channels in the Update Center. Dev mode polls branch commits, previews recent commit history, and unpacks the latest dev zipball directly into your workspace.
- **Header-Docked Cortex Toolbar (`v1.1.44`)**: Moved the Trading Cortex toolbar to sit directly below Vest's main navigation header and above the market ticker row and chart/order box. Minimized pills dock into this top bar and vertical chart space is preserved.
- **Updater diagnostics (`v1.1.44`)**: Surface folder-picker and deployment errors in the Update Center, terminal, and browser console. Explain Chrome security-policy blocks and identify the expected unpacked extension source folder.

Trading Cortex v1.1.43 — Chart Paper Stats Overlay

- **Chart Paper Stats (`v1.1.43`)**: Show the per-instrument paper entry, TP1/TP2/TP3, and stop-first counters in a compact chart overlay. The counts update on paper bar completion and when the chart instrument changes.

Trading Cortex v1.1.42 — Irish Browser Voice Preset

- **Irish Browser Voice (`v1.1.42`)**: Add an Irish English voice preset when the browser supplies an `en-IE` voice. It uses a slightly higher pitch and can be auditioned with the existing test button; the browser API does not identify voice gender.

Trading Cortex v1.1.41 — Cortex Voice Alerts

- **Voice Alerts (`v1.1.41`)**: Add an Alerts & Voice Settings pane directly below About. Choose a browser voice and test it, toggle forming and confirmed alerts independently, hear at most one forming call per candle, and hear “Buy Now” or “Sell Now” after a signal bar closes.

Trading Cortex v1.1.40 — Open Orders Tab Detection

- **Open Orders Detection (`v1.1.40`)**: Match Vest’s visible Open Orders tab by its complete rendered label, including an optional count, and show a specific diagnostic if the tab cannot be found or activated.

Trading Cortex v1.1.39 — Open Orders Panel Discovery

- **Open Orders Discovery (`v1.1.39`)**: Locate Vest’s Open Orders tab directly, find its account panel from the shared tabs/table, and recognize selected state using common accessibility attributes. This fixes the panel lookup that still blocked the ticket buttons in v1.1.38.

Trading Cortex v1.1.38 — Vest Open Orders Panel Detection

- **Open Orders Detection (`v1.1.38`)**: Read the actual Open Orders tab/table, including its explicit “No open orders yet” state, when Vest does not provide a numeric badge. Preserve the currently selected account tab during preflight and verify staged targets from the panel rows/count.

Trading Cortex v1.1.37 — Ticket Buy/Sell Entry

- **Ticket Entry (`v1.1.37`)**: Move manual live-entry controls into Vest's ticket with separate Buy and Sell buttons. Fix the Open Orders badge parser for Vest's multiline accessible label. Each action still asks for confirmation, then submits a market entry, stop, and three reduce-only target limits after the position appears.

Trading Cortex v1.1.36 — Manual Chart Buy with Target Orders

- **Manual Chart Entry (`v1.1.36`)**: Add a confirmed chart button for a live market long using the current Vest ticket size, configured stop, and three reduce-only limit targets staged after the filled position is visible. The flow stops on missing position/order confirmation. It is separate from Paper/Live signal automation and can submit real orders.

Trading Cortex v1.1.35 — Cortex Indicator Paper Stats

- **Paper Stats (`v1.1.35`)**: Added persistent per-instrument totals for paper entries, TP1/TP2/TP3 hits, and stops hit before any target.

Trading Cortex v1.1.34 — Cortex Indicator Paper Signal Automation

- **Paper Signal Automation (`v1.1.34`)**: Simulate confirmed closed-bar Cortex Indicator entries, three 25% target exits, staged stop movement, and opposing-signal reversal after the five-bar ignore window. Paper mode sends no orders. Live mode remains fail-closed until Vest entry, target, and stop workflows can be verified together.

Trading Cortex v1.1.33 — Simplified Cortex Indicator Display

- **Simplified Cortex Indicator Display (`v1.1.33`)**: Removed the shaded trend cloud and its settings. The EMA centerline, stepped trend stop, signals, projected levels, and trend table remain.

Trading Cortex v1.1.32 — Cortex Indicator Level Guide Endpoints

- **Cortex Indicator Level Guide Endpoints (`v1.1.32`)**: Extend dotted Entry, Stop, and Target guides leftward from their chart labels. Each guide ends at the first candle after the signal whose high-low range reaches that price; untouched levels stay anchored at the signal candle.

Trading Cortex v1.1.31 — Cortex Indicator Risk and Label Controls

- **Cortex Indicator Risk and Label Controls (`v1.1.31`)**: Configure an 8-point default stop and 4-point target spacing, or switch to ATR-based distances. Set the stop and target spacing, and resize the level-label font and boxes independently.

Trading Cortex v1.1.30 — Cortex Indicator Prototype

- **Cortex Indicator Prototype (`v1.1.30`)**: Added an independent settings tab and an EMA/ATR-based trend cloud, trailing trend stop, Buy/Sell flips, projected entry/stop/targets, and multi-timeframe trend table. It is an approximation inspired by the screenshot; the original formula is unknown, and the plotted levels do not submit orders.

Trading Cortex v1.1.29 — Session High/Low Extension Modes

- **Session High/Low Extension Modes (`v1.1.29`)**: In Session Indicators settings, extend uncleared High/Low levels to the chart edge until swept or closed through, or keep all levels extended even after they are cleared. Active-session levels can now extend as well.

Trading Cortex v1.1.28 — Sync Globally Menu and Focused Drawing Sync

- **Sync Globally Menu and Focused Drawing Sync (`v1.1.28`)**: Fix the context-menu action so it activates before TradingView tears down the popup and closes the menu afterward. Only the focused tab publishes global drawing changes; matching background tabs follow without echoing them.

Trading Cortex v1.1.27 — Focused-Tab Viewport Sync

- **Focused-Tab Viewport Sync (`v1.1.27`)**: Make the focused tab the sole publisher of chart position and zoom changes. Matching background tabs follow updates without echoing their own viewport back.

Trading Cortex v1.1.26 — Per-Instrument, Per-Timeframe Chart Viewport Memory

- **Per-Instrument, Per-Timeframe Chart Viewport Memory (`v1.1.26`)**: Save chart position and zoom by instrument plus active interval, restore only that matching view, and propagate viewport changes to other open Cortex tabs on the same instrument and interval.

Trading Cortex v1.1.25 — Live Global Drawing Sync Across Open Tabs

- **Live Global Drawing Sync Across Open Tabs (`v1.1.25`)**: Keep the persisted-drawing duplicate guard during initial chart loading, then allow active tabs to create the synced drawing immediately instead of waiting for a refresh.

Trading Cortex v1.1.24 — Preserve Drawings When Syncing Globally

- **Preserve Drawings When Syncing Globally (`v1.1.24`)**: Fix a storage-update race that removed a chart drawing immediately after it was synced. Missing sync records now unmap drawings without deleting them.

Trading Cortex v1.1.23 — Drawing Restore and Deletion Reliability

- **Drawing Restore and Deletion Reliability (`v1.1.23`)**: Remove intentionally deleted drawings from persistent memory, suppress deleted auto-FVGs, and check Vest's saved chart drawings before restoring to prevent overlapping copies.

Trading Cortex v1.1.22 — Correct Favorite Timeframe Anchor

- **Correct Favorite Timeframe Anchor (`v1.1.22`)**: Target TradingView's top-toolbar interval wrapper by its actual `id`, avoiding the separate chart-title interval control.

Trading Cortex v1.1.21 — Favorite Timeframe Strip Placement

- **Favorite Timeframe Strip Placement (`v1.1.21`)**: Move the shortcuts into the full-width toolbar row immediately after the interval selector group, outside its overflow clipping container.

Trading Cortex v1.1.20 — Visible Favorite Timeframe Shortcuts

- **Visible Favorite Timeframe Shortcuts (`v1.1.20`)**: Place starred interval buttons outside the chart selector's clipped toolbar group so they are visible beside the current timeframe.

Trading Cortex v1.1.19 — Timeframe Favorite Toolbar Placement

- **Timeframe Favorite Toolbar Placement (`v1.1.19`)**: Anchor favorite shortcuts directly beside the visible current interval button so they remain in the chart's top toolbar.

Trading Cortex v1.1.18 — Favorite Timeframes Beside Interval Selector

- **Favorite Timeframes Beside Interval Selector (`v1.1.18`)**: Keep starred timeframe shortcuts beside the current interval, with a fallback for chart layouts that omit TradingView's interval-group marker.

Trading Cortex v1.1.17 — Session Close-Through Detection

- **Session Close-Through Detection (`v1.1.17`)**: Scan every post-session candle so an early sweep cannot prevent detection of the later close-through that stops the line and removes its label.

Trading Cortex v1.1.16 — Session Labels Follow Stopped Lines

- **Session Labels Follow Stopped Lines (`v1.1.16`)**: Remove right-side session labels and price badges when the corresponding High/Low line has stopped at a completed close-through or a sweep bar.

Trading Cortex v1.1.15 — Sync Globally Menu Dismissal

- **Sync Globally Menu Dismissal (`v1.1.15`)**: Close the drawing context menu immediately after selecting Sync globally.

Trading Cortex v1.1.14 — Stopped Session Line Labels

- **Stopped Session Line Labels (`v1.1.14`)**: Hide right-side session High/Low text labels and price badges when their lines stop at a completed candle close through the level.

Trading Cortex v1.1.13 — Session H/L Line Extension

- **Session H/L Line Extension (`v1.1.13`)**: Added a Session Indicators toggle to extend recent High/Low lines to the chart edge or stop them at the first completed candle close through the level.

Trading Cortex v1.1.12 — Full-Screen News and Trades Boxes

- **Full-Screen News and Trades Boxes (`v1.1.12`)**: The Upcoming News and Instrument Trades boxes can now be dragged anywhere in the screen area above the Cortex bar. Minimizing either box docks its pill into the black Cortex bar.

Trading Cortex v1.1.11 — Bottom Bar Content Clearance

- **Bottom Bar Content Clearance (`v1.1.11`)**: Reserves 50px for the fixed bottom Cortex bar, constrains the full-height trading app to the remaining viewport, and enables page scrolling so bottom content stays accessible.

Trading Cortex v1.1.10 — Bottom Bar and Blue Glow

- **Bottom Cortex Bar and Blue Glow (`v1.1.10`)**: Moved the 50px Cortex bar to the bottom edge of the viewport, restored a stronger blue glow along its top edge, and positioned the dropdown menu above the bar when needed.

Trading Cortex v1.1.9 — Top Bar Sizing and Layering

- **Top Bar Sizing and Layering (`v1.1.9`)**: Reduced the Cortex top bar from 100px to 50px and lowered its stacking layer so higher-level overlays from other extensions remain visible.

Trading Cortex v1.1.8 — Cortex Top Bar

- **Cortex Top Bar (`v1.1.8`)**: Moved the existing Trading Cortex dropdown into a new 100px black bar at the very top of the site. Site content now flows below the bar, which has a blue glow along its lower edge.

Trading Cortex v1.1.7 — Multi-Tool Template Manager, Per-Drawing-Type Context Menu & Template Isolation Fix

- **New "Template Manager..." Dialog (`v1.1.7`)**: Added a TradingView-style glassmorphic **Template Manager** directly inside the `CORTEX` dropdown menu (and right-click `Template > Template Manager...`) with left-sidebar filtering by drawing type, live count badges, inline editor, **"Pull from Selected Chart Drawing"**, 1-click Apply, Duplicate, and Delete.
- **Per-Drawing-Type Right-Click Detection & Full Settings Storage (`v1.1.7`)**: Automatically detects the exact TradingView drawing tool when right-clicking any shape on the chart (`Rectangle`, `Horizontal Line`, `Horizontal Ray`, `Trend Line`, `Ray`, `Parallel Channel`, `Fib Retracement`, `Long/Short Position`, `Callout`, `Text`, etc.), filters the `Template >` submenu to that tool type, and stores both normalized styles and raw TradingView shape properties (`rawProperties`).
- **Fixed Template Saving Overwriting Existing Drawings (`v1.1.7`)**: Fixed the bug where saving a new template (e.g. `5m FVG`) could overwrite another drawing (`3m FVG`) on the chart by removing `linetoolrectangle.text` from global overrides, disabling forced `lastRectangleId` fallbacks, and locking context-menu template actions strictly to the right-clicked shape ID.
- **Removed Hardcoded Default Templates & Schema v2 Migration (`v1.1.7`)**: Cleared all built-in preset templates and added an automatic Schema v2 migration that removes legacy preset IDs and deduplicates user templates across `chrome.storage`, the Domain Vault, and `user-data/cortex-db.json`.
- **In-Memory Drawing Toolbox Persistence (`v1.1.6`)**: Pre-hydrates TradingView's internal `toolbarStorage` across `window.top.localStorage` and `blob:` chart iframes at `document_start` and updates all 7 left-sidebar tool group slots via React Fiber (`__reactFiber$`) in-memory.
- **Update Center Telemetry & Zero-Flash In-Place Updates**: Includes **"Check for Update"**, **"Last Checked"** timestamps, and zero-flash in-place extension updates.
