/* ————— les signalements : une couleur par type, un seul gros objet blanc, la même lumière partout ————— */
const N0 = '#171A20', BL = '#fff', OMB = '#C9D0DA', VIT = '#2A313C';
/** Pastille : bord blanc, couleur pleine, un peu plus sombre en bas. L'objet dépasse, c'est lui qu'on reconnaît. */
const past = (c, f, dedans, bord = BL) => `<circle cx="40" cy="40" r="38" fill="${bord}"/><circle cx="40" cy="40" r="34" fill="${c}"/><path d="M6.600 46.500a34 34 0 0 0 66.800 0a60 60 0 0 1-66.800 0z" fill="${f}"/>${dedans}`;
/** Voiture de profil, 60 × 30, posée sur (0, 30). */
const profil = (x, y, k, r = 0, m = 1, c = BL) => `<g transform="translate(${x} ${y}) rotate(${r}) scale(${k * m} ${k}) translate(-30 -30)"><path d="M3 21.500C2 15.500 3.500 13.300 7.500 12.400L14.500 10.800C19 4.200 24 2 30 2h7c6 0 10.500 2 14 6.200l2.700 3.200 2.600.7c3.700 1 5 3.200 5.200 6.600l.2 3.800c.1 2.200-1 3.200-3 3.200H6c-1.900 0-2.700-1-3-4.200z" fill="${c}"/><path d="M2.900 19.500h58.300l.3 3c.1 2.200-1 3.200-3 3.200H6c-1.900 0-2.700-1-3-3.500z" fill="${OMB}"/><path d="M18.500 11.300C21.700 7 25 5.300 29.300 5.200v6.100z" fill="${VIT}"/><path d="M32.300 5.200h4.400c4.200 0 7.500 1.300 10 4.300l1.500 1.800H32.300z" fill="${VIT}"/><path d="M56.500 13.700c2.300.7 3.400 1.900 3.800 4h-3.600c-1.500 0-2.300-.8-2.100-2z" fill="#FFD24A"/><path d="M3.200 15.500h2.600c1.200 0 1.800.6 1.800 1.600s-.6 1.700-1.800 1.700H2.700c0-1.200.1-2.300.5-3.300z" fill="#FF4B3A"/>${[15.500, 47.500].map(a => `<circle cx="${a}" cy="25" r="6.400" fill="${N0}"/><circle cx="${a}" cy="25" r="2.700" fill="#DDE2E9"/>`).join('')}</g>`;
/** Voiture de dos, 48 × 40, posée sur (0, 0) au milieu des roues. */
const dos = (x, y, k, c = BL, o = OMB) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-19-7h8v6q0 1.500-1.500 1.500h-5q-1.500 0-1.500-1.500zM11-7h8v6q0 1.500-1.500 1.500h-5q-1.500 0-1.500-1.500z" fill="${N0}"/><path d="M-17-21l4-11.500C-12-35.500-10-37-7-37H7c3 0 5 1.500 6 4.500L17-21z" fill="${c}"/><path d="M-12.800-21.500l2.900-8.700c.6-1.900 1.600-2.700 3.400-2.700h13c1.800 0 2.800.8 3.400 2.700l2.900 8.700z" fill="${VIT}"/><path d="M-22-16c0-4 2.500-6 6-6h32c3.500 0 6 2 6 6v9c0 2-1.200 3-3 3h-38c-1.800 0-3-1-3-3z" fill="${c}"/><path d="M-22-10.500h44V-7c0 2-1.200 3-3 3h-38c-1.800 0-3-1-3-3z" fill="${o}"/><path d="M-22-17.500h7.500c1.400 0 2 .8 2 2s-.7 2.300-2 2.300H-22zM22-17.500h-7.500c-1.400 0-2 .8-2 2s.7 2.300 2 2.300H22z" fill="#F0301F"/><rect x="-6.500" y="-10" width="13" height="4.200" rx="1.200" fill="#fff" stroke="#9BA5B3" stroke-width=".7"/></g>`;
const etoile = (x, y, r, n, c, q = .52, a0 = 0) => `<path d="M${[...Array(n * 2)].map((_, i) => { const a = a0 + i * Math.PI / n, d = i % 2 ? r * q : r; return `${(x + Math.sin(a) * d).toFixed(1)} ${(y - Math.cos(a) * d).toFixed(1)}`; }).join('L')}z" fill="${c}" stroke="${c}" stroke-width="1.600" stroke-linejoin="round"/>`;
const cone = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-25-7.500h50q4 0 4 3.800T25 0h-50q-4 0-4-3.700t4-3.800z" fill="#D9480A"/><path d="M-4.600-54Q-4-57 0-57t4.600 3L18.500-7.500h-37z" fill="#FF6A13"/><path d="M-8.700-40.200h17.400l3.900 13h-25.200zM-15.200-18.600h30.400l1.700 5.700h-33.800z" fill="#fff"/><path d="M0-57q4 0 4.600 3L18.500-7.500H5z" fill="#000" opacity=".12"/></g>`;
const nuage = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-17 11a11.500 11.500 0 0 1-1.500-22.900A16 16 0 0 1 12-15.500 13.400 13.400 0 0 1 15 11z" fill="#fff"/><path d="M-28.400 1.500A11.500 11.500 0 0 0-17 11h32A13.400 13.400 0 0 0 28.200 0Q14 6.500-3 5.500T-28.400 1.500z" fill="${OMB}"/></g>`;
const goutte = (x, y) => `<path d="M${x} ${y}q-4.200 6-4.200 8.800a4.200 4.200 0 0 0 8.400 0q0-2.800-4.200-8.800z" fill="#fff"/>`;
const TRI = (k = 1, x = 40, y = 40) => `<g transform="translate(${x} ${y}) scale(${k}) translate(-40 -40)"><path d="M40 12 70 64H10z" fill="#fff" stroke="#fff" stroke-width="19" stroke-linejoin="round"/><path d="M40 12 70 64H10z" fill="#FFC20E" stroke="#FFC20E" stroke-width="11" stroke-linejoin="round"/><path d="M12.500 59.500h55L70 64H10z" fill="#F0A400" stroke="#F0A400" stroke-width="11" stroke-linejoin="round"/><path d="M34 24.500q0-3 3-3h6q3 0 3 3l-1.600 20q-.2 3-2.900 3h-3q-2.700 0-2.900-3z" fill="${N0}"/><circle cx="40" cy="57.500" r="5.600" fill="${N0}"/></g>`;
const COUL = { rouge: ['#E5322B', '#C6211F'], orange: ['#FF7A12', '#E56200'], ardoise: ['#39424F', '#29303A'], petrole: ['#148A8F', '#0B7176'], ciel: ['#2E97F2', '#1C7ED6'], violet: ['#6E4BE8', '#5836CC'], jaune: ['#FFC20E', '#F0A400'] };
const pc = (c, d) => past(...COUL[c], d);
/** Rien ne sort de la pastille : un objet blanc y resterait invisible sur la feuille blanche. */
document.body.insertAdjacentHTML('beforeend', '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><clipPath id="net"><circle cx="40" cy="40" r="34"/></clipPath><clipPath id="bar"><rect x="11" y="29" width="58" height="20" rx="4"/></clipPath></svg>');
const net = d => `<g clip-path="url(#net)">${d}</g>`;
const vague = (y, c) => `<path d="M2 ${y}q6.300-6 12.700 0t12.700 0 12.700 0 12.700 0 12.700 0 12.700 0V80H2z" fill="${c}"/>`;
const flocon = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})" stroke="#fff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none">${[0, 60, 120, 180, 240, 300].map(a => `<path transform="rotate(${a})" d="M0 0v-23M-7-20.500L0-14l7-6.500"/>`).join('')}</g>`;
const PANNEAU = {
  danger: TRI(.98, 40, 41),
  accident: pc('rouge', net(etoile(40, 25, 21, 9, '#FFD12B', .56) + profil(10, 66, 1.02, -9) + profil(70, 66, 1.02, 9, -1))),
  peage: past('#6E4BE8', '#5836CC', net(`<path d="M22 66V34h22v32z" fill="#fff"/><path d="M22 52h22v14H22z" fill="${OMB}"/><rect x="26.500" y="39" width="13" height="9.500" rx="2" fill="${VIT}"/><path d="M14 34 18 24h30l4 10z" fill="#FFC20E"/><path d="M14 31.500 13 34h40l-1-2.500z" fill="#F0A400"/><circle cx="51" cy="55" r="4.600" fill="${N0}"/><path d="M52 54 73 21" stroke="#fff" stroke-width="7" stroke-linecap="round"/><path d="M55.500 48.500l4-6.300M62.500 37.500l4-6.300M69.500 26.500l2.200-3.500" stroke="#E5322B" stroke-width="7"/><path d="M8 66h64" stroke="${N0}" stroke-width="4"/>`)),
  bouchon: pc('orange', net(dos(20, 40, .64, '#FFE3CC', '#F2C39D') + dos(60, 40, .64, '#FFE3CC', '#F2C39D') + dos(40, 69.500, 1.18))),
  travaux: pc('ardoise', cone(40, 66, 1)),
  vehicule: pc('petrole', profil(36, 58, .9) + TRI(.4, 62, 57)),
  route: past('#fff', '#E9EDF2', `<path d="M23 46v16M57 46v16" stroke="${N0}" stroke-width="5" stroke-linecap="round"/><circle cx="23" cy="25" r="5.500" fill="#FFB300"/><circle cx="57" cy="25" r="5.500" fill="#FFB300"/><g clip-path="url(#bar)"><path d="M0 0h80v80H0z" fill="#fff"/><path d="M-4 49 10 29h12L8 49zM20 49l14-20h12L32 49zM44 49l14-20h12L56 49zM68 49l14-20h12L80 49z" fill="#E5322B"/><path d="M0 43h80v6H0z" opacity=".15"/></g><rect x="11" y="29" width="58" height="20" rx="4" fill="none" stroke="${N0}" stroke-width="1.600"/>`, '#E5322B'),
  meteo: pc('ciel', goutte(27, 51) + goutte(40, 55) + goutte(53, 51) + nuage(40, 39, .98)),
  zone: pc('rouge', `<circle cx="40" cy="40" r="26" fill="none" stroke="#fff" stroke-width="4" opacity=".45"/><circle cx="40" cy="40" r="19" fill="#fff"/><path d="M35.800 29q0-2.200 2.200-2.200h4q2.200 0 2.200 2.200L43 41.500q-.2 2.200-2.100 2.200h-1.800q-1.900 0-2.100-2.200z" fill="${COUL.rouge[1]}"/><circle cx="40" cy="50" r="3.900" fill="${COUL.rouge[1]}"/>`),
  // précisions : la couleur du type, un autre objet
  objet: pc('jaune', `<path d="M40 17 62 28v24L40 63 18 52V28z" fill="#C98B4B"/><path d="M40 17 62 28 40 39 18 28z" fill="#EBB878"/><path d="M40 39 62 28v24L40 63z" fill="#A96F35"/><path d="M29 22.500 51 33.500v8.500l-5.500 2.700v-8.400l-22-11z" fill="#fff" opacity=".85"/>`),
  nid: pc('jaune', net(`<path d="M0 50h22l4 9 6 5h16l6-5 4-9h22v30H0z" fill="${N0}"/><path d="M0 55h20M60 55h20" stroke="#fff" stroke-width="2.600" stroke-dasharray="7 5"/><circle cx="40" cy="42" r="18.500" fill="#39424F"/><circle cx="40" cy="42" r="10" fill="#DDE2E9"/><circle cx="40" cy="42" r="3.600" fill="#39424F"/>`)),
  animal: pc('jaune', `<g fill="none" stroke="#5B3416" stroke-width="4.200" stroke-linecap="round" stroke-linejoin="round"><path d="M34.500 35C27 31 23.500 25 24.500 15M26 25.500l-8.500-4M45.500 35C53 31 56.500 25 55.500 15M54 25.500l8.500-4"/></g><path d="M30 38c-6-3.500-11.500-3-14.500.5 3 5 8.500 6.500 14.500 5zM50 38c6-3.500 11.500-3 14.500.5-3 5-8.500 6.500-14.500 5z" fill="#8A5426"/><path d="M40 31c7.500 0 12 4.500 12 11 0 8-5 12-6 18-.7 4-3 6-6 6s-5.300-2-6-6c-1-6-6-10-6-18 0-6.500 4.500-11 12-11z" fill="#A5672F"/><path d="M34.500 57c1.500-2.500 3.500-3.500 5.500-3.500s4 1 5.500 3.500c.5 5.500-2 9-5.500 9s-6-3.500-5.500-9z" fill="#F3DCC0"/><ellipse cx="40" cy="57.500" rx="3.600" ry="2.600" fill="${N0}"/><circle cx="33.700" cy="44.500" r="2.500" fill="${N0}"/><circle cx="46.300" cy="44.500" r="2.500" fill="${N0}"/>`),
  feu: pc('jaune', `<rect x="26" y="11" width="28" height="58" rx="10" fill="${N0}"/><circle cx="40" cy="23" r="7" fill="#4A515D"/><circle cx="40" cy="40" r="7.600" fill="#FF9F0A"/><circle cx="37.800" cy="37.500" r="2.200" fill="#fff" opacity=".75"/><circle cx="40" cy="57" r="7" fill="#4A515D"/>`),
  verglas: pc('ciel', flocon(40, 40, 1.05)), neige: pc('ciel', flocon(26, 58, .3) + flocon(40, 62, .3) + flocon(54, 58, .3) + nuage(40, 37, .98)),
  inondation: pc('ciel', net(profil(40, 56, .98) + vague(52, '#0B5CAD') + vague(60, '#0A4C90'))),
  brouillard: pc('ciel', nuage(40, 33, .92) + '<path d="M20 52h40M27 60.500h26" stroke="#fff" stroke-width="5" stroke-linecap="round"/>'),
  voie: past('#fff', '#E9EDF2', `<path d="M29 62V34" stroke="${N0}" stroke-width="7.500"/><path d="M29 17l10.500 17h-21z" fill="${N0}"/><path d="M53 62V34" stroke="${N0}" stroke-width="7.500"/><path d="M43 27.500h20" stroke="#E5322B" stroke-width="8.500" stroke-linecap="round"/>`, '#E5322B'),
};
const panneauR = k => `<svg class="pan-r" viewBox="0 0 80 80" aria-hidden="true">${PANNEAU[k]}</svg>`;
/** Type : nom, ce que l'écran répond, et les précisions proposées après coup (facultatives). */
const SIGNE = {
  accident: ['Accident', 'Accident signalé'], bouchon: ['Bouchon', 'Bouchon signalé'], travaux: ['Travaux', 'Travaux signalés'],
  danger: ['Danger', 'Danger signalé', ['objet', 'nid', 'animal', 'feu']], vehicule: ['Véhicule arrêté', 'Véhicule arrêté signalé'], route: ['Route fermée', 'Route fermée signalée', ['route', 'voie']],
  meteo: ['Météo', 'Météo signalée', ['verglas', 'brouillard', 'neige', 'inondation']], zone: ['Zone de danger', 'Zone de danger signalée'],
  objet: ['Objet', 'Objet signalé'], nid: ['Nid-de-poule', 'Nid-de-poule signalé'], animal: ['Animal', 'Animal signalé'], feu: ['Feu en panne', 'Feu en panne signalé'],
  verglas: ['Verglas', 'Verglas signalé'], brouillard: ['Brouillard', 'Brouillard signalé'], neige: ['Neige', 'Neige signalée'], inondation: ['Inondation', 'Inondation signalée'], voie: ['Une voie', 'Voie fermée signalée'],
};
const boutonR = (k, i = 0, nom = SIGNE[k][0]) => `<button class="signe pose" style="--n:${i}" data-s="${k}">${panneauR(k)}<span>${nom}</span></button>`;
/** Le panneau planté sur la carte. */
const plante = k => `<div class="signal">${panneauR(k)}</div>`;
/** Rue où l'on roule : celle de la dernière manœuvre passée. */
const rueIci = () => { const c = conduite; if (!c) return ''; const m = [...c.r.m].reverse().find(m => m.at <= c.s && m.r); return m ? m.r.replace(/(?<!du )Général/, 'du Général') : ''; };

/* ————— 6. signaler ————— */
/** Quatre panneaux sous le pouce, toujours à la même place : tirer la feuille fait venir les autres au-dessus. */
function signaler() {
  const enRoute = !!conduite; if (!enRoute) return; vib('appui'); marque('signaler'); mesBoutons([]); pastilles(false);
  const rend = () => { marque('guidage'); feuille(pageGuidage()).onclick = clicGuidage; mesBoutons(['centre', 'signaler']); };
  const p = feuille(`<div class="rangs"><div class="signes haut2">${['vehicule', 'route', 'meteo', 'zone'].map((k, i) => boutonR(k, i)).join('')}</div><div class="signes">${['danger', 'accident', 'bouchon', 'travaux'].map((k, i) => boutonR(k, i)).join('')}</div></div><button class="plus" data-plus aria-label="Voir les autres">${svg('keyboard_arrow_down')}</button>`,
    { ferme: rend, crans: p => { const e = p.offsetHeight; return [e - $('.haut2', p).offsetHeight - 14, e]; } });
  suitFixe(p);
  p.onclick = async e => {
    if (e.target.closest('[data-plus]')) { vib('cran'); F.cran = F.cran ? 0 : 1; return void F.y.vers(F.crans[F.cran]); } const b = e.target.closest('[data-s]'); if (!b) return;
    const k = b.dataset.s, ici = [...auto.p], ou = rueIci(), im = $('.pan-r', b), s = tel.getBoundingClientRect().height / tel.clientHeight, T = tel.getBoundingClientRect(), A = im.getBoundingClientRect(); vib('appui');
    const v = document.createElement('div'); v.innerHTML = panneauR(k); v.className = 'vole'; tel.append(v); im.style.visibility = 'hidden'; const x0 = (A.left - T.left) / s, y0 = (A.top - T.top) / s; v.style.transform = `translate(${x0}px,${y0}px)`;
    const g = gen, plus = SIGNE[k][2]; let vivant = true, rep = null, n = 0;
    const f = feuille(`<div class="fait"><div><b>${SIGNE[k][1]}</b><span>${ech(ou)}</span></div><button class="bt2" data-non>Annuler</button></div>${plus ? `<div class="signes">${plus.map((x, i) => boutonR(x, i, x === 'route' ? 'Toute la route' : undefined)).join('')}</div>` : ''}<div class="duree"><i></i></div>`, { ferme: () => { vivant = false; rend(); } });
    const attend = async ms => { const moi = ++n; await anim(ms, q => { const i = $('.duree i', f); if (i && moi === n) i.style.transform = `scaleX(${1 - q})`; }, q => q); if (vivant && moi === n && g === gen && F.page === f) rend(); };
    f.onclick = e2 => { if (e2.target.closest('[data-non]')) { vivant = false; vib('appui'); rep?.retire(); v.remove(); return rend(); }
      const c = e2.target.closest('[data-s]'); if (!c || !rep || f.dataset.dit) return; f.dataset.dit = 1; vib('net'); $$('[data-s]', f).forEach(x => x.classList.toggle('choisi', x === c)); $('.fait b', f).textContent = SIGNE[c.dataset.s][1]; $('.pan-r', rep.el).outerHTML = panneauR(c.dataset.s); rep.e.pose(.8); rep.e.vers(1); attend(1500); };
    await anim(560, q => { const c = carte.project(ici), x = mel(x0, c.x - 32, q), y = mel(y0, c.y - 80, q) - Math.sin(Math.PI * q) * 74; v.style.transform = `translate(${x}px,${y}px) scale(${mel(1, .84, q) + Math.sin(Math.PI * q) * .26})`; }, vol);
    v.remove(); if (!vivant || g !== gen) return; rep = repere(plante(k), ici, { bas: true, mou: 15 }); rep.e.pose(.8); rep.e.vers(1); vib('reussi'); attend(plus ? 4000 : 3000);
  };
}
/** La rangée du bas reste collée en bas de l'écran pendant que la feuille monte. */
function suitFixe(p) { const r = $('.rangs', p), h = $('.haut2', p); p._fixe = v => { const [a, b] = F.crans, q = borne((v - a) / Math.max(1, b - a), 0, 1); r.style.transform = `translateY(${Math.min(0, v - b).toFixed(1)}px)`; h.style.opacity = borne(q * 1.7 - .5, 0, 1); h.style.pointerEvents = q > .6 ? '' : 'none'; $('.plus svg', p).style.transform = `rotate(${180 - q * 180}deg)`; }; p._fixe(F.y.v); }
