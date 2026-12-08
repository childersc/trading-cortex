// Background Service Worker for Vest Markets Chart Templates

const DEFAULT_TEMPLATES = [];

const LEGACY_PRESET_IDS = new Set([
  "bullish_ob",
  "bearish_ob",
  "fvg",
  "fvg_imbalance",
  "liquidity",
  "liquidity_sweep",
  "breaker_block",
  "consolidation",
  "range_consolidation",
  "volume_imbalance"
]);

const DEFAULT_PERP_FIRMS = [
  {
    id: "myfundedperpetuals",
    name: "My Funded Perpetuals",
    url: "https://myfundedperpetuals.com/trade/",
    matchPatterns: ["myfundedperpetuals.com"],
    enabled: true,
    isBuiltin: true,
    accountTier: "Evaluation / Funded",
    topBarMode: "auto",
    customTopBarOffsetPx: 0,
    barMarginBottom: 8,
    headerHeightPx: 48,
    rememberOrderAmount: true,
    defaultLeverage: "5x",
    notes: "Top-bar anchored below primary navbar and above ticker row"
  },
  {
    id: "vestmarkets",
    name: "Vest Markets",
    url: "https://next.vestmarkets.com/trade",
    matchPatterns: ["next.vestmarkets.com", "vestmarkets.com"],
    enabled: true,
    isBuiltin: true,
    accountTier: "Live DEX",
    topBarMode: "auto",
    customTopBarOffsetPx: 0,
    barMarginBottom: 8,
    headerHeightPx: 48,
    rememberOrderAmount: true,
    defaultLeverage: "10x",
    notes: "Arbitrum perpetual DEX on Vest"
  },
  {
    id: "hypernova",
    name: "Hypernova",
    url: "https://app.hypernova.xyz/trade",
    matchPatterns: ["app.hypernova.xyz", "hypernova.xyz"],
    enabled: true,
    isBuiltin: true,
    accountTier: "Perpetuals DEX",
    topBarMode: "auto",
    customTopBarOffsetPx: 0,
    barMarginBottom: 8,
    headerHeightPx: 48,
    rememberOrderAmount: true,
    defaultLeverage: "10x",
    notes: "Hypernova perpetuals trading terminal (app.hypernova.xyz)"
  },
  {
    id: "vestexchange",
    name: "Vest Exchange",
    url: "https://vest.exchange",
    matchPatterns: ["vest.exchange"],
    enabled: true,
    isBuiltin: true,
    accountTier: "Exchange App",
    topBarMode: "auto",
    customTopBarOffsetPx: 0,
    barMarginBottom: 8,
    headerHeightPx: 48,
    rememberOrderAmount: true,
    defaultLeverage: "10x",
    notes: "Base app portal"
  }
];

const DEFAULT_SETTINGS = {
  activeTemplateId: null,
  defaultTemplateId: null,
  perpFirms: DEFAULT_PERP_FIRMS,
  showFloatingBar: false,
  floatingBarPosition: { top: 80, left: 16 },
  autoApplyToNew: false,
  hotkeysEnabled: true,
  rememberSidebarTools: true,
  rememberLastChartSettings: true,
  lastChartSettings: {},
  favoriteTimeframes: [],
  bottomPanelState: {
    isMinimized: false,
    isDetached: false,
    pos: null
  },
  enablePanelManagement: true,
  panelLayout: {},
  sidebarState: {
    magnet: false,
    magnetMode: "weak",
    stayInDrawingMode: false,
    lockDrawings: false,
    hideDrawings: false,
    activeTool: null,
    groupTools: {}
  }
};

// -------------------------------------------------------------
// Schema-Versioned Local File System JSON Database & Migrations
// File path inside linked extension folder: user-data/cortex-db.json
// -------------------------------------------------------------
const CURRENT_DB_SCHEMA_VERSION = 3;
const IDB_NAME = "vest_studio_updater_db";
const IDB_STORE = "handles";
const IDB_KEY = "extension_dir_handle";
const DB_FOLDER_NAME = "user-data";
const DB_FILE_NAME = "cortex-db.json";

function openUpdaterDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getSavedFolderHandle() {
  try {
    const db = await openUpdaterDB();
    return await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch (e) {
    return null;
  }
}

async function clearSavedFolderHandle() {
  try {
    const db = await openUpdaterDB();
    await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).delete(IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    return true;
  } catch (e) {
    return false;
  }
}

async function getUpdaterFolderStatus() {
  try {
    const handle = await getSavedFolderHandle();
    if (!handle) {
      return { linked: false, folderName: "", permission: "none" };
    }
    let permission = "prompt";
    if (typeof handle.queryPermission === "function") {
      permission = await handle.queryPermission({ mode: "readwrite" }).catch(() => "prompt");
    }
    return {
      linked: true,
      folderName: String(handle.name || "Extension Folder"),
      permission: String(permission || "prompt")
    };
  } catch (e) {
    return { linked: false, folderName: "", permission: "none" };
  }
}

/**
 * Strips legacy hardcoded presets, assigns drawingType, and deduplicates user templates
 */
function sanitizeUserTemplates(rawList) {
  if (!Array.isArray(rawList)) return [];
  const seenKeys = new Set();
  const cleaned = [];
  for (const t of rawList) {
    if (!t || typeof t !== "object") continue;
    if (t.id && LEGACY_PRESET_IDS.has(String(t.id))) continue;
    const drawingType = t.drawingType || "rectangle";
    const nameKey = `${drawingType}::${String(t.name || "").trim().toLowerCase()}`;
    if (seenKeys.has(nameKey)) continue;
    seenKeys.add(nameKey);
    cleaned.push({
      drawingType,
      extendRight: Boolean(t.extendRight),
      extendLeft: Boolean(t.extendLeft),
      showMiddleLine: Boolean(t.showMiddleLine),
      middleLineColor: t.middleLineColor || t.color || "#22c55e",
      middleLineWidth: Number(t.middleLineWidth) || 1,
      middleLineStyle: t.middleLineStyle !== undefined ? Number(t.middleLineStyle) : 2,
      horzLabelsAlign: t.horzLabelsAlign || "right",
      vertLabelsAlign: t.vertLabelsAlign || "middle",
      ...t
    });
  }
  return cleaned;
}

function isSafeTradingViewStorageKey(key) {
  if (typeof key !== "string" || !key) return false;
  if (key.startsWith("__trading_cortex_")) return false;
  if (
    key.startsWith("tv-chart-drawings-") ||
    key.startsWith("tv-drawings-flush") ||
    key.startsWith("tv-layout-flush") ||
    key.startsWith("user-state-") ||
    key.startsWith("vest") ||
    key.startsWith("mfp") ||
    key.startsWith("privy:") ||
    key.startsWith("wagmi.") ||
    key.startsWith("rk-") ||
    key.startsWith("turnkey_") ||
    key.startsWith("web3") ||
    /auth|token|session|jwt|refresh|bearer|user|account|wallet|privy|wagmi|rainbow|web3|turnkey|dynamic|metamask|coinbase|phantom|keplr|solana|ethereum|address|signature|credential|login|identity|cookie|flush|layout-base/i.test(key)
  ) {
    return false;
  }
  return (
    key === "properties_toolbar.position" ||
    key.includes("properties_toolbar") ||
    key.includes("ChartDrawingToolbarWidget") ||
    key.includes("ChartFavoriteDrawingToolbarWidget") ||
    key.includes("drawingToolbar") ||
    key.includes("drawing_toolbar") ||
    key.includes("DrawingToolbar") ||
    key.includes("drawingTools") ||
    key.includes("drawing_tools") ||
    key.includes("DrawingTools") ||
    key.includes("side_toolbar") ||
    key.includes("sideToolbar") ||
    key.includes("linetool-group") ||
    key.includes("LineToolGroup") ||
    key.includes("linetool.") ||
    key.includes("linetools.") ||
    key.includes("combobox.") ||
    key.includes("drawingFavorites") ||
    key.includes("favoriteDrawings") ||
    key.includes("FavoriteDrawings") ||
    key === "tradingview.IntervalWidget.quicks" ||
    key === "tradingview.StyleWidget.quicks" ||
    key.startsWith("tradingview.chartproperties") ||
    /(?:^|\.)(?:magnet|magnetMode|stayInDrawingMode|lockAllDrawings|drawginmode)(?:\.|$)/i.test(key)
  );
}

function sanitizeSettingsStorageKeys(st) {
  if (!st || typeof st !== "object") return st;
  if (st.sidebarState && st.sidebarState.toolbarStorage && typeof st.sidebarState.toolbarStorage === "object") {
    const clean = {};
    for (const [k, v] of Object.entries(st.sidebarState.toolbarStorage)) {
      if (typeof v === "string" && isSafeTradingViewStorageKey(k)) clean[k] = v;
    }
    st.sidebarState.toolbarStorage = clean;
  }
  if (st.lastChartSettings && st.lastChartSettings.localStorageEntries && typeof st.lastChartSettings.localStorageEntries === "object") {
    const clean = {};
    for (const [k, v] of Object.entries(st.lastChartSettings.localStorageEntries)) {
      if (typeof v === "string" && isSafeTradingViewStorageKey(k)) clean[k] = v;
    }
    st.lastChartSettings.localStorageEntries = clean;
  }
  return st;
}

/**
 * Normalizes and migrates any database object from older schema versions up to CURRENT_DB_SCHEMA_VERSION
 */
function runDatabaseMigrations(rawDb) {
  const db = rawDb && typeof rawDb === "object" ? { ...rawDb } : {};
  const fromVersion = Number(db.schemaVersion) || 0;
  const history = Array.isArray(db.migrations) ? [...db.migrations] : [];
  db.globalDrawings = Array.isArray(db.globalDrawings) ? db.globalDrawings : [];

  // Migration v0 -> v1
  if (fromVersion < 1) {
    db.templates = Array.isArray(db.templates) ? db.templates : [];
    db.settings = {
      ...DEFAULT_SETTINGS,
      ...(db.settings || {}),
      showFloatingBar: false,
      sidebarState: {
        ...DEFAULT_SETTINGS.sidebarState,
        ...((db.settings && db.settings.sidebarState) || {}),
        groupTools: {
          ...((db.settings && db.settings.sidebarState && db.settings.sidebarState.groupTools) || {})
        }
      }
    };
    history.push({
      version: 1,
      migratedAt: new Date().toISOString(),
      description: "Initial v1 schema normalization"
    });
  }

  // Migration v1 -> v2: Clear out hardcoded default templates, deduplicate user templates, add drawingType, disable autoApplyToNew
  if (fromVersion < 2) {
    db.templates = sanitizeUserTemplates(db.templates);
    db.settings = {
      ...DEFAULT_SETTINGS,
      ...(db.settings || {}),
      autoApplyToNew: false
    };
    if (db.settings.activeTemplateId && LEGACY_PRESET_IDS.has(String(db.settings.activeTemplateId))) {
      db.settings.activeTemplateId = db.templates[0]?.id || null;
    }
    if (db.settings.defaultTemplateId && LEGACY_PRESET_IDS.has(String(db.settings.defaultTemplateId))) {
      db.settings.defaultTemplateId = db.templates[0]?.id || null;
    }
    history.push({
      version: 2,
      migratedAt: new Date().toISOString(),
      description: "Removed hardcoded default templates, added multi-drawing-type template support, and disabled autoApplyToNew"
    });
  } else {
    db.templates = sanitizeUserTemplates(db.templates);
  }

  if (fromVersion < 3) {
    db.globalDrawings = Array.isArray(db.globalDrawings) ? db.globalDrawings : [];
    history.push({
      version: 3,
      migratedAt: new Date().toISOString(),
      description: "Added persistent globally synced chart drawings"
    });
  }

  if (db.settings) {
    db.settings = sanitizeSettingsStorageKeys(db.settings);
  }

  db.schemaVersion = CURRENT_DB_SCHEMA_VERSION;
  db.migrations = history;
  db.updatedAt = db.updatedAt || Date.now();
  return db;
}

async function readLocalDiskDatabase(dirHandleOverride = null) {
  try {
    const dirHandle = dirHandleOverride || (await getSavedFolderHandle());
    if (!dirHandle) return null;

    if (typeof dirHandle.queryPermission === "function") {
      const perm = await dirHandle.queryPermission({ mode: "read" });
      if (perm !== "granted") return null;
    }

    const userDataDir = await dirHandle.getDirectoryHandle(DB_FOLDER_NAME, { create: false });
    const fileHandle = await userDataDir.getFileHandle(DB_FILE_NAME, { create: false });
    const file = await fileHandle.getFile();
    const text = await file.text();
    if (!text || !text.trim()) return null;

    const parsed = JSON.parse(text);
    return runDatabaseMigrations(parsed);
  } catch (e) {
    return null;
  }
}

let diskWriteTimer = null;
async function writeLocalDiskDatabase(templates, settings, globalDrawings = null, dirHandleOverride = null) {
  try {
    const dirHandle = dirHandleOverride || (await getSavedFolderHandle());
    if (!dirHandle) return false;

    if (typeof dirHandle.queryPermission === "function") {
      const perm = await dirHandle.queryPermission({ mode: "readwrite" });
      if (perm !== "granted") return false;
    }

    const existingDiskDb = await readLocalDiskDatabase(dirHandle);
    const dbPayload = runDatabaseMigrations({
      schemaVersion: CURRENT_DB_SCHEMA_VERSION,
      updatedAt: Date.now(),
      extensionVersion: chrome.runtime.getManifest().version || "1.1.0",
      migrations: existingDiskDb ? existingDiskDb.migrations : [],
      templates: Array.isArray(templates) ? templates : (existingDiskDb?.templates || DEFAULT_TEMPLATES),
      settings: settings || existingDiskDb?.settings || DEFAULT_SETTINGS,
      globalDrawings: Array.isArray(globalDrawings) ? globalDrawings : (existingDiskDb?.globalDrawings || [])
    });

    const userDataDir = await dirHandle.getDirectoryHandle(DB_FOLDER_NAME, { create: true });
    const fileHandle = await userDataDir.getFileHandle(DB_FILE_NAME, { create: true });
    const writable = await fileHandle.createWritable();
    await writable.write(JSON.stringify(dbPayload, null, 2));
    await writable.close();
    return true;
  } catch (e) {
    return false;
  }
}

// Automatically sync any template or settings changes in chrome.storage.local to user-data/cortex-db.json
async function syncDynamicPerpFirmScripts(perpFirms) {
  if (!chrome.scripting || typeof chrome.scripting.registerContentScripts !== "function") return;
  try {
    const registered = await chrome.scripting.getRegisteredContentScripts().catch(() => []);
    const existingIds = registered.map(s => s.id).filter(id => id && id.startsWith("tc-firm-"));
    if (existingIds.length > 0) {
      await chrome.scripting.unregisterContentScripts({ ids: existingIds }).catch(() => {});
    }
    if (!Array.isArray(perpFirms)) return;
    const toRegister = [];
    for (const firm of perpFirms) {
      if (!firm.enabled || firm.isBuiltin) continue;
      const patterns = [];
      const rawList = Array.isArray(firm.matchPatterns) ? firm.matchPatterns : [firm.url];
      for (const item of rawList) {
        let clean = String(item || "").trim().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
        if (clean) {
          patterns.push(`https://*.${clean}/*`);
          patterns.push(`https://${clean}/*`);
        }
      }
      if (patterns.length > 0) {
        toRegister.push({
          id: `tc-firm-${firm.id}`,
          js: ["content/pine-runtime.js", "content/content-main.js"],
          matches: patterns,
          world: "MAIN",
          runAt: "document_start",
          allFrames: true
        });
        toRegister.push({
          id: `tc-firm-iso-${firm.id}`,
          js: ["content/cortex-execution.js", "content/pine-runtime.js", "content/content-isolated.js"],
          css: ["content/template-bar.css"],
          matches: patterns,
          runAt: "document_idle",
          allFrames: true
        });
      }
    }
    if (toRegister.length > 0) {
      await chrome.scripting.registerContentScripts(toRegister).catch(() => {});
    }
  } catch (e) {}
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  if (changes.updateChannel) {
    checkGitHubForUpdatesInBackground();
  }
  if (changes.settings && changes.settings.newValue?.perpFirms) {
    syncDynamicPerpFirmScripts(changes.settings.newValue.perpFirms);
  }
  if (!changes.templates && !changes.settings && !changes.globalDrawings) return;

  if (diskWriteTimer) clearTimeout(diskWriteTimer);
  diskWriteTimer = setTimeout(async () => {
    diskWriteTimer = null;
    try {
      const data = await chrome.storage.local.get(["templates", "settings", "globalDrawings"]).catch(() => ({}));
      if (data.templates !== undefined || data.settings !== undefined || data.globalDrawings !== undefined) {
        await writeLocalDiskDatabase(data.templates, data.settings, data.globalDrawings);
      }
    } catch (e) {}
  }, 600);
});

chrome.runtime.onInstalled.addListener(async () => {
  checkAndRunPendingPostUpdateTabReload();
  try {
    const localData = await chrome.storage.local.get(["templates", "settings", "globalDrawings", "dbSchemaVersion"]).catch(() => ({}));
    const syncData = await chrome.storage.sync.get(["templates", "settings"]).catch(() => ({}));
    const diskDb = await readLocalDiskDatabase();

    // Priority: 1. Disk Database (if newer or if local storage was wiped), 2. chrome.storage.local, 3. chrome.storage.sync
    const existingTemplates =
      (Array.isArray(localData.templates) && localData.templates) ||
      (diskDb && Array.isArray(diskDb.templates) && diskDb.templates) ||
      (Array.isArray(syncData.templates) && syncData.templates) ||
      [];

    const existingSettings =
      localData.settings ||
      (diskDb && diskDb.settings) ||
      syncData.settings ||
      null;

    const migrated = runDatabaseMigrations({
      schemaVersion: Math.min(Number(localData.dbSchemaVersion) || 0, diskDb ? Number(diskDb.schemaVersion) || 0 : 0),
      migrations: diskDb ? diskDb.migrations : [],
      templates: existingTemplates,
      settings: existingSettings || DEFAULT_SETTINGS
    });

    const finalTemplates = migrated.templates;
    const finalSettings = migrated.settings;
    const finalGlobalDrawings = Array.isArray(localData.globalDrawings)
      ? localData.globalDrawings
      : ((diskDb && Array.isArray(diskDb.globalDrawings)) ? diskDb.globalDrawings : []);

    // Always store in chrome.storage.local (unlimited write quota)
    await chrome.storage.local.set({
      templates: finalTemplates,
      settings: finalSettings,
      globalDrawings: finalGlobalDrawings,
      dbSchemaVersion: migrated.schemaVersion
    }).catch(() => {});

    // Persist migrated state back to disk if folder is linked
    await writeLocalDiskDatabase(finalTemplates, finalSettings, finalGlobalDrawings);

    // Sync cleaned templates & settings to chrome.storage.sync
    await chrome.storage.sync.set({
      templates: finalTemplates,
      settings: finalSettings
    }).catch(() => {});

    // Setup 30-minute background update check alarm
    if (finalSettings.autoCheckUpdates !== false) {
      chrome.alarms.create("vest_studio_update_check", { periodInMinutes: 30 });
      checkGitHubForUpdatesInBackground();
    }
  } catch (err) {
    // Ignore sync quota errors during rapid extension reloads
  }
});

const GITHUB_REPO = "childersc/trading-cortex";

function cleanSemver(v) {
  return String(v || "").trim().replace(/^v/i, "");
}

function getUpcomingDevVersion(baseVer) {
  const raw = String(baseVer || "1.1.44").trim();
  if (/alpha/i.test(raw)) {
    return raw.startsWith("v") ? raw : `v${raw}`;
  }
  const clean = raw.replace(/^v/i, "");
  const parts = clean.split(".").map(n => parseInt(n, 10) || 0);
  const major = parts[0] || 1;
  const minor = parts[1] || 1;
  const patch = (parts[2] || 0) + 1;
  return `v${major}.${minor}.${patch} Alpha`;
}

function compareSemver(a, b) {
  const pa = cleanSemver(a).split(".").map(n => parseInt(n, 10) || 0);
  const pb = cleanSemver(b).split(".").map(n => parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const na = pa[i] || 0;
    const nb = pb[i] || 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}

function isRealGitSha(sha) {
  return /^[0-9a-f]{7,40}$/i.test(String(sha || "").trim());
}

function isPlaceholderDevSha(sha) {
  const s = String(sha || "").trim().toLowerCase();
  return s === "dev-lat" || s === "dev-latest" || s === "latest";
}

function resolveEffectiveInstalledVersion(manifestVer, overrideVer) {
  const cleanManifest = cleanSemver(manifestVer || "1.1.0");
  const cleanOverride = cleanSemver(overrideVer || "");
  if (cleanOverride && compareSemver(cleanOverride, cleanManifest) > 0) {
    return cleanOverride;
  }
  return cleanManifest;
}

async function checkGitHubForUpdatesInBackground() {
  try {
    const stored = await chrome.storage.local.get(["installedVersionOverride", "updateChannel", "installedDevSha", "installedDevSyncedVersion", "settings"]).catch(() => ({}));
    const m = chrome.runtime.getManifest();
    const manifestVer = m.version_name || m.version || "1.1.44";
    const cleanManifestVer = cleanSemver(m.version || "1.1.0");
    const isDevBuild = Boolean(/alpha/i.test(manifestVer) || /alpha/i.test(m.version_name || "") || stored.installedDevSha || stored.installedDevSyncedVersion);
    
    // Channel preference resolution: explicit storage -> settings -> build type
    let updateChannel = stored.updateChannel || (stored.settings && stored.settings.updateChannel);
    if (!updateChannel) {
      updateChannel = isDevBuild ? "dev" : "stable";
    }

    if (stored && stored.installedVersionOverride && compareSemver(stored.installedVersionOverride, cleanManifestVer) < 0) {
      chrome.storage.local.remove("installedVersionOverride").catch(() => {});
    }
    const installedVer = resolveEffectiveInstalledVersion(cleanManifestVer, stored && stored.installedVersionOverride);

    if (updateChannel === "dev") {
      let commits = null;
      try {
        const devResp = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/commits?sha=dev&per_page=1`, {
          headers: { "Accept": "application/vnd.github+json" },
          cache: "no-store"
        });
        if (devResp.ok) {
          commits = await devResp.json();
        }
      } catch (e) {}

      if (Array.isArray(commits) && commits.length > 0) {
        const topCommit = commits[0];
        const shortSha = topCommit.sha.slice(0, 7);
        const topSha = topCommit.sha.toLowerCase();
        const localSha = String(stored.installedDevSha || "").toLowerCase().trim();

        // Fetch commit-pinned manifest.json (0ms CDN cache, unthrottled) for exact remote semver
        let remoteManifestVer = null;
        try {
          const pinnedManifestResp = await fetch(`https://raw.githubusercontent.com/${GITHUB_REPO}/${topCommit.sha}/manifest.json`, { cache: "no-store" });
          if (pinnedManifestResp.ok) {
            const pinnedData = await pinnedManifestResp.json();
            if (pinnedData && pinnedData.version) {
              remoteManifestVer = cleanSemver(pinnedData.version);
            }
          }
        } catch (e) {}

        let hasUpdate = false;
        let selfHealedSha = null;
        if (isRealGitSha(localSha)) {
          const shaMatches = localSha === shortSha.toLowerCase() || localSha === topSha;
          const verAhead = Boolean(remoteManifestVer && compareSemver(remoteManifestVer, installedVer) > 0);
          hasUpdate = Boolean(!shaMatches || verAhead);
        } else {
          const syncedVer = cleanSemver(stored.installedDevSyncedVersion || "");
          const alreadySyncedSameVer = Boolean(
            remoteManifestVer &&
            compareSemver(remoteManifestVer, installedVer) <= 0 &&
            (isPlaceholderDevSha(localSha) || (syncedVer && compareSemver(syncedVer, remoteManifestVer) >= 0))
          );
          if (alreadySyncedSameVer) {
            hasUpdate = false;
            selfHealedSha = shortSha;
          } else {
            hasUpdate = true;
          }
        }

        const devVerDisplay = remoteManifestVer ? `v${remoteManifestVer}` : getUpcomingDevVersion(installedVer || manifestVer);
        const updaterState = {
          channel: "dev",
          lastCheckedAt: Date.now(),
          latestVersion: devVerDisplay,
          latestSha: shortSha,
          commitMessage: (topCommit.commit?.message || "").split("\n")[0],
          updateAvailable: hasUpdate,
          htmlUrl: `https://github.com/${GITHUB_REPO}/commits/dev`
        };
        const storagePatch = { updaterState, updateChannel: "dev" };
        if (selfHealedSha) {
          storagePatch.installedDevSha = selfHealedSha;
        }
        await chrome.storage.local.set(storagePatch).catch(() => {});
        if (hasUpdate) {
          await chrome.action.setBadgeText({ text: "DEV" }).catch(() => {});
          await chrome.action.setBadgeBackgroundColor({ color: "#f59e0b" }).catch(() => {});
          await chrome.action.setTitle({ title: `Trading Cortex · Dev Build Ready (${devVerDisplay} - ${shortSha})` }).catch(() => {});
        } else {
          await chrome.action.setBadgeText({ text: "" }).catch(() => {});
          await chrome.action.setTitle({ title: `Trading Cortex ${devVerDisplay} (dev channel · synchronized)` }).catch(() => {});
        }
        return updaterState;
      }

      // Raw CDN fallback (unthrottled, bypasses GitHub API 403 rate limits)
      try {
        const rawResp = await fetch(`https://raw.githubusercontent.com/${GITHUB_REPO}/dev/manifest.json?t=${Math.floor(Date.now() / 5000)}`, { cache: "no-store" });
        if (rawResp.ok) {
          const rawData = await rawResp.json();
          const devVer = cleanSemver(rawData.version || "1.1.62");
          const hasUpdate = compareSemver(devVer, installedVer) > 0;
          const updaterState = {
            channel: "dev",
            lastCheckedAt: Date.now(),
            latestVersion: `v${devVer}`,
            latestSha: "latest",
            commitMessage: `Dev build v${devVer}`,
            updateAvailable: hasUpdate,
            htmlUrl: `https://github.com/${GITHUB_REPO}/tree/dev`
          };
          await chrome.storage.local.set({ updaterState, updateChannel: "dev" }).catch(() => {});
          if (hasUpdate) {
            await chrome.action.setBadgeText({ text: "DEV" }).catch(() => {});
            await chrome.action.setBadgeBackgroundColor({ color: "#f59e0b" }).catch(() => {});
            await chrome.action.setTitle({ title: `Trading Cortex · Dev Build Ready (v${devVer})` }).catch(() => {});
          } else {
            await chrome.action.setBadgeText({ text: "" }).catch(() => {});
            await chrome.action.setTitle({ title: `Trading Cortex v${devVer} (dev channel · synchronized)` }).catch(() => {});
          }
          return updaterState;
        }
      } catch (e) {}
      return null;
    }

    // Stable channel check
    let release = null;
    try {
      const resp = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
        headers: { "Accept": "application/vnd.github+json" },
        cache: "no-store"
      });
      if (resp.ok) {
        release = await resp.json();
      } else if (resp.status === 404 || resp.status === 403 || resp.status === 429) {
        const tagsResp = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/tags?per_page=5`, {
          headers: { "Accept": "application/vnd.github+json" },
          cache: "no-store"
        });
        if (tagsResp.ok) {
          const tags = await tagsResp.json();
          if (Array.isArray(tags) && tags.length > 0) {
            release = {
              tag_name: tags[0].name,
              name: tags[0].name,
              html_url: `https://github.com/${GITHUB_REPO}/releases/tag/${tags[0].name}`
            };
          }
        }
      }
    } catch (e) {}

    if (!release) {
      try {
        const rawResp = await fetch(`https://raw.githubusercontent.com/${GITHUB_REPO}/main/manifest.json?t=${Math.floor(Date.now() / 5000)}`, { cache: "no-store" });
        if (rawResp.ok) {
          const rawData = await rawResp.json();
          const topVer = cleanSemver(rawData.version || "1.1.62");
          release = {
            tag_name: `v${topVer}`,
            name: `Trading Cortex v${topVer}`,
            html_url: `https://github.com/${GITHUB_REPO}/releases`
          };
        }
      } catch (e) {}
    }
    if (!release) return null;

    const latestVer = cleanSemver(release.tag_name || release.name || installedVer);
    const hasUpdate = compareSemver(latestVer, installedVer) > 0;

    const updaterState = {
      channel: "stable",
      lastCheckedAt: Date.now(),
      latestVersion: latestVer,
      updateAvailable: hasUpdate,
      htmlUrl: release.html_url
    };

    await chrome.storage.local.set({ updaterState, updateChannel: "stable" }).catch(() => {});

    if (hasUpdate) {
      await chrome.action.setBadgeText({ text: "NEW" }).catch(() => {});
      await chrome.action.setBadgeBackgroundColor({ color: "#2563eb" }).catch(() => {});
      await chrome.action.setTitle({ title: `Trading Cortex · Update Available (v${latestVer})` }).catch(() => {});
    } else {
      await chrome.action.setBadgeText({ text: "" }).catch(() => {});
      await chrome.action.setTitle({ title: `Trading Cortex v${installedVer}` }).catch(() => {});
    }

    return updaterState;
  } catch (e) {
    return null;
  }
}

// -------------------------------------------------------------
// Economic Calendar / ForexFactory Live News Feed Fetcher
// -------------------------------------------------------------
const ECON_CALENDAR_URLS = [
  "https://nfs.faireconomy.media/ff_calendar_thisweek.json",
  "https://cdn-nfs.faireconomy.media/ff_calendar_thisweek.json"
];
const ECON_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes

async function fetchEconomicCalendarFeed(forceRefresh = false) {
  try {
    const cached = await chrome.storage.local.get(["econCalendarCache"]).catch(() => ({}));
    const cacheObj = cached && cached.econCalendarCache;
    if (
      !forceRefresh &&
      cacheObj &&
      Array.isArray(cacheObj.events) &&
      cacheObj.events.length > 0 &&
      Date.now() - (Number(cacheObj.fetchedAt) || 0) < ECON_CACHE_TTL_MS
    ) {
      return cacheObj;
    }

    for (const url of ECON_CALENDAR_URLS) {
      try {
        const resp = await fetch(url, {
          headers: { Accept: "application/json" },
          cache: "no-store"
        });
        if (resp.ok) {
          const data = await resp.json();
          if (Array.isArray(data)) {
            const payload = {
              fetchedAt: Date.now(),
              source: "ForexFactory",
              events: data
            };
            await chrome.storage.local.set({ econCalendarCache: payload }).catch(() => {});
            return payload;
          }
        }
      } catch (innerErr) {}
    }

    if (cacheObj && Array.isArray(cacheObj.events)) {
      return cacheObj;
    }
  } catch (e) {}
  return { fetchedAt: Date.now(), source: "fallback", events: [] };
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm && alarm.name === "vest_studio_update_check") {
    checkGitHubForUpdatesInBackground();
  }
  if (alarm && alarm.name === "vest_studio_news_refresh") {
    fetchEconomicCalendarFeed(true);
  }
});

// Listen for messages from popup, updater page, or content scripts
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (!request) return;

  if (request.action === "getCurrentTabInfo" || request.action === "getTabId") {
    const tabId = (sender && sender.tab && sender.tab.id !== undefined) ? sender.tab.id : null;
    const windowId = (sender && sender.tab && sender.tab.windowId !== undefined) ? sender.tab.windowId : null;
    const tabIndex = (sender && sender.tab && sender.tab.index !== undefined) ? sender.tab.index : null;
    const frameId = sender ? sender.frameId : 0;

    if (tabId !== null) {
      sendResponse({ ok: true, tabId, windowId, tabIndex, frameId });
    } else if (chrome.tabs && typeof chrome.tabs.query === "function") {
      chrome.tabs.query({ active: true, currentWindow: true }).then((tabs) => {
        const t = tabs && tabs[0];
        sendResponse({
          ok: true,
          tabId: t ? t.id : null,
          windowId: t ? t.windowId : null,
          tabIndex: t ? t.index : null,
          frameId
        });
      }).catch(() => {
        sendResponse({ ok: false, tabId: null, windowId: null, tabIndex: null, frameId });
      });
      return true;
    } else {
      sendResponse({ ok: false, tabId: null, windowId: null, tabIndex: null, frameId });
    }
    return true;
  }

  if (request.action === "getTemplatesAndSettings") {
    chrome.storage.local.get(["templates", "settings", "globalDrawings"]).then(async (data) => {
      if (data && data.templates && data.templates.length > 0 && data.settings) {
        sendResponse({
          templates: data.templates,
          settings: data.settings,
          globalDrawings: Array.isArray(data.globalDrawings) ? data.globalDrawings : []
        });
      } else {
        const diskDb = await readLocalDiskDatabase();
        sendResponse({
          templates: (diskDb && diskDb.templates) || data.templates || DEFAULT_TEMPLATES,
          settings: (diskDb && diskDb.settings) || data.settings || DEFAULT_SETTINGS,
          globalDrawings: Array.isArray(data.globalDrawings) ? data.globalDrawings : ((diskDb && diskDb.globalDrawings) || [])
        });
      }
    }).catch(() => {
      sendResponse({
        templates: DEFAULT_TEMPLATES,
        settings: DEFAULT_SETTINGS
      });
    });
    return true;
  }

  if (request.action === "syncDiskDatabaseNow") {
    chrome.storage.local.get(["templates", "settings", "globalDrawings"]).then(async (data) => {
      const diskDb = await readLocalDiskDatabase();
      // If disk has custom templates and chrome.storage only has defaults or is empty, hydrate from disk
      const templatesToUse =
        (Array.isArray(data.templates) && data.templates.length > 0 ? data.templates : null) ||
        (diskDb && Array.isArray(diskDb.templates) && diskDb.templates.length > 0 ? diskDb.templates : DEFAULT_TEMPLATES);
      const settingsToUse = data.settings || (diskDb && diskDb.settings) || DEFAULT_SETTINGS;

      const globalDrawingsToUse = Array.isArray(data.globalDrawings)
        ? data.globalDrawings
        : ((diskDb && Array.isArray(diskDb.globalDrawings)) ? diskDb.globalDrawings : []);
      const wrote = await writeLocalDiskDatabase(templatesToUse, settingsToUse, globalDrawingsToUse);
      sendResponse({ ok: wrote, schemaVersion: CURRENT_DB_SCHEMA_VERSION });
    }).catch(() => {
      sendResponse({ ok: false });
    });
    return true;
  }

  if (request.action === "syncUpdateAlarm") {
    if (request.enabled) {
      chrome.alarms.create("vest_studio_update_check", { periodInMinutes: 30 });
    } else {
      chrome.alarms.clear("vest_studio_update_check");
    }
    sendResponse({ ok: true });
    return true;
  }

  if (request.action === "checkForUpdatesNow") {
    checkGitHubForUpdatesInBackground().then((state) => {
      sendResponse({ updaterState: state });
    });
    return true;
  }

  if (request.action === "checkForUpdatesFast") {
    checkForUpdatesFastRaw().then((state) => {
      sendResponse({ updaterState: state });
    }).catch(() => {
      sendResponse({ updaterState: null });
    });
    return true;
  }

  if (request.action === "openUpdaterPage") {
    const updaterUrl = chrome.runtime.getURL("update/update.html");
    const openStandalone = () => {
      chrome.tabs.create({ url: updaterUrl });
      sendResponse({ ok: true, mode: "tab" });
    };
    if (request.forceStandalone) {
      openStandalone();
      return true;
    }
    const tryTabModal = (tabId) => {
      if (typeof tabId !== "number") {
        openStandalone();
        return;
      }
      try {
        chrome.tabs.sendMessage(
          tabId,
          { action: "openUpdaterModal", channel: request.channel || null },
          { frameId: 0 },
          (resp) => {
            if (chrome.runtime.lastError || !resp || !resp.ok) {
              openStandalone();
            } else {
              sendResponse({ ok: true, mode: "modal" });
            }
          }
        );
      } catch (e) {
        openStandalone();
      }
    };
    if (sender && sender.tab && typeof sender.tab.id === "number") {
      tryTabModal(sender.tab.id);
    } else if (chrome.tabs && typeof chrome.tabs.query === "function") {
      chrome.tabs.query({ active: true, currentWindow: true }).then((tabs) => {
        const activeTab = tabs && tabs[0];
        tryTabModal(activeTab ? activeTab.id : null);
      }).catch(openStandalone);
    } else {
      openStandalone();
    }
    return true;
  }

  if (request.action === "updaterGetState") {
    getUpdaterModalInitSnapshot().then((snapshot) => {
      sendResponse({ ok: true, ...snapshot });
    }).catch((err) => {
      sendResponse({ ok: false, error: err && err.message ? err.message : String(err) });
    });
    return true;
  }

  if (request.action === "updaterCheckChannel") {
    const ch = request.channel === "dev" ? "dev" : (request.channel === "stable" ? "stable" : null);
    fetchUpdaterChannelDetails(ch, Boolean(request.manual)).then((result) => {
      sendResponse(result);
    }).catch((err) => {
      sendResponse({ ok: false, error: err && err.message ? err.message : String(err) });
    });
    return true;
  }

  if (request.action === "updaterSetChannel") {
    const nextChannel = request.channel === "dev" ? "dev" : "stable";
    chrome.storage.local.get(["settings"]).then(async (data) => {
      const nextSettings = { ...(data.settings || {}), updateChannel: nextChannel };
      await chrome.storage.local.set({ updateChannel: nextChannel, settings: nextSettings }).catch(() => {});
      if (chrome.storage.sync) {
        chrome.storage.sync.set({ settings: nextSettings }).catch(() => {});
      }
      const res = await fetchUpdaterChannelDetails(nextChannel, false);
      sendResponse(res);
    }).catch((err) => {
      sendResponse({ ok: false, error: err && err.message ? err.message : String(err) });
    });
    return true;
  }

  if (request.action === "updaterSetAutoCheck") {
    const enabled = Boolean(request.enabled);
    if (enabled) {
      chrome.alarms.create("vest_studio_update_check", { periodInMinutes: 30 });
    } else {
      chrome.alarms.clear("vest_studio_update_check");
    }
    chrome.storage.local.get(["settings"]).then(async (data) => {
      const nextSettings = { ...(data.settings || {}), autoCheckUpdates: enabled };
      await chrome.storage.local.set({ settings: nextSettings }).catch(() => {});
      sendResponse({ ok: true, enabled });
    }).catch(() => {
      sendResponse({ ok: false, enabled });
    });
    return true;
  }

  if (request.action === "updaterForgetFolder") {
    clearSavedFolderHandle().then(async () => {
      const folderStatus = await getUpdaterFolderStatus();
      sendResponse({ ok: true, folderStatus });
    }).catch(() => {
      sendResponse({ ok: false, folderStatus: { linked: false, folderName: "", permission: "none" } });
    });
    return true;
  }

  if (request.action === "updaterOpenFolderAuth") {
    const mode = request.mode === "grant" ? "grant" : "pick";
    openUpdaterFolderAuthPopup(mode, sender && sender.tab ? sender.tab : null, {
      autoDeploy: Boolean(request.autoDeploy),
      channel: request.channel === "dev" ? "dev" : "stable"
    }).then((res) => {
      sendResponse(res);
    }).catch((err) => {
      sendResponse({ ok: false, error: err && err.message ? err.message : String(err) });
    });
    return true;
  }

  if (request.action === "updaterFolderAuthorized") {
    const ctx = pendingUpdaterAuthContext || {};
    pendingUpdaterAuthContext = null;
    getUpdaterFolderStatus().then((liveStatus) => {
      const folderStatus = (request.folderStatus && request.folderStatus.linked) ? request.folderStatus : liveStatus;
      if (typeof ctx.tabId === "number") {
        emitUpdaterModalEvent(ctx.tabId, {
          event: "folderAuthorized",
          folderStatus,
          autoDeploy: Boolean(request.autoDeploy !== undefined ? request.autoDeploy : ctx.autoDeploy),
          channel: request.channel || ctx.channel || "stable"
        });
      }
      sendResponse({ ok: true, folderStatus });
    }).catch(() => {
      sendResponse({ ok: true });
    });
    return true;
  }

  if (request.action === "updaterRunDeploy") {
    const targetTabId = sender && sender.tab && typeof sender.tab.id === "number" ? sender.tab.id : null;
    const ch = request.channel === "dev" ? "dev" : "stable";
    runUpdaterDeployInWorker(ch, targetTabId).then((res) => {
      sendResponse(res);
    }).catch((err) => {
      sendResponse({ ok: false, error: err && err.message ? err.message : String(err) });
    });
    return true;
  }

    if (request.action === "fetchEconomicCalendar") {
    fetchEconomicCalendarFeed(Boolean(request.forceRefresh)).then((feed) => {
      sendResponse({ ok: true, feed });
    }).catch(() => {
      sendResponse({ ok: false, feed: { fetchedAt: Date.now(), events: [] } });
    });
    return true;
  }

  if (request.action === "updaterPageClosed") {
    chrome.storage.local.get(["reloadRuntimeOnUpdaterClose"]).then(async (data) => {
      if (data && data.reloadRuntimeOnUpdaterClose) {
        await chrome.storage.local.remove("reloadRuntimeOnUpdaterClose").catch(() => {});
        chrome.runtime.reload();
      }
    }).catch(() => {});
    sendResponse({ ok: true });
    return true;
  }

  if (request.action === "reloadExtensionAndTradingTabs") {
    chrome.storage.local.set({
      pendingPostUpdateTabReload: { requestedAt: Date.now() }
    }).then(() => {
      sendResponse({ ok: true });
      setTimeout(() => {
        try { chrome.runtime.reload(); } catch (e) {}
      }, 150);
    }).catch(() => {
      sendResponse({ ok: false });
      try { chrome.runtime.reload(); } catch (e) {}
    });
    return true;
  }
});

async function getTradingTabUrlPatterns() {
  const patterns = new Set([
    "https://*.vestmarkets.com/*",
    "https://vestmarkets.com/*",
    "https://*.myfundedperpetuals.com/*",
    "https://myfundedperpetuals.com/*",
    "https://*.kalshi.com/*",
    "https://kalshi.com/*",
    "https://*.hypernova.xyz/*",
    "https://hypernova.xyz/*",
    "https://*.vest.exchange/*",
    "https://vest.exchange/*"
  ]);
  try {
    const data = await chrome.storage.local.get(["settings"]);
    const firms = (data && data.settings && Array.isArray(data.settings.perpFirms)) ? data.settings.perpFirms : [];
    for (const firm of firms) {
      if (!firm || firm.enabled === false) continue;
      const list = Array.isArray(firm.matchPatterns) ? firm.matchPatterns : [];
      for (const raw of list) {
        const clean = String(raw || "").trim().toLowerCase().replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
        if (clean && clean.includes(".")) {
          patterns.add(`https://${clean}/*`);
          patterns.add(`https://*.${clean}/*`);
        }
      }
    }
  } catch (e) {}
  return Array.from(patterns);
}

let isRunningPostUpdateTabReload = false;
async function checkAndRunPendingPostUpdateTabReload() {
  if (isRunningPostUpdateTabReload) return;
  isRunningPostUpdateTabReload = true;
  try {
    const data = await chrome.storage.local.get(["pendingPostUpdateTabReload"]);
    const pending = data && data.pendingPostUpdateTabReload;
    if (!pending || !pending.requestedAt) return;
    // Always consume the flag immediately so we never reload in a loop
    await chrome.storage.local.remove(["pendingPostUpdateTabReload", "reloadRuntimeOnUpdaterClose"]).catch(() => {});
    if (Date.now() - Number(pending.requestedAt) > 60000) return;

    const urlPatterns = await getTradingTabUrlPatterns();
    const tabs = await chrome.tabs.query({ url: urlPatterns }).catch(() => []);
    for (const tab of tabs) {
      if (tab && typeof tab.id === "number") {
        try {
          chrome.tabs.reload(tab.id).catch?.(() => {});
        } catch (e) {}
      }
    }
  } catch (e) {
  } finally {
    isRunningPostUpdateTabReload = false;
  }
}

let lastFastUpdateCheckAt = 0;
let lastFastUpdateState = null;

async function checkForUpdatesFastRaw() {
  const now = Date.now();
  if (lastFastUpdateState && (now - lastFastUpdateCheckAt) < 4200) {
    return lastFastUpdateState;
  }
  lastFastUpdateCheckAt = now;
  try {
    const manifest = chrome.runtime.getManifest();
    const manifestVer = cleanSemver(manifest.version || "1.1.0");
    const stored = await chrome.storage.local.get(["settings", "updateChannel", "installedVersionOverride", "installedDevSha", "updaterState"]).catch(() => ({}));
    if (stored.settings && stored.settings.autoCheckUpdates === false) {
      return stored.updaterState || null;
    }
    if (stored.installedVersionOverride && compareSemver(stored.installedVersionOverride, manifestVer) < 0) {
      chrome.storage.local.remove("installedVersionOverride").catch(() => {});
    }
    const installedVer = resolveEffectiveInstalledVersion(manifestVer, stored.installedVersionOverride);
    const channel = stored.updateChannel || (stored.settings && stored.settings.updateChannel) || (/alpha/i.test(manifest.version || "") ? "dev" : "stable");
    const branch = channel === "dev" ? "dev" : "main";

    const rawResp = await fetch(`https://raw.githubusercontent.com/${GITHUB_REPO}/${branch}/manifest.json?t=${Math.floor(now / 5000)}`, { cache: "no-store" });
    if (!rawResp.ok) return stored.updaterState || null;
    const rawData = await rawResp.json();
    const remoteVer = cleanSemver(rawData && rawData.version ? rawData.version : installedVer);
    const versionHasUpdate = compareSemver(remoteVer, installedVer) > 0;
    const prevState = (stored.updaterState && typeof stored.updaterState === "object") ? stored.updaterState : null;
    const prevDevShaUpdate = Boolean(
      channel === "dev" &&
      prevState &&
      prevState.channel === "dev" &&
      prevState.updateAvailable &&
      isRealGitSha(prevState.latestSha) &&
      isRealGitSha(stored.installedDevSha) &&
      String(prevState.latestSha).toLowerCase() !== String(stored.installedDevSha).toLowerCase()
    );
    const hasUpdate = versionHasUpdate || prevDevShaUpdate;

    const updaterState = {
      ...(prevState || {}),
      channel,
      lastCheckedAt: now,
      latestVersion: channel === "dev" ? `v${remoteVer}` : remoteVer,
      updateAvailable: hasUpdate,
      htmlUrl: channel === "dev" ? `https://github.com/${GITHUB_REPO}/tree/dev` : `https://github.com/${GITHUB_REPO}/releases`
    };
    lastFastUpdateState = updaterState;

    const prevAvail = Boolean(prevState && prevState.updateAvailable);
    const prevVer = prevState && prevState.latestVersion;
    if (prevAvail !== hasUpdate || prevVer !== updaterState.latestVersion) {
      await chrome.storage.local.set({ updaterState, updateChannel: channel }).catch(() => {});
    }
    if (hasUpdate) {
      await chrome.action.setBadgeText({ text: channel === "dev" ? "DEV" : "NEW" }).catch(() => {});
      await chrome.action.setBadgeBackgroundColor({ color: channel === "dev" ? "#f59e0b" : "#10b981" }).catch(() => {});
      await chrome.action.setTitle({ title: `Trading Cortex · Update Ready (v${remoteVer})` }).catch(() => {});
    } else if (prevAvail) {
      await chrome.action.setBadgeText({ text: "" }).catch(() => {});
    }
    return updaterState;
  } catch (e) {
    return lastFastUpdateState;
  }
}

// =============================================================
// In-Page Update Center Modal — Service Worker OTA Deploy Engine
// =============================================================
const WORKER_CORE_DIST_FILES = [
  "manifest.json",
  "background/service-worker.js",
  "content/content-isolated.js",
  "content/content-main.js",
  "content/cortex-execution.js",
  "content/pine-runtime.js",
  "content/template-bar.css",
  "icons/icon16.png",
  "icons/icon32.png",
  "icons/icon48.png",
  "icons/icon128.png",
  "icons/discord.svg",
  "popup/popup.html",
  "popup/popup.js",
  "popup/popup.css",
  "update/update.html",
  "update/update.js",
  "update/update.css",
  "README.md",
  "RELEASE_NOTES.md",
  "CHANGELOG.md"
];

let cachedWorkerLatestRelease = null;
let cachedWorkerLatestDevCommit = null;
let cachedWorkerDevCommitsList = [];
let pendingUpdaterAuthContext = null;
let activeUpdaterAuthWindowId = null;
let isWorkerUpdaterDeploying = false;

function closeActiveUpdaterAuthWindow() {
  const winId = activeUpdaterAuthWindowId;
  activeUpdaterAuthWindowId = null;
  if (typeof winId === "number" && chrome.windows && typeof chrome.windows.remove === "function") {
    try {
      chrome.windows.remove(winId).catch?.(() => {});
    } catch (e) {}
  }
}

function formatWorkerV(v) {
  const raw = String(v || "").trim();
  if (!raw) return "";
  return raw.startsWith("v") || raw.startsWith("V") ? raw : `v${raw}`;
}

function emitUpdaterModalEvent(tabId, payload) {
  if (typeof tabId !== "number" || !chrome.tabs || typeof chrome.tabs.sendMessage !== "function") return;
  try {
    chrome.tabs.sendMessage(tabId, { action: "updaterModalEvent", payload }, { frameId: 0 }, () => {
      void chrome.runtime.lastError;
    });
  } catch (e) {}
}

async function getUpdaterModalInitSnapshot() {
  const manifest = chrome.runtime.getManifest();
  const manifestVerClean = cleanSemver(manifest.version || "1.1.0");
  const data = await chrome.storage.local.get([
    "settings",
    "installedVersionOverride",
    "installedDevSha",
    "installedDevSyncedVersion",
    "updateChannel",
    "updaterState"
  ]).catch(() => ({}));

  if (data.installedVersionOverride && compareSemver(cleanSemver(data.installedVersionOverride), manifestVerClean) < 0) {
    chrome.storage.local.remove("installedVersionOverride").catch(() => {});
  }
  const effectiveInstalled = resolveEffectiveInstalledVersion(manifestVerClean, data.installedVersionOverride);
  const channel =
    data.updateChannel === "dev" ||
    (!data.updateChannel && (/alpha/i.test(manifest.version || "") || data.installedDevSha || data.installedDevSyncedVersion))
      ? "dev"
      : "stable";
  const folderStatus = await getUpdaterFolderStatus();

  return {
    repo: GITHUB_REPO,
    installedVersion: formatWorkerV(effectiveInstalled),
    channel,
    installedDevSha: data.installedDevSha || null,
    installedDevSyncedVersion: data.installedDevSyncedVersion ? cleanSemver(data.installedDevSyncedVersion) : null,
    autoCheckUpdates: !(data.settings && data.settings.autoCheckUpdates === false),
    lastCheckedAt: (data.updaterState && data.updaterState.lastCheckedAt) || null,
    updaterState: data.updaterState || null,
    folderStatus,
    isDeploying: isWorkerUpdaterDeploying
  };
}

async function fetchUpdaterChannelDetails(channelOverride = null, isManual = false) {
  const snap = await getUpdaterModalInitSnapshot();
  const channel = channelOverride === "dev" ? "dev" : (channelOverride === "stable" ? "stable" : snap.channel);
  const installedVersion = snap.installedVersion;
  const cleanInstalled = cleanSemver(installedVersion);
  let installedDevSha = snap.installedDevSha;
  const installedDevSyncedVersion = snap.installedDevSyncedVersion;
  const folderStatus = snap.folderStatus;

  if (channel === "dev") {
    let commits = [];
    let usingRawFallback = false;
    let rawNotesText = "";
    let upcomingDevVer = getUpcomingDevVersion(cleanInstalled);

    try {
      const resp = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/commits?sha=dev&per_page=12`, {
        headers: { Accept: "application/vnd.github+json" },
        cache: "no-store"
      });
      if (resp.ok) {
        const fetched = await resp.json();
        if (Array.isArray(fetched) && fetched.length > 0) {
          commits = fetched;
        }
      } else {
        usingRawFallback = true;
      }
    } catch (e) {
      usingRawFallback = true;
    }

    if (usingRawFallback || commits.length === 0) {
      usingRawFallback = true;
      const rawManifestResp = await fetch(`https://raw.githubusercontent.com/${GITHUB_REPO}/dev/manifest.json?t=${Date.now()}`, { cache: "no-store" });
      if (!rawManifestResp.ok) {
        throw new Error(`GitHub API rate-limited and Raw CDN unreachable (HTTP ${rawManifestResp.status})`);
      }
      const rawManifest = await rawManifestResp.json();
      const rawVer = cleanSemver(rawManifest.version || cleanInstalled);
      upcomingDevVer = formatWorkerV(rawVer);
      try {
        const notesResp = await fetch(`https://raw.githubusercontent.com/${GITHUB_REPO}/dev/RELEASE_NOTES.md?t=${Date.now()}`, { cache: "no-store" });
        if (notesResp.ok) rawNotesText = await notesResp.text();
      } catch (e) {}
      commits = [{
        sha: "dev-latest",
        html_url: `https://github.com/${GITHUB_REPO}/tree/dev`,
        commit: {
          message: `Dev build ${upcomingDevVer} (unmetered Raw CDN)`,
          author: { name: "Trading Cortex Dev" },
          committer: { date: new Date().toISOString() }
        }
      }];
    }

    cachedWorkerDevCommitsList = commits;
    const topCommit = commits[0];
    cachedWorkerLatestDevCommit = topCommit;
    const shortSha = String(topCommit.sha || "dev").slice(0, 7);
    const commitMsg = String((topCommit.commit && topCommit.commit.message) || "").split(/\r?\n/)[0].trim();

    if (!usingRawFallback && isRealGitSha(topCommit.sha)) {
      let pinnedManifestVer = null;
      try {
        const pinnedResp = await fetch(`https://raw.githubusercontent.com/${GITHUB_REPO}/${topCommit.sha}/manifest.json`, { cache: "no-store" });
        if (pinnedResp.ok) {
          const pinnedData = await pinnedResp.json();
          if (pinnedData && pinnedData.version) pinnedManifestVer = cleanSemver(pinnedData.version);
        }
      } catch (e) {}
      upcomingDevVer = pinnedManifestVer
        ? formatWorkerV(pinnedManifestVer)
        : getUpcomingDevVersion(cachedWorkerLatestRelease ? cachedWorkerLatestRelease.tag_name : cleanInstalled);
    }

    const cleanDev = cleanSemver(upcomingDevVer);
    let isUpToDate = false;
    let selfHealedSha = null;
    if (usingRawFallback) {
      isUpToDate = compareSemver(cleanInstalled, cleanDev) >= 0;
    } else if (isRealGitSha(installedDevSha)) {
      const localShaLower = String(installedDevSha).toLowerCase();
      const shaMatched =
        localShaLower === shortSha.toLowerCase() ||
        localShaLower === String(topCommit.sha || "").toLowerCase() ||
        installedVersion.toLowerCase().includes(shortSha.toLowerCase());
      isUpToDate = Boolean(shaMatched && compareSemver(cleanInstalled, cleanDev) >= 0);
    } else {
      const syncedMatch = Boolean(
        compareSemver(cleanInstalled, cleanDev) >= 0 &&
        (isPlaceholderDevSha(installedDevSha) || (installedDevSyncedVersion && compareSemver(installedDevSyncedVersion, cleanDev) >= 0))
      );
      if (syncedMatch) {
        isUpToDate = true;
        installedDevSha = shortSha;
        selfHealedSha = shortSha;
      } else {
        isUpToDate = Boolean(installedVersion.toLowerCase().includes(shortSha.toLowerCase()) && compareSemver(cleanInstalled, cleanDev) >= 0);
      }
    }

    const checkedAt = Date.now();
    const devStoragePatch = {
      updateChannel: "dev",
      updaterState: {
        channel: "dev",
        lastCheckedAt: checkedAt,
        latestVersion: upcomingDevVer,
        latestSha: isRealGitSha(shortSha) ? shortSha : "latest",
        commitMessage: commitMsg,
        updateAvailable: !isUpToDate,
        htmlUrl: `https://github.com/${GITHUB_REPO}/commits/dev`
      }
    };
    if (selfHealedSha) devStoragePatch.installedDevSha = selfHealedSha;
    await chrome.storage.local.set(devStoragePatch).catch(() => {});

    if (!isUpToDate) {
      await chrome.action.setBadgeText({ text: "DEV" }).catch(() => {});
      await chrome.action.setBadgeBackgroundColor({ color: "#f59e0b" }).catch(() => {});
    } else {
      await chrome.action.setBadgeText({ text: "" }).catch(() => {});
    }

    return {
      ok: true,
      channel: "dev",
      repo: GITHUB_REPO,
      installedVersion,
      latestVersion: upcomingDevVer,
      shortSha,
      fullSha: topCommit.sha || "",
      isUpToDate,
      isManual,
      lastCheckedAt: checkedAt,
      usingRawFallback,
      zipName: usingRawFallback ? `raw/dev (${upcomingDevVer})` : `zipball/dev (${shortSha})`,
      githubUrl: `https://github.com/${GITHUB_REPO}/commits/dev`,
      githubLinkLabel: "Dev Commits",
      allReleasesUrl: `https://github.com/${GITHUB_REPO}/tree/dev`,
      summary: usingRawFallback
        ? `Bleeding-edge dev release ${upcomingDevVer} served directly via unmetered GitHub CDN.`
        : `Bleeding-edge commits from the 'dev' branch of ${GITHUB_REPO}.`,
      rawNotesText: usingRawFallback ? rawNotesText.slice(0, 2000) : "",
      commits: commits.map(c => ({
        sha: String(c.sha || "").slice(0, 7),
        fullSha: String(c.sha || ""),
        message: String((c.commit && c.commit.message) || "").split(/\r?\n/)[0].trim(),
        author: (c.commit && c.commit.author && c.commit.author.name) || "dev",
        date: (c.commit && ((c.commit.committer && c.commit.committer.date) || (c.commit.author && c.commit.author.date))) || "",
        url: c.html_url || `https://github.com/${GITHUB_REPO}/commit/${c.sha}`
      })),
      changesCount: commits.length,
      folderStatus,
      autoCheckUpdates: snap.autoCheckUpdates
    };
  }

  // Stable Release Channel
  let release = null;
  let usingRawFallback = false;
  try {
    const resp = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases/latest`, {
      headers: { Accept: "application/vnd.github+json" },
      cache: "no-store"
    });
    if (resp.ok) {
      release = await resp.json();
    } else if (resp.status === 404 || resp.status === 403 || resp.status === 429) {
      usingRawFallback = true;
    } else {
      throw new Error(`GitHub API HTTP ${resp.status}`);
    }
  } catch (e) {
    usingRawFallback = true;
  }

  if (!release) {
    try {
      const rawResp = await fetch(`https://raw.githubusercontent.com/${GITHUB_REPO}/main/manifest.json?t=${Date.now()}`, { cache: "no-store" });
      if (rawResp.ok) {
        const rawData = await rawResp.json();
        const topVer = cleanSemver(rawData.version || cleanInstalled);
        let rawNotesText = "";
        try {
          const notesResp = await fetch(`https://raw.githubusercontent.com/${GITHUB_REPO}/main/RELEASE_NOTES.md?t=${Date.now()}`, { cache: "no-store" });
          if (notesResp.ok) rawNotesText = await notesResp.text();
        } catch (e) {}
        release = {
          tag_name: `v${topVer}`,
          name: `Trading Cortex v${topVer}`,
          html_url: `https://github.com/${GITHUB_REPO}/releases`,
          zipball_url: `https://github.com/${GITHUB_REPO}/archive/refs/tags/v${topVer}.zip`,
          assets: [{
            name: `trading-cortex-${topVer}.zip`,
            browser_download_url: `https://github.com/${GITHUB_REPO}/releases/download/v${topVer}/trading-cortex-${topVer}.zip`
          }],
          body: rawNotesText || `Trading Cortex v${topVer} packaged build.`
        };
      }
    } catch (e) {}
  }

  if (!release) {
    try {
      const listResp = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/releases?per_page=5`, {
        headers: { Accept: "application/vnd.github+json" },
        cache: "no-store"
      });
      if (listResp.ok) {
        const list = await listResp.json();
        if (Array.isArray(list) && list.length > 0) release = list[0];
      }
    } catch (e) {}
  }

  if (!release) {
    throw new Error("No published releases or tags found on GitHub yet.");
  }

  cachedWorkerLatestRelease = release;
  const latestVerClean = cleanSemver(release.tag_name || release.name || cleanInstalled);
  const latestVerDisplay = formatWorkerV(latestVerClean);
  const cmp = compareSemver(latestVerClean, cleanInstalled);
  const checkedAt = Date.now();

  await chrome.storage.local.set({
    updateChannel: "stable",
    updaterState: {
      channel: "stable",
      lastCheckedAt: checkedAt,
      latestVersion: latestVerClean,
      updateAvailable: cmp > 0,
      htmlUrl: release.html_url || `https://github.com/${GITHUB_REPO}/releases`
    }
  }).catch(() => {});

  if (cmp > 0) {
    await chrome.action.setBadgeText({ text: "NEW" }).catch(() => {});
    await chrome.action.setBadgeBackgroundColor({ color: "#10b981" }).catch(() => {});
  } else {
    await chrome.action.setBadgeText({ text: "" }).catch(() => {});
  }

  const rawBody = String(release.body || "").trim();
  const lines = rawBody ? rawBody.split(/\r?\n/).map(l => l.trim()).filter(Boolean) : [];
  const bulletLines = lines.filter(l => /^[-*•]\s+/.test(l)).map(b => b.replace(/^[-*•]\s+/, ""));
  const paragraphLines = lines.filter(l => !/^[-*•#]\s*/.test(l) && !/^full changelog:/i.test(l));
  const zipAsset = (release.assets || []).find(a => a && a.name && a.name.endsWith(".zip"));

  return {
    ok: true,
    channel: "stable",
    repo: GITHUB_REPO,
    installedVersion,
    latestVersion: latestVerDisplay,
    shortSha: "",
    fullSha: "",
    isUpToDate: cmp <= 0,
    isManual,
    lastCheckedAt: checkedAt,
    usingRawFallback,
    zipName: zipAsset ? zipAsset.name : `trading-cortex-${latestVerClean}.zip`,
    githubUrl: release.html_url || `https://github.com/${GITHUB_REPO}/releases`,
    githubLinkLabel: "Release Page",
    allReleasesUrl: `https://github.com/${GITHUB_REPO}/releases`,
    summary: paragraphLines[0] || "Smart chart viewport memory, persistent drawing tools, ICT/SMC templates, and 1-click Update Center.",
    notesItems: bulletLines,
    rawNotesText: bulletLines.length === 0 ? rawBody.slice(0, 2000) : "",
    changesCount: bulletLines.length,
    folderStatus,
    autoCheckUpdates: snap.autoCheckUpdates
  };
}

async function extractZipBufferInWorker(arrayBuffer) {
  const view = new DataView(arrayBuffer);
  const bytes = new Uint8Array(arrayBuffer);

  let eocdOffset = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error("Invalid ZIP archive (EOCD signature not found)");
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const cdOffset = view.getUint32(eocdOffset + 16, true);
  const files = [];
  let ptr = cdOffset;
  const decoder = new TextDecoder("utf-8");

  for (let i = 0; i < totalEntries; i++) {
    if (view.getUint32(ptr, true) !== 0x02014b50) {
      throw new Error("Corrupt ZIP Central Directory header");
    }
    const compressionMethod = view.getUint16(ptr + 10, true);
    const compressedSize = view.getUint32(ptr + 20, true);
    const uncompressedSize = view.getUint32(ptr + 24, true);
    const fileNameLen = view.getUint16(ptr + 28, true);
    const extraLen = view.getUint16(ptr + 30, true);
    const commentLen = view.getUint16(ptr + 32, true);
    const localHeaderOffset = view.getUint32(ptr + 42, true);

    const rawName = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + fileNameLen));
    ptr += 46 + fileNameLen + extraLen + commentLen;
    if (rawName.endsWith("/")) continue;

    if (view.getUint32(localHeaderOffset, true) !== 0x04034b50) {
      throw new Error(`Corrupt local file header for ${rawName}`);
    }
    const localNameLen = view.getUint16(localHeaderOffset + 26, true);
    const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    const compressedBytes = bytes.subarray(dataStart, dataStart + compressedSize);

    let fileData;
    if (compressionMethod === 0) {
      fileData = compressedBytes.slice();
    } else if (compressionMethod === 8) {
      const ds = new DecompressionStream("deflate-raw");
      const writer = ds.writable.getWriter();
      writer.write(compressedBytes);
      writer.close();
      const decompressedBuf = await new Response(ds.readable).arrayBuffer();
      fileData = new Uint8Array(decompressedBuf);
    } else {
      throw new Error(`Unsupported ZIP compression method (${compressionMethod}) for ${rawName}`);
    }

    files.push({
      path: rawName.replace(/\\/g, "/"),
      data: fileData,
      size: uncompressedSize
    });
  }

  if (files.length > 0 && files.every(f => f.path.includes("/"))) {
    const firstSeg = files[0].path.split("/")[0] + "/";
    if (files.every(f => f.path.startsWith(firstSeg))) {
      files.forEach(f => {
        f.path = f.path.slice(firstSeg.length);
      });
    }
  }
  return files.filter(f => f.path && !f.path.startsWith(".git/"));
}

async function writeFileToDirectoryInWorker(rootDirHandle, relativePath, uint8Data) {
  const parts = relativePath.split("/").filter(Boolean);
  const fileName = parts.pop();
  let currDir = rootDirHandle;
  for (const folder of parts) {
    currDir = await currDir.getDirectoryHandle(folder, { create: true });
  }
  const fileHandle = await currDir.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(uint8Data);
  await writable.close();
}

async function openUpdaterFolderAuthPopup(mode = "pick", senderTab = null, opts = {}) {
  const width = 460;
  const height = 340;
  let left = undefined;
  let top = undefined;

  if (senderTab && typeof senderTab.windowId === "number" && chrome.windows && typeof chrome.windows.get === "function") {
    try {
      const parentWin = await chrome.windows.get(senderTab.windowId);
      if (parentWin && typeof parentWin.left === "number" && typeof parentWin.width === "number") {
        left = Math.max(0, Math.round(parentWin.left + (parentWin.width - width) / 2));
        top = Math.max(0, Math.round((parentWin.top || 0) + ((parentWin.height || 760) - height) / 2));
      }
    } catch (e) {}
  }

  pendingUpdaterAuthContext = {
    tabId: senderTab && typeof senderTab.id === "number" ? senderTab.id : null,
    autoDeploy: Boolean(opts.autoDeploy),
    channel: opts.channel === "dev" ? "dev" : "stable"
  };

  const qs = new URLSearchParams({
    authMode: mode === "grant" ? "grant" : "pick",
    autoDeploy: opts.autoDeploy ? "1" : "0",
    channel: pendingUpdaterAuthContext.channel
  });
  const popupUrl = chrome.runtime.getURL(`update/update.html?${qs.toString()}`);

  if (chrome.windows && typeof chrome.windows.create === "function") {
    closeActiveUpdaterAuthWindow();
    const createOpts = { url: popupUrl, type: "popup", width, height, focused: true };
    if (typeof left === "number") createOpts.left = left;
    if (typeof top === "number") createOpts.top = top;
    const createdWin = await chrome.windows.create(createOpts);
    if (createdWin && typeof createdWin.id === "number") {
      activeUpdaterAuthWindowId = createdWin.id;
    }
    return { ok: true, mode: "popup" };
  }
  await chrome.tabs.create({ url: popupUrl });
  return { ok: true, mode: "tab" };
}

async function runUpdaterDeployInWorker(channelArg = "stable", targetTabId = null) {
  if (isWorkerUpdaterDeploying) {
    return { ok: false, error: "An update deployment is already in progress." };
  }

  const channel = channelArg === "dev" ? "dev" : "stable";
  const isDevDeploy = channel === "dev";
  const manifest = chrome.runtime.getManifest();

  const sendLog = (message, level = "") => {
    emitUpdaterModalEvent(targetTabId, { event: "log", message, level });
  };
  const sendProgress = (patch) => {
    emitUpdaterModalEvent(targetTabId, { event: "progress", ...patch });
  };

  // Ensure channel metadata is loaded
  if (isDevDeploy && !cachedWorkerLatestDevCommit) {
    await fetchUpdaterChannelDetails("dev", false);
    if (!cachedWorkerLatestDevCommit) {
      return { ok: false, error: "Could not resolve latest dev branch commit." };
    }
  } else if (!isDevDeploy && !cachedWorkerLatestRelease) {
    await fetchUpdaterChannelDetails("stable", false);
    if (!cachedWorkerLatestRelease) {
      return { ok: false, error: "Could not resolve latest stable GitHub release." };
    }
  }

  // Stage 01 pre-flight: check saved folder handle & readwrite permission in private extension IndexedDB
  const dirHandle = await getSavedFolderHandle();
  if (!dirHandle) {
    return { ok: false, needsFolderAuth: "pick", channel };
  }
  let perm = "prompt";
  if (typeof dirHandle.queryPermission === "function") {
    perm = await dirHandle.queryPermission({ mode: "readwrite" }).catch(() => "prompt");
  }
  if (perm !== "granted") {
    return { ok: false, needsFolderAuth: "grant", folderName: dirHandle.name || "", channel };
  }

  isWorkerUpdaterDeploying = true;
  try {
    const devSha = isDevDeploy && cachedWorkerLatestDevCommit ? String(cachedWorkerLatestDevCommit.sha || "").slice(0, 7) : null;
    const targetVer = isDevDeploy ? `dev-${devSha}` : cleanSemver((cachedWorkerLatestRelease && cachedWorkerLatestRelease.tag_name) || manifest.version);
    const upcomingDevDeployVer = isDevDeploy
      ? getUpcomingDevVersion(cachedWorkerLatestRelease ? cachedWorkerLatestRelease.tag_name : manifest.version)
      : null;

    sendProgress({
      eyebrow: "DEPLOYING",
      heading: isDevDeploy
        ? `Deploying Trading Cortex ${upcomingDevDeployVer} (dev@${devSha})...`
        : `Deploying Trading Cortex v${targetVer}...`,
      step: 1,
      stepState: "active",
      pct: 5,
      labelLeft: "Verifying workspace directory access...",
      labelRight: "0 / 0 files"
    });
    sendLog(isDevDeploy ? `Starting update to dev branch ${upcomingDevDeployVer} (${devSha})...` : `Starting update to v${targetVer}...`, "info");

    // Stage 01 complete + backup local DB
    const storedBefore = await chrome.storage.local.get(["templates", "settings", "globalDrawings"]).catch(() => ({}));
    await writeLocalDiskDatabase(storedBefore.templates, storedBefore.settings, storedBefore.globalDrawings, dirHandle);
    sendProgress({ step: 1, stepState: "done", folderName: dirHandle.name, pct: 10 });
    sendLog(`Workspace directory ready: ${dirHandle.name}`, "ok");

    // Stage 02: Fetch & Verify
    sendProgress({ step: 2, stepState: "active", pct: 15, labelLeft: "Downloading release archive..." });
    let extractedFiles = [];

    if (isDevDeploy) {
      const hasRealDevSha = Boolean(cachedWorkerLatestDevCommit && isRealGitSha(cachedWorkerLatestDevCommit.sha));
      const devGitRef = hasRealDevSha ? cachedWorkerLatestDevCommit.sha : "dev";
      const cacheBustTs = Date.now();
      try {
        const zipballUrl = `https://api.github.com/repos/${GITHUB_REPO}/zipball/${devGitRef}`;
        sendLog(`Fetching dev branch archive from ${zipballUrl} ...`, "info");
        const zipResp = await fetch(zipballUrl, { cache: "no-store" });
        if (zipResp.ok) {
          const zipBuffer = await zipResp.arrayBuffer();
          sendLog(`Downloaded ${(zipBuffer.byteLength / 1024).toFixed(1)} KB zipball`, "ok");
          extractedFiles = await extractZipBufferInWorker(zipBuffer);
        }
      } catch (e) {
        sendLog(`Zipball fetch fallback (${e.message}); streaming dev files directly...`, "warn");
      }

      if (!extractedFiles || extractedFiles.length === 0) {
        sendProgress({ labelLeft: "Fetching dev branch files..." });
        let blobs = [];
        try {
          const treeResp = await fetch(`https://api.github.com/repos/${GITHUB_REPO}/git/trees/${devGitRef}?recursive=1`, {
            headers: { Accept: "application/vnd.github+json" },
            cache: "no-store"
          });
          if (treeResp.ok) {
            const treeData = await treeResp.json();
            blobs = (treeData.tree || []).filter(item => item.type === "blob" && !item.path.startsWith(".git/"));
          } else {
            sendLog(`Git Trees API HTTP ${treeResp.status}. Using core manifest via Raw CDN...`, "warn");
          }
        } catch (e) {
          sendLog(`Git Trees API error (${e.message}). Using core manifest via Raw CDN...`, "warn");
        }
        if (!blobs || blobs.length === 0) {
          blobs = WORKER_CORE_DIST_FILES.map(p => ({ path: p }));
        }
        sendLog(`Streaming ${blobs.length} dev files from Raw CDN (${hasRealDevSha ? devGitRef.slice(0, 7) : "dev"})...`, "info");
        extractedFiles = [];
        for (let b = 0; b < blobs.length; b++) {
          const blobItem = blobs[b];
          const pct = Math.round(15 + ((b + 1) / blobs.length) * 30);
          sendProgress({ pct, labelRight: `${b + 1} / ${blobs.length} files` });
          const rawUrl = hasRealDevSha
            ? `https://raw.githubusercontent.com/${GITHUB_REPO}/${devGitRef}/${blobItem.path}`
            : `https://raw.githubusercontent.com/${GITHUB_REPO}/dev/${blobItem.path}?t=${cacheBustTs}`;
          const fileResp = await fetch(rawUrl, { cache: "no-store" });
          if (!fileResp.ok) {
            throw new Error(`Failed to download ${blobItem.path} (HTTP ${fileResp.status})`);
          }
          const arrayBuf = await fileResp.arrayBuffer();
          extractedFiles.push({ path: blobItem.path, data: new Uint8Array(arrayBuf), size: arrayBuf.byteLength });
        }
        sendLog(`Downloaded all ${extractedFiles.length} dev files.`, "ok");
      }
    } else {
      const zipAsset = ((cachedWorkerLatestRelease && cachedWorkerLatestRelease.assets) || []).find(a => a && a.name && a.name.endsWith(".zip"));
      const downloadUrl = zipAsset ? zipAsset.browser_download_url : (cachedWorkerLatestRelease && cachedWorkerLatestRelease.zipball_url);
      let downloadedZip = false;
      if (downloadUrl) {
        try {
          sendLog(`Downloading ${zipAsset ? zipAsset.name : "release zipball"}...`, "info");
          const zipResp = await fetch(downloadUrl, { cache: "no-store" });
          if (zipResp.ok) {
            const zipBuffer = await zipResp.arrayBuffer();
            sendLog(`Downloaded ${(zipBuffer.byteLength / 1024).toFixed(1)} KB`, "ok");
            if (zipAsset && zipAsset.digest && zipAsset.digest.startsWith("sha256:")) {
              const expectedHex = zipAsset.digest.slice("sha256:".length).toLowerCase();
              const hashBuf = await crypto.subtle.digest("SHA-256", zipBuffer);
              const actualHex = Array.from(new Uint8Array(hashBuf)).map(b => b.toString(16).padStart(2, "0")).join("");
              if (actualHex !== expectedHex) {
                throw new Error("SHA-256 digest mismatch! Aborting deployment.");
              }
              sendLog(`Verified SHA-256 digest (${actualHex.slice(0, 12)}...)`, "ok");
            }
            extractedFiles = await extractZipBufferInWorker(zipBuffer);
            downloadedZip = Boolean(extractedFiles && extractedFiles.length > 0);
          }
        } catch (zipErr) {
          sendLog(`ZIP download fallback (${zipErr.message}). Streaming files from Raw CDN...`, "warn");
        }
      }
      if (!downloadedZip || !extractedFiles || extractedFiles.length === 0) {
        sendLog("Streaming release files directly from Raw CDN (main branch)...", "info");
        const stableTs = Date.now();
        extractedFiles = [];
        for (let b = 0; b < WORKER_CORE_DIST_FILES.length; b++) {
          const fPath = WORKER_CORE_DIST_FILES[b];
          const pct = Math.round(15 + ((b + 1) / WORKER_CORE_DIST_FILES.length) * 30);
          sendProgress({ pct, labelRight: `${b + 1} / ${WORKER_CORE_DIST_FILES.length} files` });
          const rawUrl = `https://raw.githubusercontent.com/${GITHUB_REPO}/main/${fPath}?t=${stableTs}`;
          const fileResp = await fetch(rawUrl, { cache: "no-store" });
          if (!fileResp.ok) {
            throw new Error(`Failed to download ${fPath} (HTTP ${fileResp.status})`);
          }
          const arrayBuf = await fileResp.arrayBuffer();
          extractedFiles.push({ path: fPath, data: new Uint8Array(arrayBuf), size: arrayBuf.byteLength });
        }
        sendLog(`Downloaded all ${extractedFiles.length} release files.`, "ok");
      }
    }

    sendProgress({ step: 2, stepState: "done", step2Label: "Package verified", pct: 48 });

    // Stage 03: In-Place Sync to Disk
    sendProgress({ step: 3, stepState: "active", labelLeft: "Streaming updated files to disk..." });
    const downloadedManifestFile = extractedFiles.find(f => f.path === "manifest.json");
    if (!downloadedManifestFile) {
      throw new Error("Archive does not contain a valid manifest.json at its root.");
    }
    let downloadedManifestVersion = null;
    try {
      const parsedManifest = JSON.parse(new TextDecoder("utf-8").decode(downloadedManifestFile.data));
      if (parsedManifest && parsedManifest.version) {
        downloadedManifestVersion = cleanSemver(parsedManifest.version);
      }
    } catch (e) {}

    const total = extractedFiles.length;
    for (let i = 0; i < total; i++) {
      const file = extractedFiles[i];
      const pct = Math.round(48 + ((i + 1) / total) * 48);
      await writeFileToDirectoryInWorker(dirHandle, file.path, file.data);
      sendProgress({ pct, labelRight: `${i + 1} / ${total} files` });
      sendLog(`Synced: ${file.path} (${file.size} B)`);
    }

    sendProgress({ step: 3, stepState: "done", step3Label: `Synced ${total} files`, pct: 96 });
    sendLog(`Successfully wrote ${total} files into ${dirHandle.name}`, "ok");

    await writeLocalDiskDatabase(storedBefore.templates, storedBefore.settings, storedBefore.globalDrawings, dirHandle);

    // Stage 04: Hot Reload
    sendProgress({ step: 4, stepState: "active", labelLeft: "Finalizing disk flush & reloading trading tabs..." });
    await chrome.action.setBadgeText({ text: "" }).catch(() => {});

    const effectiveDeployedVer = cleanSemver(
      downloadedManifestVersion || (isDevDeploy ? manifest.version : targetVer) || manifest.version || "1.1.44"
    );
    const persistedDevSha = (isDevDeploy && isRealGitSha(devSha)) ? devSha : null;
    const nextInstalledVersion = isDevDeploy
      ? (persistedDevSha ? `v${effectiveDeployedVer}-dev.${persistedDevSha}` : `v${effectiveDeployedVer}`)
      : `v${effectiveDeployedVer}`;

    const urlPatterns = await getTradingTabUrlPatterns();
    const tradingTabs = await chrome.tabs.query({ url: urlPatterns }).catch(() => []);
    const tradingTabsCount = tradingTabs.length;

    await chrome.storage.local.set({
      installedVersionOverride: nextInstalledVersion,
      installedDevSha: persistedDevSha,
      installedDevSyncedVersion: isDevDeploy ? effectiveDeployedVer : null,
      updateChannel: channel,
      reloadRuntimeOnUpdaterClose: true,
      pendingPostUpdateTabReload: { requestedAt: Date.now() },
      updaterState: {
        channel,
        lastCheckedAt: Date.now(),
        latestVersion: isDevDeploy ? `v${effectiveDeployedVer}` : effectiveDeployedVer,
        latestSha: persistedDevSha,
        updateAvailable: false,
        htmlUrl: isDevDeploy
          ? `https://github.com/${GITHUB_REPO}/commits/dev`
          : ((cachedWorkerLatestRelease && cachedWorkerLatestRelease.html_url) || `https://github.com/${GITHUB_REPO}/releases`)
      }
    }).catch(() => {});

    await new Promise(r => setTimeout(r, 450));

    const deployedHeadingVer = `v${effectiveDeployedVer}`;
    const successMsg = isDevDeploy
      ? `✓ Trading Cortex updated to ${deployedHeadingVer}${persistedDevSha ? ` (${persistedDevSha})` : ""}! Reloading extension & refreshing ${tradingTabsCount} trading tab(s)...`
      : `✓ Trading Cortex updated to ${deployedHeadingVer}! Reloading extension & refreshing ${tradingTabsCount} trading tab(s)...`;

    sendProgress({
      step: 4,
      stepState: "done",
      pct: 100,
      eyebrow: "UPDATED",
      heading: isDevDeploy
        ? `Trading Cortex successfully updated to ${deployedHeadingVer}${persistedDevSha ? ` (${persistedDevSha})` : ""}!`
        : `Trading Cortex successfully updated to ${deployedHeadingVer}!`,
      installedVersion: nextInstalledVersion,
      labelLeft: `Update complete · Reloading extension & ${tradingTabsCount} trading tab(s)...`,
      successMessage: successMsg,
      completed: true
    });
    sendLog(`Update to ${deployedHeadingVer}${persistedDevSha ? ` (${persistedDevSha})` : ""} complete (${total} files synced). Reloading...`, "ok");

    setTimeout(() => {
      closeActiveUpdaterAuthWindow();
      try { chrome.runtime.reload(); } catch (e) {}
    }, 350);

    return { ok: true, deployedVersion: deployedHeadingVer, totalFiles: total, tradingTabsCount };
  } catch (err) {
    const errMsg = err && err.message ? err.message : String(err);
    sendProgress({ eyebrow: "INTERRUPTED", heading: "Deployment paused", errorMessage: errMsg });
    sendLog(`ERROR: ${errMsg}`, "err");
    closeActiveUpdaterAuthWindow();
    return { ok: false, error: errMsg };
  } finally {
    isWorkerUpdaterDeploying = false;
  }
}

setTimeout(() => {
  checkAndRunPendingPostUpdateTabReload();
}, 250);


