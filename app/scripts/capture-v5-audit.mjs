import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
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
 * and optional Stage 5 Citadel / Stage 6 Open Frequency DOM geometry invariants.
 */
async function evaluateDomLayout(page, options = {}) {
  const { checkCitadel = false, checkOpenFrequency = false } = options;
  return page.evaluate(
    ({ expectedIds, citadelCheck, openFreqCheck }) => {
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

      const headerBoxes = Array.from(
        document.querySelectorAll(
          'header > button, header > div:not([aria-hidden="true"]), header > nav'
        )
      )
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.width > 0 && r.height > 0)
        .map(toBox);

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

          const items = [
            inspectTarget(emailLink, 'email'),
            inspectTarget(githubLink, 'ItsRudraksh'),
            inspectTarget(xLink, '@rudraksh_kapoor'),
            inspectTarget(backBtn, 'Back to top'),
          ];

          result.openFrequency = {
            ok:
              cardFitsViewport &&
              cardNoInternalClip &&
              !cardOverlapsHeader &&
              items.every((item) => item.ok),
            cardFitsViewport,
            cardNoInternalClip,
            cardOverlapsHeader,
            cardBox: toBox(cardRect),
            items,
          };
        }
      }

      return result;
    },
    {
      expectedIds: EXPECTED_LANDMARK_IDS,
      citadelCheck: checkCitadel,
      openFreqCheck: checkOpenFrequency,
    }
  );
}

async function performStage1WipeAndDwell(page, context, device) {
  const { width, height } = device.contextOptions.viewport;
  await page.evaluate(() => {
    window.__SIGNAL_ZERO__?.jumpToProgress(0.02);
  });
  await page.waitForTimeout(300);

  if (device.contextOptions.hasTouch) {
    const cdp = await context.newCDPSession(page);
    const startX = Math.round(width * 0.2);
    const endX = Math.round(width * 0.8);
    const y = Math.round(height * 0.48);

    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: startX, y, id: 1 }],
    });
    const steps = 16;
    for (let i = 1; i <= steps; i++) {
      const x = Math.round(startX + ((endX - startX) * i) / steps);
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
    await page.waitForTimeout(250);
    const st = await page.evaluate(() => window.__SIGNAL_ZERO__?.getState());
    return {
      meltRatioAfterWipe: Math.round((st?.meltRatio ?? 0) * 1000) / 1000,
      meltRatioAfterDwell: null,
      dwellTested: false,
    };
  }

  const y = Math.round(height * 0.5);
  await page.mouse.move(Math.round(width * 0.34), y);
  await page.mouse.down();
  await page.mouse.move(Math.round(width * 0.66), y, { steps: 20 });
  await page.mouse.up();
  await page.waitForTimeout(180);

  const afterWipeState = await page.evaluate(() => window.__SIGNAL_ZERO__?.getState());
  const meltRatioAfterWipe =
    Math.round((afterWipeState?.meltRatio ?? 0) * 1000) / 1000;

  if (device.key === 'desktop') {
    // 1.3s+ hover dwell crack test over center frosted pane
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

async function performMobileTouchSwipe(page, context, device) {
  const { width, height } = device.contextOptions.viewport;
  const cdp = await context.newCDPSession(page);
  const x = Math.round(width * 0.5);
  const startY = Math.round(height * 0.75);
  const endY = Math.round(height * 0.28);

  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x, y: startY, id: 1 }],
  });
  const steps = 12;
  for (let i = 1; i <= steps; i++) {
    const y = Math.round(startY + ((endY - startY) * i) / steps);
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
  await page.waitForTimeout(450);

  const state = await page.evaluate(() => window.__SIGNAL_ZERO__?.getState());
  return Math.round((state?.progress ?? 0) * 10000) / 10000;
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
  const page = await context.newPage();
  const videoHandle = page.video();

  const deviceReport = {
    label: device.label,
    viewport: device.contextOptions.viewport,
    webglRenderer: 'unknown',
    isSoftwareRenderer: false,
    fps: 0,
    engineFps: 0,
    dpr: 1,
    typography: null,
    frostWipe: null,
    mobileSwipeProgress: null,
    beats: {},
    daylightSwitch: null,
    vinyldeckHero: null,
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
    await page.waitForTimeout(650);
    await page.evaluate(() => document.fonts?.ready);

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

    // 1. Beat 01: Frost Gate + Pointer Wipe + Desktop 1.3s Dwell Crack Test
    deviceReport.frostWipe = await performStage1WipeAndDwell(page, context, device);
    const px01 = await inspectCanvasPixels(page);
    const layout01 = await evaluateDomLayout(page);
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
      deviceReport.mobileSwipeProgress = await performMobileTouchSwipe(page, context, device);
    }

    // Move pointer off central hand before Stage 1->2 & Stage 2 clean refraction captures
    await page.mouse.move(140, 140);
    await page.waitForTimeout(180);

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

    // 9. Beat 05c: VinylDeck hero platter framing + Diegetic Inspector (Desktop only)
    if (device.key === 'desktop') {
      const vinylBtn = page.locator('[data-landmark-id="vinyldeck"]');
      await vinylBtn.waitFor({ state: 'visible', timeout: 5000 });
      await vinylBtn.click();
      await page.waitForTimeout(950);

      const dialog = page.locator('[role="dialog"]');
      const visible = await dialog.isVisible();
      const text = visible ? await dialog.innerText() : '';
      const selectedId = await page.evaluate(
        () => window.__SIGNAL_ZERO__?.getState()?.selectedProjectId ?? null
      );
      const hasToy = (await dialog.locator('[data-trigger-toy="vinyldeck"]').count()) > 0;
      const hasGithub =
        (await dialog.locator('a[href="https://github.com/ItsRudraksh/vinyldeck"]').count()) >
        0;
      const hasLive =
        (await dialog.locator('a[href="https://vinyldeck.netlify.app/"]').count()) > 0;

      const inspectorBoundsClean = await page.evaluate(() => {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const el = document.querySelector('[role="dialog"]');
        if (!el) return false;
        const r = el.getBoundingClientRect();
        return r.left >= 0 && r.top >= 0 && r.right <= vw && r.bottom <= vh;
      });

      const shotVinyl = path.join(SCREENSHOTS_DIR, 'desktop_05c_vinyldeck_hero.png');
      await page.screenshot({ path: shotVinyl, fullPage: false });
      deviceReport.screenshots.push(shotVinyl);

      await page.locator('button[aria-label="Close inspector"]').click();
      await page.waitForTimeout(450);
      const selectedAfterClose = await page.evaluate(
        () => window.__SIGNAL_ZERO__?.getState()?.selectedProjectId ?? null
      );

      deviceReport.vinyldeckHero = {
        visible,
        selectedId,
        hasToy,
        hasGithub,
        hasLive,
        inspectorBoundsClean,
        closedCleanly: selectedAfterClose === null,
        screenshot: shotVinyl,
        ok:
          visible &&
          selectedId === 'vinyldeck' &&
          text.includes('VinylDeck') &&
          hasToy &&
          hasGithub &&
          hasLive &&
          inspectorBoundsClean &&
          selectedAfterClose === null,
      };
    }

    // 10. Beat 06: Open Frequency Contact Card (t = 0.96)
    await captureBeat('06_open_frequency', 0.96, 1050, { checkOpenFrequency: true });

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

    report.aiSlopHits = Array.from(new Set(report.aiSlopHits));

    const devList = Object.values(report.devices);
    const desktop = report.devices.desktop;
    const s24 = report.devices.s24;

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
      openFrequencyNoClip: devList.every(
        (d) => d.beats['06_open_frequency']?.layout?.openFrequency?.ok
      ),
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
}

await main();
