package app.zelo.auto

import android.app.Activity
import android.content.Intent
import android.speech.RecognizerIntent
import expo.modules.kotlin.Promise
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject

/** Pont avec l'app : adresse de l'API pour l'écran de la voiture, et connexions à Android Auto. */
class ZeloAutoModule : Module() {
  /** Écoute en cours, réglée au retour de l'écran de reconnaissance vocale. */
  private var ecoute: Promise? = null

  override fun definition() = ModuleDefinition {
    Name("ZeloAuto")
    Events("onCarEvent")

    OnCreate {
      appContext.reactContext?.let { CarWatch.start(it) }
    }

    OnStartObserving {
      CarWatch.listener = { sendEvent("onCarEvent", it.toMap()) }
    }

    OnStopObserving {
      CarWatch.listener = null
    }

    Function("setApiUrl") { url: String ->
      val context = appContext.reactContext ?: return@Function
      Settings.setApiUrl(context, url)
    }

    Function("takeCarEvents") {
      val context = appContext.reactContext ?: return@Function emptyList<Map<String, Any?>>()
      CarWatch.take(context).map { it.toMap() }
    }

    // « Retenir où je me gare » : la voiture est un appareil Bluetooth appairé, choisi par l'utilisateur.
    Function("pairedDevices") {
      val context = appContext.reactContext ?: return@Function emptyList<Map<String, Any?>>()
      CarBluetooth.paired(context)
    }

    Function("carDevice") {
      appContext.reactContext?.let { CarBluetooth.device(it) }
    }

    Function("setCarDevice") { address: String? ->
      appContext.reactContext?.let { CarBluetooth.setDevice(it, address) }
    }

    // « Rien oublié à l'arrière ? » (#345) : voir Rappel.kt.
    Function("rappelActif") {
      appContext.reactContext?.let { Rappel.actif(it) } ?: false
    }

    Function("reglerRappel") { actif: Boolean ->
      appContext.reactContext?.let { Rappel.regler(it, actif) }
    }

    Function("rappelArrivee") { texte: String ->
      appContext.reactContext?.let { Rappel.arrivee(it, texte) }
    }

    // « Payer avec » : ouvre l'appli de stationnement installée ; false si elle ne l'est pas (le
    // JS renvoie alors vers le Play Store). Paquets déclarés dans <queries> du manifeste.
    Function("openApp") { pkg: String ->
      val context = appContext.reactContext ?: return@Function false
      val intent = context.packageManager.getLaunchIntentForPackage(pkg) ?: return@Function false
      context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      true
    }

    // Guidage : la musique baisse pendant une consigne au lieu de la couvrir (Voix.kt).
    Function("baisserSon") {
      appContext.reactContext?.let { Voix.baisser(it) }
    }

    Function("rendreSon") {
      appContext.reactContext?.let { Voix.rendre(it) }
    }

    // Recherche en roulant (#373) : l'écran de reconnaissance vocale du système. Zelo ne touche pas
    // au micro et ne demande aucune permission ; le texte compris revient, ou null.
    AsyncFunction("ecouter") { promise: Promise ->
      val activity = appContext.currentActivity
      val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
        .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        .putExtra(RecognizerIntent.EXTRA_LANGUAGE, "fr-FR")
        .putExtra(RecognizerIntent.EXTRA_PROMPT, "Où aller ?")
      if (activity == null || intent.resolveActivity(activity.packageManager) == null) {
        promise.resolve(null)
        return@AsyncFunction
      }
      ecoute?.resolve(null)
      ecoute = promise
      activity.startActivityForResult(intent, ECOUTE)
    }.runOnQueue(Queues.MAIN)

    OnActivityResult { _, payload ->
      if (payload.requestCode != ECOUTE) return@OnActivityResult
      val texte = if (payload.resultCode == Activity.RESULT_OK) payload.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull() else null
      ecoute?.resolve(texte)
      ecoute = null
    }
  }
}

private const val ECOUTE = 7301

private fun JSONObject.toMap(): Map<String, Any?> = keys().asSequence().associateWith { get(it) }
