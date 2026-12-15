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

function drawWebglPipeline(ctx: CanvasRenderingContext2D, w: number, h: number) {
  drawBlueprintGrid(ctx, w, h, 'SIGNAL // ZERO — RENDER GRAPH', '120HZ FBO');

  const nodes = [
    { x: 48, y: 110, w: 155, title: 'TRAIL FBO', sub: '256x256 Ping-Pong' },
    { x: 235, y: 110, w: 155, title: 'SCENE FBO', sub: 'RGBA16F Linear' },
    { x: 422, y: 110, w: 155, title: 'FBM BURN', sub: 'Early Discard LUT' },
    { x: 140, y: 245, w: 170, title: 'PORTAL SHATTER', sub: 'FOV 45 -> 76 -> 40' },
    { x: 345, y: 245, w: 195, title: 'ACES COMPOSITE', sub: 'Grain 2.5% + SRGB' },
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
  ctx.fillText('ZERO PER-FRAME ALLOCATIONS // LAMBDA = 7.5 // ADAPTIVE DPR [1.0..2.0]', 48, h - 42);
}

/**
 * Generates crisp procedural engineering schematic CanvasTextures for Stage 3 burn plates.
 */
export function createBlueprintTextures(renderer: THREE.WebGLRenderer): BlueprintTextureBundle {
  const width = 640;
  const height = 480;
  const painters = [drawSqlGraph, drawGlslOptics, drawRustSmtc, drawWebglPipeline];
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
