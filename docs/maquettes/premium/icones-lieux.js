/* Signalements que la maquette ne montre pas (bas-côté, bornes, station, place libérée) : même famille que panneaux.js. */
Object.assign(COUL, { vert: ['#0B8A6A', '#086E54'], brun: ['#C2570C', '#9F4609'], gris: ['#667080', '#525B69'], parking: ['#1D62E0', '#174FBA'] });
const ECLAIR = (x, y, k, c) => `<path transform="translate(${x} ${y}) scale(${k})" d="M2-11-7 2h6l-2 9L6-3H0z" fill="${c}" stroke="${c}" stroke-width="1.500" stroke-linejoin="round"/>`;
/** Borne ou pompe : le même socle, posé sur (x, 62) ; `haut` est ce que montre l'écran. */
const poste = (x, haut) => `<path d="M${x + 13} 34h4q4 0 4 4v13q0 3.500 3.200 3.500t3.200-3.500V31l-5-5.500" fill="none" stroke="#fff" stroke-width="3.600" stroke-linecap="round" stroke-linejoin="round"/><rect x="${x - 14}" y="16" width="28" height="44" rx="5" fill="#fff"/><path d="M${x - 14} 48h28v7q0 5-5 5h-18q-5 0-5-5z" fill="${OMB}"/><rect x="${x - 18}" y="59" width="36" height="5.500" rx="2.700" fill="${N0}"/>${haut}`;
const croix = (x, y) => `<circle cx="${x}" cy="${y}" r="14.500" fill="#fff"/><circle cx="${x}" cy="${y}" r="11.500" fill="#E5322B"/><path d="M${x - 4.200} ${y - 4.200}l8.400 8.400M${x + 4.200} ${y - 4.200}l-8.400 8.400" stroke="#fff" stroke-width="3.800" stroke-linecap="round"/>`;
Object.assign(PANNEAU, {
  vehicule_bascote: pc('petrole', net(`<path d="M-6 80 24 0h8.500L38 80z" fill="#39424F"/><path d="M38 80 32.500 0" stroke="#fff" stroke-width="3.400"/><path d="M12 76l5-13M20 54l4-10M26 37l2-6M30 22l1.200-5" stroke="#fff" stroke-width="2.600" stroke-linecap="round"/>` + dos(56, 62, .82))),
  borne_hs: pc('gris', poste(33, ECLAIR(33, 32, 1, '#667080')) + croix(60, 58)),
  borne_bloquee: pc('vert', net(poste(29, ECLAIR(29, 31, 1, '#0B8A6A')) + dos(55, 68, .78))),
  station_sec: pc('brun', poste(33, `<rect x="24" y="21" width="18" height="12" rx="2.500" fill="${VIT}"/><path d="M33 36.500q-4 5.500-4 8.200a4 4 0 0 0 8 0q0-2.700-4-8.200z" fill="none" stroke="#C2570C" stroke-width="2.400"/>`) + croix(60, 58)),
  place_liberee: pc('parking', `<path d="M29 61V19h13.500a14 14 0 0 1 0 28H29" fill="none" stroke="#fff" stroke-width="9" stroke-linejoin="round" transform="translate(-1 0)"/><circle cx="60" cy="58" r="14.500" fill="#fff"/><circle cx="60" cy="58" r="11.500" fill="#12A150"/><path d="M54.500 58.300l4 4 7-7.600" fill="none" stroke="#fff" stroke-width="3.600" stroke-linecap="round" stroke-linejoin="round"/>`),
});
