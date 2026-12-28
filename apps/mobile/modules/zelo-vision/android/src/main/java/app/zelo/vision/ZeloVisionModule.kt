package app.zelo.vision

import android.Manifest
import androidx.lifecycle.LifecycleOwner
import expo.modules.interfaces.permissions.Permissions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

class Options : Record {
    /** "gpu" (par défaut) ou "cpu". */
    @Field val acceleration: String = "gpu"
    /** Images analysées par seconde au plus ; 0 : sans limite. */
    @Field val cadence: Int = 15
}

/** Constantes de la caméra en pixels, pour une image de `l` × `haut`, issues du réglage du support. */
class Reglage : Record {
    @Field val f: Double = 1150.0
    @Field val h: Double = 1.18
    @Field val yHorizon: Double = 428.0
    @Field val xFuite: Double = 610.0
    @Field val l: Double = 1280.0
    @Field val haut: Double = 720.0
    @Field val yCapot: Double = 668.0
}

/** Pont avec l'app : démarrer, arrêter, régler la caméra ; les objets arrivent par l'événement onObjets. */
class ZeloVisionModule : Module() {
    private var vision: Vision? = null

    override fun definition() = ModuleDefinition {
        Name("ZeloVision")
        Events("onObjets", "onErreur")

        OnCreate {
            val ctx = appContext.reactContext ?: return@OnCreate
            vision = Vision(ctx, { sendEvent("onObjets", it) }, { sendEvent("onErreur", mapOf("message" to it)) })
        }

        OnDestroy { vision?.fermer(); vision = null }

        AsyncFunction("demanderPermission") { promise: Promise ->
            Permissions.askForPermissionsWithPermissionsManager(appContext.permissions, promise, Manifest.permission.CAMERA)
        }

        Function("regler") { r: Reglage ->
            vision?.regler(Camera(r.f, r.h, r.yHorizon, r.xFuite, r.l, r.haut, r.yCapot))
        }

        AsyncFunction("demarrer") { options: Options ->
            val v = vision ?: throw CodedException("ERR_VISION", "Module non initialisé", null)
            val owner = appContext.currentActivity as? LifecycleOwner
                ?: throw CodedException("ERR_VISION", "Aucune activité au premier plan", null)
            val accel = if (options.acceleration == "cpu") Acceleration.CPU else Acceleration.GPU
            v.demarrer(owner, accel, options.cadence)
        }.runOnQueue(Queues.MAIN)

        Function("arreter") { vision?.arreter() }

        // Guidage en cours, pour dessiner le trajet et le prochain virage dans la vue 3D
        Function("guider") { metres: Double?, sens: Int -> Scene3D.partagee.guider(metres, sens) }

        // Vue route 3D (Filament), alimentée en natif par la vision
        View(Vue3D::class) {}
    }
}
