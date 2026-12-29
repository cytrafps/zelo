package app.zelo.auto

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent

/**
 * « Rien oublié à l'arrière ? » (#345), désactivé par défaut : une notification quand le téléphone
 * quitte la voiture (Bluetooth choisi ou Android Auto), sinon à la fin du guidage. En natif, parce que
 * la déconnexion peut réveiller Zelo sans que l'app soit ouverte.
 */
internal object Rappel {
  private const val FILE = "zelo_auto_rappel"
  private const val ACTIF = "actif"
  private const val MONTRE = "montre"
  private const val TEXTE = "texte"
  private const val CHANNEL = "arrivee"
  private const val ID = 7201

  /** Bluetooth et Android Auto se coupent à la suite, la fin du guidage juste avant : un seul arrêt. */
  const val MEME_ARRET_MS = 10 * 60_000L
  /** Une demi-heure plus tard, la question n'a plus d'intérêt. */
  private const val DUREE_MS = 30 * 60_000L

  private fun prefs(context: Context) = context.getSharedPreferences(FILE, Context.MODE_PRIVATE)

  fun actif(context: Context) = prefs(context).getBoolean(ACTIF, false)

  /** Coupé, tout est oublié : rien ne reste de l'arrêt précédent. */
  fun regler(context: Context, actif: Boolean) {
    prefs(context).edit().clear().apply { if (actif) putBoolean(ACTIF, true) }.apply()
    if (!actif) manager(context).cancel(ID)
  }

  /** `montre` : heure du dernier rappel, 0 si l'on est reparti depuis. */
  fun aMontrer(actif: Boolean, montre: Long, maintenant: Long) = actif && maintenant - montre >= MEME_ARRET_MS

  /** Le téléphone vient de quitter la voiture. */
  @Synchronized
  fun gare(context: Context) {
    val p = prefs(context)
    val maintenant = System.currentTimeMillis()
    if (!aMontrer(p.getBoolean(ACTIF, false), p.getLong(MONTRE, 0), maintenant)) return
    if (montrer(context, p.getString(TEXTE, null) ?: "Voiture garée")) p.edit().putLong(MONTRE, maintenant).remove(TEXTE).apply()
  }

  /** Fin du guidage. Encore relié à la voiture, le conducteur y est : on attend la déconnexion. */
  @Synchronized
  fun arrivee(context: Context, texte: String) {
    if (!actif(context)) return
    prefs(context).edit().putString(TEXTE, texte).apply()
    if (!CarWatch.auto && !CarBluetooth.relie(context)) gare(context)
  }

  /** Reparti : le prochain arrêt aura son rappel, et celui d'avant n'a plus lieu d'être. */
  @Synchronized
  fun repart(context: Context) {
    prefs(context).edit().remove(MONTRE).remove(TEXTE).apply()
    manager(context).cancel(ID)
  }

  private fun manager(context: Context) = context.getSystemService(NotificationManager::class.java)

  private fun montrer(context: Context, texte: String): Boolean {
    val nm = manager(context)
    if (!nm.areNotificationsEnabled()) return false
    nm.createNotificationChannel(NotificationChannel(CHANNEL, "Rappel à l’arrivée", NotificationManager.IMPORTANCE_HIGH))
    val ouvrir = (context.packageManager.getLaunchIntentForPackage(context.packageName) ?: Intent()).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP)
    nm.notify(
      ID,
      Notification.Builder(context, CHANNEL)
        .setSmallIcon(R.drawable.zelo_rappel)
        .setContentTitle("Rien oublié à l’arrière\u00a0?")
        .setContentText(texte)
        .setCategory(Notification.CATEGORY_REMINDER)
        .setAutoCancel(true)
        .setTimeoutAfter(DUREE_MS)
        .setContentIntent(PendingIntent.getActivity(context, ID, ouvrir, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
        .build(),
    )
    return true
  }
}
