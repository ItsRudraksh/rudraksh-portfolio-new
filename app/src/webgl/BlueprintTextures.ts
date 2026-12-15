import * as THREE from 'three';

export interface BlueprintTextureBundle {
  textures: THREE.CanvasTexture[];
  dispose: () => void;
}

function drawBlueprintGrid(ctx: CanvasRenderingContext2D, w: number, h: number, title: string, code: string) {
  // Deep charcoal-emerald blueprint paper
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#0d1714');
  grad.addColorStop(1, '#14221d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Fine technical grid
  ctx.strokeStyle = 'rgba(130, 215, 185, 0.08)';
  ctx.lineWidth = 1;
  const step = 32;
  for (let x = 0; x <= w; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let y = 0; y <= h; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }

  // Outer blueprint drafting border & registration ticks
  ctx.strokeStyle = 'rgba(165, 235, 210, 0.42)';
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, w - 36, h - 36);
  ctx.strokeStyle = 'rgba(16, 224, 128, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(24, 24, w - 48, h - 48);

  // Header metadata block
  ctx.fillStyle = 'rgba(16, 224, 128, 0.14)';
  ctx.fillRect(24, 24, w - 48, 36);
  ctx.fillStyle = '#d8f3ea';
  ctx.font = '600 15px "JetBrains Mono", monospace';
  ctx.fillText(title, 38, 47);
  ctx.fillStyle = '#10e080';
  ctx.textAlign = 'right';
  ctx.fillText(code, w - 38, 47);
  ctx.textAlign = 'left';
}

function drawSqlGraph(ctx: CanvasRenderingContext2D, w: number, h: number) {
  drawBlueprintGrid(ctx, w, h, 'SKETCHSQL // ER SCHEMA AST', 'REV-04.2');

  const drawTable = (x: number, y: number, name: string, cols: string[]) => {
    ctx.fillStyle = 'rgba(8, 20, 16, 0.85)';
    ctx.strokeStyle = 'rgba(180, 240, 220, 0.65)';
    ctx.lineWidth = 1.5;
    const bw = 180;
    const bh = 32 + cols.length * 22;
    ctx.fillRect(x, y, bw, bh);
    ctx.strokeRect(x, y, bw, bh);

    ctx.fillStyle = 'rgba(16, 224, 128, 0.22)';
    ctx.fillRect(x, y, bw, 26);
    ctx.fillStyle = '#f4f8f5';
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.fillText(name, x + 10, y + 18);

    ctx.font = '400 12px "JetBrains Mono", monospace';
    cols.forEach((c, idx) => {
      ctx.fillStyle = c.startsWith('PK') ? '#10e080' : c.startsWith('FK') ? '#ffe082' : '#9ab0a4';
      ctx.fillText(c, x + 10, y + 46 + idx * 22);
    });
  };

  drawTable(52, 92, 'SCHEMA_GRAPH', ['PK id : uuid', '   title : text', '   ast_hash : char(64)', '   created_at : ts']);
  drawTable(368, 92, 'TABLE_NODES', ['PK node_id : int4', 'FK graph_id : uuid', '   pos_xy : vec2', '   ddl_cache : jsonb']);
  drawTable(210, 290, 'FOREIGN_EDGES', ['PK edge_id : int4', 'FK src_node : int4', 'FK dst_node : int4', '   cardinality : enum']);

  // Orthogonal relational connectors
  ctx.strokeStyle = '#10e080';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(232, 138);
  ctx.lineTo(300, 138);
  ctx.lineTo(300, 162);
  ctx.lineTo(368, 162);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 224, 130, 0.75)';
  ctx.beginPath();
  ctx.moveTo(458, 212);
  ctx.lineTo(458, 355);
  ctx.lineTo(390, 355);
  ctx.stroke();

  ctx.fillStyle = 'rgba(200, 240, 225, 0.65)';
  ctx.font = '400 12px "JetBrains Mono", monospace';
  ctx.fillText('CREATE INDEX idx_graph_ast ON schema_graph USING btree (ast_hash);', 48, h - 42);
}

function drawGlslOptics(ctx: CanvasRenderingContext2D, w: number, h: number) {
  drawBlueprintGrid(ctx, w, h, 'GLSL // CHROMATIC DISPERSION', 'IOR-RGB');

  const cx = w * 0.44;
  const cy = h * 0.52;

  // Isometric prism triangle
  ctx.strokeStyle = '#e0f7ef';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 115);
  ctx.lineTo(cx - 108, cy + 85);
  ctx.lineTo(cx + 108, cy + 85);
  ctx.closePath();
  ctx.stroke();

  // Normal vector dashed line
  ctx.setLineDash([6, 5]);
  ctx.strokeStyle = 'rgba(154, 176, 164, 0.6)';
  ctx.beginPath();
  ctx.moveTo(cx - 140, cy - 60);
  ctx.lineTo(cx + 60, cy + 25);
  ctx.stroke();
  ctx.setLineDash([]);

  // Incident white ray
  ctx.strokeStyle = '#f4f8f5';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(46, cy + 35);
  ctx.lineTo(cx - 56, cy - 10);
  ctx.stroke();

  // RGB dispersed exit rays
  const rays = [
    { col: '#ff5a1f', dy: -28, label: 'R : n = 1.482' },
    { col: '#10e080', dy: 0, label: 'G : n = 1.500' },
    { col: '#38bdf8', dy: 28, label: 'B : n = 1.524' },
  ];
  ctx.font = '500 12px "JetBrains Mono", monospace';
  rays.forEach((ray) => {
    ctx.strokeStyle = ray.col;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(cx - 56, cy - 10);
    ctx.lineTo(cx + 52, cy - 6 + ray.dy * 0.35);
    ctx.lineTo(w - 54, cy + 16 + ray.dy * 1.45);
    ctx.stroke();
    ctx.fillStyle = ray.col;
    ctx.fillText(ray.label, w - 165, cy + 10 + ray.dy * 1.45);
  });

  ctx.fillStyle = '#d8f3ea';
  ctx.fillText('F = pow(1.0 - max(dot(N, V), 0.0), 3.0);', 48, h - 64);
  ctx.fillStyle = '#9ab0a4';
  ctx.fillText('uv_ch = gl_FragCoord.xy / uRes + N.xy * ca_ior;', 48, h - 42);
}

function drawRustSmtc(ctx: CanvasRenderingContext2D, w: number, h: number) {
  drawBlueprintGrid(ctx, w, h, 'VINYLDECK // RUST + WINRT SMTC', 'MEM 14MB');

  // Platter wireframe circles on left
  const px = 165;
  const py = 262;
  [105, 84, 62, 34, 12].forEach((r, idx) => {
    ctx.strokeStyle = idx === 1 ? '#10e080' : 'rgba(180, 235, 215, 0.5)';
    ctx.lineWidth = idx === 1 ? 2 : 1.2;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Tonearm schematic
  ctx.strokeStyle = '#ffe082';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(265, 130);
  ctx.lineTo(235, 240);
  ctx.lineTo(192, 290);
  ctx.stroke();

  // IPC pipeline boxes on right
  const blocks = [
    { y: 105, t: 'WINRT::SMTC_SESSION', s: 'MediaPropertiesChanged' },
    { y: 195, t: 'RUST TOKIO BRIDGE', s: 'Zero-Copy RingBuffer' },
    { y: 285, t: 'TAURI EVENT EMIT', s: '60Hz Platter Sync' },
    { y: 375, t: 'PALETTE QUANTIZER', s: 'Lab Color Extraction' },
  ];
  ctx.font = '600 13px "JetBrains Mono", monospace';
  blocks.forEach((b, i) => {
    ctx.fillStyle = 'rgba(8, 22, 17, 0.85)';
    ctx.strokeStyle = i === 1 ? '#10e080' : 'rgba(165, 235, 210, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.fillRect(320, b.y, 245, 58);
    ctx.strokeRect(320, b.y, 245, 58);
    ctx.fillStyle = '#f4f8f5';
    ctx.fillText(b.t, 336, b.y + 24);
    ctx.fillStyle = '#9ab0a4';
    ctx.font = '400 11px "JetBrains Mono", monospace';
    ctx.fillText(b.s, 336, b.y + 44);
    ctx.font = '600 13px "JetBrains Mono", monospace';

    if (i < blocks.length - 1) {
      ctx.strokeStyle = '#10e080';
      ctx.beginPath();
      ctx.moveTo(442, b.y + 58);
      ctx.lineTo(442, b.y + 90);
      ctx.stroke();
    }
  });
}

function drawSarvBatchPipeline(ctx: CanvasRenderingContext2D, w: number, h: number) {
  drawBlueprintGrid(ctx, w, h, 'SARV BIO LABS // BATCH AUDIT', 'PGSQL + JOOQ');

  const nodes = [
    { x: 48, y: 110, w: 155, title: 'BATCH QUEUE', sub: '5 Workflow States' },
    { x: 235, y: 110, w: 155, title: 'JOOQ + PGSQL', sub: 'Dry-Run Reconcile' },
    { x: 422, y: 110, w: 155, title: 'QA SIGN-OFF', sub: 'Streaming CSV Audit' },
    { x: 140, y: 245, w: 170, title: 'SPRING BOOT ERP', sub: 'ZK / REST Bridge' },
    { x: 345, y: 245, w: 195, title: 'EXPO PORTAL', sub: 'welcome.sarvbiolabs.com' },
  ];

  nodes.forEach((n) => {
    ctx.fillStyle = 'rgba(9, 22, 18, 0.88)';
    ctx.strokeStyle = 'rgba(16, 224, 128, 0.72)';
    ctx.lineWidth = 1.6;
    ctx.fillRect(n.x, n.y, n.w, 68);
    ctx.strokeRect(n.x, n.y, n.w, 68);
    ctx.fillStyle = '#f4f8f5';
    ctx.font = '600 13px "JetBrains Mono", monospace';
    ctx.fillText(n.title, n.x + 12, n.y + 28);
    ctx.fillStyle = '#9ab0a4';
    ctx.font = '400 11px "JetBrains Mono", monospace';
    ctx.fillText(n.sub, n.x + 12, n.y + 49);
  });

  // Flow connections
  ctx.strokeStyle = '#10e080';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(203, 144);
  ctx.lineTo(235, 144);
  ctx.moveTo(390, 144);
  ctx.lineTo(422, 144);
  ctx.moveTo(312, 178);
  ctx.lineTo(225, 245);
  ctx.moveTo(310, 279);
  ctx.lineTo(345, 279);
  ctx.stroke();

  // Telemetry sine graph at bottom
  ctx.strokeStyle = 'rgba(255, 224, 130, 0.8)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  for (let x = 48; x < w - 48; x += 6) {
    const t = (x - 48) / (w - 96);
    const y = 408 + Math.sin(t * Math.PI * 6) * 28 * Math.sin(t * Math.PI);
    if (x === 48) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  ctx.fillStyle = '#d8f3ea';
  ctx.font = '400 12px "JetBrains Mono", monospace';
  ctx.fillText('MYSQL -> POSTGRESQL MIGRATION // STREAMING AUDIT EXPORTS', 48, h - 42);
}

function drawCadenceAcoustics(ctx: CanvasRenderingContext2D, w: number, h: number) {
  drawBlueprintGrid(ctx, w, h, 'CADENCE // ACOUSTIC SWITCH MATRIX', '120HZ LAB');

  // 4x5 mechanical keyswitch matrix schematic (left)
  const startX = 46;
  const startY = 92;
  const cellW = 46;
  const cellH = 38;
  for (let row = 0; row < 4; row++) {
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(startX - 10, startY + row * 48 + 19);
    ctx.lineTo(startX + 4 * 56 + cellW, startY + row * 48 + 19);
    ctx.stroke();

    for (let col = 0; col < 5; col++) {
      const kx = startX + col * 56;
      const ky = startY + row * 48;
      const active = (row === 1 && col === 2) || (row === 2 && col === 3);
      ctx.fillStyle = active ? 'rgba(56, 189, 248, 0.25)' : 'rgba(8, 22, 18, 0.88)';
      ctx.strokeStyle = active ? '#38bdf8' : 'rgba(165, 235, 210, 0.55)';
      ctx.lineWidth = active ? 2 : 1.2;
      ctx.fillRect(kx, ky, cellW, cellH);
      ctx.strokeRect(kx, ky, cellW, cellH);
      ctx.fillStyle = active ? '#e0f2fe' : '#9ab0a4';
      ctx.font = '500 10px "JetBrains Mono", monospace';
      ctx.fillText(`K${row}${col}`, kx + 10, ky + 23);
    }
  }

  // Force-travel actuation curve (right)
  const gx = 356;
  const gy = 96;
  const gw = 240;
  const gh = 175;
  ctx.fillStyle = 'rgba(8, 20, 17, 0.85)';
  ctx.strokeStyle = 'rgba(165, 235, 210, 0.45)';
  ctx.fillRect(gx, gy, gw, gh);
  ctx.strokeRect(gx, gy, gw, gh);

  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(gx + 14, gy + gh - 24);
  ctx.lineTo(gx + 82, gy + 58);
  ctx.lineTo(gx + 116, gy + 92);
  ctx.lineTo(gx + 195, gy + 36);
  ctx.lineTo(gx + gw - 14, gy + 24);
  ctx.stroke();

  // Actuation marker
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = '#10e080';
  ctx.beginPath();
  ctx.moveTo(gx + 116, gy + 18);
  ctx.lineTo(gx + 116, gy + gh - 14);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#38bdf8';
  ctx.font = '600 12px "JetBrains Mono", monospace';
  ctx.fillText('TACTILE BUMP @ 2.0MM / 62G', gx + 14, gy + 24);

  // Bottom Web Audio impulse waveform
  ctx.strokeStyle = '#10e080';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  for (let x = 48; x < w - 48; x += 4) {
    const u = (x - 48) / (w - 96);
    const env = Math.exp(-u * 6.5) * Math.sin(u * 95.0);
    const y = 365 + env * 48;
    if (x === 48) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  ctx.fillStyle = '#d8f3ea';
  ctx.font = '400 12px "JetBrains Mono", monospace';
  ctx.fillText('BIQUAD RESONANT CLICK // 1.2MS LATENCY // RGB PWM BUS', 48, h - 42);
}

function drawKinemaGlobe(ctx: CanvasRenderingContext2D, w: number, h: number) {
  drawBlueprintGrid(ctx, w, h, 'KINEMA // SPHERICAL ATLAS PROJECTION', 'GEODESIC-3D');

  const cx = 198;
  const cy = 248;
  const rad = 118;

  // Outer globe circle & latitude/longitude wireframe arcs
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(cx, cy, rad, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(245, 158, 11, 0.35)';
  ctx.lineWidth = 1.1;
  for (const rx of [0.32, 0.68]) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rad * rx, rad, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const dy of [-58, 0, 58]) {
    const halfW = Math.sqrt(Math.max(1, rad * rad - dy * dy));
    ctx.beginPath();
    ctx.ellipse(cx, cy + dy, halfW, halfW * 0.22, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Great-circle flight/screening arc & city pins
  ctx.strokeStyle = '#10e080';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(cx - 58, cy - 34);
  ctx.quadraticCurveTo(cx + 10, cy - 92, cx + 66, cy + 28);
  ctx.stroke();
  for (const [px, py, lbl] of [
    [cx - 58, cy - 34, 'PAR // 48.8N'],
    [cx + 66, cy + 28, 'TYO // 35.6N'],
    [cx - 12, cy + 44, 'BOM // 19.0N'],
  ] as const) {
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(px, py, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.font = '500 11px "JetBrains Mono", monospace';
    ctx.fillText(lbl, px + 8, py + 4);
  }

  // Right metadata & quaternion slerp pipeline
  const specs = [
    { y: 108, k: 'PROJECTION', v: 'Spherical Mercator -> R3' },
    { y: 178, k: 'TMDB INDEX', v: 'GraphQL Festival Graph' },
    { y: 248, k: 'SLERP CAMERA', v: 'q_t = slerp(q0, q1, dt)' },
    { y: 318, k: 'DIARY SYNC', v: 'CRDT Snapshot Delta' },
  ];
  specs.forEach((s) => {
    ctx.fillStyle = 'rgba(10, 22, 18, 0.88)';
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
    ctx.strokeRect(354, s.y, 240, 52);
    ctx.fillRect(354, s.y, 240, 52);
    ctx.fillStyle = '#f59e0b';
    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.fillText(s.k, 368, s.y + 21);
    ctx.fillStyle = '#d8f3ea';
    ctx.font = '400 11px "JetBrains Mono", monospace';
    ctx.fillText(s.v, 368, s.y + 40);
  });

  ctx.fillStyle = '#fef3c7';
  ctx.font = '400 12px "JetBrains Mono", monospace';
  ctx.fillText('vec3 p = R * vec3(cos(lat)*cos(lon), sin(lat), cos(lat)*sin(lon));', 48, h - 42);
}

function drawVoxaTtsGraph(ctx: CanvasRenderingContext2D, w: number, h: number) {
  drawBlueprintGrid(ctx, w, h, 'VOXA // KOKORO TTS STREAM GRAPH', 'ONNX-WASM');

  const stages = [
    { x: 42, title: 'EPUB/PDF', sub: 'AST Chunker' },
    { x: 184, title: 'PHONEMES', sub: 'IPA G2P Lex' },
    { x: 326, title: 'KOKORO-82M', sub: 'Style Acoustic' },
    { x: 468, title: 'ISTFT NET', sub: '24kHz PCM' },
  ];

  stages.forEach((s, idx) => {
    ctx.fillStyle = 'rgba(12, 18, 22, 0.9)';
    ctx.strokeStyle = idx === 2 ? '#ec4899' : 'rgba(165, 235, 210, 0.6)';
    ctx.lineWidth = idx === 2 ? 2.2 : 1.5;
    ctx.fillRect(s.x, 108, 122, 72);
    ctx.strokeRect(s.x, 108, 122, 72);
    ctx.fillStyle = '#f4f8f5';
    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.fillText(s.title, s.x + 12, 136);
    ctx.fillStyle = idx === 2 ? '#f9a8d4' : '#9ab0a4';
    ctx.font = '400 11px "JetBrains Mono", monospace';
    ctx.fillText(s.sub, s.x + 12, 158);

    if (idx < stages.length - 1) {
      ctx.strokeStyle = '#ec4899';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(s.x + 122, 144);
      ctx.lineTo(s.x + 142, 144);
      ctx.stroke();
    }
  });

  // Spectrogram frequency bars
  const barCount = 34;
  for (let i = 0; i < barCount; i++) {
    const bx = 46 + i * 16;
    const mag = 36 + Math.abs(Math.sin(i * 0.42) * Math.cos(i * 0.19)) * 124;
    const by = 382 - mag;
    ctx.fillStyle = i % 5 === 0 ? '#ec4899' : i % 3 === 0 ? '#10e080' : 'rgba(165, 235, 210, 0.52)';
    ctx.fillRect(bx, by, 10, mag);
  }

  ctx.strokeStyle = 'rgba(236, 72, 153, 0.45)';
  ctx.lineWidth = 1;
  ctx.strokeRect(42, 226, w - 84, 166);

  ctx.fillStyle = '#fbcfe8';
  ctx.font = '400 12px "JetBrains Mono", monospace';
  ctx.fillText('ZERO API LATENCY // OPFS AUDIO CACHE // STREAMING RINGBUFFER', 48, h - 42);
}

function drawUnilensMatrix(ctx: CanvasRenderingContext2D, w: number, h: number) {
  drawBlueprintGrid(ctx, w, h, 'UNILENS // ACCREDITATION ENGINE', 'UGC-DEB v3');

  // Faceted decision tree nodes on left
  const tree = [
    { x: 52, y: 112, label: 'QUERY: BCA / MCA' },
    { x: 76, y: 190, label: 'FILTER: NAAC A++' },
    { x: 76, y: 266, label: 'FILTER: UGC-ENTITLED' },
    { x: 76, y: 342, label: 'SORT: ROI / SEMESTER' },
  ];
  ctx.strokeStyle = '#14b8a6';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(64, 148);
  ctx.lineTo(64, 360);
  ctx.stroke();

  tree.forEach((n, idx) => {
    ctx.fillStyle = 'rgba(8, 24, 22, 0.9)';
    ctx.strokeStyle = idx === 0 ? '#10e080' : '#14b8a6';
    ctx.lineWidth = 1.6;
    ctx.fillRect(n.x, n.y, 195, 42);
    ctx.strokeRect(n.x, n.y, 195, 42);
    if (idx > 0) {
      ctx.beginPath();
      ctx.moveTo(64, n.y + 21);
      ctx.lineTo(n.x, n.y + 21);
      ctx.stroke();
    }
    ctx.fillStyle = '#f4f8f5';
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.fillText(n.label, n.x + 12, n.y + 26);
  });

  // Comparison score matrix grid (right)
  const mx = 304;
  const my = 112;
  const cols = ['NAAC', 'UGC', 'FEES', 'LMS'];
  ctx.font = '600 11px "JetBrains Mono", monospace';
  cols.forEach((c, ci) => {
    ctx.fillStyle = '#5eead4';
    ctx.fillText(c, mx + 22 + ci * 68, my - 10);
  });

  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 4; c++) {
      const cx = mx + c * 68;
      const cy = my + r * 54;
      const score = ((r * 3 + c * 5) % 9) + 1;
      ctx.fillStyle = score >= 7 ? 'rgba(20, 184, 166, 0.26)' : 'rgba(8, 22, 18, 0.85)';
      ctx.strokeStyle = score >= 7 ? '#14b8a6' : 'rgba(165, 235, 210, 0.4)';
      ctx.lineWidth = 1.4;
      ctx.fillRect(cx, cy, 58, 42);
      ctx.strokeRect(cx, cy, 58, 42);
      ctx.fillStyle = score >= 7 ? '#99f6e4' : '#9ab0a4';
      ctx.fillText(`0.${score}`, cx + 16, cy + 25);
    }
  }

  ctx.fillStyle = '#99f6e4';
  ctx.font = '400 12px "JetBrains Mono", monospace';
  ctx.fillText('STATIC EDGE JSON // < 12KB PAYLOAD // 100% ACCREDITED INDEX', 48, h - 42);
}

/**
 * Generates 8 distinct procedural engineering schematic CanvasTextures for Stage 3 burn plates.
 */
export function createBlueprintTextures(renderer: THREE.WebGLRenderer): BlueprintTextureBundle {
  const width = 640;
  const height = 480;
  const painters = [
    drawSqlGraph,
    drawGlslOptics,
    drawRustSmtc,
    drawSarvBatchPipeline,
    drawCadenceAcoustics,
    drawKinemaGlobe,
    drawVoxaTtsGraph,
    drawUnilensMatrix,
  ];
  const textures: THREE.CanvasTexture[] = [];

  for (const paint of painters) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      paint(ctx, width, height);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    tex.needsUpdate = true;
    renderer.initTexture(tex);
    textures.push(tex);
  }

  return {
    textures,
    dispose: () => {
      for (const tex of textures) {
        tex.dispose();
      }
    },
  };
}
