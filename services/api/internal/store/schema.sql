-- Schéma idempotent : rejoué à chaque démarrage.
CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS fuel_station (
    id          text PRIMARY KEY,
    geom        geography(Point, 4326) NOT NULL,
    address     text NOT NULL DEFAULT '',
    city        text NOT NULL DEFAULT '',
    postcode    text NOT NULL DEFAULT '',
    seen_at     timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS fuel_station_geom ON fuel_station USING gist (geom);
-- Horaires publiés (fuel.Hours en JSON) ; NULL : la station n'en publie pas.
ALTER TABLE fuel_station ADD COLUMN IF NOT EXISTS hours jsonb;

CREATE TABLE IF NOT EXISTS fuel_price (
    station_id  text NOT NULL REFERENCES fuel_station (id) ON DELETE CASCADE,
    fuel        text NOT NULL,
    price       numeric(6, 3) NOT NULL,
    updated_at  timestamptz NOT NULL,
    PRIMARY KEY (station_id, fuel)
);

-- Ruptures de stock en cours, remplacées à chaque import : un carburant en rupture n'est plus
-- proposé (prix masqué, aires sur le trajet), même si son dernier prix reste publié.
CREATE TABLE IF NOT EXISTS fuel_outage (
    station_id  text NOT NULL REFERENCES fuel_station (id) ON DELETE CASCADE,
    fuel        text NOT NULL,
    since       timestamptz NOT NULL,
    PRIMARY KEY (station_id, fuel)
);

-- Historique des prix : une ligne par station, carburant et jour de changement (dernier prix
-- du jour ; NULL : le carburant n'est plus vendu). Le prix d'un jour est le dernier changement à
-- cette date ou avant, s'il a moins de 30 jours. Gardé 35 jours, plus le changement qui précède
-- la fenêtre, pour la tendance du tableau de bord ville.
CREATE TABLE IF NOT EXISTS fuel_price_day (
    station_id  text NOT NULL REFERENCES fuel_station (id) ON DELETE CASCADE,
    fuel        text NOT NULL,
    day         date NOT NULL,
    price       numeric(6, 3),
    PRIMARY KEY (station_id, fuel, day)
);
ALTER TABLE fuel_price_day ALTER COLUMN price DROP NOT NULL;
-- Début de la collecte : avant, un jour ne connaît que les stations dont le prix n'a plus bougé
-- depuis (les prix en vigueur au démarrage, datés de leur dernier changement).
CREATE TABLE IF NOT EXISTS fuel_history (
    one      boolean PRIMARY KEY DEFAULT true CHECK (one),
    started  date NOT NULL
);
INSERT INTO fuel_history (started) VALUES ((now() AT TIME ZONE 'Europe/Paris')::date) ON CONFLICT DO NOTHING;
INSERT INTO fuel_price_day (station_id, fuel, day, price)
SELECT station_id, fuel, (updated_at AT TIME ZONE 'Europe/Paris')::date, price FROM fuel_price
ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS charge_point (
    id            text PRIMARY KEY,
    station_id    text NOT NULL,
    station_name  text NOT NULL DEFAULT '',
    operator      text NOT NULL DEFAULT '',
    address       text NOT NULL DEFAULT '',
    geom          geography(Point, 4326) NOT NULL,
    power_kw      real NOT NULL DEFAULT 0,
    sockets       text[] NOT NULL DEFAULT '{}',
    free          boolean NOT NULL DEFAULT false,
    card_payment  boolean NOT NULL DEFAULT false,
    hours         text NOT NULL DEFAULT '',
    seen_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS charge_point_geom ON charge_point USING gist (geom);
CREATE INDEX IF NOT EXISTS charge_point_station ON charge_point (station_id);

-- Pas de clé étrangère : le flux dynamique contient des points absents du statique.
CREATE TABLE IF NOT EXISTS charge_status (
    id           text PRIMARY KEY,
    state        text NOT NULL,
    occupancy    text NOT NULL,
    observed_at  timestamptz NOT NULL
);

-- Historique des états des bornes (ADR 0020) : une ligne par changement d'état ou d'occupation,
-- jamais pour une collecte identique. Sert à mesurer la fiabilité de chaque opérateur (moteur de
-- confiance) et à prédire l'état à l'arrivée. Gardé 400 jours (purge_historique_bornes).
CREATE TABLE IF NOT EXISTS charge_status_history (
    id           text NOT NULL,
    state        text NOT NULL,
    occupancy    text NOT NULL,
    observed_at  timestamptz NOT NULL,
    PRIMARY KEY (id, observed_at)
);
-- Les lignes arrivent dans l'ordre du temps : un index BRIN de quelques pages suffit à la purge.
CREATE INDEX IF NOT EXISTS charge_status_history_time ON charge_status_history USING brin (observed_at);

-- Preuves terrain sur un point de charge (moteur de confiance, ADR 0022) : « elle marche ? » (#160),
-- caméra (#164), relevés (#159). Le statut officiel du moment est recopié : comparer les deux mesure
-- la fiabilité de chaque opérateur. Gardées 400 jours, comme l'historique.
CREATE TABLE IF NOT EXISTS charge_check (
    id                  bigserial PRIMARY KEY,
    point_id            text NOT NULL,
    kind                text NOT NULL,
    device              text NOT NULL,
    net                 text NOT NULL,
    created_at          timestamptz NOT NULL DEFAULT now(),
    official_state      text,
    official_occupancy  text
);
-- Contrainte posée à part : la table existe déjà en production, CREATE TABLE IF NOT EXISTS ne la
-- changerait pas. Rejouée à chaque changement du schéma.
ALTER TABLE charge_check DROP CONSTRAINT IF EXISTS charge_check_kind_check;
ALTER TABLE charge_check ADD CONSTRAINT charge_check_kind_check
    CHECK (kind IN ('marche', 'en_panne', 'paiement_refuse', 'libre', 'occupee'));
CREATE INDEX IF NOT EXISTS charge_check_point ON charge_check (point_id, created_at);
CREATE INDEX IF NOT EXISTS charge_check_time ON charge_check USING brin (created_at);

-- Fiabilité de chaque opérateur sur 90 jours : part des preuves terrain qui donnent raison à son
-- statut officiel. Une preuve par point et par réseau, sinon un seul appareil qui insiste ferait
-- baisser un opérateur entier. Recalculée tous les quarts d'heure (fiabilite_operateurs) : la
-- calculer à chaque lecture de la carte coûterait 250 ms pour 200 000 preuves. Un paiement refusé
-- n'en fait pas partie : la cause peut venir du badge, pas du flux de statut, et il ne doit pas
-- masquer la dernière réponse « marche » ou « en panne » du même réseau.
-- Recréée à chaque changement du schéma : CREATE … IF NOT EXISTS ne changerait pas sa définition.
DROP MATERIALIZED VIEW IF EXISTS operator_reliability;
CREATE MATERIALIZED VIEW operator_reliability AS
SELECT cp.operator, count(*) FILTER (WHERE x.agree) AS agree, count(x.agree) AS total
FROM (
    SELECT DISTINCT ON (point_id, net, kind IN ('libre', 'occupee')) *
    FROM charge_check WHERE created_at > now() - interval '90 days' AND kind <> 'paiement_refuse'
    ORDER BY point_id, net, kind IN ('libre', 'occupee'), created_at DESC
) k
JOIN charge_point cp ON cp.id = k.point_id
CROSS JOIN LATERAL (SELECT CASE
    WHEN k.kind IN ('marche', 'en_panne') AND k.official_state IN ('en_service', 'hors_service')
        THEN (k.kind = 'marche') = (k.official_state = 'en_service')
    WHEN k.kind IN ('libre', 'occupee') AND k.official_state = 'en_service'
        AND k.official_occupancy IN ('libre', 'occupe', 'reserve')
        THEN (k.kind = 'libre') = (k.official_occupancy = 'libre')
END AS agree) x
WHERE cp.operator <> ''
GROUP BY cp.operator;
CREATE UNIQUE INDEX IF NOT EXISTS operator_reliability_operator ON operator_reliability (operator);

CREATE TABLE IF NOT EXISTS report (
    id          bigserial PRIMARY KEY,
    kind        text NOT NULL,
    geom        geography(Point, 4326) NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),
    expires_at  timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS report_geom ON report USING gist (geom);
CREATE INDEX IF NOT EXISTS report_expires ON report (expires_at);

CREATE TABLE IF NOT EXISTS parking (
    id             text PRIMARY KEY,
    name           text NOT NULL DEFAULT '',
    operator       text NOT NULL DEFAULT '',
    kind           text NOT NULL,
    geom           geography(Point, 4326) NOT NULL,
    capacity       integer,
    disabled       integer,
    charging       integer,
    fee            boolean,
    max_height     real,
    opening_hours  text NOT NULL DEFAULT '',
    park_ride      boolean NOT NULL DEFAULT false,
    seen_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS parking_geom ON parking USING gist (geom);

-- Fiabilité des signalements : votes « toujours là / plus là » (un par appareil et par signalement).
ALTER TABLE report ADD COLUMN IF NOT EXISTS reporter text NOT NULL DEFAULT '';
-- Réseau de l'auteur et des votants (empreinte du /24 IPv4 ou du /64 IPv6) : un réseau ne compte
-- qu'une fois, quel que soit le nombre d'identifiants d'appareil qu'il invente.
ALTER TABLE report ADD COLUMN IF NOT EXISTS reporter_net text NOT NULL DEFAULT '';
ALTER TABLE report ADD COLUMN IF NOT EXISTS confirmations integer NOT NULL DEFAULT 0;
ALTER TABLE report ADD COLUMN IF NOT EXISTS denials integer NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS report_vote (
    report_id  bigint NOT NULL REFERENCES report (id) ON DELETE CASCADE,
    voter      text NOT NULL,
    up         boolean NOT NULL,
    voted_at   timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (report_id, voter)
);
ALTER TABLE report_vote ADD COLUMN IF NOT EXISTS net text NOT NULL DEFAULT '';

-- Prix au kWh annoncé dans le champ libre « tarification » (null : non publié lisiblement).
ALTER TABLE charge_point ADD COLUMN IF NOT EXISTS price_kwh real;
ALTER TABLE charge_point ADD COLUMN IF NOT EXISTS price_from boolean NOT NULL DEFAULT false;

-- Accès et usage (IRVE statique) : réservé aux clients, PMR, hauteur, deux-roues, emplacement.
ALTER TABLE charge_point ADD COLUMN IF NOT EXISTS reserved boolean NOT NULL DEFAULT false;
ALTER TABLE charge_point ADD COLUMN IF NOT EXISTS pmr text NOT NULL DEFAULT '';
ALTER TABLE charge_point ADD COLUMN IF NOT EXISTS max_height real;
ALTER TABLE charge_point ADD COLUMN IF NOT EXISTS two_wheels boolean NOT NULL DEFAULT false;
ALTER TABLE charge_point ADD COLUMN IF NOT EXISTS placement text NOT NULL DEFAULT '';
ALTER TABLE charge_point ADD COLUMN IF NOT EXISTS bookable boolean NOT NULL DEFAULT false;

-- Feux tricolores et stops (OSM), repères du guidage : « au feu, tournez à droite ».
CREATE TABLE IF NOT EXISTS junction_control (
    id    text PRIMARY KEY,
    kind  text NOT NULL,
    geom  geography(Point, 4326) NOT NULL
);
CREATE INDEX IF NOT EXISTS junction_control_geom ON junction_control USING gist (geom);

-- Panneaux qui fixent la vitesse maximale (Délégation à la sécurité routière, data.gouv.fr), remplacés
-- en entier à chaque import : le jeu n'a pas d'identifiant stable (ADR 0025).
CREATE TABLE IF NOT EXISTS speed_sign (
    id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    kind      text NOT NULL,
    speed     smallint NOT NULL DEFAULT 0,
    reminder  boolean NOT NULL DEFAULT false,
    ahead_m   integer NOT NULL DEFAULT 0,
    vehicles  text[] NOT NULL DEFAULT '{}',
    geom      geography(Point, 4326) NOT NULL
);
CREATE INDEX IF NOT EXISTS speed_sign_geom ON speed_sign USING gist (geom);

-- Aires d'autoroute et de repos (OSM) : contour, centre et services (restauration, douches…).
CREATE TABLE IF NOT EXISTS service_area (
    id        text PRIMARY KEY,
    kind      text NOT NULL,
    name      text NOT NULL DEFAULT '',
    operator  text NOT NULL DEFAULT '',
    geom      geography(Polygon, 4326) NOT NULL,
    center    geography(Point, 4326) NOT NULL,
    services  text[] NOT NULL DEFAULT '{}'
);
CREATE INDEX IF NOT EXISTS service_area_geom ON service_area USING gist (geom);

-- Places deux-roues motorisés et vélos (OSM), à côté des parkings voiture.
ALTER TABLE parking ADD COLUMN IF NOT EXISTS vehicle text NOT NULL DEFAULT 'car';
ALTER TABLE parking ADD COLUMN IF NOT EXISTS covered boolean NOT NULL DEFAULT false;

-- Postes de péage d'OSM posés sur une autoroute, et le nom de leur gare dans la grille (toll.Sanef) ;
-- NULL : non rattaché (le trajet qui le franchit a un péage incomplet). Un nom plutôt qu'un indice :
-- une nouvelle grille ne fait pas désigner une autre gare aux postes déjà importés.
DROP TABLE IF EXISTS toll_booth;
CREATE TABLE IF NOT EXISTS toll_point (
    id    text PRIMARY KEY,
    gare  text,
    geom  geography(Point, 4326) NOT NULL
);
CREATE INDEX IF NOT EXISTS toll_point_geom ON toll_point USING gist ((geom::geometry));

-- Signalements V4 (ADR 0027). shown : le point montré aux autres. Pour une zone de danger, il est
-- tiré au hasard dans la section (zone_m) ; on ne cherche, ne fusionne et ne découpe la carte que
-- sur lui, jamais sur geom, pour qu'aucune requête ne permette de retrouver la position réelle.
ALTER TABLE report ADD COLUMN IF NOT EXISTS shown geography(Point, 4326);
UPDATE report SET shown = geom WHERE shown IS NULL;
ALTER TABLE report ALTER COLUMN shown SET NOT NULL;
ALTER TABLE report ADD COLUMN IF NOT EXISTS zone_m integer NOT NULL DEFAULT 0;
-- shown_from : confirmations à atteindre avant d'être montré (un nid-de-poule : 2).
ALTER TABLE report ADD COLUMN IF NOT EXISTS shown_from integer NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS report_shown ON report USING gist (shown);

-- Interdictions de rediffusion décidées par le préfet (L130-11, décret 2021-468) : dans le cercle,
-- aucun signalement ne sort tant qu'elles durent. 12 h et 10 km au plus ; effacées à leur fin.
CREATE TABLE IF NOT EXISTS occultation (
    id          bigserial PRIMARY KEY,
    center      geography(Point, 4326) NOT NULL,
    radius_m    integer NOT NULL CHECK (radius_m > 0 AND radius_m <= 10000),
    created_at  timestamptz NOT NULL DEFAULT now(),
    ends_at     timestamptz NOT NULL CHECK (ends_at > created_at AND ends_at <= created_at + interval '12 hours')
);
CREATE INDEX IF NOT EXISTS occultation_ends ON occultation (ends_at);
ALTER TABLE occultation ADD COLUMN IF NOT EXISTS author text NOT NULL DEFAULT '';

-- Journal des actions de l'équipe (ADR 0033), gardé 6 mois. Aucune position dedans : ni une
-- interdiction ni un signalement ne se gardent après leur fin.
CREATE TABLE IF NOT EXISTS admin_action (
    id      bigserial PRIMARY KEY,
    at      timestamptz NOT NULL DEFAULT now(),
    author  text NOT NULL,
    action  text NOT NULL,
    target  text NOT NULL,
    detail  jsonb NOT NULL
);

-- Connexions au tableau de bord avec un compte GitHub (ADR 0035). hash : empreinte du cookie, que la
-- base ne connaît pas. Une connexion fermée ou expirée reste 60 jours : elle dit le dernier passage.
CREATE TABLE IF NOT EXISTS admin_session (
    hash     bytea PRIMARY KEY,
    account  bigint NOT NULL,
    seen_at  timestamptz NOT NULL DEFAULT now(),
    ends_at  timestamptz NOT NULL
);

-- État de Zelo pour le tableau de bord (ADR 0034), gardé 60 jours : 30 montrés et les 4 semaines
-- d'avant, comparées. source_run : chaque passage d'une collecte, et la sauvegarde de la nuit
-- (deploy/base/backup.yaml). ended_at vide : en cours ; items vide : rien de neuf à la source.
CREATE TABLE IF NOT EXISTS source_run (
    id          bigserial PRIMARY KEY,
    source      text NOT NULL,
    started_at  timestamptz NOT NULL DEFAULT now(),
    ended_at    timestamptz,
    items       integer,
    error       text NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS source_run_latest ON source_run (source, id);
-- activity : ce que font les instances, par tranche de 5 minutes. Tranche absente : aucune ne tournait.
CREATE TABLE IF NOT EXISTS activity (
    slot            timestamptz PRIMARY KEY,
    trips           integer NOT NULL,
    fast            integer NOT NULL,
    failed_trips    integer NOT NULL,
    failed_reports  integer NOT NULL,
    weather_calls   integer NOT NULL
);

-- Lieux de la recherche (OSM, paquet lieu) : restaurants, commerces, santé, services. key : nom, enseigne, type et cuisine
-- sans accents ; l'index trigramme trouve un début de mot dans la France entière. La catégorie est dans l'index
-- géographique (btree_gist) : la gare la plus proche se trouve sans passer devant tous les autres commerces.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE TABLE IF NOT EXISTS place (
    id        text PRIMARY KEY,
    name      text NOT NULL,
    category  text NOT NULL,
    kind      text NOT NULL,
    cuisine   text NOT NULL,
    address   text NOT NULL,
    city      text NOT NULL,
    hours     text NOT NULL,
    phone     text NOT NULL,
    website   text NOT NULL,
    geom      geography(Point, 4326) NOT NULL,
    key       text NOT NULL
);
CREATE INDEX IF NOT EXISTS place_near ON place USING gist (category, geom);
CREATE INDEX IF NOT EXISTS place_words ON place USING gin ((' ' || key || ' ') gin_trgm_ops);
