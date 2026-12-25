// La Terre vue de l'orbite, puis les plongées vers les barrages. Dessinée à la demande, jamais en boucle continue.
// Unité : le rayon de la Terre. Les images viennent de la NASA, de l'USGS et de l'IGN (voir CREDITS.md).
const RAD = Math.PI / 180, RAYON_M = 6371000, CHAMP = 30;
const ORANGE = 0xee813c, VERT = 0x76b861, MARINE = 0x111a4c;

export const borner = (v, a, b) => Math.min(b, Math.max(a, v));
const tourner = (lon) => ((((lon + 180) % 360) + 360) % 360) - 180;
const doux = (k) => 1 - (1 - k) ** 3;
const pente = (a, b, x) => { const k = borner((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

export function creerScene(THREE, { canvas, etiquettes, barrages, reduit, poser, surPose, surMouvement, perdre }) {
  const boite = canvas.parentElement;
  const rendu = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  rendu.setClearColor(0x000000, 0);
  const monde = new THREE.Scene(), camera = new THREE.PerspectiveCamera(CHAMP, 1, 0.05, 20);
  const vec = (lat, lon, r = 1) => new THREE.Vector3(
    Math.cos(lat * RAD) * Math.sin(lon * RAD) * r, Math.sin(lat * RAD) * r, Math.cos(lat * RAD) * Math.cos(lon * RAD) * r);
  const repereLocal = (lat, lon) => ({
    haut: vec(lat, lon),
    est: new THREE.Vector3(Math.cos(lon * RAD), 0, -Math.sin(lon * RAD)),
    nord: new THREE.Vector3(-Math.sin(lat * RAD) * Math.sin(lon * RAD), Math.cos(lat * RAD), -Math.sin(lat * RAD) * Math.cos(lon * RAD)),
  });

  /* ---------- images ---------- */
  const chargeur = new THREE.TextureLoader(), finesse = Math.min(8, rendu.capabilities.getMaxAnisotropy());
  const image = (nom, fait) => {
    const t = chargeur.load(`img/${nom}.webp`, () => { fait?.(); demander(); });
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = finesse;
    return t;
  };

  /* ---------- la Terre ---------- */
  const petit = Math.min(innerWidth, innerHeight) < 600;
  const matTerre = new THREE.ShaderMaterial({
    uniforms: { carte: { value: null }, bord: { value: 1 } },
    vertexShader: `varying vec2 vUv; varying vec3 vN, vP;
      void main(){ vUv=uv; vN=normalize(position); vP=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`,
    fragmentShader: `uniform sampler2D carte; uniform float bord; varying vec2 vUv; varying vec3 vN, vP;
      void main(){ float f=max(0.,dot(normalize(vN),normalize(cameraPosition-vP)));
        vec3 c=texture2D(carte,vUv).rgb;
        c=mix(c, c*(.72+.4*f)+vec3(.30,.48,.85)*pow(1.-f,2.6)*.62, bord);
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  });
  const pos = [], uv = [], idx = [], NX = 192, NY = 96;
  for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) {
    const p = vec(-90 + (180 * j) / NY, -180 + (360 * i) / NX);
    pos.push(p.x, p.y, p.z); uv.push(i / NX, j / NY);
  }
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { const a = j * (NX + 1) + i, d = a + NX + 1; idx.push(a, a + 1, d + 1, a, d + 1, d); }
  const geo = (p, u, n) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(u, 2));
    g.setIndex(n);
    return g;
  };
  const terre = new THREE.Mesh(geo(pos, uv, idx), matTerre);
  terre.visible = false;
  matTerre.uniforms.carte.value = image(petit ? "terre-2k" : "terre", () => { terre.visible = air.visible = true; boite.classList.add("prete"); entree(); });
  // Fine couche d'air sur le bord du disque.
  const air = new THREE.Mesh(new THREE.SphereGeometry(1.035, 96, 64), new THREE.ShaderMaterial({
    transparent: true, side: THREE.BackSide, depthWrite: false, uniforms: { force: { value: 1 } },
    vertexShader: "varying vec3 vN, vP; void main(){ vN=normalize(position); vP=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }",
    fragmentShader: "uniform float force; varying vec3 vN, vP; void main(){ float f=max(0.,-dot(normalize(vN),normalize(cameraPosition-vP))); gl_FragColor=vec4(.36,.55,.95,pow(min(1.,f*3.6),2.)*.55*force); }",
  }));
  air.visible = false;
  monde.add(terre, air);

  /* ---------- images rapprochées, posées à leur vraie place ---------- */
  const NIVEAUX = [["region", 330, 0.34, 0.16], ["vallee", 48, 0.17, 0.06], ["local", 14, 0.045, 0.016], ["pres", 0, 0.0032, 0.0014]];
  const uni = (couleur, opacite = 1) => new THREE.MeshBasicMaterial({ color: couleur, transparent: true, opacity: opacite, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  function carreau(b, nom, demiKm, rang) {
    const N = 24, p = [], u = [], n = [], centre = vec(b.la, b.lo);
    const dLat = demiKm / 111.32, dLon = dLat / Math.cos(b.la * RAD);
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const v = vec(b.la + dLat * (2 * j / N - 1), b.lo + dLon * (2 * i / N - 1)).sub(centre);
      p.push(v.x, v.y, v.z); u.push(i / N, j / N);
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i, d = a + N + 1; n.push(a, a + 1, d + 1, a, d + 1, d); }
    const m = new THREE.Mesh(geo(p, u, n), new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      uniforms: { carte: { value: null }, voile: { value: 0 } },
      vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }",
      fragmentShader: `uniform sampler2D carte; uniform float voile; varying vec2 vUv;
        void main(){ vec2 e=min(vUv,1.-vUv); float a=smoothstep(0.,.14,e.x)*smoothstep(0.,.14,e.y);
          gl_FragColor=vec4(texture2D(carte,vUv).rgb,a*voile);
          #include <colorspace_fragment>
        }`,
    }));
    m.position.copy(centre); m.renderOrder = 1 + rang; m.visible = false; m.frustumCulled = false;
    m.userData = { nom: `${b.cle}-${nom}`, pret: false };
    monde.add(m);
    return m;
  }
  function ouvrage(b) {
    // Un voile à la longueur de la crête (relevée sur l'image) et à la hauteur du registre, en mètres.
    const g = new THREE.Group(), l = repereLocal(b.la, b.lo);
    g.matrixAutoUpdate = false;
    g.matrix.makeBasis(l.est, l.haut, l.nord.clone().negate()).scale(new THREE.Vector3(1, 1, 1).divideScalar(RAYON_M)).setPosition(l.haut);
    const pts = b.crete, longueurs = pts.slice(1).map((q, i) => Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1])), total = longueurs.reduce((s, v) => s + v, 0);
    const mur = new THREE.Mesh(new THREE.BufferGeometry(), uni(ORANGE, 0.62));
    mur.geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array((pts.length) * 6), 3));
    mur.geometry.setIndex(pts.slice(1).flatMap((_, i) => [i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2]));
    mur.frustumCulled = false; mur.renderOrder = 8;
    const tige = (couleur) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 8), uni(couleur)); m.renderOrder = 9; m.frustumCulled = false; return m; };
    const aretes = pts.slice(1).map(() => tige(0xffffff)), mat = tige(0xffffff), tour = tige(MARINE), tourBlanche = tige(0xffffff);
    tourBlanche.renderOrder = 8;
    g.add(mur, ...aretes, mat, tourBlanche, tour);
    g.visible = false; monde.add(g);
    const Y = new THREE.Vector3(0, 1, 0);
    const tendre = (m, a, c, r) => {
      const d = c.clone().sub(a), n = d.length();
      m.visible = n > 0.5; if (!m.visible) return;
      m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(Y, d.divideScalar(n)); m.scale.set(r, n, r);
    };
    const auMonde = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(g.matrix);
    return {
      g,
      regler(k, d, eiffel) {
        g.visible = k > 0.001;
        if (!g.visible) return;
        const r = d * RAYON_M * 0.0011, H = b.h, at = mur.geometry.attributes.position;
        let reste = total * k, bout = null, milieu = null;
        pts.forEach((q, i) => {
          let [x, n] = q;
          if (i) {
            const L = longueurs[i - 1], f = borner(reste / L, 0, 1), [px, pn] = pts[i - 1];
            x = px + (x - px) * f; n = pn + (n - pn) * f;
            tendre(aretes[i - 1], new THREE.Vector3(px, H, -pn), new THREE.Vector3(x, H, -n), r);
            if (f <= 0) aretes[i - 1].visible = false;
            reste -= L * f;
            if (f <= 0 && bout) [x, n] = bout;
            if (!milieu || i <= pts.length / 2) milieu = [x, n];
          }
          bout = [x, n];
          at.setXYZ(i * 2, x, 0, -n); at.setXYZ(i * 2 + 1, x, H, -n);
        });
        at.needsUpdate = true;
        tendre(mat, new THREE.Vector3(bout[0], 0, -bout[1]), new THREE.Vector3(bout[0], H, -bout[1]), r * 1.4);
        const [ex, en] = b.eiffel;
        tour.visible = tourBlanche.visible = eiffel;
        if (eiffel) { const a = new THREE.Vector3(ex, 0, -en), c = new THREE.Vector3(ex, 330, -en); tendre(tour, a, c, r * 1.5); tendre(tourBlanche, a, c, r * 2.6); }
        marques.crete = k > 0.35 ? auMonde(milieu[0], H, -milieu[1]) : null;
        marques.hauteur = k > 0.95 ? auMonde(bout[0], H / 2, -bout[1]) : null;
        marques.eiffel = eiffel ? auMonde(ex, 330, -en) : null;
      },
    };
  }
  const lieux = barrages.map((b) => ({ b, haut: vec(b.la, b.lo), carreaux: NIVEAUX.map(([nom, km], i) => (nom === "pres" && !b.pres ? null : carreau(b, nom, km || b.pres, i))), ouvrage: ouvrage(b), k: 0 }));

  /* ---------- repères de la partie ---------- */
  const Y = new THREE.Vector3(0, 1, 0), objets = new Set();
  const planter = (o, lat, lon) => { o.position.copy(vec(lat, lon, 1.0005)); o.quaternion.setFromUnitVectors(Y, vec(lat, lon)); };
  const epingle = new THREE.Group(), plein = (c) => new THREE.MeshBasicMaterial({ color: c });
  const tigeEp = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.1, 8), plein(0xffffff)); tigeEp.position.y = 0.05;
  const tete = new THREE.Mesh(new THREE.SphereGeometry(0.024, 24, 16), plein(ORANGE)); tete.position.y = 0.11;
  epingle.add(tigeEp, tete); epingle.visible = false;
  const anneau = (r1, r2, c) => { const m = new THREE.Mesh(new THREE.RingGeometry(r1, r2, 48), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, transparent: true })); m.geometry.rotateX(-Math.PI / 2); m.geometry.translate(0, 0.004, 0); return m; };
  const viseur = anneau(0.017, 0.025, ORANGE), onde = anneau(0.9, 1, 0xffffff);
  viseur.visible = onde.visible = false; onde.userData.libre = true;
  monde.add(epingle, viseur, onde); objets.add(epingle).add(viseur);
  const grandCercle = (c) => {
    const l = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
    l.geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(361 * 6), 3));
    l.geometry.setIndex(Array.from({ length: 360 }, (_, i) => [i * 2, i * 2 + 1, i * 2 + 3, i * 2, i * 2 + 3, i * 2 + 2]).flat());
    l.frustumCulled = false; l.visible = false; monde.add(l);
    return l;
  };
  // Bande de tous les points situés à la même distance d'un lieu.
  function ouvrir(cercle, centre, angle, largeur) {
    const u = new THREE.Vector3().crossVectors(Math.abs(centre.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : Y, centre).normalize(), w = new THREE.Vector3().crossVectors(centre, u), at = cercle.geometry.attributes.position;
    for (let i = 0; i <= 360; i++) for (const s of [0, 1]) {
      const a = Math.max(0, angle + (s - 0.5) * largeur), t = i * RAD;
      const p = centre.clone().multiplyScalar(Math.cos(a)).addScaledVector(u, Math.sin(a) * Math.cos(t)).addScaledVector(w, Math.sin(a) * Math.sin(t)).multiplyScalar(1.003);
      at.setXYZ(i * 2 + s, p.x, p.y, p.z);
    }
    at.needsUpdate = true; cercle.visible = angle > 0.001;
  }
  const cercleJeu = grandCercle(ORANGE), cercleRegle = grandCercle(ORANGE), borne = anneau(0.012, 0.022, VERT);
  borne.visible = false; monde.add(borne); objets.add(borne);

  /* ---------- vue ---------- */
  const marques = {}, animations = new Set();
  const pose = { lat: 24, lon: -60, d: 9, tilt: 0, az: 0, ox: 0, oy: 0 }, libre = { lat: 26, lon: 14, zoom: 1 };
  let L = 1, H = 1, trame = 0, visible = true, perdu = false, but = null, arc = null, coup = 0, mode = "jeu", eiffel = false, tour = { az: 0, tilt: 0 }, regle = 0;
  const distanceGlobe = () => 3.95 * Math.max(1, 0.98 * H / L) ;

  function cadrer() {
    const l = repereLocal(pose.lat, pose.lon), t = pose.tilt * RAD, a = pose.az * RAD;
    const cap = l.nord.clone().multiplyScalar(Math.cos(a)).addScaledVector(l.est, Math.sin(a));
    camera.position.copy(l.haut).addScaledVector(l.haut, pose.d * Math.cos(t)).addScaledVector(cap, -pose.d * Math.sin(t));
    camera.up.copy(cap).multiplyScalar(Math.cos(t)).addScaledVector(l.haut, Math.sin(t));
    camera.near = pose.d * 0.08; camera.far = pose.d + 3;
    camera.lookAt(l.haut);
    camera.setViewOffset(L, H, -pose.ox * L, -pose.oy * H, L, H);
    camera.updateMatrixWorld();
    return l;
  }
  const projeter = (p) => { const q = p.clone().project(camera); return [((q.x + 1) / 2) * L, ((1 - q.y) / 2) * H]; };
  const devant = (p) => { const n = p.clone().normalize(); return n.dot(camera.position.clone().sub(n)) > -0.02; };
  function etiqueter() {
    for (const [nom, e] of Object.entries(etiquettes)) {
      const p = marques[nom]; e.hidden = !p;
      if (!p) continue;
      const [x, y] = projeter(p), l = e.offsetWidth / 2, h = e.offsetHeight, jeu = nom === "valider";
      const cache = pose.d > 0.5 && !devant(p);
      if (jeu && cache) { e.style.transform = `translate(${L / 2 - l}px, ${H / 2}px)`; continue; }
      e.classList.toggle("cachee", cache);
      if (nom === "hauteur") { e.style.transform = `translate(${Math.round(borner(x + 12, 14, L - 2 * l - 14))}px, ${Math.round(borner(y - h / 2, 14, H - h - 44))}px)`; continue; }
      e.style.transform = `translate(${Math.round(borner(x, l + 14, L - l - 14) - l)}px, ${Math.round(borner(jeu ? y + 16 : y - h - 12, 70, H - h - 14))}px)`;
    }
  }
  function dessiner() {
    const l = cadrer(), proche = 1 - pente(0.25, 1.4, pose.d);
    matTerre.uniforms.bord.value = 1 - proche; air.material.uniforms.force.value = 1 - proche;
    for (const x of lieux) {
      const angle = x.haut.angleTo(l.haut), pres = angle < 0.09;
      x.carreaux.forEach((m, i) => {
        if (!m) return;
        const [, , haut, bas] = NIVEAUX[i], v = pres ? 1 - pente(Math.log(bas), Math.log(haut), Math.log(pose.d)) : 0;
        m.visible = m.userData.pret && v > 0.002; m.material.uniforms.voile.value = v;
      });
      if (!pres) x.ouvrage.g.visible = false;
    }
    marques.crete = marques.hauteur = marques.eiffel = null;
    const actif = but?.lieu != null ? lieux[but.lieu] : null;
    for (const x of lieux) if (x !== actif) x.ouvrage.g.visible = false;
    if (actif && actif.haut.angleTo(l.haut) < 0.02 && pose.d < 0.03) actif.ouvrage.regler(but.k, pose.d, eiffel);
    const ech = Math.min(1.25, pose.d / 3.4);
    for (const o of objets) o.scale.setScalar(ech * (o.userData.taille ?? 1));
    if (cercleRegle.visible) borne.visible = true;
    rendu.render(monde, camera);
    etiqueter();
    surPose({ altitude: pose.d * Math.cos(pose.tilt * RAD) * RAYON_M / 1000, metresParPixel: (2 * pose.d * RAYON_M * Math.tan((CHAMP / 2) * RAD)) / H, lat: pose.lat, lon: pose.lon, lieu: pose.d < 0.2 ? lieux.findIndex((x) => x.haut.angleTo(l.haut) < 0.09) : -1, d: pose.d });
  }
  function demander() { if (!trame && visible && !document.hidden && !perdu) trame = requestAnimationFrame(etape); }
  let dernier = 0;
  function etape(t) {
    trame = 0;
    const dt = Math.min(50, t - dernier || 16); dernier = t;
    for (const a of [...animations]) { a.debut ??= t; const k = Math.min(1, (t - a.debut) / a.ms); a.pas(k); if (k === 1) animations.delete(a); }
    const encore = suivre(dt);
    dessiner();
    if (encore || animations.size) demander();
  }
  // La caméra rejoint sa cible en douceur ; la cible dépend seulement du défilement et des gestes.
  function suivre(dt) {
    const c = but && mode !== "jeu" ? but : { lat: libre.lat, lon: libre.lon, d: distanceGlobe() / libre.zoom, tilt: 0, az: 0, ...decalage() };
    const f = reduit() ? 1 : 1 - Math.exp(-dt / 95);
    let ecart = 0;
    const vers = (cle, v, unite, boucle) => { let e = v - pose[cle]; if (boucle) e = tourner(e); ecart = Math.max(ecart, Math.abs(e) / unite); pose[cle] += e * f; };
    const fin = Math.min(1, pose.d);
    vers("lat", c.lat, 0.02 * fin); vers("lon", c.lon, 0.02 * fin, true); pose.lon = tourner(pose.lon);
    vers("tilt", borner(c.tilt + (c.lieu != null ? tour.tilt : 0), 0, 78), 0.03); vers("az", c.az + (c.lieu != null ? tour.az : 0), 0.03, true);
    vers("ox", c.ox, 0.0004); vers("oy", c.oy, 0.0004);
    const e = Math.log(c.d) - Math.log(pose.d); ecart = Math.max(ecart, Math.abs(e) / 0.0006); pose.d *= Math.exp(e * f);
    if (ecart < 1 || f === 1) { Object.assign(pose, { lat: c.lat, lon: tourner(c.lon), d: c.d, ox: c.ox, oy: c.oy }); return false; }
    return true;
  }
  let decalage = () => ({ ox: 0, oy: 0 });
  function animer(ms, pas, attente = 0) {
    if (reduit()) { pas(1); demander(); return; }
    animations.add({ ms: ms + attente, pas: (k) => pas(borner((k * (ms + attente) - attente) / ms, 0, 1)) }); demander();
  }
  function entree() { if (reduit()) pose.d = distanceGlobe(); demander(); }
  function bouger(v) {
    if (v.lat != null) libre.lat = borner(v.lat, -80, 80);
    if (v.lon != null) libre.lon = tourner(v.lon);
    if (v.zoom != null) libre.zoom = borner(v.zoom, 1, 7);
    demander();
  }

  /* ---------- gestes ---------- */
  function viser(x, y) {
    const r = canvas.getBoundingClientRect();
    cadrer();
    const dir = new THREE.Vector3(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2, 0.5).unproject(camera).sub(camera.position).normalize();
    const b = camera.position.dot(dir), d = b * b - camera.position.lengthSq() + 1;
    if (d < 0) return null;
    const p = camera.position.clone().addScaledVector(dir, -b - Math.sqrt(d)).normalize();
    return { lat: Math.asin(borner(p.y, -1, 1)) / RAD, lon: Math.atan2(p.x, p.z) / RAD };
  }
  const doigts = new Map();
  let geste = null;
  const ecartDoigts = () => { const [a, b] = [...doigts.values()]; return Math.hypot(a.x - b.x, a.y - b.y) || 1; };
  canvas.addEventListener("pointerdown", (e) => {
    if (e.button) return;
    canvas.setPointerCapture(e.pointerId);
    doigts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    geste = { x: e.clientX, y: e.clientY, parcouru: 0, seul: doigts.size === 1 && (geste?.seul ?? true), pince: doigts.size === 2 ? ecartDoigts() : 0, zoom: libre.zoom };
    viseur.visible = false; demander();
  });
  canvas.addEventListener("pointermove", (e) => {
    const d = doigts.get(e.pointerId);
    if (!d) {
      if (e.pointerType !== "mouse") return;
      const p = mode === "plongee" ? null : viser(e.clientX, e.clientY);
      viseur.visible = !!p; if (p) planter(viseur, p.lat, p.lon);
      canvas.classList.toggle("dessus", !!p);
      demander();
      return;
    }
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    d.x = e.clientX; d.y = e.clientY;
    if (doigts.size === 2 && geste.pince) { geste.seul = false; if (mode === "jeu") bouger({ zoom: geste.zoom * (ecartDoigts() / geste.pince) }); return; }
    if (doigts.size > 1) return;
    geste.parcouru = Math.max(geste.parcouru, Math.hypot(e.clientX - geste.x, e.clientY - geste.y));
    if (geste.parcouru < (e.pointerType === "mouse" ? 4 : 10)) return;
    surMouvement?.();
    if (mode === "plongee") { tour.az += dx * 0.3; tour.tilt = borner(tour.tilt - dy * 0.2, -50, 18); demander(); return; }
    if (mode !== "jeu") return;
    const parPx = (2 * pose.d * Math.tan((CHAMP / 2) * RAD)) / H / RAD;
    bouger({ lon: libre.lon - (dx * parPx) / Math.max(0.35, Math.cos(libre.lat * RAD)), lat: libre.lat + dy * parPx });
  });
  const lacher = (e, annule) => {
    if (!doigts.delete(e.pointerId)) return;
    const clic = !annule && geste?.seul && geste.parcouru < (e.pointerType === "mouse" ? 4 : 10);
    if (doigts.size) { geste.pince = 0; geste.seul = false; geste.parcouru = Infinity; return; }
    geste = null;
    if (clic && mode !== "plongee") { const p = viser(e.clientX, e.clientY); if (p) poser(p, mode); }
  };
  canvas.addEventListener("pointerup", (e) => lacher(e, false));
  canvas.addEventListener("pointercancel", (e) => lacher(e, true));
  canvas.addEventListener("pointerleave", () => { viseur.visible = false; demander(); });
  // La molette seule fait défiler la page ; avec Ctrl (ou en pinçant le pavé tactile), elle zoome.
  canvas.addEventListener("wheel", (e) => {
    if (!e.ctrlKey || mode !== "jeu") return;
    e.preventDefault(); bouger({ zoom: libre.zoom * Math.exp(-e.deltaY * 0.006) });
  }, { passive: false });

  /* ---------- taille, visibilité, perte du contexte ---------- */
  function mesurer() {
    const l = boite.clientWidth, h = boite.clientHeight;
    if (!l || !h) return;
    L = l; H = h;
    rendu.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); rendu.setSize(L, H, false);
    camera.aspect = L / H; camera.updateProjectionMatrix();
    if (visible && !document.hidden && !perdu) dessiner();
  }
  const pause = () => { if (trame) { cancelAnimationFrame(trame); trame = 0; } };
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) demander(); else pause(); }).observe(boite);
  document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); else demander(); });
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); perdu = true; perdre(true); });
  canvas.addEventListener("webglcontextrestored", () => { perdu = false; perdre(false); demander(); });

  /* ---------- ce que la page peut demander ---------- */
  function charger(i) {
    lieux[i]?.carreaux.forEach((m) => { if (m && !m.userData.demande) { m.userData.demande = true; m.material.uniforms.carte.value = image(m.userData.nom, () => { m.userData.pret = true; }); } });
  }
  function epingler({ lat, lon }) {
    planter(epingle, lat, lon); planter(onde, lat, lon);
    epingle.visible = true; viseur.visible = false; marques.valider = vec(lat, lon);
    animer(300, (k) => { epingle.userData.taille = 0.4 + 0.6 * doux(k); });
    animer(700, (k) => { onde.visible = k > 0 && k < 1; onde.scale.setScalar(0.02 + 0.2 * doux(k)); onde.material.opacity = 1 - k; });
  }
  function effacer() {
    coup++;
    if (arc) { monde.remove(arc); arc.geometry.dispose(); arc.material.dispose(); arc = null; }
    epingle.visible = cercleJeu.visible = borne.visible = false; marques.distance = marques.valider = null; demander();
  }
  // Tend l'arc entre la réponse et le vrai barrage, puis trace le cercle des lieux à la même distance.
  function reveler(reponse, vrai, km) {
    const a = vec(reponse.lat, reponse.lon), b = vec(vrai.la, vrai.lo);
    if (a.dot(b) < -0.9999) b.applyAxisAngle(Y, 0.02).normalize();
    const angle = a.angleTo(b), n = ++coup, s = Math.sin(angle), fleche = Math.min(0.34, angle * 0.24) + 0.004;
    const enArc = (t) => (s < 1e-5 ? a.clone().lerp(b, t) : a.clone().multiplyScalar(Math.sin((1 - t) * angle) / s).addScaledVector(b, Math.sin(t * angle) / s)).normalize().multiplyScalar(1.002 + fleche * Math.sin(Math.PI * t));
    const milieu = enArc(0.5).normalize(), zoom = borner(0.5 / Math.sin(Math.max(0.05, angle / 2)), 1, 2.4);
    marques.valider = null; planter(borne, vrai.la, vrai.lo);
    if (angle > 1e-4) {
      class Trajet extends THREE.Curve { getPoint(t, p = new THREE.Vector3()) { return p.copy(enArc(t)); } }
      arc = new THREE.Mesh(new THREE.TubeGeometry(new Trajet(), 96, 0.0075 * zoom ** -0.75, 8), plein(ORANGE));
      arc.geometry.setDrawRange(0, 0); monde.add(arc);
    }
    bouger({ lat: Math.asin(borner(milieu.y, -1, 1)) / RAD - 14 / zoom, lon: Math.atan2(milieu.x, milieu.z) / RAD, zoom });
    animer(1000, (k) => {
      if (n !== coup || k === 0) return;
      const e = doux(k);
      arc?.geometry.setDrawRange(0, Math.round(e * 96) * 48);
      etiquettes.distance.textContent = `${Math.round(km * e).toLocaleString("fr-FR")} km`;
      marques.distance = enArc(Math.max(0.02, e / 2));
    }, 350);
    animer(600, (k) => { if (n !== coup || k === 0) return; borne.visible = true; borne.userData.taille = 0.4 + 0.9 * doux(k); if (angle > 1e-4) ouvrir(cercleJeu, b, angle * doux(k), 0.008 / zoom); }, 1250);
  }
  function mesurerRegle(b, km, repere) {
    regle = km; const c = vec(b.la, b.lo);
    ouvrir(cercleRegle, c, (km * 1000) / RAYON_M, 0.012); planter(borne, b.la, b.lo); borne.visible = true; borne.userData.taille = 1.3;
    if (repere) { planter(epingle, repere.lat, repere.lon); epingle.visible = true; } else if (mode === "regle") epingle.visible = false;
    demander();
  }
  function suivreDefilement(c, m) {
    if (m !== mode) {
      if (mode === "regle") { cercleRegle.visible = borne.visible = epingle.visible = false; }
      if (m === "plongee") viseur.visible = false;
      tour = { az: 0, tilt: 0 }; mode = m;
    } else if (c?.lieu !== but?.lieu) tour = { az: 0, tilt: 0 };
    but = c; demander();
  }
  new ResizeObserver(mesurer).observe(boite);
  mesurer();
  return {
    epingler, effacer, reveler, bouger, charger, demander, suivreDefilement, mesurerRegle, libre, distanceGlobe,
    centrage(f) { decalage = f; demander(); },
    tournerAutour(az) { tour.az += az; demander(); },
    comparer(oui) { eiffel = oui; demander(); },
    centre: () => ({ lat: libre.lat, lon: libre.lon }),
  };
}
