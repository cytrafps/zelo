package app.zelo.live

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.os.Build
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

class LiveAction : Record {
  @Field val id: String = ""
  @Field val label: String = ""
}

/** Barre d'avancée : `value` sur `max`, et des repères (alerte, fin) aux positions `points`. */
class LiveProgress : Record {
  @Field val max: Int = 0
  @Field val value: Int = 0
  @Field val points: List<Int> = emptyList()
}

/** Une notification suivie : « stationnement » ou « trajet », une seule de chaque à la fois. */
class LiveUpdate : Record {
  @Field val kind: String = ""
  @Field val title: String = ""
  @Field val text: String = ""
  /** Puce de la barre d'état (Android 16) : la distance de la prochaine manœuvre. */
  @Field val chip: String? = null
  /** Échéance (ms) : la notification et la puce décomptent jusqu'à elle, sans réveiller l'app. */
  @Field val endsAt: Double? = null
  /** La notification disparaît d'elle-même à cette heure (ms). */
  @Field val timeoutAt: Double? = null
  @Field val promoted: Boolean = true
  @Field val progress: LiveProgress? = null
  @Field val actions: List<LiveAction> = emptyList()
}

object LiveNotifications {
  const val EXTRA_ACTION = "app.zelo.live.ACTION"
  private const val CHANNEL = "suivi"

  private fun id(kind: String) = if (kind == "stationnement") 7101 else 7102

  fun actionOf(intent: Intent): String? = intent.getStringExtra(EXTRA_ACTION)

  fun clear(context: Context, kind: String) {
    context.getSystemService(NotificationManager::class.java).cancel(id(kind))
  }

  fun show(context: Context, u: LiveUpdate) {
    val nm = context.getSystemService(NotificationManager::class.java)
    // Notifications refusées : rien, sans redemander (c'est le minuteur qui les demande).
    if (!nm.areNotificationsEnabled()) return
    // Silencieux : la notification avance sur place, l'alerte sonore reste celle du minuteur.
    nm.createNotificationChannel(
      NotificationChannel(CHANNEL, "Stationnement et trajet en cours", NotificationManager.IMPORTANCE_DEFAULT).apply {
        setSound(null, null)
        enableVibration(false)
        setShowBadge(false)
      }
    )
    val b = Notification.Builder(context, CHANNEL)
      .setSmallIcon(R.drawable.zelo_suivi)
      .setContentTitle(u.title)
      .setContentText(u.text)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setCategory(if (u.kind == "trajet") Notification.CATEGORY_NAVIGATION else Notification.CATEGORY_REMINDER)
      .setContentIntent(open(context, u.kind, null, 0))
    u.actions.take(3).forEachIndexed { i, a ->
      b.addAction(Notification.Action.Builder(null, a.label, open(context, u.kind, a.id, i + 1)).build())
    }
    u.endsAt?.let {
      b.setWhen(it.toLong()).setShowWhen(true).setUsesChronometer(true).setChronometerCountDown(true)
    }
    u.timeoutAt?.let { b.setTimeoutAfter((it.toLong() - System.currentTimeMillis()).coerceAtLeast(1)) }
    val p = u.progress
    if (Build.VERSION.SDK_INT >= 36) {
      b.setRequestPromotedOngoing(u.promoted)
      u.chip?.let { b.setShortCriticalText(it) }
      if (p != null && p.max > 0) b.setStyle(progressStyle(p))
    } else if (p != null && p.max > 0) {
      b.setProgress(p.max, p.value.coerceIn(0, p.max), false)
    }
    nm.notify(id(u.kind), b.build())
  }

  // Appelée seulement à partir d'Android 16 (API 36).
  private fun progressStyle(p: LiveProgress): Notification.ProgressStyle =
    Notification.ProgressStyle()
      .setStyledByProgress(true)
      .setProgress(p.value.coerceIn(0, p.max))
      .setProgressSegments(listOf(Notification.ProgressStyle.Segment(p.max)))
      .setProgressPoints(p.points.filter { it in 1..p.max }.map { Notification.ProgressStyle.Point(it).setColor(Color.WHITE) })

  // Chaque bouton ouvre l'app avec son action ; un code de requête par bouton, sinon Android
  // réutilise le même PendingIntent et le dernier bouton gagne.
  private fun open(context: Context, kind: String, action: String?, slot: Int): PendingIntent {
    val intent = (context.packageManager.getLaunchIntentForPackage(context.packageName) ?: Intent())
      .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    if (action != null) intent.putExtra(EXTRA_ACTION, "$kind:$action")
    return PendingIntent.getActivity(
      context,
      id(kind) * 10 + slot,
      intent,
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )
  }
}
