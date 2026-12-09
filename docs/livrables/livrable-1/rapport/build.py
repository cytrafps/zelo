"""Rapport Zelo, livrable 1 : HTML style Tesla (un bleu, deux graisses, filets), imprimé en PDF A4."""
import datetime as dt
import pathlib
from playwright.sync_api import sync_playwright
from pypdf import PdfReader, PdfWriter

ICI = pathlib.Path(__file__).parent
BLUE, INK, GRAPH, PEW, LINE = '#3E6AE1', '#171A20', '#393C41', '#5C5E62', '#E4E5E7'


def architecture():
    """Schéma d'architecture en SVG vectoriel."""
    def box(x, y, w, h, name, lines, main=False, quiet_from=0):
        fill = f"fill='{BLUE}' fill-opacity='0.07' stroke='{BLUE}' stroke-width='1.4'" if main else f"fill='#fff' stroke='#D0D1D2' stroke-width='1'"
        t = [f"<rect x='{x}' y='{y}' width='{w}' height='{h}' rx='8' {fill}/>",
             f"<text x='{x+14}' y='{y+24}' font-size='12.5' font-weight='500' fill='{INK}'>{name}</text>"]
        for i, l in enumerate(lines):
            t.append(f"<text x='{x+14}' y='{y+44+i*17}' font-size='11' fill='{GRAPH if i >= quiet_from else PEW}'>{l}</text>")
        return ''.join(t)
    arrow = f"<defs><marker id='a' viewBox='0 0 10 10' refX='9' refY='5' markerWidth='6' markerHeight='6' orient='auto-start-reverse'><path d='M0 0L10 5L0 10z' fill='#9A9DA3'/></marker></defs>"
    g = "stroke='#9A9DA3' stroke-width='1.1' fill='none'"
    return f"""<svg viewBox='-2 -2 684 260' xmlns='http://www.w3.org/2000/svg' font-family='Inter, Arial'>{arrow}
{box(0, 0, 190, 158, 'Données ouvertes', ['Carburants, toutes les 10 min', 'Bornes IRVE, 24 h et 5 min', 'OpenStreetMap, parkings', 'DiaLog, ZFE, vigilance', 'Open-Meteo, horaires Citura', 'Panneaux de vitesse (DSR)'], quiet_from=9)}
{box(245, 0, 200, 158, 'API en Go', ['Collecte planifiée', 'REST, réponses gzip', 'WebSocket des signalements', 'Moteur de confiance', 'Métriques Prometheus'], main=True)}
{box(500, 0, 180, 104, 'App mobile', ['Expo, React Native, MapLibre', 'Sur le téléphone :', 'voiture, minuteur, vision'], quiet_from=1)}
{box(500, 122, 180, 52, 'Tableau de bord ville', [])}
<text x='514' y='162' font-size='11' fill='{PEW}'>React, MapLibre GL JS</text>
{box(245, 200, 95, 52, 'PostgreSQL', [])}<text x='259' y='240' font-size='11' fill='{PEW}'>+ PostGIS</text>
{box(350, 200, 95, 52, 'Valhalla', [])}<text x='364' y='240' font-size='11' fill='{PEW}'>itinéraires</text>
<path d='M190 79H243' {g} marker-end='url(#a)'/><text x='217' y='71' text-anchor='middle' font-size='10' fill='{PEW}'>collecte</text>
<path d='M447 52H498' {g} marker-start='url(#a)' marker-end='url(#a)'/><text x='472' y='44' text-anchor='middle' font-size='10' fill='{PEW}'>REST, WS</text>
<path d='M445 140H472V148H498' {g} marker-end='url(#a)'/>
<path d='M292 160V198' {g} marker-start='url(#a)' marker-end='url(#a)'/>
<path d='M397 158V198' {g} marker-end='url(#a)'/>
</svg>"""


def planning():
    """Planning en forme de trajet : phases en haut, arrêts (livrables) sur la route, position du jour."""
    mois = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
    d = lambda s: dt.date.fromisoformat(s)
    lo, hi = d('2026-09-01'), d('2027-07-20')
    x0, x1 = 24, 656
    X = lambda s: x0 + (d(s) - lo).days / (hi - lo).days * (x1 - x0)
    today = X(dt.date.today().isoformat())
    R, H = 132, 236
    o = [f"<svg viewBox='0 0 680 {H}' xmlns='http://www.w3.org/2000/svg' font-family='Inter, Arial'>"]
    # Années, mois, repères verticaux.
    o.append(f"<text x='{X('2026-09-01'):.1f}' y='11' font-size='10' font-weight='500' fill='{INK}'>2026</text>"
             f"<text x='{X('2027-01-01'):.1f}' y='11' font-size='10' font-weight='500' fill='{INK}'>2027</text>")
    for k in range(11):
        y, m = 2026 + (8 + k) // 12, (8 + k) % 12 + 1
        x = X(f"{y}-{m:02d}-01")
        o.append(f"<line x1='{x:.1f}' x2='{x:.1f}' y1='32' y2='{H - 4}' stroke='#F0F0F0'/>"
                 f"<text x='{x + 2:.1f}' y='27' font-size='9.5' fill='{PEW}'>{mois[m - 1]}</text>")
    # Phases.
    ph = [('Cadrage, V1, caméra', '2026-09-01', '2026-11-30', 'fait'),
          ('Avant, après, fil rouge', '2026-12-01', '2027-02-28', 'en cours'),
          ('Vision, tests sur route', '2027-03-01', '2027-05-31', 'mars → mai'),
          ('Dry run, soutenance', '2027-06-01', '2027-07-20', 'juin → juil.')]
    for name, a, b, st in ph:
        xa, xb = X(a) + 1.5, X(b) - 1.5
        o.append(f"<text x='{xa:.1f}' y='52' font-size='11' font-weight='500' fill='{INK}'>{name}</text>"
                 f"<text x='{xa:.1f}' y='82' font-size='9.5' fill='{BLUE if st == 'en cours' else PEW}'>{st}</text>")
        if st == 'fait':
            o.append(f"<rect x='{xa:.1f}' y='60' width='{xb - xa:.1f}' height='10' rx='5' fill='{INK}'/>")
        elif st == 'en cours':
            o.append(f"<rect x='{xa:.1f}' y='60' width='{xb - xa:.1f}' height='10' rx='5' fill='#DCE4FA'/>"
                     f"<rect x='{xa:.1f}' y='60' width='{max(10, today - xa):.1f}' height='10' rx='5' fill='{BLUE}'/>")
        else:
            o.append(f"<rect x='{xa:.1f}' y='60' width='{xb - xa:.1f}' height='10' rx='5' fill='#E6E7E9'/>")
    # La route : parcourue jusqu'à aujourd'hui, puis à venir.
    o.append(f"<line x1='{x0}' x2='{x1}' y1='{R}' y2='{R}' stroke='#E2E3E5' stroke-width='5' stroke-linecap='round'/>"
             f"<line x1='{x0}' x2='{today:.1f}' y1='{R}' y2='{R}' stroke='{INK}' stroke-width='5' stroke-linecap='round'/>")
    # Aujourd'hui : le point de position, comme dans l'application.
    o.append(f"<circle cx='{today:.1f}' cy='{R}' r='9' fill='{BLUE}' opacity='.18'/>"
             f"<circle cx='{today:.1f}' cy='{R}' r='5.5' fill='{BLUE}' stroke='#fff' stroke-width='2.2'/>"
             f"<text x='{today:.1f}' y='{R - 18}' text-anchor='middle' font-size='9.5' font-weight='500' fill='{INK}'>Aujourd'hui</text>")
    stops = [('Livrable 1', 'Spécifications · déc.', '2026-12-01', 1), ('Livrable 2', 'Avancement · févr.', '2027-02-01', 2),
             ('Livrable 3', 'Version Alpha · mai', '2027-05-01', 1), ('Livrable 4', 'Dry run · juin', '2027-06-01', 2),
             ('Soutenance', 'finale · juil.', '2027-07-01', 1)]
    for t, sub, at, lvl in stops:
        x, done = X(at), X(at) <= today
        y = R + 30 + (lvl - 1) * 34
        o.append(f"<line x1='{x:.1f}' x2='{x:.1f}' y1='{R + 8}' y2='{y - 12}' stroke='#D0D1D2'/>"
                 f"<circle cx='{x:.1f}' cy='{R}' r='6' fill='{INK if done else '#fff'}' stroke='{INK if done else '#9A9DA3'}' stroke-width='2.5'/>"
                 f"<text x='{x:.1f}' y='{y}' text-anchor='middle' font-size='10.5' font-weight='500' fill='{INK}'>{t}</text>"
                 f"<text x='{x:.1f}' y='{y + 13}' text-anchor='middle' font-size='9.5' fill='{PEW}'>{sub}</text>")
    # Le MVP, seul arrêt en couleur.
    m = X('2027-02-28')
    o.append(f"<circle cx='{m:.1f}' cy='{R}' r='15' fill='{BLUE}' opacity='.14'/>"
             f"<circle cx='{m:.1f}' cy='{R}' r='9' fill='{BLUE}' stroke='#fff' stroke-width='2.5'/>"
             f"<path d='M{m - 4:.1f} {R}l2.8 2.8l5.2 -5.2' fill='none' stroke='#fff' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'/>"
             f"<text x='{m:.1f}' y='{R - 24}' text-anchor='middle' font-size='11.5' font-weight='500' fill='{BLUE}'>MVP en ligne · fin févr.</text>")
    o.append('</svg>')
    return ''.join(o)


def gantt():
    """Diagramme de Gantt simple, en tableau : une colonne par mois."""
    mois = ['sept.', 'oct.', 'nov.', 'déc.', 'janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.']
    rows = [('Cadrage, première version, caméra', 0, 2, 'fait'), ('Avant, après, fil rouge', 3, 5, 'cours'),
            ('Vision, tests sur route', 6, 8, ''), ('Dry run, soutenance', 9, 10, '')]
    liv = {3: 'L1', 5: 'L2, MVP', 8: 'L3', 9: 'L4', 10: 'Soute&shy;nance'}
    h = ["<div class='wide'><table class='gantt'><colgroup><col style='width:58mm'>" + "<col>" * 11 + "</colgroup><tr><th></th>" + ''.join(f"<th>{m}</th>" for m in mois) + "</tr>"]
    for name, a, b, st in rows:
        cells = ''.join(f"<td><i class='{st}'></i></td>" if a <= k <= b else "<td></td>" for k in range(11))
        h.append(f"<tr><td class='t'>{name}</td>{cells}</tr>")
    h.append("<tr><td class='t'><b>Livrables</b></td>" + ''.join(f"<td class='l'>{liv.get(k, '')}</td>" for k in range(11)) + "</tr></table>")
    h.append("<span class='cap'>Figure 6 : planning prévisionnel. Gris foncé : terminé, bleu : en cours, gris clair : à venir. L1 à L4 : les livrables de l'école.</span></div>")
    return ''.join(h)


def a(url, text):
    return f"<a href='{url}'>{text}</a>"


GH = 'https://github.com/cytrafps/zelo'
ADR = lambda n, slug: a(f'{GH}/blob/main/docs/adr/{n}-{slug}.md', f'ADR {n}')

HTML = f"""<!DOCTYPE html><html lang='fr'><head><meta charset='utf-8'><style>
@page {{ size: A4; margin: 17mm 19mm 18mm; }}
* {{ box-sizing: border-box; }}
body {{ margin: 0; font-family: Inter, 'Helvetica Neue', Arial, sans-serif; font-size: 10.8pt; line-height: 1.45; color: {GRAPH}; }}
h2 {{ font-size: 17pt; font-weight: 500; color: {INK}; margin: 0 0 3mm; letter-spacing: normal; }}
h2 .n {{ color: {PEW}; font-weight: 400; margin-right: 2.5mm; }}
section {{ margin-bottom: 7mm; }}
.page {{ break-before: page; }}
p {{ margin: 0 0 2.6mm; }}
b {{ font-weight: 500; color: {INK}; }}
a {{ color: inherit; text-decoration: underline; text-decoration-color: #C9CBCF; text-decoration-thickness: 0.5pt; text-underline-offset: 2pt; }}
ul, ol {{ margin: 0 0 2.6mm; padding-left: 5mm; }}
li {{ margin-bottom: 1.2mm; }}
li::marker {{ color: {PEW}; }}
.lead {{ font-size: 12pt; color: {INK}; line-height: 1.4; }}
.fig {{ break-inside: avoid; float: right; width: 52mm; margin: -2mm 0 2mm 6mm; text-align: center; }}
.fig img {{ width: 100%; display: block; }}
.fig small, .cap {{ display: block; font-size: 8.5pt; color: {PEW}; margin-top: 1mm; }}
.wide {{ margin: 3mm 0 4mm; break-inside: avoid; }}
.wide svg {{ width: 100%; display: block; }}
table {{ width: 100%; border-collapse: collapse; font-size: 9.6pt; line-height: 1.35; margin: 2mm 0 4mm; break-inside: avoid; }}
th {{ text-align: left; font-weight: 500; color: {PEW}; font-size: 8.8pt; padding: 0 3mm 1.6mm 0; border-bottom: 1px solid {INK}; }}
td {{ padding: 1.8mm 3mm 1.8mm 0; border-bottom: 1px solid {LINE}; vertical-align: top; }}
td:first-child {{ color: {INK}; font-weight: 500; white-space: nowrap; }}
.tri {{ clear: both; break-inside: avoid; margin: 4mm 0 0; }}
.tri img {{ width: 100%; display: block; }}
.tl {{ display: flex; justify-content: space-around; margin-top: 2mm; font-size: 8.5pt; color: #5C5E62; }}
.tl b {{ color: #171A20; font-weight: 500; }}
.kpi {{ display: flex; gap: 4mm; margin: 3mm 0 4mm; }}
.gantt {{ table-layout: fixed; margin-top: 3mm; }}
.gantt th {{ text-align: center; padding: 0 0 1.6mm; }}
.gantt th:first-child, .gantt td.t {{ text-align: left; }}
.gantt td {{ padding: 2mm 0; text-align: center; }}
.gantt td.t {{ padding-right: 3mm; }}
.gantt i {{ display: block; height: 3.2mm; background: #E2E3E5; }}
.gantt i.fait {{ background: #9A9DA3; }}
.gantt i.cours {{ background: {BLUE}; }}
.gantt td.l {{ font-size: 8.4pt; color: {INK}; font-weight: 500; }}
h3 {{ font-size: 11.5pt; font-weight: 500; color: {INK}; margin: 5mm 0 1mm; }}
.kpi {{ font-variant-numeric: tabular-nums; }}
.kpi div {{ flex: 1; background: #F4F4F4; border-radius: 8px; padding: 3.5mm 4mm; }}
.kpi b {{ display: block; font-size: 20pt; line-height: 1.1; color: {INK}; }}
.kpi span {{ font-size: 8.8pt; color: {PEW}; }}
.kpi .on b {{ color: {BLUE}; }}
.src {{ font-size: 9pt; color: {PEW}; }}
.src li {{ margin-bottom: 0.6mm; }}
.clear {{ clear: both; }}
</style></head><body>

<section>
<h2><span class='n'>1</span>Objectifs et besoin</h2>
<p>Zelo est une application mobile gratuite, sans compte, qui aide le conducteur sur tout son trajet : choisir où s'arrêter, se faire guider, puis se garer, recharger et retrouver sa voiture. Nous commençons par Reims, que nous connaissons bien, avant d'élargir au Grand Est et aux Hauts-de-France.</p>
<h3>Le besoin</h3>
<div class='fig' style='width:70mm'><img src='../v1.png'><small>Figure 1 : une borne affichée libre, mais occupée</small></div>
<p>Pour aller d'un point A à un point B, les applications de navigation font déjà très bien le travail. Le problème, c'est le début et la fin du trajet. C'est là que nous perdons nous-mêmes du temps et de l'argent quand nous conduisons.</p>
<ul>
<li><b>Les informations ne sont pas vérifiées.</b> Une borne affichée « disponible » peut très bien être en panne, ou occupée par une voiture.</li>
<li><b>Le prix et l'accès comptent autant que la distance.</b> Le carburant le moins cher, la bonne prise, un parking assez haut pour la voiture : aujourd'hui, il faut ouvrir plusieurs applications pour avoir tout ça.</li>
<li><b>Personne ne s'occupe de l'arrivée.</b> À quel niveau du parking est la voiture ? À quelle heure finit le ticket ?</li>
</ul>
<p class='clear'>Ce n'est pas qu'une impression. D'après une étude de P3 sur plus de 20 000 recharges, seulement <b>80 à 86 %</b> des recharges aboutissent en Europe, alors que les opérateurs affichent <b>99 %</b> de disponibilité technique ({a('https://www.electrive.com/2026/03/25/charging-success-rate-a-new-metric-to-make-ev-charging-more-reliable/', 'electrive, mars 2026')}). C'est cet écart qui est au centre du projet.</p>
<p>Par contre, nous n'avons pas encore interrogé de conducteurs. Pour l'instant, le besoin vient de notre propre expérience et de cette étude. Avant le livrable 2, nous prévoyons 15 à 20 entretiens avec des conducteurs rémois, en thermique et en électrique, pour vérifier que ces problèmes sont bien les leurs.</p>
<h3>Nos objectifs</h3>
<p>Pour la soutenance de juillet 2027, nous nous sommes fixé quatre objectifs :</p>
<ol>
<li>Afficher pour les bornes de Reims un statut <b>vérifié et daté</b>, et mesurer l'écart entre ce que disent les opérateurs et ce qu'on voit sur place. Pour cela, nous allons relever 20 bornes à la main ({a(GH + '/issues/159', 'ticket #159')}).</li>
<li>Couvrir tout le parcours sans changer d'application : carburant, recharge, stationnement, guidage et « Ma voiture ».</li>
<li>Faire tourner une plateforme fiable, entièrement décrite en code, et la mesurer : disponibilité, temps de réponse, temps pour la reconstruire. Les seuils visés seront fixés au livrable 2, avant les mesures.</li>
<li>Ne rien garder sur le conducteur : pas de compte, pas de publicité, et la position de sa voiture ne quitte pas son téléphone.</li>
</ol>
</section>

<section class='page'>
<h2><span class='n'>2</span>En quoi notre approche répond au besoin</h2>
<p>Les autres applications reprennent ce que déclarent les opérateurs. Avec Zelo, nous voulons vérifier sur le terrain et montrer d'où vient chaque statut.</p>
<h3>Un moteur de confiance</h3>
<div class='fig' style='width:44mm'><img src='../v2.png'><small>Figure 2 : une borne « vérifiée », avec un indice de moins de 30 min</small></div>
<p>Pour chaque point de charge, Zelo calcule deux probabilités : « elle marche » et « elle est libre ». Le statut de l'opérateur n'est qu'un indice parmi d'autres, et il pèse plus ou moins selon la fiabilité que nous avons mesurée pour cet opérateur. Les conducteurs ajoutent leurs propres indices en répondant à « Elle marche ? », et la caméra du téléphone aussi. Pour le MVP de fin février, nous limitons la caméra à un seul cas : repérer une borne bloquée par une voiture, testé sur 10 bornes de Reims. Une borne n'est marquée « vérifiée » que si elle a un indice de moins de 30 minutes. Sinon, Zelo affiche « incertain » ({ADR('0022', 'moteur-de-confiance')}).</p>
<h3 class='clear'>Tout le trajet dans une seule application</h3>
<p>Zelo regroupe des données publiques qu'il faut aujourd'hui aller chercher à plusieurs endroits : le prix des carburants (mis à jour toutes les 10 minutes), les bornes avec leur état, leur prix et leurs prises, les parkings avec leur hauteur maximale et leurs tarifs, les parkings relais avec les horaires du tram, et jusqu'à trois itinéraires avec péages et ZFE.</p>
<h3>L'arrivée et la vie privée</h3>
<div class='fig' style='width:62mm'><img src='../v3.png'><small>Figure 3 : « Ma voiture » se souvient du niveau, de la place et d'une note</small></div>
<p>L'application enregistre où est garée la voiture (niveau, place, une note), lance un minuteur et prévient 10 minutes avant la fin du ticket ou de la durée autorisée dans la zone. Ça marche même sans réseau.</p>
<p>Côté vie privée, il n'y a ni compte ni publicité. Chaque téléphone reçoit un identifiant tiré au hasard, et le serveur n'en garde qu'une empreinte. La position, le minuteur et ce que la caméra a vu restent sur le téléphone. Nous avons aussi choisi de ne jamais signaler la police ni les radars (article R413-15 du code de la route).</p>
<div class='tri'><img src='../vtri.png'><div class='tl'><span><b>Avant</b> : le prix, la station</span><span><b>Pendant</b> : le guidage</span><span><b>Après</b> : la place, la borne</span></div><small class='cap' style='text-align:center'>Figure 4 : les trois moments du trajet que couvre Zelo</small></div>
<div class='clear'></div>
</section>

<section class='page'>
<h2><span class='n'>3</span>Approche fonctionnelle et technique</h2>
<p>Toute l'application tient sur <b>un seul écran</b>, la carte, avec des feuilles qui montent du bas :</p>
<ol>
<li><b>Avant</b> : on cherche une destination, une station, une borne ou un parking. Zelo propose où s'arrêter, avec le prix et la marche jusqu'à la destination, puis trois itinéraires au plus.</li>
<li><b>Pendant</b> : le guidage suit la voiture et recalcule l'itinéraire si elle s'écarte, et les signalements arrivent en temps réel. Plus tard, la caméra gardera les lignes vues par beau temps pour aider la nuit ou sous la pluie : c'est la mémoire de la route ({ADR('0018', 'memoire-de-la-route')}).</li>
<li><b>Après</b> : la voiture est enregistrée, le minuteur démarre, l'application demande « Elle marche ? » à la borne et le guidage continue à pied.</li>
</ol>
<div class='wide'>{architecture()}<span class='cap'>Figure 5 : architecture de Zelo. Les données publiques passent par notre API, la position de la voiture reste sur le téléphone.</span></div>
<table>
<tr><th>Partie</th><th>Technologie choisie</th><th>Pourquoi (détail dans les {a(GH + '/tree/main/docs/adr', 'ADR')})</th></tr>
<tr><td>Application</td><td>React Native, Expo SDK 58, carte MapLibre</td><td>Un seul code pour Android et iOS, carte libre ({ADR('0001', 'app-expo-maplibre')})</td></tr>
<tr><td>API</td><td>Go 1.26 : collecte, REST, WebSocket</td><td>Binaire léger, simple à conteneuriser</td></tr>
<tr><td>Données</td><td>PostgreSQL 17 + PostGIS</td><td>Recherches par position, historique des bornes</td></tr>
<tr><td>Itinéraires</td><td>Valhalla 3.9.3 auto-hébergé</td><td>Pas de coût par itinéraire ({ADR('0009', 'itineraires-valhalla')})</td></tr>
<tr><td>Vision</td><td>Kotlin : CameraX, LiteRT sur GPU, YOLO</td><td>Les images restent sur le téléphone ({ADR('0014', 'chaine-de-vision-native')})</td></tr>
<tr><td>Qualité</td><td>GitHub Actions : tests, lint, govulncheck, k6</td><td>Chaque PR est testée avant fusion</td></tr>
</table>
<h3 style='margin-top:2mm'>Côté infrastructure</h3>
<p>C'est la partie SRC. Aujourd'hui, l'API, la base et Valhalla tournent en conteneurs sur une VM Proxmox chez nous, donc sans location de serveur, et l'API envoie ses métriques à Prometheus. Ensuite, nous passerons sur K3s (Terraform, Ansible, Argo CD) pour tout reconstruire depuis Git ({ADR('0010', 'infra-en-code')}). Au livrable 2, nous écrirons nos objectifs de service (disponibilité, temps de réponse d'un signalement) avant de les mesurer. Le coût d'un hébergement externe reste à chiffrer.</p>
</section>

<section class='page'>
<h2><span class='n'>4</span>Planning prévisionnel</h2>
<p>Nous avons découpé l'année en quatre phases. L'étape la plus importante pour nous est le <b>MVP, prévu fin février 2027</b>. À ce moment-là, l'avant et l'après du trajet doivent être terminés, avec notre fil rouge : la caméra qui repère une borne bloquée.</p>
{gantt()}
<p>Depuis septembre, nous avons déjà fait l'API et la collecte des données, la carte, le guidage, les signalements, le moteur de confiance, « Ma voiture » et le minuteur de stationnement. La date de la séance 3 n'est pas encore connue, nous la mettrons à jour.</p>
<h3>Répartition du travail</h3>
<table>
<tr><th>Membre</th><th>Ce qu'il prend en charge</th><th style='width:24mm'>Charge estimée</th></tr>
<tr><td>Luka CONSTANT<br><span style='font-weight:400;color:{PEW}'>SRC</span></td><td>La plateforme : l'API en Go, les données, l'infrastructure en code et la supervision. Objectif : pouvoir tout reconstruire depuis Git et le chronométrer.</td><td>env. 35 jours</td></tr>
<tr><td>Matthieu BINET<br><span style='font-weight:400;color:{PEW}'>AL</span></td><td>L'application : l'arrivée, le premier lancement, la confiance, la caméra et les tests. Objectif : montrer le parcours complet et une borne bloquée détectée en direct.</td><td>env. 40 jours</td></tr>
</table>
<h3>Risques</h3>
<table>
<tr><th>Ce qui peut mal se passer</th><th>Ce que nous ferons</th></tr>
<tr><td>La caméra n'est pas fiable en février</td><td>Le MVP marche sans elle, les conducteurs donnent aussi l'état des bornes. On garde la caméra pour la démo de soutenance.</td></tr>
<tr><td>On n'arrive pas à faire les relevés sur le terrain</td><td>Sans eux, on n'a pas de chiffre sur le problème, donc on les a calés en janvier : 20 bornes, 2 passages par jour pendant une semaine.</td></tr>
<tr><td>Trop de travail pour deux</td><td>Le MVP passe avant tout. La mémoire de la route attendra qu'il soit en ligne.</td></tr>
<tr><td>Le cluster K3s n'est pas prêt</td><td>On reste sur la VM actuelle avec Docker Compose, le MVP n'a pas besoin de K3s.</td></tr>
</table>
</section>

<section class='page'>
<h2><span class='n'>5</span>État de l'art</h2>
<p>Nous avons comparé Zelo aux applications que les conducteurs utilisent déjà. À notre connaissance, aucune n'affiche l'état d'une borne avec une probabilité et des indices datés, et c'est là-dessus que nous voulons nous démarquer.</p>
<p>Pour le guidage, Google et Waze ont gagné, et nous n'essayons pas de faire mieux qu'eux. Les dashcams comme Nexar ou Navmii filment la route, mais ne s'en servent pas pour l'état des bornes.</p>
<table>
<tr><th>Application</th><th>Points forts</th><th>Ce qui manque par rapport à notre besoin</th></tr>
<tr><td>{a('https://blog.google/products-and-platforms/products/maps/ask-maps-immersive-navigation/', 'Google Maps')}</td><td>Le guidage de référence, avec depuis mars 2026 une vue 3D des voies, passages piétons et feux</td><td>Statuts des bornes repris des opérateurs, trajets liés au compte Google</td></tr>
<tr><td>{a('https://www.waze.com/fr/', 'Waze')}</td><td>Signalements en temps réel, large communauté</td><td>Peu de choses sur la recharge et le stationnement, signale la police</td></tr>
<tr><td>{a('https://www.journaldugeek.com/2026/11/27/cette-appli-francaise-gratuite-veut-faire-oublier-waze-et-abrp-aux-conducteurs-de-voitures-electriques/', 'Roole Map')}</td><td>Concurrent français, 1,5 million de téléchargements, position gardée sur le téléphone</td><td>État des bornes par signalements, sans indices datés, signale aussi les contrôles</td></tr>
<tr><td>{a('https://www.apple.com/ios/feature-availability/', 'Apple Plans')}</td><td>Guidage par voie, ZFE, recharge sur CarPlay (iOS 27)</td><td>iPhone uniquement, statuts des opérateurs</td></tr>
<tr><td>{a('https://next.ink/brief-article/chargemap-signale-un-vol-de-donnees-suite-a-une-attaque-informatique/', 'Chargemap')}</td><td>Bornes de toute l'Europe, avec la date de la dernière recharge</td><td>Indices limités à son badge, compte obligatoire, données volées le 8 novembre 2026</td></tr>
<tr><td>{a('https://abetterrouteplanner.com/', 'ABRP')}</td><td>Longs trajets électriques</td><td>Pas de carburant ni de stationnement (Zelo renvoie vers ABRP pour les longs trajets)</td></tr>
<tr><td>{a('https://www.easypark.fr/', 'EasyPark')}, PayByPhone</td><td>Paiement du stationnement en voirie</td><td>Pas de navigation, pas de bornes, pas de rappel de la durée maximale</td></tr>
</table>
<p>Pour situer Zelo, nous avons noté chaque application de 0 à 10 sur dix critères (carburant, recharge, stationnement, guidage, confiance, vie privée…). C'est un jugement de notre part, pas une mesure : il s'appuie sur nos relevés des fonctions de chaque application, et nous avons revu nos propres notes à la baisse le 30 novembre (détail dans le {a(GH + '/blob/main/docs/produit/comparatif.md', 'comparatif du dépôt')}). Aujourd'hui, Zelo n'obtient que <b>3,5/10</b>, derrière Roole Map (6,0) et Google Maps (5,4), parce que nous n'avons encore ni utilisateurs ni mesures sur la route. Notre objectif est d'arriver à <b>6,7/10</b> fin février, surtout grâce à la confiance (8 contre 5) et à la vie privée (9 contre 7).</p>
</section>

<section class='src'>
<h2 style='font-size:12pt'>Sources</h2>
<ul>
<li>Dépôt du projet : {a(GH, 'github.com/cytrafps/zelo')}</li>
<li>{a('https://www.electrive.com/2026/03/25/charging-success-rate-a-new-metric-to-make-ev-charging-more-reliable/', 'P3 : taux de réussite de recharge en Europe')}, electrive, 25 mars 2026</li>
<li>{a('https://blog.google/products-and-platforms/products/maps/ask-maps-immersive-navigation/', 'Google Maps : Immersive Navigation')}, Google, 12 mars 2026</li>
<li>{a('https://www.journaldugeek.com/2026/11/27/cette-appli-francaise-gratuite-veut-faire-oublier-waze-et-abrp-aux-conducteurs-de-voitures-electriques/', 'Roole Map : 1,5 million de téléchargements')}, Journal du Geek, 27 novembre 2026</li>
<li>{a('https://next.ink/brief-article/chargemap-signale-un-vol-de-donnees-suite-a-une-attaque-informatique/', 'Chargemap : vol de données du 8 novembre 2026')}, Next</li>
</ul>
</section>
</body></html>"""

import re as _re
_h, _b = HTML.split('<body>', 1)
_b = _re.sub(r'« ', '«\u00a0', _b); _b = _re.sub(r' »', '\u00a0»', _b)
_b = _re.sub(r' ([:;?!])(?=[\s<])', '\u202f\\1', _b)          # espace fine avant : ; ? !
_b = _b.replace('Hauts-de-France', 'Hauts\u2011de\u2011France').replace('20 000', '20\u202f000')
_b = _re.sub(r'(\d) (jours|bornes|minutes|min|%|€)', '\\1\u00a0\\2', _b)
HTML = _h + '<body>' + _b
(ICI / 'rapport.html').write_text(HTML)
FOOT = (f"<div style='width:100%;font-family:Inter,Arial;font-size:7.5pt;color:{PEW};padding:0 19mm;display:flex;justify-content:space-between'>"
        "<span>Zelo · Livrable 1 · Spécifications du projet</span><span><span class='pageNumber'></span> / <span class='totalPages'></span></span></div>")
with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page()
    pg.goto((ICI / 'rapport.html').as_uri())
    pg.pdf(path=str(ICI / 'corps.pdf'), format='A4', print_background=True, display_header_footer=True,
           header_template='<div></div>', footer_template=FOOT, margin={'top': '17mm', 'bottom': '18mm', 'left': '19mm', 'right': '19mm'})
    pg.goto((ICI.parent / 'cover.html').as_uri())
    pg.pdf(path=str(ICI / 'cover.pdf'), format='A4', print_background=True)
    b.close()
w = PdfWriter()
for f in [ICI / 'cover.pdf', ICI / 'corps.pdf']:
    for page in PdfReader(f).pages:
        w.add_page(page)
w.write(ICI.parent / 'Zelo-Livrable1-specifications.pdf')
print('pages corps :', len(PdfReader(ICI / 'corps.pdf').pages))
