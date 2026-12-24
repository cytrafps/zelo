package app.zelo.auto

import android.content.Context
import android.content.Intent
import android.location.Location
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import com.facebook.react.ReactApplication
import com.facebook.react.ReactInstanceEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactContext
import com.facebook.react.jstasks.HeadlessJsTaskConfig
import com.facebook.react.jstasks.HeadlessJsTaskContext
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

/** Ce que le moteur (JavaScript, `utils/moteur.ts`) demande d'afficher. Distances en mètres. */
internal class Manoeuvre : Record {
  @Field val type: Int = 0
  @Field val sortie: Int? = null
  @Field val texte: String = ""
}

internal class Vue : Record {
  @Field val type: Int = 0
  @Field val sortie: Int? = null
  @Field val texte: String = ""
  @Field val dans: Double = 0.0
  @Field val puis: Manoeuvre? = null
  @Field val reste: Double = 0.0
  @Field val duree: Double = 0.0
  @Field val vitesse: Int? = null
  @Field val limite: Int? = null
  @Field val lat: Double = 0.0
  @Field val lon: Double = 0.0
  @Field val cap: Double = 0.0
  @Field val arrive: Boolean = false
  /** Heure (elapsedRealtime) de la position dont vient cette vue. */
  @Field val at: Double = 0.0
}

/**
 * Le guidage vu du natif : lance le moteur JavaScript sans écran, lui passe les positions et garde la
 * dernière vue pour l'écran de la voiture. Tout se lit et s'écrit sur le fil principal.
 */
internal object Guidage {
  private const val TACHE = "ZeloAuto"
  private val main = Handler(Looper.getMainLooper())

  var actif = false
    private set
  var vue: Vue? = null
    private set
  var trace: List<Double> = emptyList()
    private set
  var styleClair: String? = null
    private set
  var styleSombre: String? = null
    private set
  var message: String? = null
    private set

  /** L'écran de la voiture. */
  var ecouteur: (() -> Unit)? = null

  /** Vers le JavaScript, branché par ZeloAutoModule quand la tâche écoute. */
  var emettre: ((String, Bundle) -> Unit)? = null

  fun demarrer(context: Context, simule: Boolean) {
    if (actif) return
    actif = true
    vue = null
    trace = emptyList()
    message = null
    Mesures.debut(context)
    try {
      // startService, comme l'exemple de Google : le service passe lui-même au premier plan.
      context.startService(Intent(context, GuidageService::class.java).putExtra(GuidageService.SIMULE, simule))
    } catch (e: IllegalStateException) {
      Mesures.echec("lancement du service", e)
      poserMessage("Guidage refusé par Android")
    }
  }

  /** Première position connue : le moteur peut calculer le trajet. */
  fun lancerMoteur(context: Context, lat: Double, lon: Double) {
    val host = (context.applicationContext as ReactApplication).reactHost ?: return poserMessage("Moteur introuvable")
    val depart = Arguments.createMap().apply {
      putDouble("lat", lat)
      putDouble("lon", lon)
    }
    // Durée illimitée (0) et permise app ouverte : tant que la tâche vit, les minuteurs JavaScript tournent.
    fun tache(react: ReactContext) = HeadlessJsTaskContext.getInstance(react).startTask(HeadlessJsTaskConfig(TACHE, depart, 0, true))

    val react = host.currentReactContext
    Mesures.moteurDemande(aFroid = react == null)
    if (react != null) {
      tache(react)
      return
    }
    host.addReactInstanceEventListener(object : ReactInstanceEventListener {
      override fun onReactContextInitialized(context: ReactContext) {
        host.removeReactInstanceEventListener(this)
        main.post { tache(context) }
      }
    })
    host.start()
  }

  fun position(l: Location) {
    Mesures.position()
    emettre?.invoke("onVoiturePosition", Bundle().apply {
      putDouble("lat", l.latitude)
      putDouble("lon", l.longitude)
      if (l.hasBearing() && l.hasSpeed() && l.speed >= 3) putDouble("heading", l.bearing.toDouble())
      if (l.hasSpeed()) putDouble("speed", l.speed.toDouble())
      if (l.hasAccuracy()) putDouble("accuracy", l.accuracy.toDouble())
      putDouble("at", SystemClock.elapsedRealtime().toDouble())
    })
  }

  fun poserStyles(clair: String, sombre: String) = main.post {
    Mesures.moteurPret()
    styleClair = clair
    styleSombre = sombre
    ecouteur?.invoke()
  }

  fun poserTrace(points: List<Double>) = main.post {
    trace = points
    ecouteur?.invoke()
  }

  fun poserVue(v: Vue) = main.post {
    if (!actif) return@post
    Mesures.vue(v)
    message = null
    vue = v
    ecouteur?.invoke()
  }

  fun poserMessage(texte: String) {
    main.post {
      message = texte
      ecouteur?.invoke()
    }
  }

  fun arreter(context: Context) {
    if (!actif) return
    actif = false
    emettre?.invoke("onVoitureArret", Bundle.EMPTY)
    context.stopService(Intent(context, GuidageService::class.java))
    Mesures.fin()
  }
}
