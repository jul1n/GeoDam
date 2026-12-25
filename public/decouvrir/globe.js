// Globe en relief : dessiné à la demande, jamais en boucle continue.
import { TERRES, EAUX, MONTAGNES } from "./terre.js";

const RAD = Math.PI / 180;
const SOCLE = 0.014, MONT = 0.05;   // hauteurs exagérées pour rester visibles
const CHAMP = 30, RECUL = 3.4, ZOOM_MAX = 6, LAT_MAX = 78;

const PALETTES = {
  clair: { mer: "#c3d0f3", grille: "#a9b9e8", terre: "#ffffff", cote: 0x5365bd, arc: 0x111a4c, sol: 0xe6ebfb },
  sombre: { mer: "#27357f", grille: "#3d4c9c", terre: "#c5cdf0", cote: 0x111a4c, arc: 0xffffff, sol: 0x8c99d6 },
};
const ORANGE = 0xee813c, VERT = 0x76b861, MARINE = 0x111a4c, BLEU = 0x5e70d0;

const borner = (v, a, b) => Math.min(b, Math.max(a, v));
const tourner = (lon) => ((((lon + 180) % 360) + 360) % 360) - 180;
const doux = (k) => 1 - (1 - k) ** 3;

/* ---------- carte des hauteurs ---------- */
function toile(l, h) {
  const c = document.createElement("canvas");
  c.width = l; c.height = h;
  return c;
}
function tracer(ctx, ligne, l, h, decalage = 0) {
  ctx.beginPath();
  ligne.forEach(([lon, lat], i) => {
    const x = ((lon + decalage + 180) / 360) * l, y = ((90 - lat) / 180) * h;
    if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
  });
}
function remplir(ctx, formes, l, h) {
  for (const forme of formes) for (const d of [0, -360]) {
    if (d && !forme.some(([lon]) => lon > 180)) continue;
    tracer(ctx, forme, l, h, d); ctx.closePath(); ctx.fill();
  }
}
function flouter(src, l, h, rayon) {
  const passe = new Float32Array(src.length), sortie = new Float32Array(src.length), n = 2 * rayon + 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) {
    let s = 0;
    for (let d = -rayon; d <= rayon; d++) s += src[y * l + ((x + d + l) % l)];
    passe[y * l + x] = s / n;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) {
    let s = 0;
    for (let d = -rayon; d <= rayon; d++) s += passe[borner(y + d, 0, h - 1) * l + x];
    sortie[y * l + x] = s / n;
  }
  return sortie;
}
function relief() {
  const l = 720, h = 360;
  const lire = (dessin) => {
    const ctx = toile(l, h).getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "#000"; ctx.fillRect(0, 0, l, h);
    dessin(ctx);
    const px = ctx.getImageData(0, 0, l, h).data, v = new Float32Array(l * h);
    for (let i = 0; i < v.length; i++) v[i] = px[i * 4] / 255;
    return v;
  };
  const terre = flouter(lire((ctx) => {
    ctx.fillStyle = "#fff"; remplir(ctx, TERRES, l, h);
    ctx.fillStyle = "#000"; remplir(ctx, EAUX, l, h);
  }), l, h, 1);
  const monts = flouter(flouter(lire((ctx) => {
    ctx.lineCap = ctx.lineJoin = "round";
    for (const m of MONTAGNES) {
      const g = Math.round(m.h * 255);
      ctx.strokeStyle = `rgb(${g},${g},${g})`; ctx.lineWidth = m.l * 2;
      tracer(ctx, m.ligne, l, h); ctx.stroke();
    }
  }), l, h, 2), l, h, 2);
  // Rugosité fixe : le relief est le même à chaque visite.
  const v = new Float32Array(l * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) {
    const i = y * l + x, grain = 0.5 + 0.5 * Math.sin(x * 1.7 + Math.sin(y * 1.3) * 2.1) * Math.sin(y * 1.9 + Math.sin(x * 0.9) * 1.7);
    v[i] = terre[i] * (SOCLE + MONT * monts[i] * (0.35 + 0.65 * grain));
  }
  return (lat, lon) => {
    const x = ((tourner(lon) + 180) / 360) * l - 0.5, y = borner(((90 - lat) / 180) * h - 0.5, 0, h - 1.001);
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    const a = (x0 + l) % l, b = (x0 + 1) % l, h0 = y0 * l, h1 = (y0 + 1) * l;
    return (v[h0 + a] * (1 - fx) + v[h0 + b] * fx) * (1 - fy) + (v[h1 + a] * (1 - fx) + v[h1 + b] * fx) * fy;
  };
}

function peindre(c, p) {
  const ctx = c.getContext("2d"), l = c.width, h = c.height;
  ctx.fillStyle = p.mer; ctx.fillRect(0, 0, l, h);
  ctx.strokeStyle = p.grille;
  for (let lon = -180; lon < 180; lon += 15) { ctx.lineWidth = (lon % 45 ? 0.5 : 1) * (l / 2048) * 1.4; tracer(ctx, [[lon, -75], [lon, 75]], l, h); ctx.stroke(); }
  for (let lat = -75; lat <= 75; lat += 15) { ctx.lineWidth = (lat ? 0.5 : 1.6) * (l / 2048) * 1.4; tracer(ctx, [[-180, lat], [180, lat]], l, h); ctx.stroke(); }
  ctx.fillStyle = p.terre; remplir(ctx, TERRES, l, h);
  ctx.fillStyle = p.mer; remplir(ctx, EAUX, l, h);
}

export function creerGlobe(THREE, { canvas, etiquette, theme, reduit, poser, survoler, perdre }) {
  const scene = canvas.parentElement;
  const rendu = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  rendu.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  rendu.setClearColor(0x000000, 0);

  const monde = new THREE.Scene(), camera = new THREE.PerspectiveCamera(CHAMP, 1, 0.05, 20);
  const ciel = new THREE.HemisphereLight(0xffffff, 0xe6ebfb, 1.85), soleil = new THREE.DirectionalLight(0xffffff, 1.6);
  soleil.position.set(-3, 3.2, 0);
  camera.add(soleil);
  monde.add(ciel, camera);

  const hauteur = relief();
  const vec = (lat, lon, r = 1) => new THREE.Vector3(
    Math.cos(lat * RAD) * Math.sin(lon * RAD) * r, Math.sin(lat * RAD) * r, Math.cos(lat * RAD) * Math.cos(lon * RAD) * r);
  const auSol = (lat, lon, plus = 0) => vec(lat, lon, 1 + hauteur(lat, lon) + plus);

  /* ---------- le globe ---------- */
  const petit = Math.min(window.innerWidth, window.innerHeight) < 600;
  const image = toile(petit ? 2048 : 3072, petit ? 1024 : 1536);
  const texture = new THREE.CanvasTexture(image);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, rendu.capabilities.getMaxAnisotropy());

  const nx = petit ? 270 : 360, ny = nx / 2, pos = [], nor = [], uv = [], idx = [];
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
    const lat = -90 + (180 * j) / ny, lon = -180 + (360 * i) / nx, e = 0.5;
    const p = auSol(lat, lon);
    pos.push(p.x, p.y, p.z); uv.push(i / nx, j / ny);
    // Normale tirée de la pente du relief, accentuée pour que l'ombrage se lise.
    const n = vec(lat, lon), c = Math.max(0.15, Math.cos(lat * RAD));
    if (j && j < ny) {
      const est = new THREE.Vector3(Math.cos(lon * RAD), 0, -Math.sin(lon * RAD));
      const nord = new THREE.Vector3(-Math.sin(lat * RAD) * Math.sin(lon * RAD), Math.cos(lat * RAD), -Math.sin(lat * RAD) * Math.cos(lon * RAD));
      const dx = (hauteur(lat, lon + e) - hauteur(lat, lon - e)) / (2 * e * RAD * c);
      const dy = (hauteur(Math.min(90, lat + e), lon) - hauteur(Math.max(-90, lat - e), lon)) / (2 * e * RAD);
      n.addScaledVector(est, -dx * 1.6).addScaledVector(nord, -dy * 1.6).normalize();
    }
    nor.push(n.x, n.y, n.z);
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, d = a + nx + 1;
    idx.push(a, a + 1, d + 1, a, d + 1, d);
  }
  const boule = new THREE.BufferGeometry();
  boule.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  boule.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  boule.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  boule.setIndex(idx);
  monde.add(new THREE.Mesh(boule, new THREE.MeshLambertMaterial({ map: texture })));

  const cotes = [];
  for (const forme of [...TERRES, ...EAUX]) forme.forEach(([lo1, la1], i) => {
    const [lo2, la2] = forme[(i + 1) % forme.length];
    if (la1 === -90 || la2 === -90 || (Math.abs(lo1) === 180 && Math.abs(lo2) === 180)) return;
    const n = Math.max(1, Math.ceil(Math.hypot((lo2 - lo1) * Math.cos(la1 * RAD), la2 - la1) / 1.5));
    for (let k = 0; k < n; k++) for (const t of [k / n, (k + 1) / n]) {
      const p = auSol(la1 + (la2 - la1) * t, lo1 + (lo2 - lo1) * t, 0.0035);
      cotes.push(p.x, p.y, p.z);
    }
  });
  const geoCotes = new THREE.BufferGeometry();
  geoCotes.setAttribute("position", new THREE.Float32BufferAttribute(cotes, 3));
  const encre = new THREE.LineBasicMaterial({ color: 0x5365bd });
  monde.add(new THREE.LineSegments(geoCotes, encre));

  /* ---------- repères ---------- */
  const Y = new THREE.Vector3(0, 1, 0), objets = new Set();
  const uni = (color) => new THREE.MeshLambertMaterial({ color });
  const tige = () => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.0035, 0.0035, 0.09, 8), uni(MARINE));
    m.position.y = 0.045;
    return m;
  };
  const planter = (objet, lat, lon) => {
    objet.position.copy(auSol(lat, lon));
    objet.quaternion.setFromUnitVectors(Y, vec(lat, lon));
  };
  const liberer = (objet) => {
    monde.remove(objet); objets.delete(objet);
    objet.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  };

  const epingle = new THREE.Group(), tete = new THREE.Mesh(new THREE.SphereGeometry(0.022, 24, 16), uni(ORANGE));
  tete.position.y = 0.1;
  epingle.add(tige(), tete); epingle.visible = false;
  const fantome = new THREE.Mesh(new THREE.RingGeometry(0.014, 0.021, 32), new THREE.MeshBasicMaterial({ color: ORANGE, side: THREE.DoubleSide }));
  fantome.geometry.rotateX(-Math.PI / 2); fantome.geometry.translate(0, 0.006, 0);
  fantome.visible = false;
  monde.add(epingle, fantome); objets.add(epingle).add(fantome);

  // Le logo du projet, en volume : un mur trapézoïdal, l'eau à gauche, la crête orange.
  function barrage() {
    const g = new THREE.Group(), corps = new THREE.Group();
    const forme = (pts) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    const bloc = (pts, ep, z, mat) => {
      const m = new THREE.Mesh(new THREE.ExtrudeGeometry(forme(pts), { depth: ep, bevelEnabled: false }), mat);
      m.position.z = z;
      return m;
    };
    const mur = bloc([[-0.38, 0.28], [-0.24, -0.42], [0.24, -0.42], [0.38, 0.28]], 0.2, -0.1, uni(0xffffff));
    const eau = bloc([[-0.38, 0.28], [-0.24, -0.42], [-0.12, -0.42], [-0.2, 0.28]], 0.23, -0.115, uni(BLEU));
    const crete = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.1, 0.3), uni(ORANGE));
    crete.position.y = 0.29;
    const trait = new THREE.LineSegments(new THREE.EdgesGeometry(mur.geometry), new THREE.LineBasicMaterial({ color: MARINE }));
    trait.position.z = -0.1;
    corps.add(mur, eau, crete, trait);
    corps.scale.setScalar(0.16); corps.position.y = 0.15;
    const base = new THREE.Mesh(new THREE.RingGeometry(0.016, 0.028, 40), new THREE.MeshBasicMaterial({ color: VERT, side: THREE.DoubleSide }));
    base.geometry.rotateX(-Math.PI / 2); base.geometry.translate(0, 0.008, 0);
    g.add(tige(), corps, base);
    g.userData.corps = corps;
    return g;
  }

  /* ---------- vue et dessin ---------- */
  const vue = { lat: 20, lon: 10, zoom: 1 };
  let L = 1, H = 1, trame = 0, visible = true, perdu = false, sommet = null, solution = [], coup = 0;
  const animations = new Set();
  const biais = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.12, -0.45, 0));

  const recul = () => 1 + (RECUL * Math.max(1, H / L)) / vue.zoom;
  function cadrer() {
    camera.position.copy(vec(vue.lat, vue.lon, recul()));
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
  }
  function placerEtiquette() {
    etiquette.hidden = !sommet;
    if (!sommet) return;
    const face = vec(vue.lat, vue.lon), prof = sommet.dot(face);
    const cache = prof < 0 && Math.sqrt(Math.max(0, sommet.lengthSq() - prof * prof)) < 1;
    etiquette.classList.toggle("cachee", cache);
    const p = sommet.clone().project(camera), l = etiquette.offsetWidth / 2, h = etiquette.offsetHeight;
    const x = borner(((p.x + 1) / 2) * L, l + 4, L - l - 4), y = borner(((1 - p.y) / 2) * H - 12, h + 4, H - 4);
    etiquette.style.transform = `translate(${x - l}px, ${y - h}px)`;
  }
  function dessiner() {
    cadrer();
    const ech = vue.zoom ** -0.75;
    for (const o of objets) {
      o.scale.setScalar(ech * (o.userData.taille ?? 1));
      const c = o.userData.corps;
      if (c) c.quaternion.copy(o.quaternion).invert().multiply(camera.quaternion).multiply(biais);
    }
    rendu.render(monde, camera);
    placerEtiquette();
  }
  function demander() {
    if (!trame && visible && !document.hidden && !perdu) trame = requestAnimationFrame(etape);
  }
  function etape(t) {
    trame = 0;
    for (const a of [...animations]) {
      a.debut ??= t;
      const k = Math.min(1, (t - a.debut) / a.ms);
      a.pas(k);
      if (k === 1) animations.delete(a);
    }
    dessiner();
    if (animations.size) demander();
  }
  function animer(ms, pas, attente = 0) {
    if (reduit()) { pas(1); demander(); return null; }
    const a = { ms: ms + attente, pas: (k) => pas(borner((k * (ms + attente) - attente) / ms, 0, 1)) };
    animations.add(a); demander();
    return a;
  }
  function bouger(v) {
    vue.lat = borner(v.lat ?? vue.lat, -LAT_MAX, LAT_MAX);
    vue.lon = tourner(v.lon ?? vue.lon);
    vue.zoom = borner(v.zoom ?? vue.zoom, 1, ZOOM_MAX);
    // Vue d'ensemble : un geste vertical fait défiler la page. Vue rapprochée : il tourne le globe.
    canvas.style.touchAction = vue.zoom > 1.25 ? "none" : "pan-y";
    demander();
  }
  let trajet = null;
  function aller(but, ms = 700) {
    animations.delete(trajet);
    const d = { ...vue }, dl = tourner((but.lon ?? d.lon) - d.lon), lat = but.lat ?? d.lat, zoom = borner(but.zoom ?? d.zoom, 1, ZOOM_MAX);
    trajet = animer(ms, (k) => {
      const e = doux(k);
      bouger({ lat: d.lat + (lat - d.lat) * e, lon: d.lon + dl * e, zoom: d.zoom * (zoom / d.zoom) ** e });
    });
  }
  const stopper = () => { animations.delete(trajet); trajet = null; };

  function viser(x, y) {
    const r = canvas.getBoundingClientRect();
    cadrer();
    const dir = new THREE.Vector3(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2, 0.5).unproject(camera).sub(camera.position).normalize();
    const R = 1 + SOCLE, b = camera.position.dot(dir), d = b * b - camera.position.lengthSq() + R * R;
    if (d < 0) return null;
    const p = camera.position.clone().addScaledVector(dir, -b - Math.sqrt(d)).normalize();
    return { lat: Math.asin(borner(p.y, -1, 1)) / RAD, lon: Math.atan2(p.x, p.z) / RAD };
  }

  /* ---------- souris, doigt, pavé tactile ---------- */
  const doigts = new Map();
  let geste = null;
  const ecart = () => { const [a, b] = [...doigts.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
  canvas.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    stopper();
    canvas.setPointerCapture(e.pointerId);
    doigts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    geste = { x: e.clientX, y: e.clientY, parcouru: 0, seul: doigts.size === 1 && (geste?.seul ?? true), pince: doigts.size === 2 ? ecart() : 0, zoom: vue.zoom };
    fantome.visible = false; demander();
  });
  canvas.addEventListener("pointermove", (e) => {
    const d = doigts.get(e.pointerId);
    if (!d) {
      if (e.pointerType !== "mouse") return;
      const p = viser(e.clientX, e.clientY);
      fantome.visible = !!p && !solution.length;
      if (p) planter(fantome, p.lat, p.lon);
      canvas.classList.toggle("dessus", fantome.visible);
      survoler(p); demander();
      return;
    }
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    d.x = e.clientX; d.y = e.clientY;
    if (doigts.size === 2 && geste.pince) { geste.seul = false; bouger({ zoom: geste.zoom * (ecart() / geste.pince) }); return; }
    if (doigts.size > 1) return;
    geste.parcouru = Math.max(geste.parcouru, Math.hypot(e.clientX - geste.x, e.clientY - geste.y));
    if (geste.parcouru < (e.pointerType === "mouse" ? 4 : 10)) return;
    const parPx = (2 * (recul() - 1) * Math.tan((CHAMP / 2) * RAD)) / H / RAD;
    bouger({ lon: vue.lon - (dx * parPx) / Math.max(0.35, Math.cos(vue.lat * RAD)), lat: vue.lat + dy * parPx });
  });
  const lacher = (e, annule) => {
    if (!doigts.delete(e.pointerId)) return;
    const clic = !annule && geste?.seul && geste.parcouru < (e.pointerType === "mouse" ? 4 : 10);
    if (doigts.size) { geste.pince = 0; geste.seul = false; geste.parcouru = Infinity; return; }
    geste = null;
    if (clic) { const p = viser(e.clientX, e.clientY); if (p) poser(p); }
  };
  canvas.addEventListener("pointerup", (e) => lacher(e, false));
  canvas.addEventListener("pointercancel", (e) => lacher(e, true));
  canvas.addEventListener("pointerleave", () => { fantome.visible = false; survoler(null); demander(); });
  // La molette seule fait défiler la page ; avec Ctrl (ou en pinçant le pavé tactile), elle zoome.
  canvas.addEventListener("wheel", (e) => {
    if (!e.ctrlKey) return;
    e.preventDefault(); stopper(); bouger({ zoom: vue.zoom * Math.exp(-e.deltaY * 0.006) });
  }, { passive: false });

  /* ---------- taille, visibilité, perte du contexte ---------- */
  const mesurer = () => {
    const l = scene.clientWidth, h = scene.clientHeight;
    if (!l || !h) return;
    L = l; H = h;
    rendu.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    rendu.setSize(L, H, false);
    camera.aspect = L / H; camera.updateProjectionMatrix();
    if (visible && !document.hidden && !perdu) dessiner();
  };
  new ResizeObserver(mesurer).observe(scene);
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible) demander(); else if (trame) { cancelAnimationFrame(trame); trame = 0; }
  }).observe(scene);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) demander(); else if (trame) { cancelAnimationFrame(trame); trame = 0; }
  });
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); perdu = true; perdre(true); });
  canvas.addEventListener("webglcontextrestored", () => { perdu = false; perdre(false); demander(); });

  /* ---------- ce que la page peut demander ---------- */
  function changerTheme(nom) {
    const p = PALETTES[nom];
    peindre(image, p); texture.needsUpdate = true;
    encre.color.setHex(p.cote); ciel.groundColor.setHex(p.sol);
    for (const o of solution) if (o.userData.arc) o.material.color.setHex(p.arc);
    theme = nom; demander();
  }
  function epingler({ lat, lon }) {
    planter(epingle, lat, lon);
    epingle.visible = true; fantome.visible = false;
    animer(260, (k) => { epingle.userData.taille = 0.5 + 0.5 * doux(k); });
  }
  function effacer() {
    coup++;
    solution.forEach(liberer); solution = [];
    epingle.visible = false; sommet = null; demander();
  }
  // Tend l'arc entre la réponse et le barrage, puis fait apparaître le barrage. km : distance à compter.
  function reveler(reponse, vrai, km) {
    const a = vec(reponse.lat, reponse.lon), b = vec(vrai.lat, vrai.lon);
    if (a.dot(b) < -0.9999) b.applyAxisAngle(Y, 0.02).normalize();
    const angle = a.angleTo(b), milieu = a.clone().add(b).normalize();
    const mlat = Math.asin(borner(milieu.y, -1, 1)) / RAD, mlon = Math.atan2(milieu.x, milieu.z) / RAD;
    const zoom = borner(0.46 / Math.sin(Math.max(0.05, Math.min(angle, Math.PI) / 2)), 1, 2.2);
    const n = ++coup, ecrire = (v) => { etiquette.textContent = `${Math.round(v).toLocaleString("fr-FR")} km`; };
    const h1 = 1 + hauteur(reponse.lat, reponse.lon), h2 = 1 + hauteur(vrai.lat, vrai.lon), fleche = Math.min(0.32, angle * 0.24) + 0.004;
    const enArc = (t) => {
      const s = Math.sin(angle);
      const p = s < 1e-5 ? a.clone().lerp(b, t) : a.clone().multiplyScalar(Math.sin((1 - t) * angle) / s).addScaledVector(b, Math.sin(t * angle) / s);
      return p.normalize().multiplyScalar(h1 + (h2 - h1) * t + fleche * Math.sin(Math.PI * t));
    };
    const ouvrage = barrage();
    planter(ouvrage, vrai.lat, vrai.lon);
    ouvrage.visible = false; ouvrage.userData.taille = 0.01;
    monde.add(ouvrage); objets.add(ouvrage); solution.push(ouvrage);

    let arc = null, cercle = null;
    if (angle > 1e-4) {
      class Trajet extends THREE.Curve { getPoint(t, p = new THREE.Vector3()) { return p.copy(enArc(t)); } }
      arc = new THREE.Mesh(new THREE.TubeGeometry(new Trajet(), 96, 0.0055 * zoom ** -0.75, 8), new THREE.MeshBasicMaterial({ color: PALETTES[theme].arc }));
      arc.userData.arc = true;
      arc.geometry.setDrawRange(0, 0);
      // Cercle de tous les lieux aussi éloignés du barrage que la réponse.
      cercle = new THREE.LineLoop(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: ORANGE }));
      cercle.geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(160 * 3), 3));
      cercle.frustumCulled = false; cercle.visible = false;
      monde.add(arc, cercle); solution.push(arc, cercle);
    }
    const u = new THREE.Vector3().crossVectors(Math.abs(b.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : Y, b).normalize(), w = new THREE.Vector3().crossVectors(b, u);
    const ouvrir = (r) => {
      const at = cercle.geometry.attributes.position;
      for (let i = 0; i < 160; i++) {
        const t = (i / 160) * 2 * Math.PI;
        const p = b.clone().multiplyScalar(Math.cos(r)).addScaledVector(u, Math.sin(r) * Math.cos(t)).addScaledVector(w, Math.sin(r) * Math.sin(t));
        p.multiplyScalar(1.004 + hauteur(Math.asin(borner(p.y, -1, 1)) / RAD, Math.atan2(p.x, p.z) / RAD));
        at.setXYZ(i, p.x, p.y, p.z);
      }
      at.needsUpdate = true;
    };

    // La vue se place un peu au sud : les repères se dressent au lieu de pointer vers l'œil.
    aller({ lat: mlat - 16 / zoom, lon: mlon, zoom }, 900);
    animer(900, (k) => {
      if (n !== coup || k === 0) return;
      const e = doux(k);
      arc?.geometry.setDrawRange(0, Math.round(e * 96) * 48);
      ecrire(km * e); sommet = enArc(Math.max(0.02, e / 2)).multiplyScalar(1.01);
    }, 350);
    animer(450, (k) => {
      if (n !== coup || k === 0) return;
      const e = doux(k);
      ouvrage.visible = true; ouvrage.userData.taille = Math.max(0.01, e);
      if (cercle) { cercle.visible = true; ouvrir(angle * e); }
    }, 1250);
  }

  changerTheme(theme);
  mesurer();   // première image dessinée tout de suite : l'illustration de repli cède la place sans clignoter
  return { changerTheme, epingler, effacer, reveler, aller, bouger, demander, vue, centre: () => ({ lat: vue.lat, lon: vue.lon }) };
}
