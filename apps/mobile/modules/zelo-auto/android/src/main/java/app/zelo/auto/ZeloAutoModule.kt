package app.zelo.auto

import android.content.Intent
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject

/** Pont avec l'app : adresse de l'API pour l'écran de la voiture, et connexions à Android Auto. */
class ZeloAutoModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ZeloAuto")
    Events("onCarEvent", "onVoiturePosition", "onVoitureArret")

    OnCreate {
      appContext.reactContext?.let { CarWatch.start(it) }
    }

    OnStartObserving("onCarEvent") {
      CarWatch.listener = { sendEvent("onCarEvent", it.toMap()) }
    }

    OnStopObserving("onCarEvent") {
      CarWatch.listener = null
    }

    // Guidage sur l'écran de la voiture (prototype, ADR 0037) : positions vers le moteur, vues vers l'écran.
    // Le moteur écoute l'arrêt du début à la fin de sa tâche : c'est ce qui dit qu'il est là.
    OnStartObserving("onVoitureArret") {
      Guidage.emettre = { nom, corps -> sendEvent(nom, corps) }
    }

    OnStopObserving("onVoitureArret") {
      Guidage.emettre = null
    }

    Function("poserStyles") { clair: String, sombre: String -> Guidage.poserStyles(clair, sombre); Unit }
    Function("poserTrace") { points: List<Double> -> Guidage.poserTrace(points); Unit }
    Function("poserVue") { vue: Vue -> Guidage.poserVue(vue); Unit }
    Function("poserMessage") { texte: String -> Guidage.poserMessage(texte) }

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
  }
}

private fun JSONObject.toMap(): Map<String, Any?> = keys().asSequence().associateWith { get(it) }
