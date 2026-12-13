import { useEffect, useEffectEvent, useRef } from 'react';
import { AppState } from 'react-native';

import { ApiError, postConfirmation, postReport, type ChargePoint, type ConfirmationKind, type Report, type ReportContext, type ReportKind } from '@/api/zelo';
import { useStored } from '@/hooks/use-stored';
import { enqueue, MAX_AGE_MS, nextAttempt, retryable, retryLater, split, type Queued } from '@/utils/outbox';

/**
 * Envoi à l'API même sans réseau : un envoi qui échoue faute de connexion, ou que le serveur ne
 * peut pas traiter pour l'instant (5xx, 429), est gardé sur le téléphone et réessayé, de plus en
 * plus espacé, puis abandonné au bout de 15 min. Un refus définitif de l'API (400, 422…) n'est pas
 * réessayé : il est renvoyé à l'appelant.
 */
const status = (e: unknown) => (e instanceof ApiError ? e.status : null);

function useSendQueue<T, R>(key: string, post: (item: T) => Promise<R>, onSent: (r: R) => void) {
  const [queue, setQueue] = useStored<Queued<T>[]>(key, []);
  const flushing = useRef(false);
  const sent = useEffectEvent(onSent);

  const flush = useEffectEvent(async () => {
    if (flushing.current || queue.length === 0) return;
    flushing.current = true;
    const { due } = split(queue, Date.now());
    const later: Queued<T>[] = [];
    for (const p of due) {
      try {
        sent(await post(p));
      } catch (e) {
        if (retryable(status(e))) later.push(retryLater(p, Date.now()));
      }
    }
    const now = Date.now();
    setQueue((cur) => [...cur.filter((p) => !due.includes(p) && now - p.at < MAX_AGE_MS), ...later]);
    flushing.current = false;
  });

  useEffect(() => {
    const at = nextAttempt(queue);
    if (at === null) return;
    const timer = setTimeout(() => void flush(), Math.max(0, at - Date.now()));
    return () => clearTimeout(timer);
  }, [queue]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void flush());
    return () => sub.remove();
  }, []);

  /** La réponse de l'API, ou null si l'envoi attend d'être réessayé. */
  const send = async (item: T): Promise<R | null> => {
    try {
      return await post(item);
    } catch (e) {
      if (!retryable(status(e))) throw e;
      setQueue((q) => enqueue(q, item, Date.now()));
      return null;
    }
  };

  return { send, pending: queue.length };
}

type ReportItem = { kind: ReportKind; lat: number; lon: number; ctx?: ReportContext };
const sendReport = (r: ReportItem) => postReport(r.kind, r.lat, r.lon, r.ctx);

/** Signalements. */
export function useOutbox(onSent: (r: Report) => void) {
  const q = useSendQueue<ReportItem, Report>('zelo.signalements-en-attente', sendReport, onSent);
  return {
    send: (kind: ReportKind, lat: number, lon: number, ctx?: ReportContext) => q.send({ kind, lat, lon, ctx }),
    pending: q.pending,
  };
}

type Confirmation = { pointId: string; kind: ConfirmationKind };
const sendConfirmation = (c: Confirmation) => postConfirmation(c.pointId, c.kind);

/** Réponses « elle marche ? » (#160). */
export function useConfirmations(onSent: (p: ChargePoint | null) => void = () => {}) {
  return useSendQueue<Confirmation, ChargePoint | null>('zelo.confirmations-en-attente', sendConfirmation, onSent);
}
