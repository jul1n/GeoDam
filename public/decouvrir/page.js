import { distanceKm, points, MANCHES, INDICES_MAX } from "./regle.js";

const $ = (id) => document.getElementById(id), tous = (s) => [...document.querySelectorAll(s)];
const nombre = (v) => Math.round(v).toLocaleString("fr-FR");
const pts = (v) => `${nombre(v)} point${v > 1 ? "s" : ""}`;
const calme = matchMedia("(prefers-reduced-motion: reduce)");
const racine = document.documentElement;
const borner = (v, a, b) => Math.min(b, Math.max(a, v));
const glisse = (a, b, x) => { const k = borner((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

/* ---------- les barrages ----------
   Position, dimensions, année, cours d'eau : registre du jeu (public/data). « crete » : tracé relevé sur l'image, en mètres vers l'est et le nord.
   cap, incline, d : point de vue d'arrivée (degrés, puis distance en rayons terrestres). pres : demi-côté de la photo aérienne, en km. */
const LIEUX = [
  { cle: "itaipu", nom: "Itaipu", la: -25.4067, lo: -54.5926, h: 196, len: 7750, vise: [1250, -1300], cap: 12, incline: 56, d: 0.0019, eiffel: [-1500, -900], source: "Sentinel-2, 2025 / NASA HLS",
    crete: [[-640, -800], [-288, -190], [-160, 0], [320, -80], [960, -210], [1520, -400], [2160, -1040], [2560, -1760], [2880, -2560], [3200, -3360]] },
  { cle: "sanxia", nom: "les Trois-Gorges", la: 30.8229, lo: 111.004, h: 181, len: 2335, cap: -52, incline: 60, d: 0.00105, eiffel: [-1050, -950], source: "Sentinel-2, 2024 / NASA HLS",
    crete: [[-840, -760], [800, 900]] },
  { cle: "coulee", nom: "Grand Coulee", la: 47.9566, lo: -118.9805, h: 168, len: 1729, cap: 172, incline: 60, d: 0.00062, pres: 1.5, eiffel: [-820, -40], source: "USGS The National Map",
    crete: [[-625, -110], [465, 65], [625, 275]] },
  { cle: "serre", nom: "Serre-Ponçon", la: 44.4717, lo: 6.2705, h: 130, len: 600, cap: 48, incline: 58, d: 0.00037, pres: 1.1, eiffel: [-300, 330], source: "IGN, BD ORTHO",
    crete: [[-121, 238], [20, 80], [304, -165]] },
];
const lieu = (cle) => LIEUX.find((l) => l.cle === cle);
const MANCHE = [
  { cle: "serre", titre: "Serre-Ponçon", indices: ["En Europe", "En France", "Sur la Durance, dans les Hautes-Alpes"], lieu: "France, sur la Durance.", amorce: "130 m de haut, 600 m de crête, 1960." },
  { cle: "itaipu", titre: "Itaipu", indices: ["En Amérique du Sud", "Entre le Brésil et le Paraguay", "Sur le Paraná, près de Foz do Iguaçu"], lieu: "Brésil et Paraguay, sur le Paraná.", amorce: "196 m de haut, 7 750 m de crête, 14 000 MW." },
  { cle: "coulee", titre: "Grand Coulee", indices: ["En Amérique du Nord", "Aux États-Unis", "Sur la Columbia, dans l’État de Washington"], lieu: "États-Unis, sur la Columbia.", amorce: "168 m de haut, 1 729 m de crête, 1941." },
  { cle: "sanxia", titre: "le barrage des Trois-Gorges", indices: ["En Asie", "En Chine", "Sur le Yangtsé, près de Yichang"], lieu: "Chine, sur le Yangtsé.", amorce: "181 m de haut, 2 335 m de crête, 22 500 MW." },
  { cle: "manic", titre: "Daniel-Johnson, dit Manic 5", la: 50.647, lo: -68.7248, indices: ["En Amérique du Nord", "Au Canada", "Sur la Manicouagan, au Québec"], lieu: "Canada, sur la Manicouagan.", amorce: "214 m de haut, 1 314 m de crête, 1968." },
].map((m) => ({ ...lieu(m.cle), ...m }));

/* ---------- thème ---------- */
let scene = null;
function appliquerTheme(nom) {
  if (nom === "sombre") racine.dataset.theme = "sombre"; else delete racine.dataset.theme;
  $("theme").setAttribute("aria-pressed", String(nom === "sombre"));
  document.querySelector('meta[name="theme-color"]').content = nom === "sombre" ? "#0b1136" : "#f3f3f3";
}
$("theme").addEventListener("click", () => {
  const nom = racine.dataset.theme === "sombre" ? "clair" : "sombre";
  appliquerTheme(nom);
  try { localStorage.setItem("vitrine-geodam-theme", nom); } catch { /* stockage indisponible */ }
});
appliquerTheme(racine.dataset.theme === "sombre" ? "sombre" : "clair");

/* ---------- la partie ---------- */
const etat = { rang: 0, indices: 0, reponse: null, fini: false, resultats: [] };
const total = () => etat.resultats.reduce((s, r) => s + r.gain, 0);
let minuterie = 0;
const vocal = document.createElement("p");
vocal.className = "hors-ecran"; vocal.setAttribute("role", "status"); document.querySelector(".ouverture").append(vocal);
const annoncer = (t) => { clearTimeout(minuterie); vocal.textContent = ""; minuterie = setTimeout(() => { vocal.textContent = t; }, 80); };
const cote = (v, plus, moins) => `${Math.abs(v).toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}° ${v < 0 ? moins : plus}`;
const dire = (p) => `${cote(p.lat, "nord", "sud")}, ${cote(p.lon, "est", "ouest")}`;
const aPlat = (id, lat, lon) => { const i = $(id); i.hidden = lat == null; if (lat != null) { i.style.left = `${((lon + 180) / 360) * 100}%`; i.style.top = `${((90 - lat) / 180) * 100}%`; } };

function compteur() {
  $("rang").textContent = `Barrage ${Math.min(etat.rang + 1, MANCHES)} sur ${MANCHES}`;
  $("total").textContent = pts(total());
}
function boutonIndice() {
  const fini = etat.indices >= INDICES_MAX;
  $("indice").textContent = fini ? "Plus d’indice" : "Indice (−10 %)";
  $("indice").setAttribute("aria-disabled", String(fini));
}
function ouvrirManche(focus) {
  racine.classList.toggle("touche", !!focus);
  const b = MANCHE[etat.rang];
  Object.assign(etat, { indices: 0, reponse: null, fini: false });
  $("photo").src = `img/${b.cle}-photo.webp`; $("photo").hidden = false;
  $("question").textContent = `Où est ${b.titre} ?`;
  $("amorce").textContent = b.amorce;
  $("indices").replaceChildren(); $("coordonnees").reset(); $("valider").hidden = true;
  $("jeu").hidden = false; $("verdict").hidden = $("bilan").hidden = true;
  compteur(); boutonIndice(); aPlat("p-moi"); aPlat("p-vrai");
  scene?.effacer();
  if (focus) { scene?.bouger({ lat: 20, zoom: 1 }); $("question").focus({ preventScroll: true }); }
}
function poser(p, mode) {
  if (mode === "regle") {
    const s = lieu("serre"), km = distanceKm(p.lat, p.lon, s.la, s.lo);
    regler(km, p);
    return;
  }
  if (etat.fini || etat.rang >= MANCHES) return;
  etat.reponse = p;
  aPlat("p-moi", p.lat, p.lon); scene?.epingler(p); $("valider").hidden = false;
  racine.classList.add("touche");
  annoncer(`Repère placé : ${dire(p)}.`);
}
function valider() {
  if (!etat.reponse || etat.fini) return;
  const b = MANCHE[etat.rang], km = distanceKm(etat.reponse.lat, etat.reponse.lon, b.la, b.lo), gain = points(km, etat.indices);
  etat.fini = true; etat.resultats.push({ nom: b.titre, km, gain });
  $("ecart").textContent = `À ${nombre(km)} km`;
  $("gain").textContent = `${pts(gain)}${etat.indices ? ` (−${etat.indices * 10} % pour les indices)` : ""}`;
  $("lieu").textContent = b.lieu;
  $("suivant").textContent = etat.rang + 1 < MANCHES ? "Barrage suivant" : "Voir mon total";
  $("plonger").hidden = !lieu(b.cle); $("plonger").href = `#${b.cle}`;
  $("jeu").hidden = true; $("verdict").hidden = false; $("valider").hidden = true;
  compteur(); aPlat("p-vrai", b.la, b.lo);
  scene?.reveler(etat.reponse, b, km);
  $("suivant").focus({ preventScroll: true });
  annoncer(`Le vrai barrage est à ${nombre(km)} kilomètres de votre repère. ${pts(gain)}. ${b.lieu}`);
}
function terminer() {
  $("verdict").hidden = $("photo").hidden = true; $("bilan").hidden = false;
  $("question").textContent = `${pts(total())} sur ${nombre(MANCHES * 5000)}`;
  $("recapitulatif").replaceChildren(...etat.resultats.map((r) => {
    const li = document.createElement("li"), [n, d, g] = ["span", "span", "b"].map((t) => document.createElement(t));
    n.textContent = r.nom; d.textContent = `${nombre(r.km)} km`; g.textContent = nombre(r.gain);
    li.append(n, " ", d, " ", g);
    return li;
  }));
  $("question").focus({ preventScroll: true });
}
$("valider").addEventListener("click", valider);
$("suivant").addEventListener("click", () => { etat.rang++; if (etat.rang < MANCHES) ouvrirManche(true); else terminer(); });
$("rejouer").addEventListener("click", () => { etat.rang = 0; etat.resultats = []; ouvrirManche(true); });
$("indice").addEventListener("click", () => {
  if (etat.indices >= INDICES_MAX || etat.fini) return;
  const li = document.createElement("li");
  li.textContent = MANCHE[etat.rang].indices[etat.indices++];
  $("indices").append(li); boutonIndice(); annoncer(`Indice ${etat.indices} : ${li.textContent}.`);
});
$("coordonnees").addEventListener("submit", (e) => {
  e.preventDefault();
  const lat = e.target.elements.lat.valueAsNumber, lon = e.target.elements.lon.valueAsNumber;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
  poser({ lat, lon }); scene?.bouger({ lat, lon }); $("valider").focus({ preventScroll: true });
});
$("plate").addEventListener("click", (e) => { const r = $("plate").getBoundingClientRect(); poser({ lat: 90 - ((e.clientY - r.top) / r.height) * 180, lon: ((e.clientX - r.left) / r.width) * 360 - 180 }); });
ouvrirManche(false);

/* ---------- commandes au bouton et au clavier ---------- */
let mode = "jeu", attente = 0, range = false;
racine.dataset.mode = "jeu";
function vue(action) {
  if (!scene) return;
  const v = scene.libre, pas = 20 / v.zoom;
  scene.bouger({ ouest: { lon: v.lon - pas }, est: { lon: v.lon + pas }, nord: { lat: v.lat + pas }, sud: { lat: v.lat - pas }, plus: { zoom: v.zoom * 1.5 }, moins: { zoom: v.zoom / 1.5 } }[action]);
  $("scene").classList.add("vise");
  clearTimeout(attente); attente = setTimeout(() => annoncer(`Centre : ${dire(scene.centre())}.`), 500);
}
const auCentre = () => { if (scene) { clearTimeout(attente); poser(scene.centre()); } };
$("commandes").addEventListener("click", (e) => { const a = e.target.closest("[data-vue]")?.dataset.vue; if (a) vue(a); });
$("au-centre").addEventListener("click", auCentre);
const TOUCHES = { ArrowLeft: "ouest", ArrowRight: "est", ArrowUp: "nord", ArrowDown: "sud", "+": "plus", "=": "plus", "-": "moins", "−": "moins" };
$("globe").addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || !scene) return;
  if (mode === "plongee") { if (/^Arrow(Left|Right)$/.test(e.key)) { e.preventDefault(); scene.tournerAutour(e.key === "ArrowLeft" ? -15 : 15); } return; }
  if (mode !== "jeu") return;
  if (TOUCHES[e.key]) { e.preventDefault(); vue(TOUCHES[e.key]); }
  else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (!e.repeat) auCentre(); }
});
$("globe").addEventListener("pointerdown", () => $("scene").classList.remove("vise"));
tous("[data-tourne]").forEach((b) => b.addEventListener("click", () => scene?.tournerAutour(Number(b.dataset.tourne))));
tous("[data-eiffel]").forEach((b) => b.addEventListener("click", () => {
  const oui = b.getAttribute("aria-pressed") !== "true";
  tous("[data-eiffel]").forEach((x) => { x.setAttribute("aria-pressed", String(oui)); x.textContent = oui ? "Retirer la tour Eiffel" : "Planter la tour Eiffel"; });
  scene?.comparer(oui);
}));

/* ---------- règle des points ---------- */
function regler(km, repere) {
  const n = Number(document.querySelector('input[name="nb"]:checked').value);
  $("distance").value = km; $("resultat").textContent = pts(points(km, n)); $("a-km").textContent = `à ${nombre(km)} km`;
  $("distance").setAttribute("aria-valuetext", `${nombre(km)} kilomètres`);
  regle.km = km; regle.repere = repere;
  if (mode === "regle") scene?.mesurerRegle(lieu("serre"), km, repere);
}
const regle = { km: 1500, repere: null, auto: true };
$("distance").addEventListener("input", (e) => { regle.auto = false; regler(e.target.valueAsNumber); });
tous('input[name="nb"]').forEach((i) => i.addEventListener("change", () => regler(regle.km, regle.repere)));

/* ---------- niveaux ---------- */
const DITS = {
  facile: "Facile : la photo, le nom et les premiers indices, avec les barrages les plus connus.",
  moyen: "Moyen : la photo seule. Le nom et les indices se demandent, contre des points.",
  difficile: "Difficile : le nom et des indices, mais aucune photo.",
};
tous('input[name="niveau"]').forEach((i) => i.addEventListener("change", () => { $("carton").dataset.niveau = i.value; $("dit-niveau").textContent = DITS[i.value]; }));

/* ---------- le défilement conduit la caméra ---------- */
const sections = tous(".plongee"), secRegle = $("section-regle"), onglets = tous(".planches a");
const mesurer = () => tous(".fiche").forEach((f) => f.style.setProperty("--h", `${f.offsetHeight}px`));
const large = () => innerWidth >= 900;
const enOrbite = () => scene.distanceGlobe() * 0.92;
function arrivee(i) {
  const l = LIEUX[i], sens = sections[i].classList.contains("gauche") ? 1 : -1;
  const [e, n] = l.vise ?? [0, 0];
  return { lat: l.la + n / 111320, lon: l.lo + e / (111320 * Math.cos((l.la * Math.PI) / 180)), d: l.d * Math.max(1, (large() ? 1.45 : 0.85) / (innerWidth / innerHeight)), tilt: l.incline, az: l.cap, ox: large() ? 0.15 * sens : 0, oy: large() ? 0.08 : -0.29, lieu: i, k: 1 };
}
const depart = () => ({ lat: scene.libre.lat, lon: scene.libre.lon, d: scene.distanceGlobe() / scene.libre.zoom, tilt: 0, az: 0, ...centreJeu() });
const centreJeu = () => (large() ? { ox: 0, oy: 0.03 } : { ox: 0, oy: -0.03 });
const mel = (a, b, k) => a + (b - a) * k;
const arc = (a, b, k) => a + ((((b - a + 180) % 360) + 360) % 360 - 180) * k;
// Trajet d'une planche à la suivante : on remonte, on survole la Terre, on replonge.
function trajet(a, b, q, haut) {
  const monte = glisse(0, 0.2, q), vole = glisse(0.08, 0.3, q), plonge = glisse(0.24, 0.62, q), sommet = Math.max(haut, a.d);
  const log = mel(mel(Math.log(a.d), Math.log(sommet), monte), Math.log(b.d), plonge);
  const penche = glisse(0.42, 0.64, q);
  return { lat: mel(a.lat, b.lat, vole), lon: arc(a.lon, b.lon, vole), d: Math.exp(log), tilt: a.tilt * (1 - glisse(0, 0.1, q)) + b.tilt * penche, az: q < 0.2 ? arc(a.az, 0, glisse(0, 0.2, q)) : arc(0, b.az, penche), ox: mel(a.ox, b.ox, vole), oy: mel(a.oy, b.oy, vole) };
}
function defiler() {
  if (!scene) return;
  const y = scrollY, vh = innerHeight;
  const bornes = [...sections, secRegle].map((s) => { const r = s.getBoundingClientRect(); return [r.top + y - vh, r.bottom + y - vh]; });
  let i = bornes.findIndex(([, b]) => y < b);
  if (i < 0) i = bornes.length - 1;
  const q = borner((y - bornes[i][0]) / (bornes[i][1] - bornes[i][0]), 0, 1), jeu = y <= bornes[0][0] + (calme.matches ? vh * 0.5 : 4);
  let c = null, onglet = 0;
  if (jeu) mode = "jeu";
  else if (i < sections.length) {
    mode = "plongee"; scene.charger(i); if (q > 0.3) scene.charger(i + 1);
    const b = arrivee(i);
    if (calme.matches) c = b;
    else {
      const a = i ? arrivee(i - 1) : depart();
      a.az += i ? 24 : 0;
      c = trajet(a, b, q, enOrbite() * 0.7);
      if (q > 0.62) c.az += 24 * glisse(0.62, 1, q);
      const avant = i && q < 0.1;
      c.lieu = avant ? i - 1 : i; c.k = avant ? 1 - glisse(0, 0.08, q) : glisse(0.56, 0.76, q);
    }
    onglet = i + (calme.matches || q > 0.35 || !i ? 1 : 0);
  } else {
    mode = "regle"; onglet = 5;
    const s = arrivee(3), b = { lat: 34, lon: 10, d: enOrbite(), tilt: 0, az: 0, ox: large() ? 0.14 : 0, oy: large() ? 0.03 : -0.2 };
    s.az += 24;
    c = calme.matches ? b : trajet(s, b, glisse(0, 0.62, q) * 0.62, b.d);
    if (!calme.matches && q < 0.08) { c.lieu = 3; c.k = 1 - glisse(0, 0.08, q); }
  }
  const change = racine.dataset.mode !== mode;
  racine.dataset.mode = mode;
  scene.suivreDefilement(c, mode);
  if (mode === "regle") {
    if (calme.matches) { if (change) regler(regle.km, regle.repere); }
    else if (q < 0.98 && Math.abs(q - (regle.q ?? -1)) > 0.004) { regle.q = q; regler(Math.round((glisse(0.3, 1, q) * 5000) / 50) * 50); }
    else if (change) regler(regle.km, regle.repere);
  }
  if (mode !== "jeu" && !range && (mode === "regle" || i || q > 0.2)) { range = true; scene.effacer(); if (mode === "regle") regler(regle.km, regle.repere); }
  if (mode === "jeu" && range) { range = false; if (etat.reponse) { const b = MANCHE[etat.rang]; scene.epingler(etat.reponse); if (etat.fini && b) scene.reveler(etat.reponse, b, etat.resultats.at(-1).km); } }
  onglets.forEach((o, n) => { if (n === onglet) o.setAttribute("aria-current", "true"); else o.removeAttribute("aria-current"); });
}

/* ---------- légende de l'atlas : altitude, échelle, position, source ---------- */
function legender({ altitude, metresParPixel, lat, lon, lieu: n, d }) {
  $("altitude").textContent = `Altitude ${altitude >= 100 ? nombre(altitude) : altitude.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} km`;
  const vise = metresParPixel * 110, p = 10 ** Math.floor(Math.log10(vise)), m = [5, 2, 1].find((x) => x * p <= vise) * p;
  $("barre").style.width = `${m / metresParPixel}px`; $("echelle").textContent = m >= 1000 ? `${nombre(m / 1000)} km` : `${nombre(m)} m`;
  $("position").textContent = `${cote(lat, "N", "S")} ${cote(lon, "E", "O")}`;
  $("source").textContent = n >= 0 && d < 0.0025 ? LIEUX[n].source : n >= 0 && d < 0.09 ? (n < 2 ? "Sentinel-2 / NASA HLS" : "Landsat / NASA WELD") : "NASA Blue Marble";
  if (n >= 0) { $("e-crete").textContent = `crête ${nombre(LIEUX[n].len)} m`; $("e-hauteur").textContent = `hauteur ${LIEUX[n].h} m`; }
}

/* ---------- la 3D arrive après le texte ---------- */
function sansTroisD() { racine.classList.remove("trois-d"); racine.classList.add("a-plat"); $("secours").hidden = false; document.querySelector(".ouverture").append($("valider")); }
async function lancer() {
  try {
    const [THREE, { creerScene }] = await Promise.all([import("./vendor/three.module.min.js"), import("./scene.js")]);
    scene = creerScene(THREE, {
      canvas: $("globe"), barrages: LIEUX, reduit: () => calme.matches, poser, surPose: legender,
      etiquettes: { distance: $("e-distance"), crete: $("e-crete"), hauteur: $("e-hauteur"), eiffel: $("e-eiffel"), valider: $("valider") },
      surMouvement: () => racine.classList.add("touche"),
      perdre: (oui) => { if (oui) sansTroisD(); else location.reload(); },
    });
    racine.classList.add("trois-d");
    scene.centrage(centreJeu);
    if (etat.reponse) scene.epingler(etat.reponse);
    addEventListener("scroll", defiler, { passive: true }); addEventListener("resize", () => { mesurer(); defiler(); }); calme.addEventListener("change", defiler);
    mesurer();
    if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView({ behavior: "instant" });
    defiler();
  } catch (e) { console.warn("Scène 3D indisponible :", e); scene = null; sansTroisD(); }
}
if (document.readyState === "complete") lancer(); else addEventListener("load", lancer, { once: true });
