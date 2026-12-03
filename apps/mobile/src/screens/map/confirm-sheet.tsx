import { BottomSheet, Button, Column, Host, List, ListItem, Row, Text } from '@expo/ui';
import { useRef, useState, type ReactNode } from 'react';

import type { ChargePoint, ChargeStation, ConfirmationKind } from '@/api/zelo';
import { texte, useTheme, type Couleurs } from '@/theme';

/** Délai pour annuler une réponse avant qu'elle parte, comme « Signaler ». */
const UNDO_MS = 5_000;

type Props = {
  /** La borne où l'on vient d'arriver, garé ; null : pas de question. */
  station: ChargeStation | null;
  point: ChargePoint | null;
  /** Envoie (ou met en attente du réseau) ; null : en attente. */
  send: (c: { pointId: string; kind: ConfirmationKind }) => Promise<unknown>;
  onClose: () => void;
};

type Step = 'ask' | 'cause' | { kind: ConfirmationKind } | 'sent' | 'queued';

/**
 * « Elle marche ? » (#160, maquette borne.html) : posée une fois, voiture garée à la borne visée,
 * jamais en roulant. Trois réponses, puis la cause si elle ne charge pas. La réponse part après
 * 5 s, annulable ; sans réseau, elle attend dans la file d'envoi.
 */
export function ConfirmSheet({ station, point, send, onClose }: Props) {
  const { c, dark } = useTheme();
  const [step, setStep] = useState<Step>('ask');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<{ pointId: string; kind: ConfirmationKind } | null>(null);

  const flush = async () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const item = pending.current;
    pending.current = null;
    if (!item) return;
    try {
      setStep((await send(item)) === null ? 'queued' : 'sent');
    } catch {
      setStep('sent'); // refus définitif (point retiré) : rien à réessayer, on ne gêne pas le conducteur
    }
  };

  const answer = (kind: ConfirmationKind) => {
    if (!point) return;
    pending.current = { pointId: point.id, kind };
    setStep({ kind });
    timer.current = setTimeout(() => void flush(), UNDO_MS);
  };

  const undo = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    pending.current = null;
    setStep('ask');
  };

  // Fermée avant la fin du délai : la réponse part quand même (seul « Annuler » la retire).
  const close = () => {
    void flush();
    setStep('ask');
    onClose();
  };

  const name = station?.name ? `Borne ${station.name}` : 'Borne de recharge';
  return (
    <Host matchContents colorScheme={dark ? 'dark' : 'light'} seedColor={c.action}>
      <BottomSheet isPresented={station !== null && point !== null} onDismiss={close} snapPoints={['half']}>
        <Column spacing={4} style={{ paddingHorizontal: 20, paddingTop: 20, paddingBottom: 8 }}>
          <Text textStyle={{ ...texte.secondaire, color: c.texte.secondaire }}>{name}</Text>
          {step === 'ask' && <Title c={c}>Elle marche ?</Title>}
          {step === 'cause' && <Title c={c}>Qu’est-ce qui bloque ?</Title>}
        </Column>
        {step === 'ask' && (
          <>
            <List>
              <Choice c={c} label="Oui, je charge" onPress={() => answer('marche')} />
              <Choice c={c} label="Elle est prise" onPress={() => answer('occupee')} />
              <Choice c={c} label="Elle ne charge pas" danger onPress={() => setStep('cause')} />
            </List>
            <Button label="Pas maintenant" variant="text" onPress={close} />
          </>
        )}
        {step === 'cause' && (
          <>
            <List>
              <Choice c={c} label="La borne : écran éteint, câble, erreur" danger onPress={() => answer('en_panne')} />
              <Choice c={c} label="Le paiement est refusé" onPress={() => answer('paiement_refuse')} />
            </List>
            {/* « Je ne sais pas » : la preuve la plus faible, on ne déclare pas une panne sur un doute. */}
            <Button label="Je ne sais pas" variant="text" onPress={() => answer('paiement_refuse')} />
          </>
        )}
        {typeof step === 'object' && (
          <Done c={c} title="Merci, c’est noté" detail={DONE[step.kind]}>
            <Button label="Annuler" variant="text" onPress={undo} />
          </Done>
        )}
        {step === 'sent' && <Done c={c} title="Merci, c’est noté" detail="Les prochains conducteurs le voient déjà." />}
        {step === 'queued' && <Done c={c} title="Réponse gardée" detail="Pas de réseau ici. Elle part dès qu’il revient." />}
      </BottomSheet>
    </Host>
  );
}

const DONE: Record<ConfirmationKind, string> = {
  marche: 'Les prochains conducteurs la verront en service.',
  occupee: 'Les prochains conducteurs la verront prise.',
  libre: 'Les prochains conducteurs la verront libre.',
  en_panne: 'Les prochains conducteurs seront prévenus.',
  paiement_refuse: 'Les prochains conducteurs seront prévenus.',
};

function Title({ c, children }: { c: Couleurs; children: string }) {
  return <Text textStyle={{ ...texte.titre, color: c.texte.principal }}>{children}</Text>;
}

function Choice({ c, label, danger, onPress }: { c: Couleurs; label: string; danger?: boolean; onPress: () => void }) {
  return (
    <ListItem onPress={onPress}>
      <Text textStyle={{ ...texte.corpsFort, color: danger ? c.alerte.base : c.texte.principal }}>{label}</Text>
    </ListItem>
  );
}

function Done({ c, title, detail, children }: { c: Couleurs; title: string; detail: string; children?: ReactNode }) {
  return (
    <Column style={{ paddingHorizontal: 20, paddingBottom: 24 }}>
      <Row spacing={12} alignment="center" style={{ padding: 16, borderRadius: 20, backgroundColor: c.recharge.doux }}>
        <Column spacing={2}>
          <Text textStyle={{ ...texte.corpsFort, color: c.texte.principal }}>{title}</Text>
          <Text textStyle={{ ...texte.secondaire, color: c.texte.secondaire }}>{detail}</Text>
        </Column>
        {children}
      </Row>
    </Column>
  );
}
