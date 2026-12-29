import type { ReactNode } from 'react';
import { Image, ScrollView, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import type { ReportKind } from '@/api/zelo';
import { IconePleine } from '@/components/icone';
import { espace, REPORT_META, texte, type Couleurs } from '@/theme';
import type { Incident, WeatherSegment } from '@/utils/dangers';
import type { Etape } from '@/utils/en-route';
import { formatDistance } from '@/utils/geo';

import { ICON } from './report-icons';

export const TITRE_INCIDENT: Record<Incident['kind'], string> = { accident: 'Accident sur la voie', vehicule_arrete: 'Véhicule arrêté sur la voie' };
export const ICONE_INCIDENT = { accident: ICON.accident, vehicule_arrete: ICON.vehicule };
export const NOM_METEO: Record<WeatherSegment['hazard'], string> = { brouillard: 'Brouillard', neige: 'Neige', verglas: 'Verglas', 'pluie forte': 'Pluie forte' };
export const ICONE_METEO = { brouillard: ICON.brouillard, neige: ICON.neige, verglas: ICON.verglas, 'pluie forte': ICON.meteo };

/** Nom et icône d'un signalement ; un type que cette version ne connaît pas reste un signalement. */
export const signalement = (kind: string) => ({ nom: REPORT_META[kind as ReportKind]?.label ?? 'Signalement', icone: ICON[kind as ReportKind] ?? ICON.danger });

/** Où finit le trajet en voiture. `apres` : « 2 min à pied ». */
export type Arrivee = { nom: string; lieu: 'parking' | 'recharge' | null; apres?: string };

type Props = { etapes: Etape[]; complet: boolean; arrivee: Arrivee; heure: string; c: Couleurs; hauteur: number };

/**
 * Le trajet en cours (maquette en-route.html V4) : une seule ligne, de la voiture à l'arrivée, avec ce
 * qui attend dans l'ordre. Une zone de danger est une section de la ligne, jamais un point (ADR 0027).
 */
export function TrajetEnCours({ etapes, complet, arrivee, heure, c, hauteur }: Props) {
  return (
    <Animated.View entering={FadeIn.duration(160)}>
      <ScrollView style={{ maxHeight: hauteur }} bounces={false}>
        <Ligne c={c} bout="debut" icone={<View style={[styles.moi, { backgroundColor: c.trajet.trait }]} />} sous="Position actuelle" />
        {etapes.map((e) => (
          <Ligne key={e.cle} c={c} zone={e.nature === 'zone'} icone={<Image source={icone(e)} style={styles.image} />} titre={titre(e)} sous={sous(e)} fin={e.dans > 0 ? formatDistance(e.dans) : 'En cours'} />
        ))}
        {/* Sans signalement, la route n'est pas « libre » pour autant ; sans réponse du serveur, on n'en sait rien. */}
        {etapes.length === 0 && <Ligne c={c} sous={complet ? 'Aucun signalement sur le trajet' : 'Signalements en attente du réseau'} />}
        <Ligne
          c={c}
          bout="fin"
          icone={
            arrivee.lieu ? (
              <View style={[styles.lieu, { backgroundColor: c[arrivee.lieu === 'parking' ? 'stationnement' : 'recharge'].base, borderColor: c.fond.surface }]}>
                <IconePleine nom={arrivee.lieu} size={24} color={c.texte.inverse} />
              </View>
            ) : (
              <View style={[styles.moi, { backgroundColor: c.texte.principal }]} />
            )
          }
          titre={arrivee.nom}
          sous={arrivee.apres}
          fin={heure}
        />
      </ScrollView>
    </Animated.View>
  );
}

const titre = (e: Etape) =>
  e.nature === 'signalement' ? signalement(e.kind).nom : e.nature === 'incident' ? TITRE_INCIDENT[e.kind] : e.nature === 'zone' ? 'Zone de danger' : NOM_METEO[e.hazard];

const icone = (e: Etape): ImageSourcePropType =>
  e.nature === 'signalement' ? signalement(e.kind).icone : e.nature === 'incident' ? ICONE_INCIDENT[e.kind] : e.nature === 'zone' ? ICON.zone_danger : ICONE_METEO[e.hazard];

/** La rue d'un point, la longueur d'une section (ce qu'il en reste quand on y est). */
const sous = (e: Etape) => (e.sur != null ? `${e.dans > 0 ? 'sur' : 'encore'} ${formatDistance(e.sur)}` : e.nature === 'signalement' ? e.street : undefined);

function Ligne({ c, icone, titre, sous, fin, zone, bout }: { c: Couleurs; icone?: ReactNode; titre?: string; sous?: string; fin?: string; zone?: boolean; bout?: 'debut' | 'fin' }) {
  return (
    <View style={[styles.ligne, zone && styles.ligneZone, bout === 'debut' && styles.ligneMoi]} accessible>
      <View style={[styles.trait, { backgroundColor: c.trajet.trait }, bout === 'debut' && styles.traitDebut, bout === 'fin' && styles.traitFin]} />
      {zone && <View style={[styles.section, { backgroundColor: c.zone.base, borderColor: c.fond.surface }]} />}
      <View style={styles.icone}>{icone}</View>
      <View style={styles.flex}>
        {titre && (
          <Text numberOfLines={2} style={[texte.corpsFort, { color: c.texte.principal }]}>
            {titre}
          </Text>
        )}
        {sous && (
          <Text numberOfLines={2} style={[texte.corps, { color: c.texte.secondaire }]}>
            {sous}
          </Text>
        )}
      </View>
      {fin && <Text style={[texte.corpsFort, styles.fin, { color: c.texte.principal }]}>{fin}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: espace[3], minHeight: 68, paddingVertical: espace[2] },
  ligneMoi: { minHeight: 44 },
  ligneZone: { minHeight: 92 },
  // Centré sous l'icône (44 px) : la ligne passe derrière elle.
  trait: { position: 'absolute', left: 19, top: 0, bottom: 0, width: 6 },
  traitDebut: { top: '50%' },
  traitFin: { bottom: '50%' },
  section: { position: 'absolute', left: 14, top: 1, bottom: 1, width: 16, borderWidth: 3, borderRadius: 8 },
  icone: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  image: { width: 44, height: 44 },
  moi: { width: 22, height: 22, borderRadius: 11, borderWidth: 4, borderColor: '#FFFFFF', elevation: 2 },
  lieu: { width: 44, height: 44, borderRadius: 14, borderWidth: 3, alignItems: 'center', justifyContent: 'center' },
  fin: { fontVariant: ['tabular-nums'] },
});
