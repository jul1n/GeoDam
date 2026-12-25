import { distanceKm, points, MANCHES, INDICES_MAX } from "./regle.js";

const $ = (id) => document.getElementById(id);
const nombre = (v) => Math.round(v).toLocaleString("fr-FR");
const pts = (v) => `${nombre(v)} point${v > 1 ? "s" : ""}`;
const mouvement = matchMedia("(prefers-reduced-motion: reduce)");
const racine = document.documentElement;

/* ---------- barrages de l'extrait ----------
   Position et rang de notoriété : public/data/photos.json du projet (positions Wikidata). Indices écrits pour cette page. */
const BARRAGES = [
  { nom: "Atatürk", titre: "le barrage Atatürk", la: 37.4817, lo: 38.3175, amorce: "Il retient l’un des deux grands fleuves de la Mésopotamie.", indices: ["En Asie", "En Turquie", "Sur l’Euphrate, près de Şanlıurfa"], lieu: "Turquie, sur l’Euphrate." },
  { nom: "Daniel-Johnson (Manic-5)", titre: "le barrage Daniel-Johnson, dit Manic-5", la: 50.6469, lo: -68.7242, amorce: "Ses voûtes de béton barrent une rivière qui rejoint le Saint-Laurent.", indices: ["En Amérique du Nord", "Au Canada", "Au Québec, sur la rivière Manicouagan"], lieu: "Canada, sur la rivière Manicouagan, au Québec." },
  { nom: "Guri", titre: "le barrage de Guri", la: 7.7656, lo: -63.0003, amorce: "Sa rivière se jette dans l’Orénoque.", indices: ["En Amérique du Sud", "Au Venezuela", "Sur le Caroní, dans l’État de Bolívar"], lieu: "Venezuela, sur le Caroní." },
  { nom: "Gariep", titre: "le barrage de Gariep", la: -30.6228, lo: 25.5064, amorce: "Le fleuve qu’il retient traverse le pays d’est en ouest, jusqu’à l’Atlantique.", indices: ["En Afrique", "En Afrique du Sud", "Sur l’Orange, au sud de la province de l’État-Libre"], lieu: "Afrique du Sud, sur le fleuve Orange." },
  { nom: "Mauvoisin", titre: "le barrage de Mauvoisin", la: 45.998, lo: 7.3488, amorce: "Une voûte de béton au fond d’une haute vallée.", indices: ["En Europe", "En Suisse", "En Valais, dans le val de Bagnes"], lieu: "Suisse, dans le Valais." },
];

/* ---------- thème ---------- */
let globe = null;
const theme = () => (racine.dataset.theme === "sombre" ? "sombre" : "clair");
function appliquerTheme(nom) {
  if (nom === "sombre") racine.dataset.theme = "sombre"; else delete racine.dataset.theme;
  $("theme").setAttribute("aria-pressed", String(nom === "sombre"));
  document.querySelector('meta[name="theme-color"]').content = nom === "sombre" ? "#0b1136" : "#f3f3f3";
  globe?.changerTheme(nom);
}
$("theme").addEventListener("click", () => {
  const nom = theme() === "sombre" ? "clair" : "sombre";
  appliquerTheme(nom);
  try { localStorage.setItem("vitrine-geodam-theme", nom); } catch { /* stockage indisponible */ }
});
appliquerTheme(theme());

/* ---------- la partie ---------- */
const etat = { rang: 0, indices: 0, reponse: null, fini: false, resultats: [] };
const total = () => etat.resultats.reduce((s, r) => s + r.gain, 0);
const annoncer = (texte) => { $("annonce").textContent = ""; setTimeout(() => { $("annonce").textContent = texte; }, 60); };
const cote = (v, plus, moins) => `${Math.abs(v).toLocaleString("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}° ${v < 0 ? moins : plus}`;
const lire = (p) => `${cote(p.lat, "N", "S")} · ${cote(p.lon, "E", "O")}`;
const dire = (p) => `${cote(p.lat, "nord", "sud")}, ${cote(p.lon, "est", "ouest")}`;
const releve = (p) => { $("releve").textContent = p ? lire(p) : etat.reponse ? lire(etat.reponse) : ""; };

function compteur() {
  $("rang").textContent = `Barrage ${Math.min(etat.rang + 1, MANCHES)} sur ${MANCHES}`;
  $("total").textContent = pts(total());
}
function boutonIndice() {
  const fini = etat.indices >= INDICES_MAX;
  $("indice").textContent = fini ? "Plus d’indice" : "Indice (−10 %)";
  $("indice").setAttribute("aria-disabled", String(fini));   // pas « disabled » : le focus clavier resterait sans point d'appui
}
function ouvrirManche(focus) {
  const b = BARRAGES[etat.rang];
  Object.assign(etat, { indices: 0, reponse: null, fini: false });
  $("question").textContent = `Où est ${b.titre} ?`;
  $("amorce").textContent = b.amorce;
  $("indices").replaceChildren();
  $("coordonnees").reset();
  $("valider").disabled = true;
  $("jeu").hidden = false; $("verdict").hidden = true; $("bilan").hidden = true;
  compteur(); boutonIndice(); releve(null);
  globe?.effacer();
  if (focus) { globe?.aller({ lat: 20, zoom: 1 }); $("question").focus({ preventScroll: true }); montrerScene(); }
}
function montrerScene() {
  const r = $("scene").getBoundingClientRect();
  if (r.top < 0 || r.top > innerHeight * 0.6) $("scene").scrollIntoView({ block: "start", behavior: mouvement.matches ? "auto" : "smooth" });
}
function poser(p) {
  if (etat.fini) return;
  etat.reponse = p;
  $("valider").disabled = false;
  globe?.epingler(p); releve(null);
  annoncer(`Repère placé : ${dire(p)}.`);
}
function valider() {
  if (!etat.reponse || etat.fini) return;
  const b = BARRAGES[etat.rang], km = distanceKm(etat.reponse.lat, etat.reponse.lon, b.la, b.lo), gain = points(km, etat.indices);
  etat.fini = true;
  etat.resultats.push({ nom: b.nom, km, gain });
  $("ecart").textContent = `À ${nombre(km)} km`;
  $("gain").textContent = `${pts(gain)}${etat.indices ? ` (−${etat.indices * 10} % pour les indices)` : ""}`;
  $("lieu").textContent = b.lieu;
  $("suivant").textContent = etat.rang + 1 < MANCHES ? "Barrage suivant" : "Voir mon total";
  $("jeu").hidden = true; $("verdict").hidden = false;
  compteur();
  globe?.reveler(etat.reponse, { lat: b.la, lon: b.lo }, km);
  $("suivant").focus({ preventScroll: true });
  montrerScene();
  annoncer(`Le vrai barrage est à ${nombre(km)} kilomètres de votre repère. ${pts(gain)}. ${b.lieu}`);
}
function terminer() {
  $("verdict").hidden = true; $("bilan").hidden = false;
  $("question").textContent = `${pts(total())} sur ${nombre(MANCHES * 5000)}`;
  $("recapitulatif").replaceChildren(...etat.resultats.map((r) => {
    const li = document.createElement("li"), n = document.createElement("span"), d = document.createElement("span"), g = document.createElement("b");
    n.textContent = r.nom; d.textContent = `${nombre(r.km)} km`; g.textContent = nombre(r.gain);
    li.append(n, " ", d, " ", g);
    return li;
  }));
  $("question").focus({ preventScroll: true });
}
$("valider").addEventListener("click", valider);
$("suivant").addEventListener("click", () => {
  etat.rang++;
  if (etat.rang < MANCHES) ouvrirManche(true); else terminer();
});
$("rejouer").addEventListener("click", () => { etat.rang = 0; etat.resultats = []; ouvrirManche(true); });
$("indice").addEventListener("click", () => {
  if (etat.indices >= INDICES_MAX || etat.fini) return;
  const li = document.createElement("li");
  li.textContent = BARRAGES[etat.rang].indices[etat.indices++];
  $("indices").append(li);
  boutonIndice(); annoncer(`Indice ${etat.indices} : ${li.textContent}.`);
});
$("coordonnees").addEventListener("submit", (e) => {
  e.preventDefault();
  const lat = e.target.elements.lat.valueAsNumber, lon = e.target.elements.lon.valueAsNumber;
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
  poser({ lat, lon }); globe?.aller({ lat, lon });
});
ouvrirManche(false);

/* ---------- commandes du globe, au bouton et au clavier ---------- */
const PAS = 20;
function vue(action, clavier) {
  if (!globe) return;
  const v = globe.vue, pas = PAS / v.zoom;
  const but = { ouest: { lon: v.lon - pas }, est: { lon: v.lon + pas }, nord: { lat: Math.min(78, v.lat + pas) }, sud: { lat: Math.max(-78, v.lat - pas) }, plus: { zoom: v.zoom * 1.5 }, moins: { zoom: v.zoom / 1.5 } }[action];
  $("scene").classList.add("vise");
  if (clavier) { globe.bouger(but); lireCentre(); } else { globe.aller(but, 320); setTimeout(lireCentre, mouvement.matches ? 0 : 360); }
}
let attente = 0;
function lireCentre() {
  $("releve").textContent = lire(globe.centre());
  clearTimeout(attente);
  attente = setTimeout(() => annoncer(`Centre du globe : ${dire(globe.centre())}.`), 500);
}
const placerAuCentre = () => { if (globe) { clearTimeout(attente); poser(globe.centre()); } };
$("commandes").addEventListener("click", (e) => { const a = e.target.closest("[data-vue]")?.dataset.vue; if (a) vue(a, false); });
$("au-centre").addEventListener("click", placerAuCentre);
const TOUCHES = { ArrowLeft: "ouest", ArrowRight: "est", ArrowUp: "nord", ArrowDown: "sud", "+": "plus", "=": "plus", "-": "moins", "−": "moins" };
$("globe").addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (TOUCHES[e.key]) { e.preventDefault(); vue(TOUCHES[e.key], true); }
  else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (!e.repeat) placerAuCentre(); }
});
$("globe").addEventListener("pointerdown", () => $("scene").classList.remove("vise"));

/* ---------- courbe des points ---------- */
function courbe() {
  const km = $("distance").valueAsNumber, n = Number(document.querySelector('input[name="nb"]:checked').value), p = points(km, n);
  $("resultat").textContent = `${nombre(km)} km${n ? `, ${n} indice${n > 1 ? "s" : ""}` : ""} : ${pts(p)}`;
  $("distance").setAttribute("aria-valuetext", `${nombre(km)} kilomètres`);
  const y = 210 - (p / 5000) * 190, c = $("curseur");
  c.setAttribute("transform", `translate(${40 + (km / 8000) * 580} ${y})`);
  c.querySelector("path").setAttribute("d", `M0 0V${210 - y}`);
}
document.querySelector(".reglages").addEventListener("input", courbe);
courbe();

/* ---------- la 3D arrive après le texte ---------- */
function sansTroisD() {
  $("globe").hidden = true; $("etiquette").hidden = true; $("releve").hidden = true;
  $("scene").classList.remove("prete"); $("commandes").classList.remove("pretes");
  $("secours").hidden = false; $("mode-emploi").hidden = true; $("saisie").open = true;
}
async function lancer3D() {
  try {
    const [THREE, { creerGlobe }] = await Promise.all([import("./vendor/three.module.min.js"), import("./globe.js")]);
    const canvas = $("globe");
    canvas.hidden = false;
    globe = creerGlobe(THREE, {
      canvas, etiquette: $("etiquette"), theme: theme(), reduit: () => mouvement.matches, poser, survoler: releve,
      perdre: (oui) => {
        if (oui) return sansTroisD();
        canvas.hidden = false; $("releve").hidden = false; $("secours").hidden = true; $("mode-emploi").hidden = false;
        $("scene").classList.add("prete"); $("commandes").classList.add("pretes");
      },
    });
    $("scene").classList.add("prete"); $("commandes").classList.add("pretes");
    // Le visiteur a pu répondre par coordonnées avant l'arrivée du globe.
    if (etat.reponse) {
      const b = BARRAGES[etat.rang];
      globe.epingler(etat.reponse);
      if (etat.fini && b) globe.reveler(etat.reponse, { lat: b.la, lon: b.lo }, etat.resultats.at(-1).km);
    }
  } catch (e) {
    console.warn("Globe 3D indisponible :", e);
    globe = null; sansTroisD();
  }
}
const guetteur = new IntersectionObserver((vus) => {
  if (!vus.some((v) => v.isIntersecting)) return;
  guetteur.disconnect();
  if ("requestIdleCallback" in window) requestIdleCallback(lancer3D, { timeout: 1200 }); else setTimeout(lancer3D, 200);
}, { rootMargin: "200px" });
if (document.readyState === "complete") guetteur.observe($("scene"));
else window.addEventListener("load", () => guetteur.observe($("scene")), { once: true });
