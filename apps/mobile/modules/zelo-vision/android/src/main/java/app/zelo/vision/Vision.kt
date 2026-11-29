package app.zelo.vision

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Matrix
import android.util.Size
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.resolutionselector.AspectRatioStrategy
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import java.util.concurrent.Executors

/**
 * La chaîne de vision (ADR 0014) : caméra arrière en 640 × 360, détection, suivi, lignes de la voie.
 * Aucune image ne sort d'ici : seule la liste des objets part vers le JavaScript, et aucun aperçu vidéo
 * n'est affiché (article R412-6-2 du code de la route).
 */
class Vision(private val ctx: Context, private val emettre: (Map<String, Any?>) -> Unit, private val erreur: (String) -> Unit) {

    private val travail = Executors.newSingleThreadExecutor()   // le modèle est créé et utilisé sur ce seul fil
    private var detecteur: Detecteur? = null
    private val suivi = Suivi()
    // Part des constantes de la vidéo d'exemple ; l'auto-réglage des lignes de la voie les corrige sur route droite
    @Volatile private var voie = Voie(Camera.UDACITY)
    private var cameras: ProcessCameraProvider? = null
    @Volatile private var actif = false
    @Volatile private var periode = 0L
    @Volatile private var derniere = 0L

    /** Constantes de la caméra, issues du réglage du support ; l'auto-réglage continue de les affiner. */
    fun regler(c: Camera) { voie = Voie(c) }

    /** À appeler sur le fil principal. `cadence` : images analysées par seconde au plus (0 : sans limite). */
    fun demarrer(owner: LifecycleOwner, acceleration: Acceleration, cadence: Int) {
        periode = if (cadence > 0) 1_000_000_000L / cadence else 0L
        derniere = 0L
        travail.execute {
            try {
                if (detecteur?.acceleration != acceleration) {
                    detecteur?.close(); detecteur = null
                    detecteur = Detecteur(ctx, acceleration)
                }
                suivi.vider()
                voie.vider()
                actif = true
            } catch (e: Exception) {
                erreur("Modèle impossible à charger sur ${acceleration.nom} : ${e.message ?: e.javaClass.simpleName}")
            }
        }
        val futur = ProcessCameraProvider.getInstance(ctx)
        futur.addListener({
            val p = futur.get()
            cameras = p
            val analyse = ImageAnalysis.Builder()
                .setResolutionSelector(ResolutionSelector.Builder()
                    .setAspectRatioStrategy(AspectRatioStrategy.RATIO_16_9_FALLBACK_AUTO_STRATEGY)
                    .setResolutionStrategy(ResolutionStrategy(Size(640, 360), ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER))
                    .build())
                .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                .setOutputImageFormat(ImageAnalysis.OUTPUT_IMAGE_FORMAT_RGBA_8888)
                .build()
            analyse.setAnalyzer(travail) { img ->
                val maintenant = System.nanoTime()
                val d = detecteur
                if (actif && d != null && maintenant - derniere >= periode) {
                    derniere = maintenant
                    var b = img.toBitmap()
                    val r = img.imageInfo.rotationDegrees
                    if (r != 0) b = Bitmap.createBitmap(b, 0, 0, b.width, b.height, Matrix().apply { postRotate(r.toFloat()) }, true)
                    try { analyser(d, b) } catch (e: Exception) { erreur("Analyse : ${e.message}") }
                }
                img.close()
            }
            p.unbindAll()
            val cam = p.bindToLifecycle(owner, CameraSelector.DEFAULT_BACK_CAMERA, analyse)
            // Grand-angle : le plus petit zoom bascule sur l'objectif ultra grand-angle quand il existe
            cam.cameraControl.setZoomRatio(cam.cameraInfo.zoomState.value?.minZoomRatio ?: 1f)
        }, ContextCompat.getMainExecutor(ctx))
    }

    fun arreter() {
        actif = false
        ContextCompat.getMainExecutor(ctx).execute { cameras?.unbindAll() }
    }

    fun fermer() {
        arreter()
        travail.execute { detecteur?.close(); detecteur = null }
        travail.shutdown()
    }

    private fun analyser(d: Detecteur, b: Bitmap) {
        val objets = d.detecter(b)
        suivi.associer(objets)
        val v = voie
        val lignes = v.lignes(b)
        val c = v.camera
        val sols = objets.map { o -> if (o.classe == "feu" || o.classe == "stop") null else c.sol((o.x1 + o.x2) / 2, o.y2, o.classe) }
        // La vue 3D lit directement ici, sans passer par le JavaScript
        Scene3D.partagee.publier(objets.zip(sols).mapNotNull { (o, s) -> s?.let { Scene3D.ObjetSol(o.id, o.classe, it.first, it.second) } },
            lignes, System.nanoTime())
        emettre(mapOf(
            "t" to System.currentTimeMillis(),
            "objets" to objets.mapIndexed { i, o ->
                val sol = sols[i]
                mapOf(
                    "id" to o.id, "classe" to o.classe, "conf" to o.conf.toDouble(),
                    "boite" to listOf(o.x1, o.y1, o.x2, o.y2).map { it.toDouble() },
                    "sol" to sol?.let { listOf(it.first, it.second) },
                )
            },
            "voie" to lignes.map { it?.toList() },
            "ms" to mapOf("prep" to d.msPrep, "inference" to d.msInference, "post" to d.msPost, "voie" to v.ms),
        ))
    }
}
