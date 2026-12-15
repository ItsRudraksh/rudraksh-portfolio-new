import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(APP_DIR, 'dist');
const AUDIT_DIR = path.join(APP_DIR, 'audit-output');
const SCREENSHOTS_DIR = path.join(AUDIT_DIR, 'screenshots');
const VIDEOS_DIR = path.join(AUDIT_DIR, 'videos');
const REPORT_PATH = path.join(AUDIT_DIR, 'report.json');

const PREFERRED_PORT = 4175;
const MAX_WIRE_BYTES = 18 * 1024 * 1024;

const EXPECTED_LANDMARK_IDS = [
  'vinyldeck',
  'cadence',
  'kinema',
  'sketchsql',
  'voxa',
  'signal_zero',
];

const SKETCHSQL_EXPECTED_TABLES = [
  'users',
  'deployments',
  'sessions',
  'telemetry_events',
];

const BANNED_AI_SLOP = [
  'EVERY PIXEL IS AN INSTRUMENT',
  'BURN THE BOILERPLATE',
  'BREACH THE SURFACE',
  'REPLAY SIGNAL',
];

const DEVICES = [
  {
    key: 'desktop',
    label: 'Desktop (1920x1080)',
    contextOptions: {
      viewport: { width: 1920, height: 1080 },
      hasTouch: false,
      isMobile: false,
    },
    videoSize: { width: 1280, height: 720 },
  },
  {
    key: 'tablet',
    label: 'Tablet (1024x768)',
    contextOptions: {
      viewport: { width: 1024, height: 768 },
      hasTouch: false,
      isMobile: false,
    },
    videoSize: { width: 1024, height: 768 },
  },
  {
    key: 's24',
    label: 'Galaxy S24 (360x780)',
    contextOptions: {
      viewport: { width: 360, height: 780 },
      hasTouch: true,
      isMobile: true,
    },
    videoSize: { width: 360, height: 780 },
  },
];

async function resolveChromium() {
  for (const pkg of ['playwright', 'playwright-core']) {
    try {
      const mod = await import(pkg);
      if (mod?.chromium) return mod.chromium;
    } catch {
      // Try explicit node_modules path next
    }
  }
  const candidates = [
    path.join(APP_DIR, 'node_modules/playwright/index.mjs'),
    path.join(APP_DIR, 'node_modules/playwright-core/index.mjs'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      const mod = await import(pathToFileURL(candidate).href);
      if (mod?.chromium) return mod.chromium;
    }
  }
  throw new Error('Playwright Chromium could not be resolved from app/node_modules.');
}

function tryBindPort(port) {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen({ host: '127.0.0.1', port }, () => {
      const addr = srv.address();
      const boundPort = typeof addr === 'object' && addr ? addr.port : port;
      srv.close((closeErr) => (closeErr ? reject(closeErr) : resolve(boundPort)));
    });
  });
}

async function findFreePort(preferredPort) {
  try {
    return await tryBindPort(preferredPort);
  } catch {
    return await tryBindPort(0);
  }
}

async function startVitePreview(port) {
  const viteBin = path.join(APP_DIR, 'node_modules/vite/bin/vite.js');
  if (!fs.existsSync(viteBin)) {
    throw new Error(`Vite binary missing at ${viteBin}. Run npm install in app/ first.`);
  }
  if (!fs.existsSync(DIST_DIR)) {
    throw new Error(`Production build missing at ${DIST_DIR}. Run npm run build in app/ first.`);
  }

  let stderrBuf = '';
  const proc = spawn(
    process.execPath,
    [viteBin, 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    {
      cwd: APP_DIR,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    }
  );

  proc.stderr?.on('data', (chunk) => {
    stderrBuf += chunk.toString();
  });

  const url = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + 20_000;

  while (Date.now() < deadline) {
    if (proc.exitCode !== null) {
      throw new Error(
        `vite preview exited prematurely with code ${proc.exitCode}: ${stderrBuf.trim()}`
      );
    }
    try {
      const res = await fetch(url);
      if (res.ok) {
        return { proc, url };
      }
    } catch {
      // Server still booting
    }
    await new Promise((r) => setTimeout(r, 150));
  }

  await stopServerProcess(proc);
  throw new Error(`Timed out waiting for vite preview at ${url}: ${stderrBuf.trim()}`);
}

async function stopServerProcess(proc) {
  if (!proc || proc.exitCode !== null) return;
  try {
    proc.kill('SIGTERM');
  } catch {
    // Ignore kill race
  }
  await new Promise((resolve) => {
    const timer = setTimeout(resolve, 1500);
    proc.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
  });
  if (proc.exitCode === null) {
    if (process.platform === 'win32' && proc.pid) {
      spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true,
      });
    } else {
      try {
        proc.kill('SIGKILL');
      } catch {
        // Ignore kill race
      }
    }
  }
}

async function inspectCanvasPixels(page) {
  const canvasLoc = page.locator('canvas').first();
  const buf = await canvasLoc.screenshot({ type: 'png' });
  const b64 = buf.toString('base64');

  const stats = await page.evaluate(async (pngBase64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${pngBase64}`;
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
    });

    const w = 160;
    const h = 90;
    const offscreen = document.createElement('canvas');
    offscreen.width = w;
    offscreen.height = h;
    const ctx = offscreen.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable for canvas variance check');

    ctx.drawImage(img, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);
    const total = w * h;
    let sumL = 0;
    let sumL2 = 0;
    let minL = 255;
    let maxL = 0;
    const colorBuckets = new Set();

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      sumL += l;
      sumL2 += l * l;
      if (l < minL) minL = l;
      if (l > maxL) maxL = l;
      colorBuckets.add(((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4));
    }

    const meanL = sumL / total;
    const stdDevL = Math.sqrt(Math.max(0, sumL2 / total - meanL * meanL));
    return {
      meanLuma: Math.round(meanL * 10) / 10,
      minLuma: Math.round(minL * 10) / 10,
      maxLuma: Math.round(maxL * 10) / 10,
      lumaRange: Math.round((maxL - minL) * 10) / 10,
      stdDevLuma: Math.round(stdDevL * 100) / 100,
      colorBuckets: colorBuckets.size,
    };
  }, b64);

  const nonBlank =
    buf.length > 4000 &&
    stats.lumaRange > 10 &&
    stats.stdDevLuma > 2 &&
    stats.colorBuckets > 4;
  const isWhiteout = stats.meanLuma > 240 && stats.stdDevLuma < 8;

  return {
    pngBytes: buf.length,
    nonBlank,
    isWhiteout,
    ...stats,
  };
}

async function measureFps(page) {
  return page.evaluate(
    () =>
      new Promise((resolve) => {
        let frames = 0;
        let start = 0;
        function step(now) {
          if (frames === 0) start = now;
          frames++;
          if (frames >= 61) {
            const dt = (now - start) / 1000;
            resolve(Math.round(((frames - 1) / Math.max(dt, 0.001)) * 10) / 10);
          } else {
            requestAnimationFrame(step);
          }
        }
        requestAnimationFrame(step);
      })
  );
}

async function collectAiSlopHits(page, label) {
  const hits = await page.evaluate((bannedList) => {
    const visibleText = (document.body?.innerText || '').toUpperCase();
    return bannedList.filter((phrase) => visibleText.includes(phrase.toUpperCase()));
  }, BANNED_AI_SLOP);
  return hits.map((h) => `${label}: ${h}`);
}

/**
 * Checks horizontal overflow, editorial copy containment/non-overlap,
 * Stage 1 Work & Resume button placement, and optional Stage 5 Citadel / Stage 6 Open Frequency geometry.
 */
async function evaluateDomLayout(page, options = {}) {
  const {
    checkWorkResume = false,
    checkCitadel = false,
    checkOpenFrequency = false,
  } = options;
  return page.evaluate(
    ({ expectedIds, workResumeCheck, citadelCheck, openFreqCheck }) => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const toBox = (r) => ({
        left: Math.round(r.left * 10) / 10,
        top: Math.round(r.top * 10) / 10,
        right: Math.round(r.right * 10) / 10,
        bottom: Math.round(r.bottom * 10) / 10,
        width: Math.round(r.width * 10) / 10,
        height: Math.round(r.height * 10) / 10,
      });
      const overlaps = (a, b, tol = 1) =>
        !(
          a.right <= b.left + tol ||
          a.left >= b.right - tol ||
          a.bottom <= b.top + tol ||
          a.top >= b.bottom - tol
        );
      const fitsViewport = (r, tol = 1) =>
        r.width > 0 &&
        r.height > 0 &&
        r.left >= -tol &&
        r.top >= -tol &&
        r.right <= vw + tol &&
        r.bottom <= vh + tol;

      const horizontalOverflow = document.documentElement.scrollWidth > vw + 2;

      const headerItems = Array.from(
        document.querySelectorAll(
          'header > button, header > div:not([aria-hidden="true"]), header > nav'
        )
      )
        .map((el) => ({ el, rect: el.getBoundingClientRect() }))
        .filter((item) => item.rect.width > 0 && item.rect.height > 0)
        .map((item) => ({ el: item.el, box: toBox(item.rect) }));
      const headerBoxes = headerItems.map((item) => item.box);

      const dockEl = document.querySelector('[aria-label="Quick navigation dock"]');
      const dockRect = dockEl?.getBoundingClientRect();
      const dockBox = dockRect && dockRect.width > 0 ? toBox(dockRect) : null;

      // Measure floating editorial anchor blocks rendered by StageTitleOverlay
      const anchorBlocks = Array.from(
        document.querySelectorAll('[data-signal-zero-hud="true"] h1')
      )
        .map((h1) => h1.parentElement)
        .filter((el, idx, arr) => el && arr.indexOf(el) === idx)
        .map((el) => {
          const rect = el.getBoundingClientRect();
          const style = window.getComputedStyle(el);
          return {
            text: (el.innerText || '').replace(/\s+/g, ' ').trim(),
            opacity: parseFloat(style.opacity || '1'),
            box: toBox(rect),
            inViewport: fitsViewport(rect),
          };
        })
        .filter((item) => item.box.width > 0 && item.box.height > 0 && item.opacity > 0.1);

      let anchorOverlap = false;
      for (let i = 0; i < anchorBlocks.length; i++) {
        for (let j = i + 1; j < anchorBlocks.length; j++) {
          if (overlaps(anchorBlocks[i].box, anchorBlocks[j].box)) {
            anchorOverlap = true;
          }
        }
        if (headerBoxes.some((hb) => overlaps(anchorBlocks[i].box, hb))) {
          anchorOverlap = true;
        }
        if (dockBox && overlaps(anchorBlocks[i].box, dockBox)) {
          anchorOverlap = true;
        }
      }

      const editorialOk =
        anchorBlocks.every((b) => b.inViewport) && !anchorOverlap;

      const result = {
        viewport: { width: vw, height: vh },
        horizontalOverflow,
        editorialOk,
        anchorBlocks,
      };

      if (workResumeCheck) {
        const candidates = Array.from(
          document.querySelectorAll('[data-work-resume-btn="true"]')
        );
        const btn =
          candidates.find((el) => {
            const rect = el.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
          }) || candidates[0];
        if (!btn) {
          result.workResume = { ok: false, visible: false, reason: 'button missing' };
        } else {
          const r = btn.getBoundingClientRect();
          const st = window.getComputedStyle(btn);
          const box = toBox(r);
          const visible =
            st.display !== 'none' &&
            st.visibility !== 'hidden' &&
            parseFloat(st.opacity || '1') > 0.5 &&
            fitsViewport(r);
          const wordmarkEl = document.querySelector(
            'header button[aria-label*="jump to Act I"]'
          );
          const wordmarkBox =
            wordmarkEl && wordmarkEl !== btn
              ? toBox(wordmarkEl.getBoundingClientRect())
              : null;
          const overlapsHeader =
            headerItems.some(
              (item) =>
                !item.el.contains(btn) &&
                !btn.contains(item.el) &&
                overlaps(box, item.box)
            ) || Boolean(wordmarkBox && overlaps(box, wordmarkBox));
          const overlapsTitle = anchorBlocks.some((ab) => overlaps(box, ab.box));
          const overlapsDock = Boolean(dockBox && overlaps(box, dockBox));
          result.workResume = {
            ok: visible && !overlapsHeader && !overlapsTitle && !overlapsDock,
            visible,
            fitsViewport: fitsViewport(r),
            overlapsHeader,
            overlapsTitle,
            overlapsDock,
            box,
          };
        }
      }

      if (citadelCheck) {
        const skyMode = window.__SIGNAL_ZERO__?.getState()?.skyMode ?? null;
        const foundIds = Array.from(document.querySelectorAll('[data-landmark-id]'))
          .map((el) => el.getAttribute('data-landmark-id'))
          .filter(Boolean);
        const missingIds = expectedIds.filter((id) => !foundIds.includes(id));
        const hasUnilens =
          foundIds.includes('unilens') ||
          /unilens/i.test(document.body?.innerText || '');
        const spireEl = document.querySelector('[data-spire-marker="true"]');
        const spireRect = spireEl?.getBoundingClientRect();
        const spirePresent = Boolean(
          spireEl && spireRect && spireRect.width > 0 && spireRect.height > 0
        );

        const skyDialEl = document.querySelector('[aria-label="Sky lighting selector"]');
        const skyDialRect = skyDialEl?.getBoundingClientRect();
        const skyDialBox =
          skyDialRect && skyDialRect.width > 0 ? toBox(skyDialRect) : null;

        const stage5TitleBlock = anchorBlocks.find((b) =>
          /THE LIVING CITADEL|Workshop/i.test(b.text)
        );
        const skyDialOverlapsTitle = Boolean(
          skyDialBox && stage5TitleBlock && overlaps(skyDialBox, stage5TitleBlock.box)
        );
        const skyDialOverlapsHeader = Boolean(
          skyDialBox && headerBoxes.some((hb) => overlaps(skyDialBox, hb))
        );
        const skyDialOverlapsDock = Boolean(
          skyDialBox && dockBox && overlaps(skyDialBox, dockBox)
        );

        result.citadel = {
          skyMode,
          foundIds,
          missingIds,
          hasUnilens,
          allLandmarksOk:
            missingIds.length === 0 &&
            foundIds.length === expectedIds.length &&
            !hasUnilens,
          spirePresent,
          skyDialPresent: Boolean(skyDialBox),
          skyDialInViewport: Boolean(skyDialRect && fitsViewport(skyDialRect)),
          skyDialBox,
          stage5TitleBox: stage5TitleBlock?.box ?? null,
          skyDialOverlapsTitle,
          skyDialOverlapsHeader,
          skyDialOverlapsDock,
          skyDialLayoutClean:
            Boolean(skyDialBox) &&
            Boolean(skyDialRect && fitsViewport(skyDialRect)) &&
            !skyDialOverlapsTitle &&
            !skyDialOverlapsHeader &&
            !skyDialOverlapsDock,
        };
      }

      if (openFreqCheck) {
        const card = document.querySelector('section[aria-label="Contact Card"]');
        if (!card) {
          result.openFrequency = { ok: false, reason: 'Contact Card missing' };
        } else {
          const cardRect = card.getBoundingClientRect();
          const cardFitsViewport = fitsViewport(cardRect);
          const cardNoInternalClip =
            card.scrollWidth <= card.clientWidth + 2 &&
            card.scrollHeight <= card.clientHeight + 2;
          const cardOverlapsHeader = headerBoxes.some((hb) => overlaps(cardRect, hb));

          const emailLink = card.querySelector(
            'a[href="mailto:rudrakshkapoor2004@gmail.com"]'
          );
          const githubLink = Array.from(card.querySelectorAll('a')).find((a) =>
            a.textContent?.includes('ItsRudraksh')
          );
          const xLink = Array.from(card.querySelectorAll('a')).find((a) =>
            a.textContent?.includes('@rudraksh_kapoor')
          );
          const backBtn = Array.from(card.querySelectorAll('button')).find((b) =>
            b.textContent?.includes('Back to top')
          );
          const signoffBoxEl = card.querySelector('[data-rk-signoff-box="true"]');
          const replayBtnEl = card.querySelector('[data-replay-signoff="true"]');

          const inspectTarget = (el, label) => {
            if (!el) return { label, ok: false, reason: 'missing' };
            const r = el.getBoundingClientRect();
            const st = window.getComputedStyle(el);
            const insideCard =
              r.left >= cardRect.left - 2 &&
              r.top >= cardRect.top - 2 &&
              r.right <= cardRect.right + 2 &&
              r.bottom <= cardRect.bottom + 2;
            const visible =
              st.visibility !== 'hidden' &&
              parseFloat(st.opacity || '1') > 0.5 &&
              fitsViewport(r) &&
              insideCard;
            return { label, ok: visible, box: toBox(r), insideCard };
          };

          const emailItem = inspectTarget(emailLink, 'email');
          const signoffItem = inspectTarget(signoffBoxEl, 'rk-signoff-box');
          const replayItem = inspectTarget(replayBtnEl, 'replay-signoff');

          const signoffBoxNoClip = signoffBoxEl
            ? signoffBoxEl.scrollWidth <= signoffBoxEl.clientWidth + 2 &&
              signoffBoxEl.scrollHeight <= signoffBoxEl.clientHeight + 2
            : false;
          const signoffOverlapsHeader = signoffItem.box
            ? headerBoxes.some((hb) => overlaps(signoffItem.box, hb))
            : false;
          const signoffOverlapsEmail =
            Boolean(signoffItem.box && emailItem.box) &&
            overlaps(signoffItem.box, emailItem.box);
          const replayOverlapsHeader = replayItem.box
            ? headerBoxes.some((hb) => overlaps(replayItem.box, hb))
            : false;
          const replayOverlapsEmail =
            Boolean(replayItem.box && emailItem.box) &&
            overlaps(replayItem.box, emailItem.box);
          const replayInsideSignoff =
            Boolean(replayItem.box && signoffItem.box) &&
            replayItem.box.left >= signoffItem.box.left - 2 &&
            replayItem.box.top >= signoffItem.box.top - 2 &&
            replayItem.box.right <= signoffItem.box.right + 2 &&
            replayItem.box.bottom <= signoffItem.box.bottom + 2;

          const items = [
            emailItem,
            inspectTarget(githubLink, 'ItsRudraksh'),
            inspectTarget(xLink, '@rudraksh_kapoor'),
            inspectTarget(backBtn, 'Back to top'),
            signoffItem,
            replayItem,
          ];

          const signoffLayoutOk =
            signoffItem.ok &&
            replayItem.ok &&
            signoffBoxNoClip &&
            replayInsideSignoff &&
            !signoffOverlapsHeader &&
            !signoffOverlapsEmail &&
            !replayOverlapsHeader &&
            !replayOverlapsEmail;

          result.openFrequency = {
            ok:
              cardFitsViewport &&
              cardNoInternalClip &&
              !cardOverlapsHeader &&
              signoffLayoutOk &&
              items.every((item) => item.ok),
            cardFitsViewport,
            cardNoInternalClip,
            cardOverlapsHeader,
            signoffLayoutOk,
            signoffBoxNoClip,
            replayInsideSignoff,
            signoffOverlapsHeader,
            signoffOverlapsEmail,
            replayOverlapsHeader,
            replayOverlapsEmail,
            cardBox: toBox(cardRect),
            items,
          };
        }
      }

      return result;
    },
    {
      expectedIds: EXPECTED_LANDMARK_IDS,
      workResumeCheck: checkWorkResume,
      citadelCheck: checkCitadel,
      openFreqCheck: checkOpenFrequency,
    }
  );
}

/**
 * Dispatches either a touch drag (CDP) or mouse drag across canvas coordinates.
 */
async function performCanvasDrag(page, cdp, device, { startX, startY, endX, endY, steps = 16 }) {
  const sx = Math.round(startX);
  const sy = Math.round(startY);
  const ex = Math.round(endX);
  const ey = Math.round(endY);

  if (device.contextOptions.hasTouch && cdp) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: sx, y: sy, id: 1 }],
    });
    for (let i = 1; i <= steps; i++) {
      const x = Math.round(sx + ((ex - sx) * i) / steps);
      const y = Math.round(sy + ((ey - sy) * i) / steps);
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: [{ x, y, id: 1 }],
      });
      await page.waitForTimeout(16);
    }
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    });
    return;
  }

  await page.mouse.move(sx, sy);
  await page.mouse.down();
  await page.mouse.move(ex, ey, { steps });
  await page.mouse.up();
}

/**
 * Returns unobstructed canvas bounds excluding HUD header/dock and open inspector panels.
 */
async function getOpenCanvasRect(page) {
  return page.evaluate(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let left = 24;
    let top = 76;
    let right = vw - 24;
    let bottom = vh - 76;

    const dialog = document.querySelector(
      '[data-diegetic-inspector="true"], [role="dialog"]'
    );
    if (dialog) {
      const dr = dialog.getBoundingClientRect();
      if (dr.width > 0 && dr.height > 0) {
        if (vw >= 640) {
          if (dr.left > vw * 0.4) {
            right = Math.min(right, dr.left - 24);
          } else if (dr.right < vw * 0.6) {
            left = Math.max(left, dr.right + 24);
          }
        } else if (dr.top > vh * 0.3) {
          bottom = Math.min(bottom, dr.top - 20);
        }
      }
    }

    const width = Math.max(80, right - left);
    const height = Math.max(80, bottom - top);
    return {
      left,
      top,
      right,
      bottom,
      width,
      height,
      centerX: left + width * 0.5,
      centerY: top + height * 0.5,
    };
  });
}

/**
 * Measures active dialog/inspector bounds and checks for horizontal overflow or AI slop.
 */
async function inspectDialogLayout(
  page,
  label,
  report,
  selector = '[data-diegetic-inspector="true"], [data-foundry-hall="true"], [role="dialog"]'
) {
  report.aiSlopHits.push(...(await collectAiSlopHits(page, label)));
  return page.evaluate((sel) => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const horizontalOverflow = document.documentElement.scrollWidth > vw + 2;
    const el = document.querySelector(sel);
    if (!el) {
      return {
        dialogPresent: false,
        boundsClean: false,
        noInternalClip: false,
        horizontalOverflow,
      };
    }
    const r = el.getBoundingClientRect();
    const st = window.getComputedStyle(el);
    const visible =
      r.width > 0 &&
      r.height > 0 &&
      st.visibility !== 'hidden' &&
      parseFloat(st.opacity || '1') > 0.5;
    const boundsClean =
      visible && r.left >= -2 && r.top >= -2 && r.right <= vw + 2 && r.bottom <= vh + 2;
    const noInternalClip = el.scrollWidth <= el.clientWidth + 2;
    return {
      dialogPresent: true,
      visible,
      boundsClean,
      noInternalClip,
      horizontalOverflow,
      box: {
        left: Math.round(r.left * 10) / 10,
        top: Math.round(r.top * 10) / 10,
        right: Math.round(r.right * 10) / 10,
        bottom: Math.round(r.bottom * 10) / 10,
        width: Math.round(r.width * 10) / 10,
        height: Math.round(r.height * 10) / 10,
      },
    };
  }, selector);
}

async function tapOrClick(locator, device) {
  if (device.contextOptions.hasTouch) {
    await locator.tap();
  } else {
    await locator.click();
  }
}

async function closeInspectorCleanly(page, device, extraWaitMs = 450) {
  const closeBtn = page.locator('button[aria-label="Close inspector"]');
  const canClose = await closeBtn.isVisible().catch(() => false);
  if (canClose) {
    await closeBtn.click();
  } else {
    await page.evaluate(() => {
      window.__SIGNAL_ZERO__?.inspectProject?.(null);
    });
  }
  await page
    .waitForFunction(
      () => (window.__SIGNAL_ZERO__?.getState()?.selectedProjectId ?? null) === null,
      null,
      { timeout: 3500 }
    )
    .catch(() => null);
  await page.waitForTimeout(extraWaitMs);
  if (!device.contextOptions.hasTouch) {
    const { width } = device.contextOptions.viewport;
    await page.mouse.move(Math.round(width * 0.5), 96);
  }
}

async function performStage1WipeAndDwell(page, cdp, device) {
  const { width, height } = device.contextOptions.viewport;
  await page.evaluate(() => {
    window.__SIGNAL_ZERO__?.jumpToProgress(0.02);
  });
  await page.waitForTimeout(300);

  if (device.contextOptions.hasTouch) {
    await performCanvasDrag(page, cdp, device, {
      startX: width * 0.2,
      startY: height * 0.48,
      endX: width * 0.8,
      endY: height * 0.48,
      steps: 16,
    });
    await page.waitForTimeout(250);
    const st = await page.evaluate(() => window.__SIGNAL_ZERO__?.getState());
    return {
      meltRatioAfterWipe: Math.round((st?.meltRatio ?? 0) * 1000) / 1000,
      meltRatioAfterDwell: null,
      dwellTested: false,
    };
  }

  const y = Math.round(height * 0.5);
  await performCanvasDrag(page, null, device, {
    startX: width * 0.34,
    startY: y,
    endX: width * 0.66,
    endY: y,
    steps: 20,
  });
  await page.waitForTimeout(180);

  const afterWipeState = await page.evaluate(() => window.__SIGNAL_ZERO__?.getState());
  const meltRatioAfterWipe =
    Math.round((afterWipeState?.meltRatio ?? 0) * 1000) / 1000;

  if (device.key === 'desktop') {
    await page.mouse.move(Math.round(width * 0.5), y, { steps: 5 });
    await page.waitForTimeout(1400);
    const afterDwellState = await page.evaluate(() => window.__SIGNAL_ZERO__?.getState());
    const meltRatioAfterDwell =
      Math.round((afterDwellState?.meltRatio ?? 0) * 1000) / 1000;
    return {
      meltRatioAfterWipe,
      meltRatioAfterDwell,
      dwellTested: true,
    };
  }

  return {
    meltRatioAfterWipe,
    meltRatioAfterDwell: null,
    dwellTested: false,
  };
}

async function performMobileTouchSwipe(page, cdp, device) {
  const { width, height } = device.contextOptions.viewport;
  await performCanvasDrag(page, cdp, device, {
    startX: width * 0.5,
    startY: height * 0.75,
    endX: width * 0.5,
    endY: height * 0.28,
    steps: 12,
  });
  await page.waitForTimeout(450);

  const state = await page.evaluate(() => window.__SIGNAL_ZERO__?.getState());
  return Math.round((state?.progress ?? 0) * 10000) / 10000;
}

/**
 * Phase 2 Test 1: Stage 1 Recruiter Express (Work & Resume) -> Foundry Hall
 */
async function runStage1RecruiterFoundryAudit(page, device, deviceReport, report) {
  if (device.key === 's24') {
    await page.evaluate(() => window.__SIGNAL_ZERO__?.jumpToProgress(0.02));
    await page.waitForTimeout(400);
  }

  const workBtn = page.locator('[data-work-resume-btn="true"]:visible').first();
  const btnVisible = await workBtn.isVisible().catch(() => false);
  if (!btnVisible) {
    deviceReport.stage1Recruiter = { ok: false, btnVisible: false };
    return;
  }

  await tapOrClick(workBtn, device);

  const foundryModal = page.locator('[data-foundry-hall="true"]');
  const opened = await foundryModal
    .waitFor({ state: 'visible', timeout: 5000 })
    .then(() => true)
    .catch(() => false);
  await page.waitForTimeout(550);

  if (!opened) {
    deviceReport.stage1Recruiter = { ok: false, btnVisible: true, modalOpened: false };
    return;
  }

  const modalText = await foundryModal.innerText();
  const contentChecks = {
    hasSarv: modalText.includes('Sarv Bio Labs'),
    hasWaterr: modalText.includes('Waterr AI'),
    hasChitkara: modalText.includes('Chitkara University'),
    hasGpa: modalText.includes('8.86'),
  };

  const layout = await inspectDialogLayout(page, `${device.key}_07_foundry_hall`, report);

  const shotFoundry = path.join(SCREENSHOTS_DIR, `${device.key}_07_foundry_hall.png`);
  await page.screenshot({ path: shotFoundry, fullPage: false });
  deviceReport.screenshots.push(shotFoundry);

  // Test Copy Summary button
  const copyBtn = foundryModal.locator('[data-copy-summary-btn="true"]');
  const copyVisible = await copyBtn.isVisible().catch(() => false);
  let copyConfirmed = false;
  let copyTextAfter = '';
  if (copyVisible) {
    const beforeText = ((await copyBtn.innerText().catch(() => '')) || '').trim();
    await tapOrClick(copyBtn, device);
    await page.waitForTimeout(250);
    copyTextAfter = ((await copyBtn.innerText().catch(() => '')) || '').trim();
    const afterAria = (await copyBtn.getAttribute('aria-label')) || '';
    const afterDataCopied = (await copyBtn.getAttribute('data-copied')) || '';
    copyConfirmed =
      /copied|done|ready|✓/i.test(copyTextAfter) ||
      /copied/i.test(afterAria) ||
      afterDataCopied === 'true' ||
      copyTextAfter !== beforeText;
  }

  // Test Download Resume button
  const dlBtn = foundryModal.locator('[data-download-resume-btn="true"]');
  const dlVisible = await dlBtn.isVisible().catch(() => false);
  let downloadConfirmed = false;
  let downloadFilename = null;
  let dlTextAfter = '';
  if (dlVisible) {
    const beforeDlText = ((await dlBtn.innerText().catch(() => '')) || '').trim();
    const downloadPromise = page
      .waitForEvent('download', { timeout: 2500 })
      .catch(() => null);
    await tapOrClick(dlBtn, device);
    const dlEvent = await downloadPromise;
    await page.waitForTimeout(250);
    if (dlEvent) {
      downloadFilename = dlEvent.suggestedFilename();
      await dlEvent.path().catch(() => null);
    }
    dlTextAfter = ((await dlBtn.innerText().catch(() => '')) || '').trim();
    const afterDataDl = (await dlBtn.getAttribute('data-downloaded')) || '';
    downloadConfirmed =
      Boolean(downloadFilename) ||
      /downloaded|exported|saved|opened|ready|complete/i.test(dlTextAfter) ||
      afterDataDl === 'true' ||
      dlTextAfter !== beforeDlText;
  }

  // Exit Foundry Hall
  const exitBtn = page.locator('button[aria-label="Exit Foundry Hall"]');
  await exitBtn.waitFor({ state: 'visible', timeout: 5000 }).catch(() => null);
  if (await exitBtn.isVisible().catch(() => false)) {
    await exitBtn.click();
  }
  await page.waitForTimeout(450);
  const closedCleanly = !(await foundryModal.isVisible().catch(() => false));

  // Restore Stage 1 progress before continuing sweep
  await page.evaluate(() => window.__SIGNAL_ZERO__?.jumpToProgress(0.02));
  await page.waitForTimeout(250);

  deviceReport.stage1Recruiter = {
    btnVisible: true,
    modalOpened: true,
    contentChecks,
    layout,
    copyVisible,
    copyConfirmed,
    copyTextAfter,
    dlVisible,
    downloadConfirmed,
    downloadFilename,
    dlTextAfter,
    closedCleanly,
    screenshot: shotFoundry,
    ok:
      Object.values(contentChecks).every(Boolean) &&
      layout.boundsClean &&
      !layout.horizontalOverflow &&
      copyVisible &&
      copyConfirmed &&
      dlVisible &&
      downloadConfirmed &&
      closedCleanly,
  };
}

/**
 * Phase 2 Test 2: VinylDeck Dimension (180° Gravity Flip + Platter Scratch)
 */
async function runVinylDeckDimensionAudit(page, cdp, device, deviceReport, report) {
  const landmarkBtn = page.locator('[data-landmark-id="vinyldeck"]');
  const btnReady = await landmarkBtn
    .waitFor({ state: 'visible', timeout: 5000 })
    .then(() => true)
    .catch(() => false);
  if (!btnReady) {
    deviceReport.vinyldeckDimension = { ok: false, reason: 'landmark missing' };
    return;
  }

  await landmarkBtn.click();
  await page
    .waitForFunction(
      () => window.__SIGNAL_ZERO__?.getState()?.vinyldeckFlipped === true,
      null,
      { timeout: 3500 }
    )
    .catch(() => null);
  await page.waitForTimeout(350);

  const openState = await page.evaluate(() => window.__SIGNAL_ZERO__?.getState());
  const pxOpen = await inspectCanvasPixels(page);
  const layout = await inspectDialogLayout(
    page,
    `${device.key}_05c_vinyldeck_flipped`,
    report
  );

  const dialog = page.locator('[role="dialog"]').first();
  const visible = await dialog.isVisible().catch(() => false);
  const text = visible ? await dialog.innerText() : '';
  const hasToy = (await dialog.locator('[data-trigger-toy="vinyldeck"]').count()) > 0;
  const hasGithub =
    (await dialog.locator('a[href="https://github.com/ItsRudraksh/vinyldeck"]').count()) >
    0;
  const hasLive =
    (await dialog.locator('a[href="https://vinyldeck.netlify.app/"]').count()) > 0;

  // Live platter scratch drag across unobstructed central platter area
  const openRect = await getOpenCanvasRect(page);
  await performCanvasDrag(page, cdp, device, {
    startX: openRect.centerX - openRect.width * 0.14,
    startY: openRect.centerY - 6,
    endX: openRect.centerX + openRect.width * 0.14,
    endY: openRect.centerY + 8,
    steps: 18,
  });
  await page.waitForTimeout(250);

  const pxAfterScratch = await inspectCanvasPixels(page);

  const shotFlipped = path.join(
    SCREENSHOTS_DIR,
    `${device.key}_05c_vinyldeck_flipped.png`
  );
  await page.screenshot({ path: shotFlipped, fullPage: false });
  deviceReport.screenshots.push(shotFlipped);

  let shotHero = shotFlipped;
  if (device.key === 'desktop') {
    shotHero = path.join(SCREENSHOTS_DIR, 'desktop_05c_vinyldeck_hero.png');
    fs.copyFileSync(shotFlipped, shotHero);
    deviceReport.screenshots.push(shotHero);
  }

  await closeInspectorCleanly(page, device, 550);
  await page
    .waitForFunction(
      () => window.__SIGNAL_ZERO__?.getState()?.vinyldeckFlipped === false,
      null,
      { timeout: 3000 }
    )
    .catch(() => null);
  const afterCloseState = await page.evaluate(() => window.__SIGNAL_ZERO__?.getState());

  const flippedWhileOpen = Boolean(openState?.vinyldeckFlipped === true);
  const uprightAfterClose = Boolean(afterCloseState?.vinyldeckFlipped === false);
  const closedCleanly = (afterCloseState?.selectedProjectId ?? null) === null;

  const baseOk =
    visible &&
    openState?.selectedProjectId === 'vinyldeck' &&
    text.includes('VinylDeck') &&
    hasToy &&
    hasGithub &&
    hasLive &&
    layout.boundsClean &&
    !layout.horizontalOverflow &&
    pxOpen.nonBlank &&
    pxAfterScratch.nonBlank &&
    flippedWhileOpen &&
    uprightAfterClose &&
    closedCleanly;

  deviceReport.vinyldeckDimension = {
    visible,
    selectedId: openState?.selectedProjectId ?? null,
    vinyldeckFlippedOpen: flippedWhileOpen,
    vinyldeckFlippedClosed: afterCloseState?.vinyldeckFlipped ?? null,
    uprightAfterClose,
    hasToy,
    hasGithub,
    hasLive,
    layout,
    pixelsOpen: pxOpen,
    pixelsAfterScratch: pxAfterScratch,
    closedCleanly,
    screenshot: shotFlipped,
    ok: baseOk,
  };

  if (device.key === 'desktop') {
    deviceReport.vinyldeckHero = {
      visible,
      selectedId: openState?.selectedProjectId ?? null,
      hasToy,
      hasGithub,
      hasLive,
      inspectorBoundsClean: layout.boundsClean,
      closedCleanly,
      screenshot: shotHero,
      ok: baseOk,
    };
  }
}

/**
 * Phase 2 Test 3: Cadence Dimension (Hand Demo + Live Keyboard / Pad Input + WPM/Latency)
 */
async function runCadenceDimensionAudit(page, device, deviceReport, report) {
  const landmarkBtn = page.locator('[data-landmark-id="cadence"]');
  const btnReady = await landmarkBtn
    .waitFor({ state: 'visible', timeout: 5000 })
    .then(() => true)
    .catch(() => false);
  if (!btnReady) {
    deviceReport.cadenceDimension = { ok: false, reason: 'landmark missing' };
    return;
  }

  await landmarkBtn.click();
  await page.waitForTimeout(900);

  const shotCadence = path.join(SCREENSHOTS_DIR, `${device.key}_05d_cadence_deck.png`);
  await page.screenshot({ path: shotCadence, fullPage: false });
  deviceReport.screenshots.push(shotCadence);

  if (device.key === 'desktop') {
    for (const k of ['a', 's', 'd', 'f']) {
      await page.keyboard.press(k);
      await page.waitForTimeout(90);
    }
  }

  const pad0 = page.locator('[data-cadence-pad="0"]');
  const pad0Visible = await pad0.isVisible().catch(() => false);
  if (pad0Visible) {
    await tapOrClick(pad0, device);
    await page.waitForTimeout(90);
    if (device.key === 's24') {
      const pad1 = page.locator('[data-cadence-pad="1"]');
      const pad1Visible = await pad1.isVisible().catch(() => false);
      await tapOrClick(pad1Visible ? pad1 : pad0, device);
      await page.waitForTimeout(90);
      await tapOrClick(pad0, device);
    }
  }

  await page.waitForTimeout(200);

  const deckCheck = await page.evaluate(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const deck = document.querySelector('[data-cadence-deck="true"]');
    const wpmEl = document.querySelector('[data-cadence-wpm="true"]');
    const latEl = document.querySelector('[data-cadence-latency="true"]');

    const fits = (el) => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      const st = window.getComputedStyle(el);
      return (
        r.width > 0 &&
        r.height > 0 &&
        st.visibility !== 'hidden' &&
        parseFloat(st.opacity || '1') > 0.5 &&
        r.left >= -2 &&
        r.top >= -2 &&
        r.right <= vw + 2 &&
        r.bottom <= vh + 2
      );
    };

    const wpmText = (wpmEl?.textContent || '').trim();
    const latencyText = (latEl?.textContent || '').trim();
    const wpmNum = parseFloat((wpmText.match(/\d+(\.\d+)?/) || ['0'])[0]);
    const hasLatencyDigit = /\d/.test(latencyText) && !/^(--|n\/a|idle)$/i.test(latencyText);
    const hasWpmReading = /\d/.test(wpmText) && wpmNum > 0;

    return {
      deckVisible: fits(deck),
      wpmVisible: fits(wpmEl),
      latencyVisible: fits(latEl),
      wpmText,
      wpmNum,
      latencyText,
      hasWpmReading,
      hasLatencyDigit,
    };
  });

  const layout = await inspectDialogLayout(page, `${device.key}_05d_cadence_deck`, report);
  const px = await inspectCanvasPixels(page);

  await closeInspectorCleanly(page, device, 450);

  deviceReport.cadenceDimension = {
    pad0Visible,
    ...deckCheck,
    layout,
    pixels: px,
    screenshot: shotCadence,
    ok:
      pad0Visible &&
      deckCheck.deckVisible &&
      deckCheck.wpmVisible &&
      deckCheck.latencyVisible &&
      deckCheck.hasWpmReading &&
      deckCheck.hasLatencyDigit &&
      layout.boundsClean &&
      !layout.horizontalOverflow &&
      px.nonBlank,
  };
}

/**
 * Phase 2 Test 4: SketchSQL Dimension (Hand Slam + Holographic ER Chamber)
 */
async function runSketchSqlDimensionAudit(page, device, deviceReport, report) {
  const landmarkBtn = page.locator('[data-landmark-id="sketchsql"]');
  const btnReady = await landmarkBtn
    .waitFor({ state: 'visible', timeout: 5000 })
    .then(() => true)
    .catch(() => false);
  if (!btnReady) {
    deviceReport.sketchsqlDimension = { ok: false, reason: 'landmark missing' };
    return;
  }

  await landmarkBtn.click();
  await page.waitForTimeout(1200);

  const chamberCheck = await page.evaluate((expectedTables) => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const chamber = document.querySelector('[data-sketchsql-chamber="true"]');
    const edges = document.querySelector('[data-sketchsql-edges="true"]');
    const nodes = Array.from(document.querySelectorAll('[data-sketchsql-node]'));

    const fits = (el) => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return (
        r.width > 0 &&
        r.height > 0 &&
        r.left >= -2 &&
        r.top >= -2 &&
        r.right <= vw + 2 &&
        r.bottom <= vh + 2
      );
    };

    const nodeDescriptors = nodes.map((el) => ({
      attr: (el.getAttribute('data-sketchsql-node') || '').toLowerCase(),
      text: (el.textContent || '').toLowerCase(),
    }));
    const missingTables = expectedTables.filter(
      (tbl) =>
        !nodeDescriptors.some(
          (n) => n.attr === tbl || n.attr.includes(tbl) || n.text.includes(tbl)
        )
    );

    const edgesRect = edges?.getBoundingClientRect();
    return {
      chamberVisible: fits(chamber),
      chamberNoOverflow: chamber
        ? chamber.scrollWidth <= chamber.clientWidth + 2
        : false,
      edgesPresent: Boolean(edges && edgesRect && edgesRect.width > 0 && edgesRect.height > 0),
      nodeCount: nodes.length,
      missingTables,
      allTablesPresent: missingTables.length === 0,
    };
  }, SKETCHSQL_EXPECTED_TABLES);

  const layout = await inspectDialogLayout(
    page,
    `${device.key}_05e_sketchsql_chamber`,
    report
  );
  const px = await inspectCanvasPixels(page);

  const shotSql = path.join(SCREENSHOTS_DIR, `${device.key}_05e_sketchsql_chamber.png`);
  await page.screenshot({ path: shotSql, fullPage: false });
  deviceReport.screenshots.push(shotSql);

  await closeInspectorCleanly(page, device, 450);

  deviceReport.sketchsqlDimension = {
    ...chamberCheck,
    layout,
    pixels: px,
    screenshot: shotSql,
    ok:
      chamberCheck.chamberVisible &&
      chamberCheck.chamberNoOverflow &&
      chamberCheck.edgesPresent &&
      chamberCheck.allTablesPresent &&
      layout.boundsClean &&
      !layout.horizontalOverflow &&
      px.nonBlank,
  };
}

/**
 * Phase 2 Test 5: Kinema Dimension (Orbital Launch + 42-Poster Space Globe + Film Card)
 */
async function runKinemaDimensionAudit(page, cdp, device, deviceReport, report) {
  const landmarkBtn = page.locator('[data-landmark-id="kinema"]');
  const btnReady = await landmarkBtn
    .waitFor({ state: 'visible', timeout: 5000 })
    .then(() => true)
    .catch(() => false);
  if (!btnReady) {
    deviceReport.kinemaDimension = { ok: false, reason: 'landmark missing' };
    return;
  }

  await landmarkBtn.click();
  await page.waitForTimeout(1350);

  const spaceState = await page.evaluate(() => window.__SIGNAL_ZERO__?.getState());
  const kinemaInSpace = Boolean(spaceState?.kinemaInSpace === true);

  // Drag on open canvas to spin the globe
  const openRect = await getOpenCanvasRect(page);
  await performCanvasDrag(page, cdp, device, {
    startX: openRect.centerX - openRect.width * 0.16,
    startY: openRect.centerY - 12,
    endX: openRect.centerX + openRect.width * 0.16,
    endY: openRect.centerY + 10,
    steps: 18,
  });
  await page.waitForTimeout(250);

  // Attempt clicking a poster on the globe; fall back to selectKinemaFilm(...) if ray misses a gap
  const filmCard = page.locator('[data-kinema-film-card="true"]');
  const clickCandidates = [
    [openRect.centerX, openRect.centerY],
    [openRect.centerX - openRect.width * 0.08, openRect.centerY - 18],
    [openRect.centerX + openRect.width * 0.08, openRect.centerY + 18],
  ];

  let selectedVia = null;
  for (const [cx, cy] of clickCandidates) {
    if (device.contextOptions.hasTouch && cdp) {
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: Math.round(cx), y: Math.round(cy), id: 1 }],
      });
      await page.waitForTimeout(30);
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchEnd',
        touchPoints: [],
      });
    } else {
      await page.mouse.click(Math.round(cx), Math.round(cy));
    }
    await page.waitForTimeout(160);
    if (await filmCard.isVisible().catch(() => false)) {
      selectedVia = 'canvas_click';
      break;
    }
  }

  if (!(await filmCard.isVisible().catch(() => false))) {
    const fallbackIds = ['pyaasa', 'masaan', 'tokyo-story', 'bom-01', 'bombay-noir', 'kinema-01', 'film-0', '0'];
    for (const fid of fallbackIds) {
      await page.evaluate((id) => {
        window.__SIGNAL_ZERO__?.selectKinemaFilm?.(id);
      }, fid);
      await page.waitForTimeout(180);
      if (await filmCard.isVisible().catch(() => false)) {
        selectedVia = `fallback:${fid}`;
        break;
      }
    }
  }

  const cardState = await page.evaluate(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const card = document.querySelector('[data-kinema-film-card="true"]');
    if (!card) return { visible: false, fitsViewport: false, text: '' };
    const r = card.getBoundingClientRect();
    const st = window.getComputedStyle(card);
    const visible =
      r.width > 0 &&
      r.height > 0 &&
      st.visibility !== 'hidden' &&
      parseFloat(st.opacity || '1') > 0.5;
    const fitsViewport =
      visible && r.left >= -2 && r.top >= -2 && r.right <= vw + 2 && r.bottom <= vh + 2;
    return {
      visible,
      fitsViewport,
      text: (card.textContent || '').trim(),
      filmId: window.__SIGNAL_ZERO__?.getState()?.kinemaSelectedFilmId ?? null,
    };
  });

  const layout = await inspectDialogLayout(page, `${device.key}_05f_kinema_globe`, report);
  const px = await inspectCanvasPixels(page);

  const shotKinema = path.join(SCREENSHOTS_DIR, `${device.key}_05f_kinema_globe.png`);
  await page.screenshot({ path: shotKinema, fullPage: false });
  deviceReport.screenshots.push(shotKinema);

  await closeInspectorCleanly(page, device, 500);

  deviceReport.kinemaDimension = {
    kinemaInSpace,
    selectedVia,
    ...cardState,
    layout,
    pixels: px,
    screenshot: shotKinema,
    ok:
      kinemaInSpace &&
      cardState.visible &&
      cardState.fitsViewport &&
      layout.boundsClean &&
      !layout.horizontalOverflow &&
      px.nonBlank,
  };
}

/**
 * Phase 2 Test 6: Voxa Dimension (Live TTS Input + Acoustic Ocean Terraforming)
 */
async function runVoxaDimensionAudit(page, device, deviceReport, report) {
  const landmarkBtn = page.locator('[data-landmark-id="voxa"]');
  const btnReady = await landmarkBtn
    .waitFor({ state: 'visible', timeout: 5000 })
    .then(() => true)
    .catch(() => false);
  if (!btnReady) {
    deviceReport.voxaDimension = { ok: false, reason: 'landmark missing' };
    return;
  }

  await landmarkBtn.click();
  await page.waitForTimeout(850);

  const barLoc = page.locator('[data-voxa-bar="true"]');
  const inputLoc = page.locator('[data-voxa-input="true"]');
  const chip0Loc = page.locator('[data-voxa-chip="0"]');
  const submitLoc = page.locator('[data-voxa-submit="true"]');

  const barVisible = await barLoc.isVisible().catch(() => false);
  const inputVisible = await inputLoc.isVisible().catch(() => false);
  const chipVisible = await chip0Loc.isVisible().catch(() => false);

  let triggeredVia = null;
  if (chipVisible) {
    await tapOrClick(chip0Loc, device);
    triggeredVia = 'chip_0';
    await page.waitForTimeout(160);
  }

  const inputValueAfterChip = inputVisible
    ? ((await inputLoc.inputValue().catch(() => '')) || '').trim()
    : '';
  if (inputVisible && !inputValueAfterChip) {
    await inputLoc.fill('Signal zero acoustic calibration online');
  }

  const submitVisible = await submitLoc.isVisible().catch(() => false);
  const isSpeaking = await page.evaluate(
    () => Boolean(window.__SIGNAL_ZERO__?.getState()?.voxaSpeaking)
  );
  if (submitVisible && !isSpeaking) {
    await tapOrClick(submitLoc, device);
    triggeredVia = triggeredVia ? `${triggeredVia}+submit` : 'submit';
  }

  await page.waitForTimeout(450);

  const voxaGeometry = await page.evaluate(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const fits = (selector) => {
      const el = document.querySelector(selector);
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return (
        r.width > 0 &&
        r.height > 0 &&
        r.left >= -2 &&
        r.top >= -2 &&
        r.right <= vw + 2 &&
        r.bottom <= vh + 2
      );
    };
    return {
      barFits: fits('[data-voxa-bar="true"]'),
      inputFits: fits('[data-voxa-input="true"]'),
      voxaSpeaking: Boolean(window.__SIGNAL_ZERO__?.getState()?.voxaSpeaking),
    };
  });

  const layout = await inspectDialogLayout(page, `${device.key}_05g_voxa_spire`, report);
  const px = await inspectCanvasPixels(page);

  const shotVoxa = path.join(SCREENSHOTS_DIR, `${device.key}_05g_voxa_spire.png`);
  await page.screenshot({ path: shotVoxa, fullPage: false });
  deviceReport.screenshots.push(shotVoxa);

  await closeInspectorCleanly(page, device, 450);

  deviceReport.voxaDimension = {
    barVisible,
    inputVisible,
    chipVisible,
    submitVisible,
    triggeredVia,
    ...voxaGeometry,
    layout,
    pixels: px,
    screenshot: shotVoxa,
    ok:
      barVisible &&
      inputVisible &&
      (chipVisible || submitVisible) &&
      voxaGeometry.barFits &&
      voxaGeometry.inputFits &&
      layout.boundsClean &&
      !layout.horizontalOverflow &&
      px.nonBlank,
  };
}

/**
 * Phase 2 Test 7: SIGNAL // ZERO 6th Meta Shrine (MIDDLE_FINGER Easter Egg)
 */
async function runSignalZeroMetaShrineAudit(page, device, deviceReport, report) {
  const landmarkBtn = page.locator('[data-landmark-id="signal_zero"]');
  const btnReady = await landmarkBtn
    .waitFor({ state: 'visible', timeout: 5000 })
    .then(() => true)
    .catch(() => false);
  if (!btnReady) {
    deviceReport.signalZeroShrine = { ok: false, reason: 'landmark missing' };
    return;
  }

  await landmarkBtn.click();
  const shrineOverlay = page.locator('[data-meta-shrine-overlay="true"]');
  const overlayAppeared = await shrineOverlay
    .waitFor({ state: 'visible', timeout: 1500 })
    .then(() => true)
    .catch(() => false);
  // Settle briefly while staying strictly inside the 2.4s hold window
  await page.waitForTimeout(550);

  const archLink = page.locator('[data-meta-shrine-arch-link="true"]');
  const archLinkVisible = await archLink.isVisible().catch(() => false);
  const shrineCheck = await page.evaluate(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const el = document.querySelector('[data-meta-shrine-overlay="true"]');
    const link = document.querySelector('[data-meta-shrine-arch-link="true"]');
    const text = el ? (el.innerText || '') : '';
    const hasSignatureLine = /You['’]re literally standing in it\./.test(text);
    const fits = (node) => {
      if (!node) return false;
      const r = node.getBoundingClientRect();
      return (
        r.width > 0 &&
        r.height > 0 &&
        r.left >= -2 &&
        r.top >= -2 &&
        r.right <= vw + 2 &&
        r.bottom <= vh + 2
      );
    };
    return {
      metaShrineActive: Boolean(window.__SIGNAL_ZERO__?.getState()?.metaShrineActive),
      hasSignatureLine,
      overlayFits: fits(el),
      archLinkFits: fits(link),
    };
  });

  report.aiSlopHits.push(
    ...(await collectAiSlopHits(page, `${device.key}_05h_signal_zero_shrine`))
  );

  const shotShrine = path.join(
    SCREENSHOTS_DIR,
    `${device.key}_05h_signal_zero_shrine.png`
  );
  await page.screenshot({ path: shotShrine, fullPage: false });
  deviceReport.screenshots.push(shotShrine);

  let inspectorOpenedForSignalZero = false;
  let inspectorLayout = null;
  if (archLinkVisible) {
    await tapOrClick(archLink, device);
    await page.waitForTimeout(600);
    const st = await page.evaluate(() => window.__SIGNAL_ZERO__?.getState());
    inspectorLayout = await inspectDialogLayout(
      page,
      `${device.key}_05h_signal_zero_inspector`,
      report
    );
    inspectorOpenedForSignalZero =
      st?.selectedProjectId === 'signal_zero' &&
      Boolean(inspectorLayout.visible) &&
      Boolean(inspectorLayout.boundsClean) &&
      !inspectorLayout.horizontalOverflow;
  }

  await closeInspectorCleanly(page, device, 450);

  deviceReport.signalZeroShrine = {
    overlayAppeared,
    archLinkVisible,
    ...shrineCheck,
    inspectorOpenedForSignalZero,
    inspectorLayout,
    screenshot: shotShrine,
    ok:
      overlayAppeared &&
      archLinkVisible &&
      shrineCheck.hasSignatureLine &&
      shrineCheck.overlayFits &&
      shrineCheck.archLinkFits &&
      inspectorOpenedForSignalZero,
  };
}

/**
 * Phase 3 Test 1: Loader Split Pill ("Enter with Sound" / "Enter Muted") & Dismissal
 */
async function runLoaderSplitPillAudit(page, device, deviceReport, report) {
  const soundBtn = page.locator('[data-enter-sound="true"]');
  const mutedBtn = page.locator('[data-enter-muted="true"]');
  const loaderLabelLoc = page.locator('[aria-label="Portfolio ready to enter"]');

  await soundBtn.waitFor({ state: 'visible', timeout: 5000 }).catch(() => null);
  await mutedBtn.waitFor({ state: 'visible', timeout: 5000 }).catch(() => null);
  await page.waitForTimeout(300);

  const check = await page.evaluate(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const horizontalOverflow = document.documentElement.scrollWidth > vw + 2;
    const sEl = document.querySelector('[data-enter-sound="true"]');
    const mEl = document.querySelector('[data-enter-muted="true"]');

    const inspectBtn = (el) => {
      if (!el) return { visible: false, fits: false, text: '', box: null };
      const r = el.getBoundingClientRect();
      const st = window.getComputedStyle(el);
      const visible =
        r.width > 0 &&
        r.height > 0 &&
        st.visibility !== 'hidden' &&
        parseFloat(st.opacity || '1') > 0.5;
      const fits =
        visible &&
        r.left >= -1 &&
        r.top >= -1 &&
        r.right <= vw + 1 &&
        r.bottom <= vh + 1;
      return {
        visible,
        fits,
        text: (el.innerText || '').trim(),
        box: {
          left: Math.round(r.left * 10) / 10,
          top: Math.round(r.top * 10) / 10,
          right: Math.round(r.right * 10) / 10,
          bottom: Math.round(r.bottom * 10) / 10,
        },
      };
    };

    const sInfo = inspectBtn(sEl);
    const mInfo = inspectBtn(mEl);
    const buttonsOverlap =
      Boolean(sInfo.box && mInfo.box) &&
      !(
        sInfo.box.right <= mInfo.box.left + 1 ||
        sInfo.box.left >= mInfo.box.right - 1 ||
        sInfo.box.bottom <= mInfo.box.top + 1 ||
        sInfo.box.top >= mInfo.box.bottom - 1
      );

    return {
      horizontalOverflow,
      soundBtnVisible: sInfo.visible,
      mutedBtnVisible: mInfo.visible,
      soundLabelOk: /Enter with Sound/i.test(sInfo.text),
      mutedLabelOk: /Enter Muted/i.test(mInfo.text),
      fitsViewport: sInfo.fits && mInfo.fits,
      buttonsOverlap,
    };
  });

  report.aiSlopHits.push(
    ...(await collectAiSlopHits(page, `${device.key}_00_loader_ready`))
  );

  const shotLoader = path.join(SCREENSHOTS_DIR, `${device.key}_00_loader_ready.png`);
  await page.screenshot({ path: shotLoader, fullPage: false });
  deviceReport.screenshots.push(shotLoader);

  let dismissedWithin900ms = false;
  if (check.soundBtnVisible) {
    await tapOrClick(soundBtn, device);
    const detached = await page
      .waitForFunction(
        () =>
          !document.querySelector('[data-enter-sound="true"]') &&
          !document.querySelector('[aria-label="Portfolio ready to enter"]'),
        null,
        { timeout: 900 }
      )
      .then(() => true)
      .catch(() => false);
    const soundStillVisible = await soundBtn.isVisible().catch(() => false);
    const loaderStillVisible = await loaderLabelLoc.isVisible().catch(() => false);
    dismissedWithin900ms = detached && !soundStillVisible && !loaderStillVisible;
  }

  await page.waitForTimeout(200);

  deviceReport.loaderSplitPill = {
    ...check,
    dismissedWithin900ms,
    screenshot: shotLoader,
    ok:
      check.soundBtnVisible &&
      check.mutedBtnVisible &&
      check.soundLabelOk &&
      check.mutedLabelOk &&
      check.fitsViewport &&
      !check.buttonsOverlap &&
      !check.horizontalOverflow &&
      dismissedWithin900ms,
  };
}

/**
 * Phase 3 Test 2: Stage 6 "RK" Laser Finale (Mid-stroke + Completion + Layout + Replay)
 */
async function runStage6LaserFinaleAudit(page, device, deviceReport, report) {
  await page.evaluate(() => {
    window.__SIGNAL_ZERO__?.jumpToProgress(0.96);
  });
  await page.waitForTimeout(900);

  await page
    .waitForFunction(
      () => {
        const s = window.__SIGNAL_ZERO__?.getState();
        const p = s?.stage6SignProgress ?? 0;
        return s?.stageIndex === 5 && p > 0 && p < 1;
      },
      null,
      { timeout: 1500 }
    )
    .catch(() => null);

  const midState = await page.evaluate(() => window.__SIGNAL_ZERO__?.getState());
  const midProgress = Math.round((midState?.stage6SignProgress ?? 0) * 1000) / 1000;
  const midComplete = Boolean(midState?.stage6SignComplete);
  const midTracingOk = midProgress > 0 && midProgress < 1 && !midComplete;

  const pxMid = await inspectCanvasPixels(page);
  report.aiSlopHits.push(
    ...(await collectAiSlopHits(page, `${device.key}_06_open_frequency_mid`))
  );
  const shotMid = path.join(SCREENSHOTS_DIR, `${device.key}_06_open_frequency_mid.png`);
  await page.screenshot({ path: shotMid, fullPage: false });
  deviceReport.screenshots.push(shotMid);

  const completedSignoff = await page
    .waitForFunction(
      () => window.__SIGNAL_ZERO__?.getState()?.stage6SignComplete === true,
      null,
      { timeout: 3500 }
    )
    .then(() => true)
    .catch(() => false);
  await page.waitForTimeout(150);

  const pxComplete = await inspectCanvasPixels(page);
  const layoutComplete = await evaluateDomLayout(page, { checkOpenFrequency: true });
  report.aiSlopHits.push(
    ...(await collectAiSlopHits(page, `${device.key}_06_open_frequency`))
  );
  const shotComplete = path.join(SCREENSHOTS_DIR, `${device.key}_06_open_frequency.png`);
  await page.screenshot({ path: shotComplete, fullPage: false });
  deviceReport.screenshots.push(shotComplete);

  deviceReport.beats['06_open_frequency'] = {
    progress: 0.96,
    pixels: pxComplete,
    layout: layoutComplete,
    screenshot: shotComplete,
  };

  // Verify Replay Sign-Off resets and re-animates cleanly
  const replayBtn = page.locator('[data-replay-signoff="true"]');
  const replayVisible = await replayBtn.isVisible().catch(() => false);
  let replayResetProgress = null;
  let replayResetOk = false;
  let replayReanimatedOk = false;

  if (replayVisible) {
    await tapOrClick(replayBtn, device);
    await page.waitForTimeout(120);
    const afterClickState = await page.evaluate(() => window.__SIGNAL_ZERO__?.getState());
    replayResetProgress =
      typeof afterClickState?.stage6SignProgress === 'number'
        ? Math.round(afterClickState.stage6SignProgress * 1000) / 1000
        : null;
    replayResetOk =
      replayResetProgress !== null &&
      replayResetProgress < 0.9 &&
      afterClickState?.stage6SignComplete === false;

    const midReTrace = await page
      .waitForFunction(
        () => {
          const s = window.__SIGNAL_ZERO__?.getState();
          const p = s?.stage6SignProgress ?? 0;
          return p > 0.05 && p < 1;
        },
        null,
        { timeout: 1500 }
      )
      .then(() => true)
      .catch(() => false);

    const reCompleted = await page
      .waitForFunction(
        () => window.__SIGNAL_ZERO__?.getState()?.stage6SignComplete === true,
        null,
        { timeout: 3500 }
      )
      .then(() => true)
      .catch(() => false);

    replayReanimatedOk = midReTrace && reCompleted;
  }

  deviceReport.stage6Finale = {
    midProgress,
    midComplete,
    midTracingOk,
    midPixelsNonBlank: pxMid.nonBlank,
    completedSignoff,
    openFrequencyLayoutOk: Boolean(layoutComplete.openFrequency?.ok),
    replayVisible,
    replayResetProgress,
    replayResetOk,
    replayReanimatedOk,
    screenshotMid: shotMid,
    screenshotComplete: shotComplete,
    ok:
      midTracingOk &&
      pxMid.nonBlank &&
      completedSignoff &&
      pxComplete.nonBlank &&
      Boolean(layoutComplete.openFrequency?.ok) &&
      replayVisible &&
      replayResetOk &&
      replayReanimatedOk,
  };
}

/**
 * Phase 3 Test 3A: Desktop Engine Terminal (Backquote + XRay + Sky + Hand + Resume + Bench) & GPU Telemetry Drawer (Shift+D)
 */
async function runDesktopTerminalAndGpuAudit(page, deviceReport, report) {
  await page.evaluate(() => {
    const active = document.activeElement;
    if (active && typeof active.blur === 'function') active.blur();
  });

  // Open Engine Terminal with Backquote
  await page.keyboard.press('Backquote');
  const terminalLoc = page.locator('[data-engine-terminal="true"]');
  const opened = await terminalLoc
    .waitFor({ state: 'visible', timeout: 3000 })
    .then(() => true)
    .catch(() => false);

  let terminalReport = { ok: false, opened };
  if (opened) {
    await page.waitForTimeout(220);
    const inputLoc = terminalLoc.locator(
      'input[aria-label="Engine terminal command input"]'
    );

    const runTermCmd = async (cmd, waitMs = 220) => {
      await inputLoc.fill(cmd);
      await inputLoc.press('Enter');
      await page.waitForTimeout(waitMs);
    };

    await runTermCmd('xray', 240);
    const xrayLockedOn = Boolean(
      await page.evaluate(() => window.__SIGNAL_ZERO__?.getState()?.xrayLocked)
    );

    await runTermCmd('sky golden', 320);
    const skyGolden = await page.evaluate(
      () => window.__SIGNAL_ZERO__?.getState()?.skyMode
    );

    await runTermCmd('hand sign', 260);
    const termTextAfterHandSign = await terminalLoc.innerText();
    const handSignLogged = /17-bone hand rig locked to 'SIGN_INDEX'/i.test(
      termTextAfterHandSign
    );

    await runTermCmd('cat resume.md', 240);
    const resumeText = await terminalLoc.innerText();
    const catResumeOk =
      resumeText.includes('Sarv Bio Labs') && resumeText.includes('Waterr AI');

    await runTermCmd('bench', 100);
    const benchOutputOk = await page
      .waitForFunction(
        () => {
          const el = document.querySelector('[data-engine-terminal="true"]');
          if (!el) return false;
          const txt = el.innerText || '';
          return txt.includes('Avg FPS') && txt.includes('1% Low FPS');
        },
        null,
        { timeout: 7500 }
      )
      .then(() => true)
      .catch(() => false);
    await page.waitForTimeout(200);
    const handSignPoseDuringCitadel = await page.evaluate(
      () =>
        window.__SIGNAL_ZERO__?.getGpuDiagnostics?.()?.activeHandPose ??
        window.__SIGNAL_ZERO__?.getState?.()?.activeHandPose ??
        null
    );

    const terminalLayout = await inspectDialogLayout(
      page,
      'desktop_08_terminal_xray',
      report,
      '[data-engine-terminal="true"]'
    );
    const pxTerm = await inspectCanvasPixels(page);

    const shotTerm = path.join(SCREENSHOTS_DIR, 'desktop_08_terminal_xray.png');
    await page.screenshot({ path: shotTerm, fullPage: false });
    deviceReport.screenshots.push(shotTerm);

    // Reset state cleanly before closing
    await runTermCmd('xray', 220);
    const xrayResetOff = !(await page.evaluate(
      () => window.__SIGNAL_ZERO__?.getState()?.xrayLocked
    ));

    await runTermCmd('hand auto', 260);
    const termTextAfterHandAuto = await terminalLoc.innerText();
    const poseAfterHandAuto = await page.evaluate(
      () =>
        window.__SIGNAL_ZERO__?.getGpuDiagnostics?.()?.activeHandPose ??
        window.__SIGNAL_ZERO__?.getState?.()?.activeHandPose ??
        null
    );
    const handResetAuto =
      /returned to timeline auto/i.test(termTextAfterHandAuto) &&
      poseAfterHandAuto !== 'SIGN_INDEX';

    await runTermCmd('sky twilight', 260);
    const skyResetTwilight =
      (await page.evaluate(() => window.__SIGNAL_ZERO__?.getState()?.skyMode)) ===
      'twilight';

    await page.keyboard.press('Escape');
    const closedCleanly = await terminalLoc
      .waitFor({ state: 'hidden', timeout: 1000 })
      .then(() => true)
      .catch(() => false);
    await page.waitForTimeout(180);

    terminalReport = {
      opened,
      xrayLockedOn,
      skyGolden,
      handSignLogged,
      handSignPose: handSignPoseDuringCitadel,
      catResumeOk,
      benchOutputOk,
      terminalLayout,
      pixels: pxTerm,
      xrayResetOff,
      handResetAuto,
      poseAfterHandAuto,
      skyResetTwilight,
      closedCleanly,
      screenshot: shotTerm,
      ok:
        opened &&
        xrayLockedOn &&
        skyGolden === 'golden' &&
        handSignLogged &&
        handSignPoseDuringCitadel === 'SIGN_INDEX' &&
        catResumeOk &&
        benchOutputOk &&
        terminalLayout.boundsClean &&
        !terminalLayout.horizontalOverflow &&
        pxTerm.nonBlank &&
        xrayResetOff &&
        handResetAuto &&
        skyResetTwilight &&
        closedCleanly,
    };
  }
  deviceReport.engineTerminal = terminalReport;

  // Live GPU Telemetry Drawer (Shift+D)
  await page.evaluate(() => {
    const active = document.activeElement;
    if (active && typeof active.blur === 'function') active.blur();
  });
  await page.keyboard.press('Shift+D');
  const gpuDrawerLoc = page.locator('[data-gpu-telemetry="true"]');
  const gpuOpened = await gpuDrawerLoc
    .waitFor({ state: 'visible', timeout: 2500 })
    .then(() => true)
    .catch(() => false);

  let gpuReport = { ok: false, opened: gpuOpened };
  if (gpuOpened) {
    await page.waitForTimeout(320);

    const gpuChecks = await page.evaluate(() => {
      const aside = document.querySelector('[data-gpu-telemetry="true"]');
      if (!aside) return { present: false };
      const canvas = aside.querySelector('canvas');
      const cr = canvas?.getBoundingClientRect();
      const text = aside.innerText || '';
      return {
        present: true,
        hasCanvas: Boolean(canvas && cr && cr.width > 0 && cr.height > 0),
        hasDrawCalls: /Draw Calls/i.test(text) && /\d/.test(text),
        hasTriangles: /Triangles/i.test(text),
        hasDpr: /DPR/i.test(text) && /\d\.\d{2}x/.test(text),
        hasHandRigPose: /Hand Rig/i.test(text) && /(GLASS_PRESS|REACHING|CLENCH_FIST|WEIGHTLESS_FALL|OPEN_PALM_UP|TUNNEL_REACH|PART_AND_RELEASE|GRIP_RIM|TYPING_PRESS|HAND_SLAM|SCOOP_LAUNCH|MIDDLE_FINGER|SIGN_INDEX)/i.test(text),
        textSnippet: text.replace(/\s+/g, ' ').trim(),
      };
    });

    const gpuLayout = await inspectDialogLayout(
      page,
      'desktop_09_gpu_telemetry',
      report,
      '[data-gpu-telemetry="true"]'
    );

    const shotGpu = path.join(SCREENSHOTS_DIR, 'desktop_09_gpu_telemetry.png');
    await page.screenshot({ path: shotGpu, fullPage: false });
    deviceReport.screenshots.push(shotGpu);

    await page.keyboard.press('Shift+D');
    const gpuClosedCleanly = await gpuDrawerLoc
      .waitFor({ state: 'hidden', timeout: 1000 })
      .then(() => true)
      .catch(() => false);

    gpuReport = {
      opened: gpuOpened,
      ...gpuChecks,
      layout: gpuLayout,
      closedCleanly: gpuClosedCleanly,
      screenshot: shotGpu,
      ok:
        gpuOpened &&
        gpuChecks.present &&
        gpuChecks.hasCanvas &&
        gpuChecks.hasDrawCalls &&
        gpuChecks.hasTriangles &&
        gpuChecks.hasDpr &&
        gpuChecks.hasHandRigPose &&
        gpuLayout.boundsClean &&
        !gpuLayout.horizontalOverflow &&
        gpuClosedCleanly,
    };
  }
  deviceReport.gpuTelemetry = gpuReport;
}

/**
 * Phase 3 Test 3B: Galaxy S24 Engine Terminal Toggle & Responsive Layout Check
 */
async function runS24TerminalAudit(page, device, deviceReport, report) {
  const toggleBtn = page.locator('[data-terminal-toggle="true"]');
  const toggleVisible = await toggleBtn.isVisible().catch(() => false);

  const toggleLayout = await page.evaluate(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const toggle = document.querySelector('[data-terminal-toggle="true"]');
    const workBtn = document.querySelector('[data-work-resume-btn="true"]');
    if (!toggle) return { visible: false, fits: false, overlapsWork: true, overlapsHeader: true };

    const toBox = (r) => ({
      left: r.left,
      top: r.top,
      right: r.right,
      bottom: r.bottom,
      width: r.width,
      height: r.height,
    });
    const overlaps = (a, b, tol = 1) =>
      !(
        a.right <= b.left + tol ||
        a.left >= b.right - tol ||
        a.bottom <= b.top + tol ||
        a.top >= b.bottom - tol
      );

    const tr = toggle.getBoundingClientRect();
    const tBox = toBox(tr);
    const fits =
      tr.width > 0 &&
      tr.height > 0 &&
      tr.left >= -1 &&
      tr.top >= -1 &&
      tr.right <= vw + 1 &&
      tr.bottom <= vh + 1;

    const wr = workBtn?.getBoundingClientRect();
    const overlapsWork = Boolean(wr && wr.width > 0 && overlaps(tBox, toBox(wr)));

    const headerEls = Array.from(
      document.querySelectorAll('header button, header nav')
    ).filter((el) => el !== toggle && el !== workBtn && !el.contains(toggle) && !toggle.contains(el));
    const overlapsHeader = headerEls.some((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && overlaps(tBox, toBox(r));
    });

    return {
      visible: tr.width > 0 && tr.height > 0,
      fits,
      overlapsWork,
      overlapsHeader,
      toggleBox: tBox,
    };
  });

  if (!toggleVisible || !toggleLayout.fits) {
    deviceReport.engineTerminal = {
      ok: false,
      toggleVisible,
      toggleLayout,
    };
    return;
  }

  await tapOrClick(toggleBtn, device);
  const terminalLoc = page.locator('[data-engine-terminal="true"]');
  const opened = await terminalLoc
    .waitFor({ state: 'visible', timeout: 2500 })
    .then(() => true)
    .catch(() => false);
  await page.waitForTimeout(300);

  let layout = { boundsClean: false, horizontalOverflow: true };
  let closedCleanly = false;
  let shotTerm = null;

  if (opened) {
    layout = await inspectDialogLayout(
      page,
      's24_08_terminal',
      report,
      '[data-engine-terminal="true"]'
    );
    shotTerm = path.join(SCREENSHOTS_DIR, 's24_08_terminal.png');
    await page.screenshot({ path: shotTerm, fullPage: false });
    deviceReport.screenshots.push(shotTerm);

    const closeBtn = terminalLoc.locator('button[aria-label="Close Engine Terminal"]');
    if (await closeBtn.isVisible().catch(() => false)) {
      await tapOrClick(closeBtn, device);
    }
    closedCleanly = await terminalLoc
      .waitFor({ state: 'hidden', timeout: 1000 })
      .then(() => true)
      .catch(() => false);
  }

  deviceReport.engineTerminal = {
    toggleVisible,
    toggleLayout,
    opened,
    layout,
    closedCleanly,
    screenshot: shotTerm,
    ok:
      toggleVisible &&
      toggleLayout.fits &&
      !toggleLayout.overlapsWork &&
      !toggleLayout.overlapsHeader &&
      opened &&
      layout.boundsClean &&
      !layout.horizontalOverflow &&
      closedCleanly,
  };
}

/**
 * Phase 3 Test 4: Deep Links Check (#vinyldeck, #spire) in clean desktop page contexts
 */
async function runDesktopDeepLinksAudit(browser, url, report) {
  const targets = [
    {
      hash: 'vinyldeck',
      verify: async (page) => {
        const st = await page.evaluate(() => window.__SIGNAL_ZERO__?.getState());
        const dialogVisible = await page
          .locator('[role="dialog"]')
          .first()
          .isVisible()
          .catch(() => false);
        return {
          selectedProjectId: st?.selectedProjectId ?? null,
          stageIndex: st?.stageIndex ?? null,
          dialogVisible,
          ok: st?.selectedProjectId === 'vinyldeck' && dialogVisible,
        };
      },
    },
    {
      hash: 'spire',
      verify: async (page) => {
        const st = await page.evaluate(() => window.__SIGNAL_ZERO__?.getState());
        const foundryVisible = await page
          .locator('[data-foundry-hall="true"]')
          .isVisible()
          .catch(() => false);
        return {
          spireOpen: Boolean(st?.spireOpen),
          stageIndex: st?.stageIndex ?? null,
          foundryVisible,
          ok: st?.spireOpen === true && foundryVisible,
        };
      },
    },
  ];

  const results = {};
  for (const target of targets) {
    const context = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
      hasTouch: false,
      isMobile: false,
    });
    const page = await context.newPage();
    const linkErrors = [];

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const msgErr = `deeplink.${target.hash}.console.error: ${msg.text()}`;
        linkErrors.push(msgErr);
        report.errors.push(msgErr);
      }
    });
    page.on('pageerror', (err) => {
      const msgErr = `deeplink.${target.hash}.pageerror: ${err.message}`;
      linkErrors.push(msgErr);
      report.errors.push(msgErr);
    });
    page.on('requestfailed', (req) => {
      const msgErr = `deeplink.${target.hash}.requestfailed: ${req.url()} (${req.failure()?.errorText || 'failed'})`;
      linkErrors.push(msgErr);
      report.errors.push(msgErr);
    });

    try {
      await page.goto(`${url}/#${target.hash}`, {
        waitUntil: 'domcontentloaded',
        timeout: 30_000,
      });
      await page.waitForFunction(
        () => Boolean(window.__SIGNAL_ZERO__?.getState?.()?.assetsReady === true),
        null,
        { timeout: 25_000 }
      );

      const loaderAutoDismissed = await page
        .waitForFunction(
          () =>
            !document.querySelector('[data-enter-sound="true"]') &&
            !document.querySelector('[aria-label="Portfolio ready to enter"]'),
          null,
          { timeout: 1200 }
        )
        .then(() => true)
        .catch(() => false);
      await page.waitForTimeout(350);

      const verified = await target.verify(page);
      results[target.hash] = {
        loaderAutoDismissed,
        ...verified,
        errorCount: linkErrors.length,
        ok: loaderAutoDismissed && verified.ok && linkErrors.length === 0,
      };
    } finally {
      await context.close();
    }
  }

  report.deepLinks = {
    ...results,
    ok: Object.values(results).every((r) => r.ok === true),
  };
}

async function runDeviceAudit(browser, url, device, report) {
  const deviceVideoDir = path.join(VIDEOS_DIR, device.key);
  fs.mkdirSync(deviceVideoDir, { recursive: true });

  const context = await browser.newContext({
    ...device.contextOptions,
    recordVideo: {
      dir: deviceVideoDir,
      size: device.videoSize,
    },
  });
  try {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  } catch {
    // Ignore if browser rejects permission names
  }

  const page = await context.newPage();
  const videoHandle = page.video();
  const cdp = device.contextOptions.hasTouch
    ? await context.newCDPSession(page)
    : null;

  const deviceReport = {
    label: device.label,
    viewport: device.contextOptions.viewport,
    webglRenderer: 'unknown',
    isSoftwareRenderer: false,
    fps: 0,
    engineFps: 0,
    dpr: 1,
    typography: null,
    loaderSplitPill: null,
    frostWipe: null,
    mobileSwipeProgress: null,
    stage1Recruiter: null,
    beats: {},
    daylightSwitch: null,
    vinyldeckHero: null,
    vinyldeckDimension: null,
    cadenceDimension: null,
    sketchsqlDimension: null,
    kinemaDimension: null,
    voxaDimension: null,
    signalZeroShrine: null,
    stage6Finale: null,
    engineTerminal: null,
    gpuTelemetry: null,
    screenshots: [],
    video: null,
  };

  const seenUrls = new Set();
  const responseByteTasks = [];
  const transfers = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      report.errors.push(`${device.key}.console.error: ${msg.text()}`);
    } else if (msg.type() === 'warning') {
      report.warnings.push(`${device.key}.console.warn: ${msg.text()}`);
    }
  });
  page.on('pageerror', (err) => {
    report.errors.push(`${device.key}.pageerror: ${err.message}`);
  });
  page.on('requestfailed', (req) => {
    report.errors.push(
      `${device.key}.requestfailed: ${req.url()} (${req.failure()?.errorText || 'failed'})`
    );
  });

  if (device.key === 'desktop') {
    page.on('response', (res) => {
      const task = (async () => {
        try {
          if (res.request().failure()) return;
          const status = res.status();
          if (status < 200 || status >= 300) return;
          const resUrl = res.url();
          if (resUrl.startsWith('data:') || resUrl.startsWith('blob:')) return;
          if (seenUrls.has(resUrl)) return;
          seenUrls.add(resUrl);

          const headerLen = Number(res.headers()['content-length'] || 0);
          let bytes = Number.isFinite(headerLen) && headerLen > 0 ? headerLen : 0;
          if (bytes === 0) {
            const body = await res.body();
            bytes = body.length;
          }
          report.wireBudget.totalBytes += bytes;
          transfers.push({ url: resUrl.replace(url, ''), bytes });
        } catch {
          // Ignore aborted streaming responses
        }
      })();
      responseByteTasks.push(task);
    });
  }

  try {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30_000 });
    await page.waitForFunction(
      () => Boolean(window.__SIGNAL_ZERO__?.getState?.()?.assetsReady === true),
      null,
      { timeout: 25_000 }
    );
    await page.evaluate(() => document.fonts?.ready);

    // Phase 3 Loader Split Pill Audit (per device before jumps)
    await runLoaderSplitPillAudit(page, device, deviceReport, report);
    await page.waitForTimeout(300);

    // WebGL & Typography diagnostics
    const canvasDiag = await page.evaluate(() => {
      const c = document.querySelector('canvas');
      if (!c) return null;
      const r = c.getBoundingClientRect();
      let rendererStr = 'unknown';
      try {
        const gl = c.getContext('webgl2') || c.getContext('webgl');
        if (gl) {
          const dbg = gl.getExtension('WEBGL_debug_renderer_info');
          rendererStr = dbg
            ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL))
            : String(gl.getParameter(gl.RENDERER));
        }
      } catch {
        rendererStr = 'unavailable';
      }
      return { width: r.width, height: r.height, rendererStr };
    });

    deviceReport.webglRenderer = canvasDiag?.rendererStr || 'unknown';
    deviceReport.isSoftwareRenderer = /swiftshader|llvmpipe|software/i.test(
      deviceReport.webglRenderer
    );

    if (device.key === 'desktop') {
      deviceReport.typography = await page.evaluate(() => {
        const displayFonts = Array.from(
          document.querySelectorAll('h1, h2, [role="heading"], .font-display')
        ).map((el) => window.getComputedStyle(el).fontFamily);
        const bodyFonts = Array.from(document.querySelectorAll('section, body')).map(
          (el) => window.getComputedStyle(el).fontFamily
        );
        return {
          hasBricolage: displayFonts.some((f) => /Bricolage Grotesque/i.test(f)),
          hasSwitzer: bodyFonts.some((f) => /Switzer/i.test(f)),
          displayFonts: Array.from(new Set(displayFonts)).slice(0, 4),
          bodyFonts: Array.from(new Set(bodyFonts)).slice(0, 4),
        };
      });
    }

    const captureBeat = async (beatName, progress, waitMs, layoutOpts = {}) => {
      await page.evaluate((p) => {
        window.__SIGNAL_ZERO__?.jumpToProgress(p);
      }, progress);
      await page.waitForTimeout(waitMs);

      const px = await inspectCanvasPixels(page);
      const layout = await evaluateDomLayout(page, layoutOpts);
      report.aiSlopHits.push(
        ...(await collectAiSlopHits(page, `${device.key}_${beatName}`))
      );

      const shotPath = path.join(SCREENSHOTS_DIR, `${device.key}_${beatName}.png`);
      await page.screenshot({ path: shotPath, fullPage: false });
      deviceReport.screenshots.push(shotPath);

      const beatData = { progress, pixels: px, layout, screenshot: shotPath };
      deviceReport.beats[beatName] = beatData;
      return beatData;
    };

    // 1. Beat 01: Frost Gate + Pointer Wipe + Desktop 1.3s Dwell Crack + Stage 1 Work & Resume layout
    deviceReport.frostWipe = await performStage1WipeAndDwell(page, cdp, device);
    const px01 = await inspectCanvasPixels(page);
    const layout01 = await evaluateDomLayout(page, { checkWorkResume: true });
    report.aiSlopHits.push(...(await collectAiSlopHits(page, `${device.key}_01_frost_gate`)));
    const shot01 = path.join(SCREENSHOTS_DIR, `${device.key}_01_frost_gate.png`);
    await page.screenshot({ path: shot01, fullPage: false });
    deviceReport.screenshots.push(shot01);
    deviceReport.beats['01_frost_gate'] = {
      progress: 0.02,
      pixels: px01,
      layout: layout01,
      screenshot: shot01,
    };

    if (device.key === 's24') {
      deviceReport.mobileSwipeProgress = await performMobileTouchSwipe(page, cdp, device);
    }

    // Phase 2 Test 1: Stage 1 Recruiter Express (Work & Resume -> Foundry Hall) on Desktop & S24
    if (device.key === 'desktop' || device.key === 's24') {
      await runStage1RecruiterFoundryAudit(page, device, deviceReport, report);
    }

    // Move pointer off central hand before Stage 1->2 & Stage 2 clean refraction captures
    if (!device.contextOptions.hasTouch) {
      await page.mouse.move(140, 140);
      await page.waitForTimeout(180);
    }

    // 2. Beat 01b: Stage 1 -> 2 transition (t = 0.15)
    await captureBeat('01b_stage1_to_2_transition', 0.15, 750);

    // 3. Beat 02: Crimson Refraction (t = 0.24)
    await captureBeat('02_crimson_refraction', 0.24, 850);

    // 4. Beat 02b: Desktop-only Shift X-Ray lens over hand (t = 0.24)
    if (device.key === 'desktop') {
      const { width, height } = device.contextOptions.viewport;
      await page.mouse.move(Math.round(width * 0.5), Math.round(height * 0.5));
      await page.keyboard.down('Shift');
      await page.mouse.move(Math.round(width * 0.5) + 4, Math.round(height * 0.5) - 2, {
        steps: 3,
      });
      await page.waitForTimeout(450);

      const pxXray = await inspectCanvasPixels(page);
      const shotXray = path.join(SCREENSHOTS_DIR, 'desktop_02b_xray_lens.png');
      await page.screenshot({ path: shotXray, fullPage: false });
      deviceReport.screenshots.push(shotXray);
      deviceReport.beats['02b_xray_lens'] = {
        progress: 0.24,
        pixels: pxXray,
        layout: await evaluateDomLayout(page),
        screenshot: shotXray,
      };
      await page.keyboard.up('Shift');
      await page.waitForTimeout(200);
    }

    // 5. Beat 03: Blueprint Burn (t = 0.44)
    await captureBeat('03_blueprint_burn', 0.44, 900);

    // 6. Beat 04: Portal Breach (t = 0.59) & Portal Entry (t = 0.655)
    await captureBeat('04_portal_breach', 0.59, 900);
    await captureBeat('04b_portal_entry', 0.655, 750);

    // 7. Beat 05: Living Citadel Twilight default (t = 0.78) + FPS benchmark
    await captureBeat('05_citadel_twilight', 0.78, 1100, { checkCitadel: true });
    await page.waitForTimeout(350);
    deviceReport.fps = await measureFps(page);
    const citadelState = await page.evaluate(() => window.__SIGNAL_ZERO__?.getState());
    deviceReport.engineFps = citadelState?.fps ?? 0;
    deviceReport.dpr = citadelState?.dpr ?? 1;

    // 8. Beat 05b: Daylight legibility check & reset (Desktop + Galaxy S24)
    if (device.key === 'desktop' || device.key === 's24') {
      const dayBtn = page.locator('[data-sky-mode="day"]');
      await dayBtn.waitFor({ state: 'visible', timeout: 5000 });
      await dayBtn.click();
      await page.waitForTimeout(900);

      const skyAfterDay = await page.evaluate(
        () => window.__SIGNAL_ZERO__?.getState()?.skyMode ?? null
      );
      const pxDay = await inspectCanvasPixels(page);
      const shotDay = path.join(SCREENSHOTS_DIR, `${device.key}_05b_citadel_daylight.png`);
      await page.screenshot({ path: shotDay, fullPage: false });
      deviceReport.screenshots.push(shotDay);

      await page.evaluate(() => {
        window.__SIGNAL_ZERO__?.setSkyMode?.(null);
      });
      await page.waitForTimeout(450);

      const skyAfterReset = await page.evaluate(
        () => window.__SIGNAL_ZERO__?.getState()?.skyMode ?? null
      );
      deviceReport.daylightSwitch = {
        skyAfterDay,
        skyAfterReset,
        pixels: pxDay,
        screenshot: shotDay,
        ok: skyAfterDay === 'day' && skyAfterReset === 'twilight' && pxDay.nonBlank,
      };
    }

    // 9. Phase 2 Interactive Citadel Dimensions (Desktop + Galaxy S24)
    if (device.key === 'desktop' || device.key === 's24') {
      await runVinylDeckDimensionAudit(page, cdp, device, deviceReport, report);
      await runCadenceDimensionAudit(page, device, deviceReport, report);
      await runSketchSqlDimensionAudit(page, device, deviceReport, report);
      await runKinemaDimensionAudit(page, cdp, device, deviceReport, report);
      await runVoxaDimensionAudit(page, device, deviceReport, report);
      await runSignalZeroMetaShrineAudit(page, device, deviceReport, report);
    }

    // 10. Beat 06: Open Frequency Contact Card + Stage 6 "RK" Laser Finale & Replay Check (t = 0.96)
    await runStage6LaserFinaleAudit(page, device, deviceReport, report);

    // 11. Phase 3 Engine Terminal & GPU Telemetry Drawer Checks
    if (device.key === 'desktop') {
      await runDesktopTerminalAndGpuAudit(page, deviceReport, report);
    } else if (device.key === 's24') {
      await runS24TerminalAudit(page, device, deviceReport, report);
    }

    if (device.key === 'desktop') {
      await Promise.allSettled(responseByteTasks);
      report.wireBudget.transferCount = transfers.length;
      report.wireBudget.totalMB =
        Math.round((report.wireBudget.totalBytes / (1024 * 1024)) * 1000) / 1000;
      report.wireBudget.largestAssets = transfers
        .slice()
        .sort((a, b) => b.bytes - a.bytes)
        .slice(0, 8);
    }
  } finally {
    if (cdp) {
      await cdp.detach().catch(() => null);
    }
    await context.close();
    if (videoHandle) {
      try {
        const videoPath = await videoHandle.path();
        const bytes = fs.existsSync(videoPath) ? fs.statSync(videoPath).size : 0;
        deviceReport.video = { path: videoPath, bytes };
      } catch {
        // Ignore if video failed before creation
      }
    }
  }

  report.devices[device.key] = deviceReport;
}

async function main() {
  fs.rmSync(SCREENSHOTS_DIR, { recursive: true, force: true });
  fs.rmSync(VIDEOS_DIR, { recursive: true, force: true });
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
  fs.mkdirSync(VIDEOS_DIR, { recursive: true });

  const port = await findFreePort(PREFERRED_PORT);
  const { proc: serverProc, url } = await startVitePreview(port);
  const chromium = await resolveChromium();

  const browser = await chromium.launch({
    headless: true,
    args: ['--use-gl=angle', '--enable-webgl', '--ignore-gpu-blocklist'],
  });

  const report = {
    url,
    timestamp: new Date().toISOString(),
    errors: [],
    warnings: [],
    aiSlopHits: [],
    wireBudget: {
      totalBytes: 0,
      totalMB: 0,
      limitMB: 18,
      transferCount: 0,
      largestAssets: [],
    },
    devices: {},
    checks: {},
  };

  try {
    for (const device of DEVICES) {
      await runDeviceAudit(browser, url, device, report);
    }

    // Phase 3 Deep Links Audit (#vinyldeck, #spire) on clean Desktop contexts
    await runDesktopDeepLinksAudit(browser, url, report);

    report.aiSlopHits = Array.from(new Set(report.aiSlopHits));

    const devList = Object.values(report.devices);
    const desktop = report.devices.desktop;
    const s24 = report.devices.s24;
    const phase2Devices = [desktop, s24].filter(Boolean);

    const allBeats = devList.flatMap((d) => Object.values(d.beats));
    const allPortalBeats = devList.flatMap((d) =>
      [d.beats['04_portal_breach'], d.beats['04b_portal_entry']].filter(Boolean)
    );

    report.checks = {
      zeroErrors: report.errors.length === 0,
      wireBudgetOk:
        report.wireBudget.totalBytes > 0 &&
        report.wireBudget.totalBytes <= MAX_WIRE_BYTES,
      fpsOk: devList.every((d) =>
        d.isSoftwareRenderer ? d.fps >= 25 : d.fps >= 55
      ),
      typographyApplied: Boolean(
        desktop?.typography?.hasBricolage && desktop?.typography?.hasSwitzer
      ),
      loaderSplitPillOk: devList.every((d) => d.loaderSplitPill?.ok === true),
      allBeatsCanvasNonBlank:
        allBeats.length > 0 && allBeats.every((b) => b.pixels?.nonBlank),
      portalNoWhiteout:
        allPortalBeats.length === 6 &&
        allPortalBeats.every((b) => b.pixels?.nonBlank && !b.pixels?.isWhiteout),
      stage1FrostWipeAndDwell:
        Boolean(
          desktop?.frostWipe &&
            desktop.frostWipe.meltRatioAfterWipe > 0.05 &&
            desktop.frostWipe.meltRatioAfterDwell > 0.05
        ) &&
        devList.every((d) => (d.frostWipe?.meltRatioAfterWipe ?? 0) > 0.05),
      stage1WorkResumeLayoutOk: devList.every(
        (d) => d.beats['01_frost_gate']?.layout?.workResume?.ok === true
      ),
      stage1RecruiterFoundryHallOk:
        phase2Devices.length === 2 &&
        phase2Devices.every((d) => d.stage1Recruiter?.ok === true),
      mobileTouchSwipeWorks: (s24?.mobileSwipeProgress ?? 0) > 0.01,
      citadelTwilightDefault: devList.every(
        (d) => d.beats['05_citadel_twilight']?.layout?.citadel?.skyMode === 'twilight'
      ),
      citadelDaylightSwitchAndReset: Boolean(
        desktop?.daylightSwitch?.ok && s24?.daylightSwitch?.ok
      ),
      citadelAllExpectedLandmarks: devList.every(
        (d) => d.beats['05_citadel_twilight']?.layout?.citadel?.allLandmarksOk
      ),
      citadelSpireMarkerPresent: devList.every(
        (d) => d.beats['05_citadel_twilight']?.layout?.citadel?.spirePresent
      ),
      citadelNoSkyDialTitleOverlap: devList.every(
        (d) => d.beats['05_citadel_twilight']?.layout?.citadel?.skyDialLayoutClean
      ),
      vinyldeckHeroInspectorVerified: Boolean(desktop?.vinyldeckHero?.ok),
      vinyldeckDimensionVerified:
        phase2Devices.length === 2 &&
        phase2Devices.every((d) => d.vinyldeckDimension?.ok === true),
      cadenceDimensionVerified:
        phase2Devices.length === 2 &&
        phase2Devices.every((d) => d.cadenceDimension?.ok === true),
      sketchsqlDimensionVerified:
        phase2Devices.length === 2 &&
        phase2Devices.every((d) => d.sketchsqlDimension?.ok === true),
      kinemaDimensionVerified:
        phase2Devices.length === 2 &&
        phase2Devices.every((d) => d.kinemaDimension?.ok === true),
      voxaDimensionVerified:
        phase2Devices.length === 2 &&
        phase2Devices.every((d) => d.voxaDimension?.ok === true),
      signalZeroMetaShrineVerified:
        phase2Devices.length === 2 &&
        phase2Devices.every((d) => d.signalZeroShrine?.ok === true),
      openFrequencyNoClip: devList.every(
        (d) => d.beats['06_open_frequency']?.layout?.openFrequency?.ok
      ),
      stage6LaserSignoffVerified: devList.every(
        (d) => d.stage6Finale?.ok === true
      ),
      desktopEngineTerminalVerified: Boolean(desktop?.engineTerminal?.ok),
      desktopGpuTelemetryVerified: Boolean(desktop?.gpuTelemetry?.ok),
      s24EngineTerminalVerified: Boolean(s24?.engineTerminal?.ok),
      deepLinksVerified: Boolean(report.deepLinks?.ok),
      editorialLayoutNoOverlap: allBeats.every((b) => b.layout?.editorialOk !== false),
      noHorizontalOverflow: allBeats.every(
        (b) => b.layout?.horizontalOverflow === false
      ),
      zeroAiSlop: report.aiSlopHits.length === 0,
    };

    fs.writeFileSync(REPORT_PATH, JSON.stringify(report, null, 2));
    console.log('V6 Visual QA Audit Report:', JSON.stringify(report, null, 2));

    const passed = Object.values(report.checks).every(Boolean);
    if (!passed) {
      const failedGates = Object.entries(report.checks)
        .filter(([, ok]) => !ok)
        .map(([k]) => k);
      console.error(`Audit QA FAILED gates: ${failedGates.join(', ')}`);
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
    await stopServerProcess(serverProc);
  }

  // Pack audit artifacts into %USERPROFILE%\Downloads\signal-zero-v5-audit-bundle.zip
  const downloadsDir = path.join(os.homedir(), 'Downloads');
  fs.mkdirSync(downloadsDir, { recursive: true });
  const bundleZipPath = path.join(downloadsDir, 'signal-zero-v5-audit-bundle.zip');
  const psQuote = (p) => `'${p.replace(/'/g, "''")}'`;
  const archiveInputs = [REPORT_PATH, SCREENSHOTS_DIR, VIDEOS_DIR]
    .filter((p) => fs.existsSync(p))
    .map(psQuote)
    .join(', ');
  const psCmd = `Compress-Archive -Path ${archiveInputs} -DestinationPath ${psQuote(bundleZipPath)} -Force`;
  const zipRes = spawnSync(
    'powershell',
    ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', psCmd],
    {
      encoding: 'utf8',
      windowsHide: true,
    }
  );
  if (zipRes.status !== 0 || !fs.existsSync(bundleZipPath)) {
    console.error(
      'Failed to create audit bundle zip:',
      zipRes.stderr || zipRes.stdout || 'Unknown error'
    );
    process.exitCode = 1;
  } else {
    const zipBytes = fs.statSync(bundleZipPath).size;
    console.log(`Audit bundle zip created: ${bundleZipPath} (${zipBytes} bytes)`);
  }
}

await main();
