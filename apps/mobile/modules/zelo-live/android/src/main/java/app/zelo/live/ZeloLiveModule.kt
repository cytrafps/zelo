package app.zelo.live

import android.content.Intent
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** Live Updates d'Android 16 (#222) : stationnement et trajet en cours, mis à jour sur place. */
class ZeloLiveModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ZeloLive")
    Events("onLiveAction")

    Function("show") { update: LiveUpdate ->
      appContext.reactContext?.let { LiveNotifications.show(it, update) }
    }

    Function("clear") { kind: String ->
      appContext.reactContext?.let { LiveNotifications.clear(it, kind) }
    }

    // App lancée par un bouton de la notification : l'action attend dans l'intent de l'activité.
    // Chaque écran ne prend que celles de sa notification (`kind`).
    Function("takeAction") { kind: String ->
      val intent = appContext.currentActivity?.intent ?: return@Function null
      LiveNotifications.actionOf(intent)
        ?.takeIf { it.startsWith("$kind:") }
        ?.also { intent.removeExtra(LiveNotifications.EXTRA_ACTION) }
    }

    // App déjà ouverte : le bouton ramène l'activité au premier plan avec un nouvel intent.
    OnNewIntent { intent: Intent ->
      LiveNotifications.actionOf(intent)?.let {
        intent.removeExtra(LiveNotifications.EXTRA_ACTION)
        sendEvent("onLiveAction", mapOf("action" to it))
      }
    }
  }
}
