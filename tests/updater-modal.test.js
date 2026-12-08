const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const rootDir = path.resolve(__dirname, '..');
const isolatedSrc = fs.readFileSync(path.join(rootDir, 'content', 'content-isolated.js'), 'utf8');
const workerSrc = fs.readFileSync(path.join(rootDir, 'background', 'service-worker.js'), 'utf8');
const updateHtmlSrc = fs.readFileSync(path.join(rootDir, 'update', 'update.html'), 'utf8');
const updateJsSrc = fs.readFileSync(path.join(rootDir, 'update', 'update.js'), 'utf8');
const popupJsSrc = fs.readFileSync(path.join(rootDir, 'popup', 'popup.js'), 'utf8');
const cssSrc = fs.readFileSync(path.join(rootDir, 'content', 'template-bar.css'), 'utf8');

function extractBlock(src, startMarker, endMarker) {
  const s = src.indexOf(startMarker);
  assert.notStrictEqual(s, -1, `Missing start marker: ${startMarker}`);
  const e = src.indexOf(endMarker, s);
  assert.notStrictEqual(e, -1, `Missing end marker: ${endMarker}`);
  return src.slice(s, e + endMarker.length);
}

const modalBlock = extractBlock(
  isolatedSrc,
  '// === CORTEX IN-PAGE UPDATE CENTER MODAL ===',
  '// === END CORTEX IN-PAGE UPDATE CENTER MODAL ==='
);

function makeEl(id = '', tag = 'DIV') {
  const classes = new Set();
  const listeners = {};
  const el = {
    tagName: tag.toUpperCase(),
    id,
    className: '',
    textContent: '',
    href: '',
    disabled: false,
    checked: true,
    style: {},
    children: [],
    parentElement: null,
    scrollTop: 0,
    scrollHeight: 100,
    classList: {
      add: (...cs) => cs.forEach(c => classes.add(c)),
      remove: (...cs) => cs.forEach(c => classes.delete(c)),
      toggle: (c, f) => (f === undefined ? (classes.has(c) ? classes.delete(c) : classes.add(c)) : (f ? classes.add(c) : classes.delete(c))),
      contains: (c) => classes.has(c)
    },
    setAttribute: () => {},
    getBoundingClientRect: () => ({ left: 100, top: 60, width: 920, height: 640 }),
    appendChild: (c) => { el.children.push(c); c.parentElement = el; return c; },
    remove: () => {
      if (el.parentElement) {
        const idx = el.parentElement.children.indexOf(el);
        if (idx >= 0) el.parentElement.children.splice(idx, 1);
      }
      el.parentElement = null;
    },
    addEventListener: (ev, fn) => { listeners[ev] = fn; },
    click: () => { if (listeners.click) return listeners.click({ target: el, stopPropagation: () => {} }); },
    fire: (ev, evtObj = {}) => { if (listeners[ev]) return listeners[ev](evtObj); }
  };
  return el;
}

(async () => {
  // =========================================================================
  // 1. In-Page Update Center Modal VM End-to-End Flow
  // =========================================================================
  {
    const elementsById = new Map();
    const registerIds = [
      'vest-updater-modal', 'vest-upd-drag-handle', 'vest-upd-last-checked-inline',
      'vest-upd-heading', 'vest-upd-check-btn', 'vest-upd-check-label',
      'vest-upd-deploy-btn', 'vest-upd-deploy-label', 'vest-upd-standalone-btn',
      'vest-upd-close-btn', 'vest-upd-error', 'vest-upd-success',
      'vest-upd-status-chip', 'vest-upd-installed-ver', 'vest-upd-folder-label',
      'vest-upd-pick-folder-btn', 'vest-upd-forget-folder-btn',
      'vest-upd-channel-tile-label', 'vest-upd-ch-stable', 'vest-upd-ch-dev',
      'vest-upd-latest-ver', 'vest-upd-changes-count', 'vest-upd-zip-name',
      'vest-upd-github-link', 'vest-upd-all-releases-link', 'vest-upd-repo-slug',
      'vest-upd-auto-check', 'vest-upd-heartbeat-text', 'vest-upd-tile-last-checked',
      'vest-upd-progress-left', 'vest-upd-progress-right', 'vest-upd-progress-fill',
      'vest-upd-step-1', 'vest-upd-step-1-badge', 'vest-upd-step-2', 'vest-upd-step-2-badge', 'vest-upd-step-2-desc',
      'vest-upd-step-3', 'vest-upd-step-3-badge', 'vest-upd-step-3-desc',
      'vest-upd-step-4', 'vest-upd-step-4-badge', 'vest-upd-step-4-desc',
      'vest-upd-notes-dot', 'vest-upd-notes-card-title', 'vest-upd-notes-version',
      'vest-upd-notes-summary', 'vest-upd-notes-body', 'vest-upd-clear-log-btn', 'vest-upd-terminal'
    ];

    const body = makeEl('body', 'BODY');
    const docListeners = {};
    let sentMessages = [];
    let folderPerm = 'prompt';
    let deployAttempts = 0;
    let toasts = [];
    let pillRenders = 0;

    const createOverlayNode = (tag) => {
      const n = makeEl('', tag);
      Object.defineProperty(n, 'innerHTML', {
        set(val) {
          n._html = String(val || '');
          if (n.id === 'vest-updater-modal-overlay') {
            elementsById.clear();
            for (const cid of registerIds) {
              elementsById.set(cid, makeEl(cid, cid.endsWith('-btn') ? 'BUTTON' : 'DIV'));
            }
          }
        },
        get() { return n._html || ''; }
      });
      n.querySelector = (sel) => {
        const m = String(sel || '').match(/^#([a-zA-Z0-9_-]+)$/);
        if (m && elementsById.has(m[1])) return elementsById.get(m[1]);
        return null;
      };
      return n;
    };

    let ctx = null;
    const handleWorkerMsg = (msg, cb) => {
      sentMessages.push(msg);
      if (msg.action === 'updaterGetState') {
        cb({
          ok: true,
          repo: 'childersc/trading-cortex',
          installedVersion: 'v1.1.208',
          channel: 'dev',
          autoCheckUpdates: true,
          lastCheckedAt: Date.now() - 5000,
          folderStatus: { linked: true, folderName: 'Trading Cortex', permission: folderPerm }
        });
        return;
      }
      if (msg.action === 'updaterCheckChannel' || msg.action === 'updaterSetChannel') {
        const ch = msg.channel || 'dev';
        cb({
          ok: true,
          channel: ch,
          repo: 'childersc/trading-cortex',
          installedVersion: 'v1.1.208',
          latestVersion: ch === 'dev' ? 'v1.1.209' : 'v1.1.208',
          shortSha: ch === 'dev' ? 'abc1234' : '',
          isUpToDate: ch !== 'dev',
          isManual: Boolean(msg.manual),
          lastCheckedAt: Date.now(),
          usingRawFallback: false,
          zipName: ch === 'dev' ? 'zipball/dev (abc1234)' : 'trading-cortex-1.1.208.zip',
          githubUrl: 'https://github.com/childersc/trading-cortex/commits/dev',
          githubLinkLabel: ch === 'dev' ? 'Dev Commits' : 'Release Page',
          allReleasesUrl: 'https://github.com/childersc/trading-cortex/tree/dev',
          summary: ch === 'dev' ? 'Bleeding-edge dev commits' : 'Stable release notes',
          commits: ch === 'dev' ? [{ sha: 'abc1234', message: 'In-page Update Center modal', author: 'dev', date: '2026-12-08', url: '#' }] : [],
          notesItems: ch === 'stable' ? ['**Stable release**: Ready'] : [],
          changesCount: 1,
          folderStatus: { linked: true, folderName: 'Trading Cortex', permission: folderPerm }
        });
        return;
      }
      if (msg.action === 'updaterRunDeploy') {
        deployAttempts++;
        if (folderPerm !== 'granted') {
          cb({ ok: false, needsFolderAuth: 'grant', folderName: 'Trading Cortex', channel: msg.channel });
          return;
        }
        // Stream progress events into modal like Service Worker does
        ctx.handleUpdaterModalRuntimeEvent({ event: 'progress', step: 1, stepState: 'done', pct: 10, folderName: 'Trading Cortex' });
        ctx.handleUpdaterModalRuntimeEvent({ event: 'progress', step: 2, stepState: 'done', pct: 48, step2Label: 'Package verified' });
        ctx.handleUpdaterModalRuntimeEvent({ event: 'progress', step: 3, stepState: 'done', pct: 96, step3Label: 'Synced 21 files', labelRight: '21 / 21 files' });
        ctx.handleUpdaterModalRuntimeEvent({
          event: 'progress',
          step: 4,
          stepState: 'done',
          pct: 100,
          eyebrow: 'UPDATED',
          heading: 'Trading Cortex successfully updated to v1.1.209 (abc1234)!',
          installedVersion: 'v1.1.209-dev.abc1234',
          successMessage: '✓ Trading Cortex updated to v1.1.209 (abc1234)!',
          completed: true
        });
        cb({ ok: true, deployedVersion: 'v1.1.209', totalFiles: 21 });
        return;
      }
      if (msg.action === 'updaterOpenFolderAuth') {
        cb({ ok: true, mode: 'popup' });
        return;
      }
      if (msg.action === 'updaterForgetFolder') {
        folderPerm = 'none';
        cb({ ok: true, folderStatus: { linked: false, folderName: '', permission: 'none' } });
        return;
      }
      if (msg.action === 'updaterSetAutoCheck' || msg.action === 'openUpdaterPage') {
        cb({ ok: true });
        return;
      }
      cb({ ok: true });
    };

    ctx = {
      Date, Math, Number, String, Boolean, Array, Object, Set, Map, JSON, Promise, console, isFinite,
      setTimeout: (fn) => { fn(); return 0; },
      clearTimeout: () => {},
      document: {
        body,
        createElement: createOverlayNode,
        getElementById: (id) => (id === 'vest-updater-modal-overlay' ? body.children.find(c => c.id === id) || null : elementsById.get(id) || null),
        addEventListener: (ev, fn) => { docListeners[ev] = fn; },
        removeEventListener: (ev) => { delete docListeners[ev]; }
      },
      window: { innerWidth: 1440, innerHeight: 900, addEventListener: () => {}, removeEventListener: () => {} },
      chrome: {
        runtime: {
          lastError: null,
          sendMessage: handleWorkerMsg
        }
      },
      latestUpdateChannel: 'dev',
      settings: { updateChannel: 'dev' },
      cleanSemver: (v) => String(v || '').replace(/^v+/i, ''),
      getSafeExtVersion: () => '1.1.208',
      escapeHtml: (s) => String(s || ''),
      closeStudioDropdown: () => {},
      closeMobileDockAccountMenu: () => {},
      renderStudioHeaderPill: () => { pillRenders++; },
      showToast: (m) => toasts.push(String(m))
    };

    vm.runInNewContext(
      `${modalBlock}
       this.openUpdaterModal = openUpdaterModal;
       this.closeUpdaterModal = closeUpdaterModal;
       this.handleUpdaterModalRuntimeEvent = handleUpdaterModalRuntimeEvent;
       this.getState = () => updaterModalState;`,
      ctx
    );

    const overlay = await ctx.openUpdaterModal();
    assert.ok(overlay, 'openUpdaterModal must create and mount overlay on current screen');
    assert.strictEqual(body.children.length, 1, 'Overlay must mount directly into document.body');
    assert.strictEqual(elementsById.get('vest-upd-status-chip').textContent, 'DEV BUILD READY');
    assert.strictEqual(elementsById.get('vest-upd-deploy-label').textContent, 'Deploy v1.1.209 (abc1234)');
    assert.strictEqual(elementsById.get('vest-upd-folder-label').textContent, 'Linked: Trading Cortex (Confirm access)');
    assert.strictEqual(elementsById.get('vest-upd-pick-folder-btn').textContent, 'Allow');

    // Clicking Deploy when permission is 'prompt' must open tiny folder-auth popup with autoDeploy=true
    const flush = () => new Promise((r) => setImmediate(r));
    elementsById.get('vest-upd-deploy-btn').click();
    await flush();
    await flush();
    assert.strictEqual(deployAttempts, 1);
    const authReq = sentMessages.find(m => m.action === 'updaterOpenFolderAuth');
    assert.ok(authReq && authReq.mode === 'grant' && authReq.autoDeploy === true, 'Must launch compact grant auth popup with autoDeploy=true');

    // Simulating folderAuthorized event from auth popup must immediately resume deployment in modal!
    folderPerm = 'granted';
    ctx.handleUpdaterModalRuntimeEvent({
      event: 'folderAuthorized',
      folderStatus: { linked: true, folderName: 'Trading Cortex', permission: 'granted' },
      autoDeploy: true,
      channel: 'dev'
    });
    await flush();
    await flush();
    assert.strictEqual(deployAttempts, 2, 'folderAuthorized with autoDeploy=true must automatically resume updaterRunDeploy');
    assert.strictEqual(elementsById.get('vest-upd-progress-fill').style.width, '100%');
    assert.strictEqual(elementsById.get('vest-upd-status-chip').textContent, 'UPDATED');
    assert.strictEqual(elementsById.get('vest-upd-step-4-badge').textContent, '✓');
    assert.ok(elementsById.get('vest-upd-success').textContent.includes('v1.1.209'), 'Must display success banner inside modal');

    // Channel switch to Stable
    elementsById.get('vest-upd-ch-stable').click();
    await flush();
    await flush();
    assert.strictEqual(ctx.getState().channel, 'stable');
    assert.strictEqual(elementsById.get('vest-upd-status-chip').textContent, 'SYNCHRONIZED');
    assert.ok(pillRenders >= 1, 'Channel toggle must refresh studio pill styling');

    // Forget folder
    elementsById.get('vest-upd-forget-folder-btn').click();
    await flush();
    await flush();
    assert.strictEqual(elementsById.get('vest-upd-folder-label').textContent, 'No local directory linked');
    assert.strictEqual(elementsById.get('vest-upd-pick-folder-btn').textContent, 'Link Folder');

    // Escape closes modal cleanly
    docListeners.keydown({ key: 'Escape', stopPropagation: () => {} });
    assert.strictEqual(body.children.length, 0, 'Escape must remove updater modal overlay from document.body');

    console.log('✓ In-page Update Center modal VM flow (open, channel switch, grant-popup auto-resume, 4-stage deploy, Escape close) verified');
  }

  // =========================================================================
  // 2. Service Worker, Auth Popup Helper, Toolbar Popup & CSS Structural Checks
  // =========================================================================
  {
    for (const tok of [
      'if (request.action === "updaterGetState")',
      'if (request.action === "updaterCheckChannel")',
      'if (request.action === "updaterSetChannel")',
      'if (request.action === "updaterSetAutoCheck")',
      'if (request.action === "updaterForgetFolder")',
      'if (request.action === "updaterOpenFolderAuth")',
      'if (request.action === "updaterFolderAuthorized")',
      'if (request.action === "updaterRunDeploy")',
      'function extractZipBufferInWorker(',
      'function writeFileToDirectoryInWorker(',
      'function closeActiveUpdaterAuthWindow(',
      '"content/pine-runtime.js"',
      'action: "openUpdaterModal"'
    ]) {
      assert.strictEqual(workerSrc.includes(tok), true, `service-worker.js missing token: ${tok}`);
    }

    for (const tok of [
      'id="folder-auth-shell"',
      'id="auth-primary-btn"',
      'Allow on every visit'
    ]) {
      assert.strictEqual(updateHtmlSrc.includes(tok), true, `update.html missing folder-auth token: ${tok}`);
    }

    for (const tok of [
      'async function initFolderAuthHelperMode(',
      "action: 'updaterFolderAuthorized'",
      "'content/pine-runtime.js'"
    ]) {
      assert.strictEqual(updateJsSrc.includes(tok), true, `update.js missing folder-auth token: ${tok}`);
    }

    assert.strictEqual(popupJsSrc.includes("action: 'openUpdaterPage'"), true, 'popup.js must open modal via openUpdaterPage');
    assert.strictEqual(isolatedSrc.includes("message.action === 'openUpdaterModal'"), true, 'content-isolated.js must handle openUpdaterModal message');
    assert.strictEqual(isolatedSrc.includes("message.action === 'updaterModalEvent'"), true, 'content-isolated.js must handle updaterModalEvent message');
    assert.strictEqual(isolatedSrc.includes('openUpdaterModal()'), true, 'Cortex menu & Settings must call openUpdaterModal() directly');

    for (const tok of [
      '#vest-updater-modal-overlay.vest-upd-overlay',
      '#vest-updater-modal.vest-upd-modal',
      'body.vest-dialog-glass-mode #vest-updater-modal.vest-upd-modal',
      '.vest-upd-telemetry',
      '.vest-upd-pipe-nodes',
      '.vest-upd-terminal'
    ]) {
      assert.strictEqual(cssSrc.includes(tok), true, `template-bar.css missing modal CSS token: ${tok}`);
    }

    console.log('✓ Service worker OTA engine, compact folder-auth popup, popup.js routing & glass-mode CSS verified');
  }

  console.log('ALL IN-PAGE UPDATER MODAL TESTS PASSED');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
