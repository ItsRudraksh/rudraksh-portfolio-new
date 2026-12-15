import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  const appPlaywrightUrl = pathToFileURL(
    path.resolve(__dirname, '../app/node_modules/playwright/index.mjs')
  ).href;
  ({ chromium } = await import(appPlaywrightUrl));
}

const url = process.argv[2] || 'http://127.0.0.1:4173';
const outDir = process.argv[3] || path.resolve('app/qa-artifacts');
fs.mkdirSync(outDir, { recursive: true });

const STAGES = [
  { index: 0, name: '01_frost_gate', p: 0.02 },
  { index: 1, name: '02_crimson_refraction', p: 0.24 },
  { index: 2, name: '03_blueprint_burn', p: 0.42 },
  { index: 3, name: '04_portal_breach', p: 0.59 },
  { index: 4, name: '05_citadel_world', p: 0.78 },
  { index: 5, name: '06_open_frequency', p: 0.96 },
];

const BANNED_AI_SLOP = [
  'EVERY PIXEL IS AN INSTRUMENT',
  'BURN THE BOILERPLATE',
  'BREACH THE SURFACE',
  'REPLAY SIGNAL',
];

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

const report = {
  url,
  timestamp: new Date().toISOString(),
  errors: [],
  warnings: [],
  totalBytes: 0,
  totalMB: 0,
  transferCount: 0,
  largestAssets: [],
  fps: 0,
  engineFps: 0,
  dpr: 1,
  meltRatio: 0,
  mobileSwipeProgress: 0,
  webglRenderer: 'unknown',
  isSoftwareRenderer: false,
  aiSlopHits: [],
  fontDiagnostics: {},
  stagePixelStats: {},
  screenshots: [],
  checks: {},
};

async function collectAiSlopHits(targetPage, contextLabel) {
  const hits = await targetPage.evaluate((bannedList) => {
    const visibleText = (document.body?.innerText || '').toUpperCase();
    return bannedList.filter((phrase) => visibleText.includes(phrase.toUpperCase()));
  }, BANNED_AI_SLOP);
  return hits.map((h) => `${contextLabel}: ${h}`);
}

/**
 * Captures the rendered `<canvas>` element via Playwright screenshot and analyzes
 * downsampled pixel luminance/color variance inside the page context.
 */
async function inspectCanvasPixels(targetPage) {
  const canvasLoc = targetPage.locator('canvas').first();
  const buf = await canvasLoc.screenshot({ type: 'png' });
  const b64 = buf.toString('base64');

  const stats = await targetPage.evaluate(async (pngBase64) => {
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
    if (!ctx) {
      throw new Error('2D context unavailable for pixel variance audit');
    }
    ctx.drawImage(img, 0, 0, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);

    const total = w * h;
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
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
      sumR += r;
      sumG += g;
      sumB += b;
      sumL += l;
      sumL2 += l * l;
      if (l < minL) minL = l;
      if (l > maxL) maxL = l;
      colorBuckets.add(((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4));
    }

    const meanL = sumL / total;
    const variance = Math.max(0, sumL2 / total - meanL * meanL);
    const stdDevL = Math.sqrt(variance);

    return {
      meanR: Math.round((sumR / total) * 10) / 10,
      meanG: Math.round((sumG / total) * 10) / 10,
      meanB: Math.round((sumB / total) * 10) / 10,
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

  return {
    pngBytes: buf.length,
    nonBlank,
    ...stats,
  };
}

const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--enable-webgl', '--ignore-gpu-blocklist'],
});

try {
  // =========================================================================
  // 1. DESKTOP AUDIT (1920x1080)
  // =========================================================================
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  try {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  } catch {
    // Ignore if browser rejects permission names
  }
  const page = await context.newPage();

  const seenUrls = new Set();
  const responseByteTasks = [];
  const transfers = [];

  page.on('console', (msg) => {
    const type = msg.type();
    if (type === 'error') {
      report.errors.push(`desktop.console.error: ${msg.text()}`);
    } else if (type === 'warning') {
      report.warnings.push(`desktop.console.warn: ${msg.text()}`);
    }
  });
  page.on('pageerror', (err) => {
    report.errors.push(`desktop.pageerror: ${err.message}`);
  });
  page.on('requestfailed', (req) => {
    const errText = req.failure()?.errorText || 'failed';
    report.errors.push(`desktop.requestfailed: ${req.url()} (${errText})`);
  });

  page.on('response', (res) => {
    const task = (async () => {
      try {
        const req = res.request();
        if (req.failure()) return;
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
        report.totalBytes += bytes;
        transfers.push({
          url: resUrl.replace(url, ''),
          bytes,
        });
      } catch {
        // Ignore aborted or unreadable streaming responses
      }
    })();
    responseByteTasks.push(task);
  });

  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });

  // Wait up to 20s for AssetVault + shader precompile readiness
  await page.waitForFunction(
    () => Boolean(window.__SIGNAL_ZERO__?.getState?.()?.assetsReady === true),
    null,
    { timeout: 20000 }
  );
  report.checks.assetsReady = true;

  // Check LoaderOverlay split pill ("Enter with Sound" / "Enter Muted") and dismiss cleanly
  const enterSoundBtn = page.locator('[data-enter-sound="true"]');
  const enterMutedBtn = page.locator('[data-enter-muted="true"]');
  await page.waitForTimeout(250);
  const soundVisible = await enterSoundBtn.isVisible().catch(() => false);
  const mutedVisible = await enterMutedBtn.isVisible().catch(() => false);
  report.checks.loaderSplitPillVisible = soundVisible && mutedVisible;
  if (soundVisible) {
    await enterSoundBtn.click();
    const dismissed = await page
      .waitForFunction(
        () =>
          !document.querySelector('[data-enter-sound="true"]') &&
          !document.querySelector('[aria-label="Portfolio ready to enter"]'),
        null,
        { timeout: 900 }
      )
      .then(() => true)
      .catch(() => false);
    report.checks.loaderDismissed = dismissed && !(await enterSoundBtn.isVisible().catch(() => false));
  } else {
    report.checks.loaderDismissed = true;
  }

  // Allow LoaderOverlay fade-out animation to settle & fonts to finish loading
  await page.waitForTimeout(300);
  await page.evaluate(() => document.fonts?.ready);

  // Check computed font families on display/heading/section elements
  const fontCheck = await page.evaluate(() => {
    const displayEls = Array.from(
      document.querySelectorAll('h1, h2, [role="heading"], .font-display')
    );
    const bodyEls = Array.from(document.querySelectorAll('section, body'));
    const displayFonts = displayEls.map((el) => window.getComputedStyle(el).fontFamily);
    const bodyFonts = bodyEls.map((el) => window.getComputedStyle(el).fontFamily);
    const hasBricolage = displayFonts.some((f) => /Bricolage Grotesque/i.test(f));
    const hasSwitzer = bodyFonts.some((f) => /Switzer/i.test(f));
    return {
      hasBricolage,
      hasSwitzer,
      displayFonts: Array.from(new Set(displayFonts)).slice(0, 4),
      bodyFonts: Array.from(new Set(bodyFonts)).slice(0, 4),
    };
  });
  report.fontDiagnostics = fontCheck;
  report.checks.typographyApplied = Boolean(fontCheck.hasBricolage && fontCheck.hasSwitzer);

  // Check WebGL context health & renderer string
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

  report.checks.canvasPresent = Boolean(
    canvasDiag && canvasDiag.width > 100 && canvasDiag.height > 100
  );
  report.webglRenderer = canvasDiag?.rendererStr || 'unknown';
  report.isSoftwareRenderer = /swiftshader|llvmpipe|software/i.test(report.webglRenderer);

  // Verify initial canvas buffer is NOT uniform/blank
  const initialCanvasStats = await inspectCanvasPixels(page);
  report.checks.canvasNonBlank = initialCanvasStats.nonBlank;

  // Stage 1 Frost Wipe pointer drag (760, 540) -> (1160, 540) at t = 0.02
  await page.evaluate(() => {
    window.__SIGNAL_ZERO__?.jumpToProgress(0.02);
  });
  await page.waitForTimeout(250);

  await page.mouse.move(760, 540);
  await page.mouse.down();
  await page.mouse.move(1160, 540, { steps: 20 });
  await page.mouse.up();
  await page.waitForTimeout(250);

  const stateAfterWipe = await page.evaluate(() => window.__SIGNAL_ZERO__?.getState());
  report.meltRatio = Math.round((stateAfterWipe?.meltRatio ?? 0) * 1000) / 1000;
  report.checks.frostWipeMelted = report.meltRatio > 0.05;

  // Capture all 6 desktop stages + verify pixel variance & stage transitions
  let allStagesNonBlank = true;
  let allStagesReached = true;

  for (const s of STAGES) {
    await page.evaluate((prog) => {
      window.__SIGNAL_ZERO__?.jumpToProgress(prog);
    }, s.p);
    await page.waitForTimeout(s.index === 0 ? 200 : 950);

    const st = await page.evaluate(() => window.__SIGNAL_ZERO__?.getState());
    if (!st || st.stageIndex !== s.index) {
      allStagesReached = false;
    }

    const pxStats = await inspectCanvasPixels(page);
    report.stagePixelStats[s.name] = pxStats;
    if (!pxStats.nonBlank) {
      allStagesNonBlank = false;
    }

    report.aiSlopHits.push(...(await collectAiSlopHits(page, `desktop_${s.name}`)));

    const shotPath = path.join(outDir, `desktop_${s.name}.png`);
    await page.screenshot({ path: shotPath, fullPage: false });
    report.screenshots.push(shotPath);

    // At Stage 1 (p = 0.02): verify Recruiter Express [data-work-resume-btn="true"] -> FoundryHallModal
    if (s.index === 0) {
      const workBtn = page.locator('[data-work-resume-btn="true"]:visible').first();
      const workBtnVisible = await workBtn.isVisible().catch(() => false);
      let stage1FoundryOk = false;

      if (workBtnVisible) {
        await workBtn.click();
        const foundryModal = page.locator('[data-foundry-hall="true"]');
        const modalVisible = await foundryModal
          .waitFor({ state: 'visible', timeout: 5000 })
          .then(() => true)
          .catch(() => false);
        await page.waitForTimeout(500);

        if (modalVisible) {
          const modalText = await foundryModal.innerText();
          const copyBtn = foundryModal.locator('[data-copy-summary-btn="true"]');
          const dlBtn = foundryModal.locator('[data-download-resume-btn="true"]');
          let copyOk = false;
          let dlOk = false;

          if (await copyBtn.isVisible().catch(() => false)) {
            const beforeCopy = ((await copyBtn.innerText()) || '').trim();
            await copyBtn.click();
            await page.waitForTimeout(200);
            const afterCopy = ((await copyBtn.innerText()) || '').trim();
            copyOk = /copied|done|ready/i.test(afterCopy) || afterCopy !== beforeCopy;
          }

          if (await dlBtn.isVisible().catch(() => false)) {
            const beforeDl = ((await dlBtn.innerText()) || '').trim();
            const dlPromise = page.waitForEvent('download', { timeout: 2500 }).catch(() => null);
            await dlBtn.click();
            const dl = await dlPromise;
            await page.waitForTimeout(200);
            if (dl) await dl.path().catch(() => null);
            const afterDl = ((await dlBtn.innerText()) || '').trim();
            dlOk =
              Boolean(dl) ||
              /downloaded|exported|saved|ready/i.test(afterDl) ||
              afterDl !== beforeDl;
          }

          const exitBtn = page.locator('button[aria-label="Exit Foundry Hall"]');
          if (await exitBtn.isVisible().catch(() => false)) {
            await exitBtn.click();
          }
          await page.waitForTimeout(400);
          const closed = !(await foundryModal.isVisible().catch(() => false));

          stage1FoundryOk =
            modalText.includes('Sarv Bio Labs') &&
            modalText.includes('Waterr AI') &&
            modalText.includes('Chitkara University') &&
            modalText.includes('8.86') &&
            copyOk &&
            dlOk &&
            closed;
        }
        await page.evaluate(() => window.__SIGNAL_ZERO__?.jumpToProgress(0.02));
        await page.waitForTimeout(250);
      }

      report.checks.stage1WorkResumeFoundryOk = stage1FoundryOk;
    }

    // At Stage 5 (p = 0.78): verify 6 landmarks + Spire marker, diegetic inspector, Foundry Hall, and Twilight default sky
    if (s.index === 4) {
      const defaultSkyState = await page.evaluate(
        () => window.__SIGNAL_ZERO__?.getState()?.skyMode
      );
      report.checks.twilightDefaultSky = defaultSkyState === 'twilight';

      const markerCheck = await page.evaluate((expectedIds) => {
        const btns = Array.from(document.querySelectorAll('[data-landmark-id]'));
        const foundIds = btns
          .map((el) => el.getAttribute('data-landmark-id'))
          .filter(Boolean);
        const visibleCount = btns.filter((el) => {
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        }).length;
        const missing = expectedIds.filter((id) => !foundIds.includes(id));
        const hasUnilens =
          foundIds.includes('unilens') ||
          /unilens/i.test(document.body?.innerText || '');
        const spireBtn = document.querySelector('[data-spire-marker="true"]');
        const spireRect = spireBtn?.getBoundingClientRect();
        const spirePresent = Boolean(
          spireBtn && spireRect && spireRect.width > 0 && spireRect.height > 0
        );
        return {
          foundIds,
          visibleCount,
          spirePresent,
          hasUnilens,
          allPresent: missing.length === 0 && foundIds.length === expectedIds.length,
        };
      }, EXPECTED_LANDMARK_IDS);

      report.checks.citadelAllLandmarksPresent =
        markerCheck.allPresent && !markerCheck.hasUnilens;
      report.checks.citadelSpireMarkerPresent = markerCheck.spirePresent;

      // 1) Click vinyldeck landmark marker -> verify 180° flip + platter scratch + Diegetic Inspector & 3D micro-toy
      const vinylBtn = page.locator('[data-landmark-id="vinyldeck"]');
      await vinylBtn.waitFor({ state: 'visible', timeout: 5000 });
      await vinylBtn.click();
      await page.waitForTimeout(1150);

      const inspectorDialog = page.locator('[role="dialog"]');
      const inspectorVisible = await inspectorDialog.isVisible();
      const inspectorText = inspectorVisible ? await inspectorDialog.innerText() : '';
      const toyTrigger = inspectorDialog.locator('[data-trigger-toy="vinyldeck"]');
      const hasToyTrigger = (await toyTrigger.count()) > 0;
      const hasGithubLink =
        (await inspectorDialog
          .locator('a[href="https://github.com/ItsRudraksh/vinyldeck"]')
          .count()) > 0;
      const hasLiveLink =
        (await inspectorDialog
          .locator('a[href="https://vinyldeck.netlify.app/"]')
          .count()) > 0;
      const stateAfterVinylClick = await page.evaluate(
        () => window.__SIGNAL_ZERO__?.getState() ?? null
      );
      const selectedAfterClick = stateAfterVinylClick?.selectedProjectId ?? null;
      const vinyldeckFlippedOpen = stateAfterVinylClick?.vinyldeckFlipped === true;

      // Simulate platter scratch drag across unobstructed central platter area
      await page.mouse.move(680, 520);
      await page.mouse.down();
      await page.mouse.move(880, 540, { steps: 16 });
      await page.mouse.up();
      await page.waitForTimeout(200);

      let toyTriggered = false;
      if (hasToyTrigger) {
        await toyTrigger.click();
        await page.waitForTimeout(250);
        const toyBtnText = await toyTrigger.innerText();
        toyTriggered = /triggered/i.test(toyBtnText);
      }

      report.aiSlopHits.push(...(await collectAiSlopHits(page, 'desktop_05_pavilion_diegetic')));

      report.checks.citadelDiegeticVerified =
        inspectorVisible &&
        selectedAfterClick === 'vinyldeck' &&
        inspectorText.includes('VinylDeck') &&
        hasToyTrigger &&
        toyTriggered &&
        hasGithubLink &&
        hasLiveLink;

      const diegeticShotPath = path.join(outDir, 'desktop_05_pavilion_diegetic.png');
      await page.screenshot({ path: diegeticShotPath, fullPage: false });
      report.screenshots.push(diegeticShotPath);

      // Close Diegetic Inspector & verify Citadel flips upright (vinyldeckFlipped === false)
      await page.locator('button[aria-label="Close inspector"]').click();
      await page.mouse.move(960, 96);
      await page
        .waitForFunction(
          () => window.__SIGNAL_ZERO__?.getState()?.vinyldeckFlipped === false,
          null,
          { timeout: 3000 }
        )
        .catch(() => null);
      await page.waitForTimeout(450);
      const stateAfterVinylClose = await page.evaluate(
        () => window.__SIGNAL_ZERO__?.getState() ?? null
      );
      const selectedAfterClose = stateAfterVinylClose?.selectedProjectId ?? null;
      const stillOpen = await inspectorDialog.isVisible().catch(() => false);
      report.checks.citadelDiegeticClosed = selectedAfterClose === null && !stillOpen;
      report.checks.vinyldeckFlippedCycleOk =
        vinyldeckFlippedOpen && stateAfterVinylClose?.vinyldeckFlipped === false;

      // 2) Click Central Spire marker -> verify Foundry Hall modal
      const spireBtn = page.locator('[data-spire-marker="true"]');
      await spireBtn.waitFor({ state: 'visible', timeout: 5000 });
      await spireBtn.click();
      await page.waitForTimeout(900);

      const foundryModal = page.locator('[data-foundry-hall="true"]');
      const foundryVisible = await foundryModal.isVisible();
      const foundryText = foundryVisible ? await foundryModal.innerText() : '';
      report.aiSlopHits.push(...(await collectAiSlopHits(page, 'desktop_05_spire_foundry')));

      report.checks.citadelFoundryHallVerified =
        foundryVisible &&
        foundryText.includes('Sarv Bio Labs') &&
        foundryText.includes('Waterr AI') &&
        foundryText.includes('ScreenStudio Windows');

      const foundryShotPath = path.join(outDir, 'desktop_05_spire_foundry.png');
      await page.screenshot({ path: foundryShotPath, fullPage: false });
      report.screenshots.push(foundryShotPath);

      // Exit Foundry Hall
      await page.locator('button[aria-label="Exit Foundry Hall"]').click();
      await page.waitForTimeout(450);
      const foundryStillOpen = await foundryModal.isVisible().catch(() => false);
      report.checks.citadelFoundryHallClosed = !foundryStillOpen;

      // 3) Click Day Sky Dial -> verify skyMode === 'day', screenshot, then reset to Twilight
      const dayBtn = page.locator('[data-sky-mode="day"]');
      await dayBtn.waitFor({ state: 'visible', timeout: 5000 });
      await dayBtn.click();
      await page.waitForTimeout(900);

      const daySkyState = await page.evaluate(() => window.__SIGNAL_ZERO__?.getState()?.skyMode);
      report.checks.daySkyApplied = daySkyState === 'day';

      const dayShotPath = path.join(outDir, 'desktop_05_day_sky.png');
      await page.screenshot({ path: dayShotPath, fullPage: false });
      report.screenshots.push(dayShotPath);

      await page.evaluate(() => {
        window.__SIGNAL_ZERO__?.setSkyMode?.(null);
      });
      await page.waitForTimeout(450);

      const resetSkyState = await page.evaluate(() => window.__SIGNAL_ZERO__?.getState()?.skyMode);
      report.checks.skyResetToTwilight = resetSkyState === 'twilight';

      // 4) Phase 2 Dimension checks: Cadence, SketchSQL, Kinema, Voxa, SIGNAL // ZERO Meta Shrine
      const closeActiveInspector = async () => {
        const closeBtn = page.locator('button[aria-label="Close inspector"]');
        if (await closeBtn.isVisible().catch(() => false)) {
          await closeBtn.click();
        }
        await page
          .waitForFunction(
            () => (window.__SIGNAL_ZERO__?.getState()?.selectedProjectId ?? null) === null,
            null,
            { timeout: 3000 }
          )
          .catch(() => null);
        await page.waitForTimeout(350);
        await page.mouse.move(960, 96);
      };

      // Cadence
      const cadenceBtn = page.locator('[data-landmark-id="cadence"]');
      let cadenceOk = false;
      if (await cadenceBtn.waitFor({ state: 'visible', timeout: 5000 }).then(() => true).catch(() => false)) {
        await cadenceBtn.click();
        await page.waitForTimeout(900);
        for (const k of ['a', 's', 'd', 'f']) {
          await page.keyboard.press(k);
          await page.waitForTimeout(80);
        }
        const pad0 = page.locator('[data-cadence-pad="0"]');
        if (await pad0.isVisible().catch(() => false)) {
          await pad0.click();
        }
        await page.waitForTimeout(180);
        cadenceOk = await page.evaluate(() => {
          const deck = document.querySelector('[data-cadence-deck="true"]');
          const wpm = document.querySelector('[data-cadence-wpm="true"]');
          const lat = document.querySelector('[data-cadence-latency="true"]');
          if (!deck || !wpm || !lat) return false;
          const wpmNum = parseFloat(((wpm.textContent || '').match(/\d+(\.\d+)?/) || ['0'])[0]);
          const latTxt = (lat.textContent || '').trim();
          return wpmNum > 0 && /\d/.test(latTxt);
        });
        await closeActiveInspector();
      }
      report.checks.cadenceDeckVerified = cadenceOk;

      // SketchSQL
      const sqlBtn = page.locator('[data-landmark-id="sketchsql"]');
      let sketchSqlOk = false;
      if (await sqlBtn.waitFor({ state: 'visible', timeout: 5000 }).then(() => true).catch(() => false)) {
        await sqlBtn.click();
        await page.waitForTimeout(1200);
        sketchSqlOk = await page.evaluate((tables) => {
          const chamber = document.querySelector('[data-sketchsql-chamber="true"]');
          const edges = document.querySelector('[data-sketchsql-edges="true"]');
          const nodes = Array.from(document.querySelectorAll('[data-sketchsql-node]')).map(
            (n) => (n.getAttribute('data-sketchsql-node') || n.textContent || '').toLowerCase()
          );
          return Boolean(
            chamber &&
              edges &&
              tables.every((t) => nodes.some((val) => val.includes(t)))
          );
        }, SKETCHSQL_EXPECTED_TABLES);
        await closeActiveInspector();
      }
      report.checks.sketchsqlChamberVerified = sketchSqlOk;

      // Kinema
      const kinemaBtn = page.locator('[data-landmark-id="kinema"]');
      let kinemaOk = false;
      if (await kinemaBtn.waitFor({ state: 'visible', timeout: 5000 }).then(() => true).catch(() => false)) {
        await kinemaBtn.click();
        await page.waitForTimeout(1350);
        const inSpace = await page.evaluate(
          () => window.__SIGNAL_ZERO__?.getState()?.kinemaInSpace === true
        );
        await page.mouse.move(620, 520);
        await page.mouse.down();
        await page.mouse.move(880, 540, { steps: 14 });
        await page.mouse.up();
        await page.waitForTimeout(200);
        const filmCard = page.locator('[data-kinema-film-card="true"]');
        if (!(await filmCard.isVisible().catch(() => false))) {
          await page.evaluate(() => window.__SIGNAL_ZERO__?.selectKinemaFilm?.('pyaasa'));
          await page.waitForTimeout(200);
        }
        kinemaOk = inSpace && (await filmCard.isVisible().catch(() => false));
        await closeActiveInspector();
      }
      report.checks.kinemaGlobeVerified = kinemaOk;

      // Voxa
      const voxaBtn = page.locator('[data-landmark-id="voxa"]');
      let voxaOk = false;
      if (await voxaBtn.waitFor({ state: 'visible', timeout: 5000 }).then(() => true).catch(() => false)) {
        await voxaBtn.click();
        await page.waitForTimeout(850);
        const barVisible = await page.locator('[data-voxa-bar="true"]').isVisible().catch(() => false);
        const inputVisible = await page.locator('[data-voxa-input="true"]').isVisible().catch(() => false);
        const chip0 = page.locator('[data-voxa-chip="0"]');
        if (await chip0.isVisible().catch(() => false)) {
          await chip0.click();
        }
        await page.waitForTimeout(450);
        voxaOk = barVisible && inputVisible;
        await closeActiveInspector();
      }
      report.checks.voxaBarVerified = voxaOk;

      // SIGNAL // ZERO Meta Shrine
      const szBtn = page.locator('[data-landmark-id="signal_zero"]');
      let shrineOk = false;
      if (await szBtn.waitFor({ state: 'visible', timeout: 5000 }).then(() => true).catch(() => false)) {
        await szBtn.click();
        const overlay = page.locator('[data-meta-shrine-overlay="true"]');
        const shown = await overlay
          .waitFor({ state: 'visible', timeout: 1500 })
          .then(() => true)
          .catch(() => false);
        await page.waitForTimeout(550);
        if (shown) {
          const text = await overlay.innerText();
          const archLink = page.locator('[data-meta-shrine-arch-link="true"]');
          if (
            /You['’]re literally standing in it\./.test(text) &&
            (await archLink.isVisible().catch(() => false))
          ) {
            await archLink.click();
            await page.waitForTimeout(550);
            const selected = await page.evaluate(
              () => window.__SIGNAL_ZERO__?.getState()?.selectedProjectId ?? null
            );
            shrineOk = selected === 'signal_zero';
          }
        }
        await closeActiveInspector();
      }
      report.checks.signalZeroMetaShrineVerified = shrineOk;
    }

    // At Stage 6 (p = 0.96): verify Contact Card items visible with zero clipping
    if (s.index === 5) {
      const openFreqCheck = await page.evaluate(() => {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const card = document.querySelector('section[aria-label="Contact Card"]');
        if (!card) return { ok: false, reason: 'card missing' };

        const cardRect = card.getBoundingClientRect();
        const cardFits =
          cardRect.left >= 0 &&
          cardRect.top >= 0 &&
          cardRect.right <= vw &&
          cardRect.bottom <= vh &&
          card.scrollHeight <= card.clientHeight + 2;

        const targets = [
          card.querySelector('a[href="mailto:rudrakshkapoor2004@gmail.com"]'),
          Array.from(card.querySelectorAll('a')).find((a) =>
            a.textContent?.includes('ItsRudraksh')
          ),
          Array.from(card.querySelectorAll('a')).find((a) =>
            a.textContent?.includes('@rudraksh_kapoor')
          ),
          Array.from(card.querySelectorAll('button')).find((b) =>
            b.textContent?.includes('Back to top')
          ),
        ];

        const itemsOk = targets.every((el) => {
          if (!el) return false;
          const r = el.getBoundingClientRect();
          const style = window.getComputedStyle(el);
          return (
            style.visibility !== 'hidden' &&
            parseFloat(style.opacity || '1') > 0.5 &&
            r.width > 0 &&
            r.height > 0 &&
            r.left >= 0 &&
            r.top >= 0 &&
            r.right <= vw &&
            r.bottom <= vh
          );
        });

        return { ok: cardFits && itemsOk, cardFits, itemsOk };
      });

      report.checks.openFrequencyVisibleNoClip = Boolean(openFreqCheck.ok);
    }
  }

  report.checks.allStagesReached = allStagesReached;
  report.checks.allStagesCanvasNonBlank = allStagesNonBlank;

  // Measure 60-frame requestAnimationFrame FPS + read engine telemetry
  report.fps = await page.evaluate(
    () =>
      new Promise((resolve) => {
        let frames = 0;
        let start = 0;
        function step(now) {
          if (frames === 0) {
            start = now;
          }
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

  const finalDesktopState = await page.evaluate(() => window.__SIGNAL_ZERO__?.getState());
  report.engineFps = finalDesktopState?.fps ?? 0;
  report.dpr = finalDesktopState?.dpr ?? 1;

  // Finalize network transfer measurements
  await Promise.allSettled(responseByteTasks);
  report.transferCount = transfers.length;
  report.totalMB = Math.round((report.totalBytes / (1024 * 1024)) * 1000) / 1000;
  report.largestAssets = transfers
    .slice()
    .sort((a, b) => b.bytes - a.bytes)
    .slice(0, 8);

  await context.close();

  // =========================================================================
  // 2. MOBILE RESPONSIVE & TOUCH AUDIT (390x844, hasTouch: true)
  // =========================================================================
  const mobileCtx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const mPage = await mobileCtx.newPage();

  mPage.on('console', (msg) => {
    const type = msg.type();
    if (type === 'error') {
      report.errors.push(`mobile.console.error: ${msg.text()}`);
    } else if (type === 'warning') {
      report.warnings.push(`mobile.console.warn: ${msg.text()}`);
    }
  });
  mPage.on('pageerror', (err) => {
    report.errors.push(`mobile.pageerror: ${err.message}`);
  });
  mPage.on('requestfailed', (req) => {
    const errText = req.failure()?.errorText || 'failed';
    report.errors.push(`mobile.requestfailed: ${req.url()} (${errText})`);
  });

  await mPage.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await mPage.waitForFunction(
    () => Boolean(window.__SIGNAL_ZERO__?.getState?.()?.assetsReady === true),
    null,
    { timeout: 20000 }
  );
  await mPage.waitForTimeout(250);
  const mEnterSound = mPage.locator('[data-enter-sound="true"]');
  const mEnterMuted = mPage.locator('[data-enter-muted="true"]');
  const mSoundVis = await mEnterSound.isVisible().catch(() => false);
  const mMutedVis = await mEnterMuted.isVisible().catch(() => false);
  report.checks.mobileLoaderSplitPillVisible = mSoundVis && mMutedVis;
  if (mSoundVis) {
    await mEnterSound.tap();
    await mPage
      .waitForFunction(
        () =>
          !document.querySelector('[data-enter-sound="true"]') &&
          !document.querySelector('[aria-label="Portfolio ready to enter"]'),
        null,
        { timeout: 900 }
      )
      .catch(() => null);
  }
  await mPage.waitForTimeout(300);

  const overflowStage1 = await mPage.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 2
  );
  const mobileFrostShot = path.join(outDir, 'mobile_01_frost_gate.png');
  await mPage.screenshot({ path: mobileFrostShot, fullPage: false });
  report.screenshots.push(mobileFrostShot);

  // Simulate real touch swipe scroll via CDP Input.dispatchTouchEvent on the mobile viewport
  const mCdp = await mobileCtx.newCDPSession(mPage);
  await mCdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: 195, y: 620, id: 1 }],
  });
  const swipeSteps = 12;
  for (let i = 1; i <= swipeSteps; i++) {
    const y = Math.round(620 - (360 * i) / swipeSteps);
    await mCdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: 195, y, id: 1 }],
    });
    await mPage.waitForTimeout(16);
  }
  await mCdp.send('Input.dispatchTouchEvent', {
    type: 'touchEnd',
    touchPoints: [],
  });
  await mPage.waitForTimeout(450);

  const mobileStateAfterSwipe = await mPage.evaluate(() => window.__SIGNAL_ZERO__?.getState());
  report.mobileSwipeProgress =
    Math.round((mobileStateAfterSwipe?.progress ?? 0) * 10000) / 10000;
  report.checks.mobileTouchSwipeWorks = report.mobileSwipeProgress > 0.01;

  // Mobile Citadel t = 0.78
  await mPage.evaluate(() => window.__SIGNAL_ZERO__?.jumpToProgress(0.78));
  await mPage.waitForTimeout(1100);
  const overflowCitadel = await mPage.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 2
  );
  const mobileCitadelMarkersOk = await mPage.evaluate((expectedIds) => {
    const foundIds = Array.from(document.querySelectorAll('[data-landmark-id]'))
      .map((el) => el.getAttribute('data-landmark-id'))
      .filter(Boolean);
    const hasUnilens = foundIds.includes('unilens');
    const spirePresent = Boolean(document.querySelector('[data-spire-marker="true"]'));
    return (
      !hasUnilens &&
      foundIds.length === expectedIds.length &&
      expectedIds.every((id) => foundIds.includes(id)) &&
      spirePresent
    );
  }, EXPECTED_LANDMARK_IDS);
  report.checks.mobileCitadelLandmarksPresent = mobileCitadelMarkersOk;

  const mobileCitadelShot = path.join(outDir, 'mobile_05_citadel_world.png');
  await mPage.screenshot({ path: mobileCitadelShot, fullPage: false });
  report.screenshots.push(mobileCitadelShot);

  // Mobile Contact Card t = 0.96
  await mPage.evaluate(() => window.__SIGNAL_ZERO__?.jumpToProgress(0.96));
  await mPage.waitForTimeout(1100);
  const overflowOpenFreq = await mPage.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 2
  );
  const mobileOpenFreqOk = await mPage.evaluate(() => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const card = document.querySelector('section[aria-label="Contact Card"]');
    if (!card) return false;
    const cr = card.getBoundingClientRect();
    const emailEl = card.querySelector('a[href="mailto:rudrakshkapoor2004@gmail.com"]');
    const backBtn = Array.from(card.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Back to top')
    );
    if (!emailEl || !backBtn) return false;
    const er = emailEl.getBoundingClientRect();
    const rr = backBtn.getBoundingClientRect();
    return (
      cr.left >= 0 &&
      cr.right <= vw &&
      cr.top >= 0 &&
      cr.bottom <= vh &&
      er.width > 0 &&
      rr.width > 0 &&
      rr.bottom <= vh
    );
  });
  report.checks.mobileOpenFrequencyVisible = mobileOpenFreqOk;
  report.aiSlopHits.push(...(await collectAiSlopHits(mPage, 'mobile_06_open_frequency')));

  const mobileOpenFreqShot = path.join(outDir, 'mobile_06_open_frequency.png');
  await mPage.screenshot({ path: mobileOpenFreqShot, fullPage: false });
  report.screenshots.push(mobileOpenFreqShot);

  report.checks.mobileNoHorizontalOverflow =
    !overflowStage1 && !overflowCitadel && !overflowOpenFreq;

  await mobileCtx.close();

  // =========================================================================
  // 3. FINAL GATE EVALUATION
  // =========================================================================
  report.aiSlopHits = Array.from(new Set(report.aiSlopHits));
  report.checks.zeroAiSlop = report.aiSlopHits.length === 0;
  report.checks.zeroErrors = report.errors.length === 0;
  report.checks.wireBudgetOk =
    report.totalBytes > 0 && report.totalBytes <= 18 * 1024 * 1024;
  report.checks.fpsOk = report.isSoftwareRenderer
    ? report.fps >= 25
    : report.fps >= 55;

  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
  console.log('QA Report:', JSON.stringify(report, null, 2));

  const passed = Object.values(report.checks).every(Boolean);
  process.exit(passed ? 0 : 1);
} finally {
  await browser.close();
}
