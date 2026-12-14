import { BottomSheet, Button, Column, FieldGroup, Host, List, ListItem, Row, Switch, Text, TextInput, useNativeState } from '@expo/ui';
import { router, Stack } from 'expo-router';
import { useState } from 'react';

import { useEntretien } from '@/hooks/use-entretien';
import { useStored } from '@/hooks/use-stored';
import { texte, useTheme, type Couleurs } from '@/theme';
import { CLE_PLEIN, PLEIN_DEFAUT, PLEINS } from '@/utils/detour';
import { formatJour, formatKm, formatMois, jour, ligneCT, lireJour, lireMois, type Entretien, type Resultat } from '@/utils/entretien';
import { CLE_PROFIL, critair, formatMetres, type Carburant, type ProfilVehicule } from '@/utils/vehicules';

type Saisie = 'ct' | 'revision' | 'km' | 'plein';

const RESULTATS: [Resultat, string, string][] = [
  ['favorable', 'Favorable', 'Prochain contrôle dans 2 ans'],
  ['majeure', 'Contre-visite, défaillance majeure', '2 mois pour réparer et repasser'],
  ['critique', 'Contre-visite, défaillance critique', 'Ne plus rouler avant la contre-visite'],
];

const CARBURANT: Record<Carburant, string> = { essence: 'essence', diesel: 'diesel', hybride: 'hybride', electrique: 'électrique' };

const resume = (p: ProfilVehicule) => {
  const v = critair(p.carburant, p.annee);
  return [formatMetres(p.hauteur), v === null ? null : v === 0 ? "Crit'Air verte" : `Crit'Air ${v}`, CARBURANT[p.carburant], String(p.annee)].filter(Boolean).join(' · ');
};

const revision = (e: Entretien) =>
  [e.revision?.mois ? formatMois(e.revision.mois) : null, e.revision?.km ? formatKm(e.revision.km) : null].filter(Boolean).join(', ou ') || null;

/**
 * Réglages › Ton véhicule (maquettes reglages.html et entretien.html V2) : le modèle, puis l'entretien
 * (contrôle technique, révision, kilométrage, un rappel un mois avant chaque échéance). Tout reste
 * sur ce téléphone.
 */
export default function Vehicule() {
  const { c, dark } = useTheme();
  const [profil] = useStored<ProfilVehicule | null>(CLE_PROFIL, null);
  const [entretien, setEntretien] = useEntretien();
  const [saisie, setSaisie] = useState<Saisie | null>(null);
  // Plein habituel : la fiche station dit si un détour vaut le coup sur ce volume (prix-justes.html, V4).
  const [plein, setPlein] = useStored<number>(CLE_PLEIN, PLEIN_DEFAUT);
  const ct = ligneCT(entretien);

  const titre = (t: string, couleur = c.texte.principal) => <Text textStyle={{ ...texte.corps, color: couleur }}>{t}</Text>;
  const valeur = (v: string, couleur = c.texte.secondaire) => <Text textStyle={{ ...texte.secondaire, color: couleur }}>{v}</Text>;
  const enregistrer = (e: Partial<Entretien>) => {
    setEntretien((avant) => ({ ...avant, ...e }));
    setSaisie(null);
  };

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: 'Ton véhicule', headerBackTitle: 'Réglages' }} />
      <Host style={{ flex: 1 }} colorScheme={dark ? 'dark' : 'light'} seedColor={c.action}>
        <FieldGroup>
          <FieldGroup.Section title="Pour ce trajet">
            <ListItem onPress={() => router.push('/reglages/modele')} supportingText={profil ? resume(profil) : 'Sa hauteur choisit les parkings où tu passes'}>
              {titre(profil?.nom ?? 'Choisir ton véhicule')}
            </ListItem>
            {profil?.carburant !== 'electrique' && (
              <ListItem onPress={() => setSaisie('plein')} trailing={valeur(`${plein} L`)}>
                {titre('Plein habituel')}
              </ListItem>
            )}
          </FieldGroup.Section>

          <FieldGroup.Section title="Entretien">
            <ListItem
              onPress={() => setSaisie('ct')}
              supportingText={ct?.sous ?? 'Note la date du dernier pour connaître la prochaine'}
              trailing={ct ? valeur(ct.valeur, ct.alerte ? c.alerte.base : c.texte.secondaire) : valeur('Ajouter', c.action)}
            >
              {titre(ct?.titre ?? 'Contrôle technique', ct?.alerte ? c.alerte.base : c.texte.principal)}
            </ListItem>
            <ListItem onPress={() => setSaisie('revision')} supportingText="Selon ton carnet" trailing={valeur(revision(entretien) ?? 'À noter')}>
              {titre('Révision')}
            </ListItem>
            <ListItem
              onPress={() => setSaisie('km')}
              supportingText={entretien.km ? `Pour la révision · noté le ${formatJour(jour(entretien.km.date))}` : 'Pour la révision'}
              trailing={valeur(entretien.km ? formatKm(entretien.km.valeur) : 'À noter')}
            >
              {titre('Kilométrage')}
            </ListItem>
            <ListItem
              supportingText="Contrôle technique et révision, une fois chacun"
              trailing={<Switch value={entretien.rappel} onValueChange={(rappel) => setEntretien((avant) => ({ ...avant, rappel }))} />}
            >
              {titre('Me prévenir un mois avant')}
            </ListItem>
            <FieldGroup.SectionFooter>
              <Text textStyle={{ ...texte.secondaire, color: c.texte.secondaire }}>
                {entretien.ct?.resultat === 'critique'
                  ? 'Défaillance critique : le contrôle ne vaut que pour la journée, la voiture ne doit plus rouler. La contre-visite se fait dans les 2 mois.'
                  : 'Tous les 2 ans ; le premier dans les 6 mois avant les 4 ans de la voiture. Ces dates restent sur ce téléphone.'}
              </Text>
            </FieldGroup.SectionFooter>
          </FieldGroup.Section>
        </FieldGroup>

        <BottomSheet isPresented={saisie !== null} onDismiss={() => setSaisie(null)}>
          <Column spacing={14} style={{ paddingHorizontal: 20, paddingTop: 24, paddingBottom: 32 }}>
            {saisie === 'ct' && <SaisieCT e={entretien} c={c} onSave={enregistrer} />}
            {saisie === 'revision' && <SaisieRevision e={entretien} c={c} onSave={enregistrer} />}
            {saisie === 'km' && <SaisieKm e={entretien} c={c} onSave={enregistrer} />}
            {saisie === 'plein' && <Text textStyle={{ ...texte.titre, color: c.texte.principal }}>Plein habituel</Text>}
          </Column>
          {saisie === 'plein' && (
            <List>
              {PLEINS.map((l) => (
                <ListItem
                  key={l}
                  onPress={() => {
                    setPlein(l);
                    setSaisie(null);
                  }}
                  trailing={l === plein ? <Text textStyle={{ ...texte.corpsFort, color: c.action }}>✓</Text> : undefined}
                >
                  {titre(`${l} L`)}
                </ListItem>
              ))}
            </List>
          )}
        </BottomSheet>
      </Host>
    </>
  );
}

const jj = (iso: string) => iso.split('-').reverse().join('/');

/** Le dernier contrôle (date et résultat), ou la première immatriculation si la voiture a moins de 4 ans. */
function SaisieCT({ e, c, onSave }: { e: Entretien; c: Couleurs; onSave: (e: Partial<Entretien>) => void }) {
  const [neuve, setNeuve] = useState(!e.ct && !!e.immat);
  const initial = neuve ? e.immat : e.ct?.date;
  const champ = useNativeState(initial ? jj(initial) : '');
  const [texteDate, setTexteDate] = useState(initial ? jj(initial) : '');
  const [resultat, setResultat] = useState<Resultat>(e.ct?.resultat ?? 'favorable');
  const [erreur, setErreur] = useState(false);

  const valider = () => {
    const date = lireJour(texteDate);
    if (!date) {
      setErreur(true);
      return;
    }
    onSave(neuve ? { ct: undefined, immat: date } : { ct: { date, resultat }, immat: undefined });
  };
  return (
    <>
      <Text textStyle={{ ...texte.titre, color: c.texte.principal }}>{neuve ? 'Ta première immatriculation' : 'Ton dernier contrôle technique'}</Text>
      <Text textStyle={{ ...texte.secondaire, color: c.texte.secondaire }}>
        {neuve ? 'La date est en case B de la carte grise.' : 'La date et le résultat sont sur le procès-verbal et sur la vignette du pare-brise.'}
      </Text>
      <TextInput
        value={champ}
        placeholder="JJ/MM/AAAA"
        accessibilityLabel="Date"
        keyboardType="number-pad"
        onChangeText={(t) => {
          setTexteDate(t);
          setErreur(false);
        }}
      />
      {erreur && <Text textStyle={{ ...texte.secondaire, color: c.alerte.base }}>Date invalide ou dans le futur : écris-la comme 14/05/2026.</Text>}
      {!neuve &&
        RESULTATS.map(([k, nom, sous]) => (
          <Column key={k} spacing={2}>
            <Button label={k === resultat ? `✓ ${nom}` : nom} variant={k === resultat ? undefined : 'outlined'} onPress={() => setResultat(k)} />
            <Text textStyle={{ ...texte.petit, color: c.texte.tertiaire }}>{sous}</Text>
          </Column>
        ))}
      <Button label="Enregistrer" onPress={valider} />
      <Button
        label={neuve ? 'Elle a déjà passé un contrôle' : 'Jamais passé : ma voiture a moins de 4 ans'}
        variant="text"
        onPress={() => {
          setNeuve(!neuve);
          setErreur(false);
        }}
      />
    </>
  );
}

/** La prochaine révision, recopiée du carnet : un mois, un kilométrage, ou les deux. */
function SaisieRevision({ e, c, onSave }: { e: Entretien; c: Couleurs; onSave: (e: Partial<Entretien>) => void }) {
  const mmaaaa = e.revision?.mois ? e.revision.mois.split('-').reverse().join('/') : '';
  const mois = useNativeState(mmaaaa);
  const km = useNativeState(e.revision?.km ? String(e.revision.km) : '');
  const [texteMois, setTexteMois] = useState(mmaaaa);
  const [texteKm, setTexteKm] = useState(e.revision?.km ? String(e.revision.km) : '');
  const [erreur, setErreur] = useState(false);

  const valider = () => {
    const m = texteMois.trim() ? lireMois(texteMois) : undefined;
    const k = texteKm.trim() ? Number(texteKm.replace(/\D/g, '')) : undefined;
    if (m === null || (k !== undefined && !(k > 0))) {
      setErreur(true);
      return;
    }
    onSave({ revision: m || k ? { mois: m, km: k } : undefined });
  };
  return (
    <>
      <Text textStyle={{ ...texte.titre, color: c.texte.principal }}>Prochaine révision</Text>
      <Text textStyle={{ ...texte.secondaire, color: c.texte.secondaire }}>Recopie ce qu’indique ton carnet ou l’étiquette du garage.</Text>
      <Row spacing={10}>
        <TextInput
          value={mois}
          placeholder="MM/AAAA"
          accessibilityLabel="Mois"
          keyboardType="number-pad"
          onChangeText={(t) => {
            setTexteMois(t);
            setErreur(false);
          }}
        />
        <TextInput
          value={km}
          placeholder="ou km"
          accessibilityLabel="Kilométrage"
          keyboardType="number-pad"
          onChangeText={(t) => {
            setTexteKm(t);
            setErreur(false);
          }}
        />
      </Row>
      {erreur && <Text textStyle={{ ...texte.secondaire, color: c.alerte.base }}>Écris le mois comme 03/2027, et le kilométrage en chiffres.</Text>}
      <Button label="Enregistrer" onPress={valider} />
    </>
  );
}

/** Le kilométrage du compteur, daté : il sert la révision en kilomètres. */
function SaisieKm({ e, c, onSave }: { e: Entretien; c: Couleurs; onSave: (e: Partial<Entretien>) => void }) {
  const champ = useNativeState(e.km ? String(e.km.valeur) : '');
  const [texteKm, setTexteKm] = useState(e.km ? String(e.km.valeur) : '');
  const valider = () => {
    const k = Number(texteKm.replace(/\D/g, ''));
    const aujourdhui = new Date();
    const iso = `${aujourdhui.getFullYear()}-${String(aujourdhui.getMonth() + 1).padStart(2, '0')}-${String(aujourdhui.getDate()).padStart(2, '0')}`;
    onSave({ km: texteKm.trim() && k > 0 ? { valeur: k, date: iso } : undefined });
  };
  return (
    <>
      <Text textStyle={{ ...texte.titre, color: c.texte.principal }}>Kilométrage</Text>
      <Text textStyle={{ ...texte.secondaire, color: c.texte.secondaire }}>Celui du compteur aujourd’hui, pour suivre la révision en kilomètres.</Text>
      <TextInput value={champ} placeholder="48 200" accessibilityLabel="Kilométrage" keyboardType="number-pad" onChangeText={setTexteKm} />
      <Button label="Enregistrer" onPress={valider} />
    </>
  );
}
