import * as THREE from 'three';
import type { KinemaFilmItem } from '../types/signalZero';

export const KINEMA_FILMS: KinemaFilmItem[] = [
  // BOM — Mumbai (6)
  {
    id: 'pyaasa',
    title: 'Pyaasa',
    director: 'Guru Dutt',
    year: 1957,
    cityCode: 'BOM',
    cityName: 'Mumbai',
    palette: ['#18100E', '#E8832A', '#F3EFE6'],
    note: 'Chiaroscuro verse & streetlamp disillusionment across 1950s Calcutta and Bombay studios.',
  },
  {
    id: 'masaan',
    title: 'Masaan',
    director: 'Neeraj Ghaywan',
    year: 2015,
    cityCode: 'BOM',
    cityName: 'Mumbai',
    palette: ['#0A1B1E', '#1FB885', '#F2D5B8'],
    note: 'Two intersecting riverfront elegies carved out of quiet endurance and grief.',
  },
  {
    id: 'the-lunchbox',
    title: 'The Lunchbox',
    director: 'Ritesh Batra',
    year: 2013,
    cityCode: 'BOM',
    cityName: 'Mumbai',
    palette: ['#1D150D', '#F59E0B', '#ECE4D6'],
    note: 'A misdelivered dabbawala tiffin carrying handwritten notes across Mumbai.',
  },
  {
    id: 'bombay',
    title: 'Bombay',
    director: 'Mani Ratnam',
    year: 1995,
    cityCode: 'BOM',
    cityName: 'Mumbai',
    palette: ['#1C070E', '#E04868', '#F5C496'],
    note: 'A.R. Rahman percussion and urgent coastal portraiture amidst civic storm.',
  },
  {
    id: 'ship-of-theseus',
    title: 'Ship of Theseus',
    director: 'Anand Gandhi',
    year: 2013,
    cityCode: 'BOM',
    cityName: 'Mumbai',
    palette: ['#081316', '#38BDF8', '#E9EEF2'],
    note: 'Three philosophical arcs of vision, identity, and borrowed organs.',
  },
  {
    id: 'satya',
    title: 'Satya',
    director: 'Ram Gopal Varma',
    year: 1998,
    cityCode: 'BOM',
    cityName: 'Mumbai',
    palette: ['#120D10', '#D946EF', '#E2DCD2'],
    note: 'Handheld monsoon noir tracking Mumbai underworld rhythms at street level.',
  },

  // TYO — Tokyo (6)
  {
    id: 'tokyo-story',
    title: 'Tokyo Story',
    director: 'Yasujiro Ozu',
    year: 1953,
    cityCode: 'TYO',
    cityName: 'Tokyo',
    palette: ['#111618', '#9CA3AF', '#F3EFE6'],
    note: 'Tatami-level stillness measuring generational distance across postwar rail lines.',
  },
  {
    id: 'seven-samurai',
    title: 'Seven Samurai',
    director: 'Akira Kurosawa',
    year: 1954,
    cityCode: 'TYO',
    cityName: 'Tokyo',
    palette: ['#0B0D0E', '#F59E0B', '#D6D3CD'],
    note: 'Kinetic rain, telephoto banners, and kinetic tactical choreography.',
  },
  {
    id: 'spirited-away',
    title: 'Spirited Away',
    director: 'Hayao Miyazaki',
    year: 2001,
    cityCode: 'TYO',
    cityName: 'Tokyo',
    palette: ['#1B0912', '#EC4899', '#FDE68A'],
    note: 'Lantern-lit bathhouse twilight across an abandoned rail causeway.',
  },
  {
    id: 'perfect-days',
    title: 'Perfect Days',
    director: 'Wim Wenders',
    year: 2023,
    cityCode: 'TYO',
    cityName: 'Tokyo',
    palette: ['#0A1713', '#1FB885', '#F3EFE6'],
    note: 'Komorebi light dappled on cassette tapes, paperbacks, and Shibuya mornings.',
  },
  {
    id: 'drive-my-car',
    title: 'Drive My Car',
    director: 'Ryusuke Hamaguchi',
    year: 2021,
    cityCode: 'TYO',
    cityName: 'Tokyo',
    palette: ['#1E070A', '#EF4444', '#F5EFE8'],
    note: 'A crimson Saab gliding through midnight tunnels toward unspoken rehearsal.',
  },
  {
    id: 'cure',
    title: 'Cure',
    director: 'Kiyoshi Kurosawa',
    year: 1997,
    cityCode: 'TYO',
    cityName: 'Tokyo',
    palette: ['#070D11', '#14B8A6', '#CBD5E1'],
    note: 'Hypnotic fluorescent corridors and the quiet spark of a striking match.',
  },

  // PAR — Paris (5)
  {
    id: 'breathless',
    title: 'Breathless',
    director: 'Jean-Luc Godard',
    year: 1960,
    cityCode: 'PAR',
    cityName: 'Paris',
    palette: ['#101318', '#38BDF8', '#F3EFE6'],
    note: 'Jump-cut Champs-Elysees bravado rewriting cinema grammar in real time.',
  },
  {
    id: 'la-haine',
    title: 'La Haine',
    director: 'Mathieu Kassovitz',
    year: 1995,
    cityCode: 'PAR',
    cityName: 'Paris',
    palette: ['#090A0C', '#E5E7EB', '#F59E0B'],
    note: 'Twenty-four silver-halide hours ticking toward a Parisian skyline.',
  },
  {
    id: 'portrait-lady-fire',
    title: 'Portrait of a Lady on Fire',
    director: 'Celine Sciamma',
    year: 2019,
    cityCode: 'PAR',
    cityName: 'Paris',
    palette: ['#1A0B0D', '#E8832A', '#1FB885'],
    note: 'Candlelit oil pigment, Brittany tides, and memory held in a single glance.',
  },
  {
    id: 'playtime',
    title: 'Playtime',
    director: 'Jacques Tati',
    year: 1967,
    cityCode: 'PAR',
    cityName: 'Paris',
    palette: ['#0E171D', '#2DD4BF', '#E2E8F0'],
    note: '70mm glass-walled choreography poking fun at hyper-modern geometry.',
  },
  {
    id: 'amelie',
    title: 'Amelie',
    director: 'Jean-Pierre Jeunet',
    year: 2001,
    cityCode: 'PAR',
    cityName: 'Paris',
    palette: ['#1C0A09', '#1FB885', '#F59E0B'],
    note: 'Emerald-and-vermilion Montmartre miniatures tuned to accordions and skips.',
  },

  // NYC — New York (6)
  {
    id: 'taxi-driver',
    title: 'Taxi Driver',
    director: 'Martin Scorsese',
    year: 1976,
    cityCode: 'NYC',
    cityName: 'New York',
    palette: ['#17080D', '#F59E0B', '#EC4899'],
    note: 'Steam-soaked Midtown neon smeared across rain-beaded windshields.',
  },
  {
    id: 'moonlight',
    title: 'Moonlight',
    director: 'Barry Jenkins',
    year: 2016,
    cityCode: 'NYC',
    cityName: 'New York',
    palette: ['#090F24', '#38BDF8', '#A855F7'],
    note: 'Three ultraviolet chapters washed in ocean spray and tender silence.',
  },
  {
    id: 'past-lives',
    title: 'Past Lives',
    director: 'Celine Song',
    year: 2023,
    cityCode: 'NYC',
    cityName: 'New York',
    palette: ['#0E1420', '#60A5FA', '#FDE68A'],
    note: 'East Village twilight and two decades carried across the Hudson.',
  },
  {
    id: 'do-the-right-thing',
    title: 'Do the Right Thing',
    director: 'Spike Lee',
    year: 1989,
    cityCode: 'NYC',
    cityName: 'New York',
    palette: ['#240906', '#F97316', '#FACC15'],
    note: 'Brooklyn brick shimmering at 97 degrees under Ernest Dickerson amber.',
  },
  {
    id: 'frances-ha',
    title: 'Frances Ha',
    director: 'Noah Baumbach',
    year: 2012,
    cityCode: 'NYC',
    cityName: 'New York',
    palette: ['#0D1014', '#F3EFE6', '#94A3B8'],
    note: 'Chinatown sprints and crisp monochrome warmth through twenty-seven.',
  },
  {
    id: 'uncut-gems',
    title: 'Uncut Gems',
    director: 'Safdie Brothers',
    year: 2019,
    cityCode: 'NYC',
    cityName: 'New York',
    palette: ['#0B0B14', '#A855F7', '#1FB885'],
    note: '47th Street opal prism refracting relentless kinetic synth tension.',
  },

  // SEL — Seoul (5)
  {
    id: 'parasite',
    title: 'Parasite',
    director: 'Bong Joon-ho',
    year: 2019,
    cityCode: 'SEL',
    cityName: 'Seoul',
    palette: ['#08120F', '#1FB885', '#E8832A'],
    note: 'Vertical class architecture sliced from hillside glass to semi-basement rain.',
  },
  {
    id: 'oldboy',
    title: 'Oldboy',
    director: 'Park Chan-wook',
    year: 2003,
    cityCode: 'SEL',
    cityName: 'Seoul',
    palette: ['#180814', '#EC4899', '#A855F7'],
    note: 'Side-scrolling corridor kineticism drenched in bruised emerald and crimson.',
  },
  {
    id: 'memories-of-murder',
    title: 'Memories of Murder',
    director: 'Bong Joon-ho',
    year: 2003,
    cityCode: 'SEL',
    cityName: 'Seoul',
    palette: ['#12140D', '#CA8A04', '#E5E7EB'],
    note: 'Rain-heavy provincial reeds, sodium tunnels, and an unforgettable final gaze.',
  },
  {
    id: 'decision-to-leave',
    title: 'Decision to Leave',
    director: 'Park Chan-wook',
    year: 2022,
    cityCode: 'SEL',
    cityName: 'Seoul',
    palette: ['#07191A', '#14B8A6', '#38BDF8'],
    note: 'Tidal mist, precision match-cuts, and unspoken obsession on granite peaks.',
  },
  {
    id: 'burning',
    title: 'Burning',
    director: 'Lee Chang-dong',
    year: 2018,
    cityCode: 'SEL',
    cityName: 'Seoul',
    palette: ['#140C08', '#F97316', '#94A3B8'],
    note: 'Blue-hour dusk across Paju fields where smoke lingers long after sunset.',
  },

  // LDN — London (5)
  {
    id: '2001-space-odyssey',
    title: '2001: A Space Odyssey',
    director: 'Stanley Kubrick',
    year: 1968,
    cityCode: 'LDN',
    cityName: 'London',
    palette: ['#06080F', '#EF4444', '#F3EFE6'],
    note: 'Borehamwood monoliths, rotating centrifuge corridors, and star-gate symmetry.',
  },
  {
    id: 'aftersun',
    title: 'Aftersun',
    director: 'Charlotte Wells',
    year: 2022,
    cityCode: 'LDN',
    cityName: 'London',
    palette: ['#09121A', '#38BDF8', '#F59E0B'],
    note: 'MiniDV memory fragments flickering inside a strobing twilight arcade.',
  },
  {
    id: 'children-of-men',
    title: 'Children of Men',
    director: 'Alfonso Cuaron',
    year: 2006,
    cityCode: 'LDN',
    cityName: 'London',
    palette: ['#0F1312', '#1FB885', '#CBD5E1'],
    note: 'Unbroken single-take London fog cutting straight through dystopian chaos.',
  },
  {
    id: 'the-red-shoes',
    title: 'The Red Shoes',
    director: 'Powell & Pressburger',
    year: 1948,
    cityCode: 'LDN',
    cityName: 'London',
    palette: ['#1C040A', '#EC4899', '#FDE047'],
    note: 'Three-strip Technicolor fever dream of stagecraft and total devotion.',
  },
  {
    id: 'secrets-and-lies',
    title: 'Secrets & Lies',
    director: 'Mike Leigh',
    year: 1996,
    cityCode: 'LDN',
    cityName: 'London',
    palette: ['#131116', '#E8832A', '#E2E8F0'],
    note: 'Unbroken eight-minute cafe two-shot built purely out of empathy.',
  },

  // ROM — Rome (5)
  {
    id: '8-and-a-half',
    title: '8 1/2',
    director: 'Federico Fellini',
    year: 1963,
    cityCode: 'ROM',
    cityName: 'Rome',
    palette: ['#0B0C0E', '#F3EFE6', '#F59E0B'],
    note: 'Cinecitta scaffolding, sunglasses, and Nino Rota circus brass.',
  },
  {
    id: 'cinema-paradiso',
    title: 'Cinema Paradiso',
    director: 'Giuseppe Tornatore',
    year: 1988,
    cityCode: 'ROM',
    cityName: 'Rome',
    palette: ['#170E08', '#F59E0B', '#FDE68A'],
    note: 'Carbon-arc projector beams illuminating a Sicilian square by night.',
  },
  {
    id: 'bicycle-thieves',
    title: 'Bicycle Thieves',
    director: 'Vittorio De Sica',
    year: 1948,
    cityCode: 'ROM',
    cityName: 'Rome',
    palette: ['#111214', '#D1D5DB', '#9CA3AF'],
    note: 'Postwar Roman cobblestone footsteps weighed down by quiet dignity.',
  },
  {
    id: 'la-grande-bellezza',
    title: 'La Grande Bellezza',
    director: 'Paolo Sorrentino',
    year: 2013,
    cityCode: 'ROM',
    cityName: 'Rome',
    palette: ['#14081A', '#C084FC', '#F59E0B'],
    note: 'Marble terraces at dawn drifting above baroque Roman rooftops.',
  },
  {
    id: 'la-dolce-vita',
    title: 'La Dolce Vita',
    director: 'Federico Fellini',
    year: 1960,
    cityCode: 'ROM',
    cityName: 'Rome',
    palette: ['#0A0D12', '#38BDF8', '#F3EFE6'],
    note: 'Via Veneto flashbulbs and midnight fountain reflections in 2.35:1.',
  },

  // BER — Berlin (4)
  {
    id: 'wings-of-desire',
    title: 'Wings of Desire',
    director: 'Wim Wenders',
    year: 1987,
    cityCode: 'BER',
    cityName: 'Berlin',
    palette: ['#12100E', '#E8832A', '#E5E7EB'],
    note: 'Angels listening inside the Staatsbibliothek before stepping into color.',
  },
  {
    id: 'metropolis',
    title: 'Metropolis',
    director: 'Fritz Lang',
    year: 1927,
    cityCode: 'BER',
    cityName: 'Berlin',
    palette: ['#090B0E', '#F59E0B', '#38BDF8'],
    note: 'Babelsberg Art Deco towers, clockwork steam, and monumental expressionism.',
  },
  {
    id: 'run-lola-run',
    title: 'Run Lola Run',
    director: 'Tom Tykwer',
    year: 1998,
    cityCode: 'BER',
    cityName: 'Berlin',
    palette: ['#1D0609', '#EF4444', '#1FB885'],
    note: 'Three relentless twenty-minute Berlin loops driven by 138 BPM techno.',
  },
  {
    id: 'paris-texas',
    title: 'Paris, Texas',
    director: 'Wim Wenders',
    year: 1984,
    cityCode: 'BER',
    cityName: 'Berlin',
    palette: ['#061611', '#1FB885', '#EC4899'],
    note: 'Robby Muller neon emerald glass and Ry Cooder slide guitar loneliness.',
  },
];

interface CityGeoSpec {
  code: KinemaFilmItem['cityCode'];
  lat: number;
  lon: number;
  color: string;
}

const CITY_COORDS: Record<KinemaFilmItem['cityCode'], CityGeoSpec> = {
  BOM: { code: 'BOM', lat: 19.08, lon: 72.88, color: '#F59E0B' },
  TYO: { code: 'TYO', lat: 35.68, lon: 139.77, color: '#EC4899' },
  PAR: { code: 'PAR', lat: 48.86, lon: 2.35, color: '#38BDF8' },
  NYC: { code: 'NYC', lat: 40.71, lon: -74.01, color: '#A855F7' },
  SEL: { code: 'SEL', lat: 37.57, lon: 126.98, color: '#1FB885' },
  LDN: { code: 'LDN', lat: 51.51, lon: -0.13, color: '#F3EFE6' },
  ROM: { code: 'ROM', lat: 41.9, lon: 12.5, color: '#E8832A' },
  BER: { code: 'BER', lat: 52.52, lon: 13.4, color: '#2DD4BF' },
};

const CINEMA_ARC_PAIRS: Array<[KinemaFilmItem['cityCode'], KinemaFilmItem['cityCode']]> = [
  ['BOM', 'TYO'],
  ['TYO', 'NYC'],
  ['NYC', 'PAR'],
  ['PAR', 'BOM'],
  ['BOM', 'LDN'],
  ['TYO', 'SEL'],
  ['PAR', 'ROM'],
  ['ROM', 'BER'],
  ['BER', 'LDN'],
  ['NYC', 'LDN'],
  ['SEL', 'BOM'],
];

function latLonToVec3(latDeg: number, lonDeg: number, radius: number, out = new THREE.Vector3()): THREE.Vector3 {
  const phi = (90 - latDeg) * (Math.PI / 180);
  const theta = (lonDeg + 180) * (Math.PI / 180);
  out.set(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta)
  );
  return out;
}

interface ArcPacket {
  curve: THREE.CatmullRomCurve3;
  mesh: THREE.Mesh;
  speed: number;
  offset: number;
}

interface TileEntry {
  film: KinemaFilmItem;
  mesh: THREE.Mesh;
  localNormal: THREE.Vector3;
}

/**
 * Orbital Space Cinema Globe for Kinema Dimension (placed high at y = 44).
 * Houses a 900-star twinkling dome, obsidian sphere with golden/emerald graticules,
 * 42 curved Bauhaus/Criterion poster tiles mapped onto a single 1536x1024 CanvasTexture atlas,
 * great-circle city meridian arcs with travelling light packets, and inertial pointer drag.
 */
export class KinemaSpaceGlobe {
  public readonly root = new THREE.Group();
  public readonly globePivot = new THREE.Group();

  private readonly starPoints: THREE.Points;
  private readonly starGeo: THREE.BufferGeometry;
  private readonly starMat: THREE.ShaderMaterial;

  private readonly atlasTexture: THREE.CanvasTexture;
  private readonly tileMaterial: THREE.MeshStandardMaterial;
  private readonly posterMeshes: THREE.Mesh[] = [];
  private readonly tileEntries: TileEntry[] = [];
  private readonly arcPackets: ArcPacket[] = [];
  private readonly cityBeacons: THREE.Mesh[] = [];

  private readonly selectHaloMesh: THREE.Mesh;
  private readonly selectHaloMat: THREE.MeshBasicMaterial;
  private readonly disposablesGeo: THREE.BufferGeometry[] = [];
  private readonly disposablesMat: THREE.Material[] = [];

  private readonly scratchVec = new THREE.Vector3();
  private readonly scratchTargetQuat = new THREE.Quaternion();
  private readonly scratchFromDir = new THREE.Vector3();
  private readonly scratchToDir = new THREE.Vector3(0, 0, 1);

  private spinVelY = 0;
  private spinVelX = 0;
  private isDragging = false;
  private selectedFilmId: string | null = null;
  private focusBlendTimer = 0;

  constructor() {
    this.root.add(this.globePivot);

    // 1. Deep twinkling 900-star field dome
    const starCount = 900;
    const positions = new Float32Array(starCount * 3);
    const colors = new Float32Array(starCount * 3);
    const sizes = new Float32Array(starCount);
    const phases = new Float32Array(starCount);
    const palette = [
      new THREE.Color('#F3EFE6'),
      new THREE.Color('#9AB6FF'),
      new THREE.Color('#FFE4B8'),
      new THREE.Color('#1FB885'),
      new THREE.Color('#F59E0B'),
    ];

    for (let i = 0; i < starCount; i++) {
      // Deterministic golden-ratio distribution + radial jitter
      const u = (i * 0.61803398875) % 1;
      const v = (i + 0.5) / starCount;
      const theta = u * Math.PI * 2;
      const phi = Math.acos(1 - 2 * v);
      const r = 24 + ((i * 73) % 38);

      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      positions[i * 3 + 1] = r * Math.cos(phi);
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const c = palette[i % 19 === 0 ? 3 : i % 13 === 0 ? 4 : i % 3];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
      sizes[i] = 1.6 + ((i * 29) % 10) * 0.24;
      phases[i] = (i * 1.37) % (Math.PI * 2);
    }

    this.starGeo = new THREE.BufferGeometry();
    this.starGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.starGeo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    this.starGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    this.starGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));

    this.starMat = new THREE.ShaderMaterial({
      toneMapped: false,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
      },
      vertexShader: /* glsl */ `
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aPhase;
        uniform float uTime;
        varying vec3 vColor;
        varying float vTwinkle;
        void main() {
          vColor = aColor;
          vTwinkle = 0.52 + 0.48 * sin(uTime * 2.2 + aPhase);
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(aSize * (58.0 / max(1.0, -mvPosition.z)), 1.5, 6.5);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: /* glsl */ `
        precision highp float;
        varying vec3 vColor;
        varying float vTwinkle;
        void main() {
          vec2 d = gl_PointCoord - 0.5;
          float r = length(d);
          if (r > 0.5) discard;
          float glow = smoothstep(0.5, 0.05, r);
          gl_FragColor = vec4(vColor * (0.9 + glow * 0.8), glow * vTwinkle);
        }
      `,
    });

    this.starPoints = new THREE.Points(this.starGeo, this.starMat);
    this.starPoints.frustumCulled = false;
    this.root.add(this.starPoints);

    // 2. Inner Obsidian Sphere (R = 2.05) + Golden/Emerald Lat-Long Graticule Lines
    const coreGeo = new THREE.SphereGeometry(2.05, 48, 32);
    const coreMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#060D0B'),
      emissive: new THREE.Color('#061D17'),
      emissiveIntensity: 0.45,
      metalness: 0.65,
      roughness: 0.28,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    this.globePivot.add(coreMesh);
    this.disposablesGeo.push(coreGeo);
    this.disposablesMat.push(coreMat);

    this.buildGraticuleLines(2.075);

    // 3. Great-Circle Cinema Arcs + City Beacon Dots + Animated Light Packets
    this.buildCityArcs(2.11);

    // 4. Procedural 1536x1024 (7x6 grid) Criterion/Bauhaus Canvas Atlas + 42 Fibonacci Curved Tiles
    this.atlasTexture = this.buildPosterAtlas();
    this.tileMaterial = new THREE.MeshStandardMaterial({
      map: this.atlasTexture,
      emissiveMap: this.atlasTexture,
      emissive: new THREE.Color('#FFFFFF'),
      emissiveIntensity: 0.46,
      roughness: 0.24,
      metalness: 0.16,
      side: THREE.DoubleSide,
    });
    this.disposablesMat.push(this.tileMaterial);

    this.buildFibonacciPosterTiles(2.52);

    // 5. Crisp Glowing Selection Reticle Frame around active tile
    const haloGeo = this.createCurvedTileFrameGeometry(0.57, 0.67, 2.535);
    this.selectHaloMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#F59E0B'),
      transparent: true,
      opacity: 0.95,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
    this.selectHaloMesh = new THREE.Mesh(haloGeo, this.selectHaloMat);
    this.selectHaloMesh.visible = false;
    this.globePivot.add(this.selectHaloMesh);
    this.disposablesGeo.push(haloGeo);
    this.disposablesMat.push(this.selectHaloMat);
  }

  private buildGraticuleLines(radius: number): void {
    const emeraldVerts: number[] = [];
    const goldVerts: number[] = [];
    const segs = 64;

    // Parallels (latitude)
    for (let lat = -60; lat <= 60; lat += 30) {
      const target = lat === 0 ? goldVerts : emeraldVerts;
      const phi = (90 - lat) * (Math.PI / 180);
      const y = radius * Math.cos(phi);
      const rRing = radius * Math.sin(phi);
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        target.push(
          Math.cos(a0) * rRing,
          y,
          Math.sin(a0) * rRing,
          Math.cos(a1) * rRing,
          y,
          Math.sin(a1) * rRing
        );
      }
    }

    // Meridians (longitude)
    for (let lon = 0; lon < 360; lon += 30) {
      const target = lon % 90 === 0 ? goldVerts : emeraldVerts;
      const theta = lon * (Math.PI / 180);
      const cx = Math.cos(theta);
      const sz = Math.sin(theta);
      for (let i = 0; i < segs; i++) {
        const p0 = (i / segs) * Math.PI * 2;
        const p1 = ((i + 1) / segs) * Math.PI * 2;
        target.push(
          radius * Math.sin(p0) * cx,
          radius * Math.cos(p0),
          radius * Math.sin(p0) * sz,
          radius * Math.sin(p1) * cx,
          radius * Math.cos(p1),
          radius * Math.sin(p1) * sz
        );
      }
    }

    const addLines = (verts: number[], colorHex: string, opacity: number) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      const mat = new THREE.LineBasicMaterial({
        color: new THREE.Color(colorHex),
        transparent: true,
        opacity,
        toneMapped: false,
      });
      this.globePivot.add(new THREE.LineSegments(geo, mat));
      this.disposablesGeo.push(geo);
      this.disposablesMat.push(mat);
    };

    addLines(emeraldVerts, '#1FB885', 0.28);
    addLines(goldVerts, '#F59E0B', 0.44);
  }

  private buildCityArcs(radius: number): void {
    const beaconGeo = new THREE.SphereGeometry(0.052, 12, 12);
    const packetGeo = new THREE.SphereGeometry(0.036, 10, 10);
    this.disposablesGeo.push(beaconGeo, packetGeo);

    const cityKeys = Object.keys(CITY_COORDS) as Array<KinemaFilmItem['cityCode']>;
    const cityVecs = new Map<KinemaFilmItem['cityCode'], THREE.Vector3>();

    for (const code of cityKeys) {
      const spec = CITY_COORDS[code];
      const pos = latLonToVec3(spec.lat, spec.lon, radius);
      cityVecs.set(code, pos);

      const beaconMat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(spec.color).multiplyScalar(1.35),
        toneMapped: false,
      });
      const beacon = new THREE.Mesh(beaconGeo, beaconMat);
      beacon.position.copy(pos);
      this.globePivot.add(beacon);
      this.cityBeacons.push(beacon);
      this.disposablesMat.push(beaconMat);
    }

    const arcGoldMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#F59E0B'),
      transparent: true,
      opacity: 0.56,
      toneMapped: false,
    });
    const arcEmeraldMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#1FB885'),
      transparent: true,
      opacity: 0.54,
      toneMapped: false,
    });
    const packetMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#FDE68A').multiplyScalar(1.5),
      toneMapped: false,
    });
    this.disposablesMat.push(arcGoldMat, arcEmeraldMat, packetMat);

    for (let i = 0; i < CINEMA_ARC_PAIRS.length; i++) {
      const [fromCode, toCode] = CINEMA_ARC_PAIRS[i];
      const a = cityVecs.get(fromCode);
      const b = cityVecs.get(toCode);
      if (!a || !b) continue;

      const pts: THREE.Vector3[] = [];
      const steps = 20;
      const peakLift = 0.22 + (i % 3) * 0.05;
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const p = new THREE.Vector3().lerpVectors(a, b, u).normalize();
        const arch = Math.sin(u * Math.PI) * peakLift;
        p.multiplyScalar(radius + arch);
        pts.push(p);
      }

      const curve = new THREE.CatmullRomCurve3(pts);
      const tubeGeo = new THREE.TubeGeometry(curve, 28, 0.011, 6, false);
      const tubeMesh = new THREE.Mesh(tubeGeo, i % 2 === 0 ? arcGoldMat : arcEmeraldMat);
      this.globePivot.add(tubeMesh);
      this.disposablesGeo.push(tubeGeo);

      const packet = new THREE.Mesh(packetGeo, packetMat);
      this.globePivot.add(packet);
      this.arcPackets.push({
        curve,
        mesh: packet,
        speed: 0.24 + (i % 4) * 0.06,
        offset: (i * 0.29) % 1,
      });
    }
  }

  private buildPosterAtlas(): THREE.CanvasTexture {
    const atlasW = 1536;
    const atlasH = 1024;
    const cols = 7;
    const rows = 6;
    const cellW = atlasW / cols;
    const cellH = atlasH / rows;
    const pad = 4;

    const canvas = document.createElement('canvas');
    canvas.width = atlasW;
    canvas.height = atlasH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      const fallback = new THREE.CanvasTexture(canvas);
      fallback.colorSpace = THREE.SRGBColorSpace;
      return fallback;
    }

    ctx.fillStyle = '#060D0B';
    ctx.fillRect(0, 0, atlasW, atlasH);

    // Virtual portrait artboard matching 3D curved tile aspect (0.54 x 0.64 -> 144 x 170)
    const vw = 144;
    const vh = 170;

    for (let i = 0; i < KINEMA_FILMS.length && i < cols * rows; i++) {
      const film = KINEMA_FILMS[i];
      const col = i % cols;
      const row = Math.floor(i / cols);
      const cx = col * cellW + pad;
      const cy = row * cellH + pad;
      const drawW = cellW - pad * 2;
      const drawH = cellH - pad * 2;

      ctx.save();
      ctx.beginPath();
      ctx.rect(cx, cy, drawW, drawH);
      ctx.clip();

      ctx.translate(cx, cy);
      ctx.scale(drawW / vw, drawH / vh);

      const [bgHex, accentHex, inkHex] = film.palette;

      // Rich poster background gradient
      const bgGrad = ctx.createLinearGradient(0, 0, 0, vh);
      bgGrad.addColorStop(0, bgHex);
      bgGrad.addColorStop(1, '#050809');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, vw, vh);

      // Criterion/Bauhaus thin editorial frame
      ctx.strokeStyle = accentHex;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(6, 6, vw - 12, vh - 12);

      // Bespoke geometric Bauhaus / Criterion poster artwork per index
      const motif = i % 7;
      ctx.save();
      if (motif === 0) {
        // Concentric solar eclipse
        ctx.fillStyle = accentHex;
        ctx.beginPath();
        ctx.arc(vw * 0.5, 68, 34, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = bgHex;
        ctx.beginPath();
        ctx.arc(vw * 0.56, 62, 22, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = inkHex;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(vw * 0.5, 68, 42, 0, Math.PI * 2);
        ctx.stroke();
      } else if (motif === 1) {
        // Bauhaus split diagonal & golden disc
        ctx.fillStyle = accentHex;
        ctx.beginPath();
        ctx.moveTo(14, 102);
        ctx.lineTo(vw - 14, 30);
        ctx.lineTo(vw - 14, 102);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = inkHex;
        ctx.beginPath();
        ctx.arc(46, 56, 16, 0, Math.PI * 2);
        ctx.fill();
      } else if (motif === 2) {
        // Architectural colonnade arches
        ctx.strokeStyle = accentHex;
        ctx.lineWidth = 2.4;
        for (let k = 0; k < 3; k++) {
          const ax = 30 + k * 28;
          ctx.beginPath();
          ctx.arc(ax + 14, 62, 13, Math.PI, 0);
          ctx.lineTo(ax + 27, 104);
          ctx.moveTo(ax + 1, 62);
          ctx.lineTo(ax + 1, 104);
          ctx.stroke();
        }
        ctx.fillStyle = inkHex;
        ctx.fillRect(22, 104, vw - 44, 2.5);
      } else if (motif === 3) {
        // Cinema lens iris / aperture rings
        for (let r = 38; r >= 10; r -= 9) {
          ctx.strokeStyle = r % 18 === 2 ? inkHex : accentHex;
          ctx.lineWidth = r === 20 ? 3.2 : 1.5;
          ctx.beginPath();
          ctx.arc(vw * 0.5, 68, r, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = accentHex;
        ctx.beginPath();
        ctx.arc(vw * 0.5, 68, 5, 0, Math.PI * 2);
        ctx.fill();
      } else if (motif === 4) {
        // Horizon bars & rising monolith
        for (let b = 0; b < 5; b++) {
          ctx.fillStyle = b % 2 === 0 ? accentHex : inkHex;
          ctx.globalAlpha = 0.26 + b * 0.14;
          ctx.fillRect(18, 34 + b * 13, vw - 36, 7);
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = accentHex;
        ctx.fillRect(vw * 0.5 - 10, 26, 20, 76);
      } else if (motif === 5) {
        // Twin intersecting half-spheres
        ctx.fillStyle = accentHex;
        ctx.globalAlpha = 0.86;
        ctx.beginPath();
        ctx.arc(58, 68, 28, Math.PI * 0.5, Math.PI * 1.5);
        ctx.fill();
        ctx.fillStyle = inkHex;
        ctx.beginPath();
        ctx.arc(86, 68, 28, -Math.PI * 0.5, Math.PI * 0.5);
        ctx.fill();
        ctx.globalAlpha = 1;
      } else {
        // Staircase perspective + spotlight triangle
        ctx.fillStyle = accentHex;
        ctx.globalAlpha = 0.28;
        ctx.beginPath();
        ctx.moveTo(vw * 0.5, 24);
        ctx.lineTo(24, 106);
        ctx.lineTo(vw - 24, 106);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = inkHex;
        for (let st = 0; st < 5; st++) {
          ctx.fillRect(32 + st * 14, 96 - st * 11, 24, 6);
        }
      }
      ctx.restore();

      // City code + year header strip
      ctx.fillStyle = accentHex;
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`${film.cityCode} · ${film.year}`, 12, 22);

      // Criterion-inspired bottom typography block
      ctx.fillStyle = 'rgba(5, 8, 9, 0.78)';
      ctx.fillRect(8, 112, vw - 16, 48);

      ctx.fillStyle = inkHex;
      ctx.font = 'bold 12px sans-serif';
      const titleLine = film.title.length > 16 ? film.title.slice(0, 15) + '…' : film.title;
      ctx.fillText(titleLine, 12, 131);

      ctx.fillStyle = accentHex;
      ctx.font = '9px monospace';
      const dirLine = film.director.length > 20 ? film.director.slice(0, 19) + '…' : film.director;
      ctx.fillText(dirLine.toUpperCase(), 12, 148);

      ctx.restore();
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    texture.needsUpdate = true;
    return texture;
  }

  private createCurvedTileGeometry(
    tileW: number,
    tileH: number,
    radius: number,
    u0: number,
    v0: number,
    u1: number,
    v1: number
  ): THREE.BufferGeometry {
    const segX = 4;
    const segY = 4;
    const geo = new THREE.PlaneGeometry(tileW, tileH, segX, segY);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = Math.sqrt(Math.max(0.01, radius * radius - x * x - y * y)) - radius;
      pos.setZ(i, z);

      const lu = uv.getX(i);
      const lv = uv.getY(i);
      uv.setXY(i, u0 + lu * (u1 - u0), v0 + lv * (v1 - v0));
    }

    geo.computeVertexNormals();
    return geo;
  }

  private createCurvedTileFrameGeometry(tileW: number, tileH: number, radius: number): THREE.BufferGeometry {
    const outer = this.createCurvedTileGeometry(tileW, tileH, radius, 0, 0, 1, 1);
    // Keep border strip only via Ring/Edge look: build 4 slim curved border bars around tile perimeter
    outer.dispose();
    const thickness = 0.028;
    const segs = 6;
    const positions: number[] = [];
    const indices: number[] = [];
    let vertOffset = 0;

    const addBar = (x0: number, y0: number, x1: number, y1: number) => {
      for (let ix = 0; ix <= segs; ix++) {
        for (let iy = 0; iy <= 1; iy++) {
          const x = x0 + (x1 - x0) * (ix / segs);
          const y = y0 + (y1 - y0) * iy;
          const z = Math.sqrt(Math.max(0.01, radius * radius - x * x - y * y)) - radius;
          positions.push(x, y, z);
        }
      }
      for (let ix = 0; ix < segs; ix++) {
        const a = vertOffset + ix * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, c, b, b, c, d);
      }
      vertOffset += (segs + 1) * 2;
    };

    const hw = tileW * 0.5;
    const hh = tileH * 0.5;
    addBar(-hw, hh - thickness, hw, hh);
    addBar(-hw, -hh, hw, -hh + thickness);
    addBar(-hw, -hh + thickness, -hw + thickness, hh - thickness);
    addBar(hw - thickness, -hh + thickness, hw, hh - thickness);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  private buildFibonacciPosterTiles(radius: number): void {
    const count = KINEMA_FILMS.length;
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const cols = 7;
    const rows = 6;
    const padU = 5 / 1536;
    const padV = 5 / 1024;

    const up = new THREE.Vector3(0, 1, 0);
    const quat = new THREE.Quaternion();
    const lookMat = new THREE.Matrix4();

    for (let i = 0; i < count; i++) {
      const film = KINEMA_FILMS[i];
      const yNorm = 1 - (i / (count - 1)) * 2; // 1 .. -1
      const yClamped = yNorm * 0.88; // Leave pole caps slightly clear for clean graticule visibility
      const rRing = Math.sqrt(Math.max(0, 1 - yClamped * yClamped));
      const theta = goldenAngle * i;

      const normal = new THREE.Vector3(
        Math.cos(theta) * rRing,
        yClamped,
        Math.sin(theta) * rRing
      ).normalize();

      const col = i % cols;
      const row = Math.floor(i / cols);
      const u0 = col / cols + padU;
      const u1 = (col + 1) / cols - padU;
      // Canvas row 0 is at top -> UV v = 1 at top in Three.js CanvasTexture (flipY = true)
      const vTop = 1 - row / rows - padV;
      const vBot = 1 - (row + 1) / rows + padV;

      const tileGeo = this.createCurvedTileGeometry(0.54, 0.64, radius, u0, vBot, u1, vTop);
      const tileMesh = new THREE.Mesh(tileGeo, this.tileMaterial);
      tileMesh.position.copy(normal).multiplyScalar(radius);

      // Orient tile +Z outward along normal, keeping Y upright toward globe north
      lookMat.lookAt(tileMesh.position, this.scratchVec.set(0, 0, 0), up);
      quat.setFromRotationMatrix(lookMat);
      // lookAt aims -Z at target (0,0,0), so +Z points radially outward!
      tileMesh.quaternion.copy(quat);
      tileMesh.userData.kinemaFilmId = film.id;
      tileMesh.layers.enable(1);

      this.globePivot.add(tileMesh);
      this.posterMeshes.push(tileMesh);
      this.tileEntries.push({ film, mesh: tileMesh, localNormal: normal });
      this.disposablesGeo.push(tileGeo);
    }
  }

  public applySpinDelta(dxPx: number, dyPx: number): void {
    this.isDragging = true;
    this.focusBlendTimer = 0;
    const sensitivity = 0.0048;
    const dYaw = dxPx * sensitivity;
    const dPitch = dyPx * sensitivity;
    this.globePivot.rotation.y += dYaw;
    this.globePivot.rotation.x = Math.max(-0.95, Math.min(0.95, this.globePivot.rotation.x + dPitch));
    this.spinVelY = Math.max(-6, Math.min(6, dYaw * 42));
    this.spinVelX = Math.max(-4, Math.min(4, dPitch * 36));
  }

  public endDrag(): void {
    this.isDragging = false;
  }

  public focusFilm(filmId: string | null): KinemaFilmItem | null {
    this.selectedFilmId = filmId;
    if (!filmId) {
      this.selectHaloMesh.visible = false;
      this.focusBlendTimer = 0;
      return null;
    }

    for (let i = 0; i < this.tileEntries.length; i++) {
      const entry = this.tileEntries[i];
      if (entry.film.id === filmId) {
        this.selectHaloMesh.position.copy(entry.localNormal).multiplyScalar(2.535);
        this.selectHaloMesh.quaternion.copy(entry.mesh.quaternion);
        this.selectHaloMesh.visible = true;
        this.focusBlendTimer = 0.85;
        this.spinVelX = 0;
        this.spinVelY = 0;
        return entry.film;
      }
    }
    return null;
  }

  public getFilmById(filmId: string | null): KinemaFilmItem | null {
    if (!filmId) return null;
    for (let i = 0; i < KINEMA_FILMS.length; i++) {
      if (KINEMA_FILMS[i].id === filmId) return KINEMA_FILMS[i];
    }
    return null;
  }

  public raycastFilm(raycaster: THREE.Raycaster): KinemaFilmItem | null {
    const hits = raycaster.intersectObjects(this.posterMeshes, false);
    if (hits.length === 0) return null;
    const id = hits[0].object.userData.kinemaFilmId as string | undefined;
    return this.getFilmById(id ?? null);
  }

  public update(dt: number, elapsed: number): void {
    const safeDt = Math.min(Math.max(dt, 0.001), 0.05);
    this.starMat.uniforms.uTime.value = elapsed;

    if (this.focusBlendTimer > 0 && this.selectedFilmId) {
      this.focusBlendTimer = Math.max(0, this.focusBlendTimer - safeDt);
      for (let i = 0; i < this.tileEntries.length; i++) {
        const entry = this.tileEntries[i];
        if (entry.film.id === this.selectedFilmId) {
          this.scratchFromDir.copy(entry.localNormal).normalize();
          this.scratchTargetQuat.setFromUnitVectors(this.scratchFromDir, this.scratchToDir);
          this.globePivot.quaternion.slerp(this.scratchTargetQuat, 1 - Math.exp(-6.5 * safeDt));
          break;
        }
      }
    } else if (!this.isDragging) {
      // Inertial decay + gentle ambient orbital rotation
      const decay = Math.exp(-3.2 * safeDt);
      this.spinVelY *= decay;
      this.spinVelX *= decay;
      const idleSpin = this.selectedFilmId ? 0.025 : 0.13;
      this.globePivot.rotation.y += (this.spinVelY + idleSpin) * safeDt;
      this.globePivot.rotation.x = Math.max(
        -0.95,
        Math.min(0.95, this.globePivot.rotation.x + this.spinVelX * safeDt)
      );
      this.globePivot.rotation.z *= Math.exp(-3.0 * safeDt);
    }

    // Pulse city beacons & animate great-circle light packets
    for (let i = 0; i < this.cityBeacons.length; i++) {
      const s = 0.85 + 0.35 * Math.sin(elapsed * 3.1 + i * 0.9);
      this.cityBeacons[i].scale.setScalar(s);
    }

    for (let i = 0; i < this.arcPackets.length; i++) {
      const pkt = this.arcPackets[i];
      const u = (elapsed * pkt.speed + pkt.offset) % 1;
      pkt.curve.getPointAt(u, this.scratchVec);
      pkt.mesh.position.copy(this.scratchVec);
    }

    if (this.selectHaloMesh.visible) {
      const pulse = 1.0 + Math.sin(elapsed * 5.2) * 0.035;
      this.selectHaloMesh.scale.setScalar(pulse);
      this.selectHaloMat.opacity = 0.72 + 0.28 * Math.sin(elapsed * 4.0);
    }
  }

  public dispose(): void {
    this.starGeo.dispose();
    this.starMat.dispose();
    this.atlasTexture.dispose();
    for (let i = 0; i < this.disposablesGeo.length; i++) {
      this.disposablesGeo[i].dispose();
    }
    for (let i = 0; i < this.disposablesMat.length; i++) {
      this.disposablesMat[i].dispose();
    }
    this.disposablesGeo.length = 0;
    this.disposablesMat.length = 0;
    this.posterMeshes.length = 0;
    this.tileEntries.length = 0;
    this.arcPackets.length = 0;
    this.cityBeacons.length = 0;
  }
}
