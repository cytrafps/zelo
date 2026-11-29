package fr.zelo.mesure

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Size
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.Preview
import androidx.camera.core.resolutionselector.AspectRatioStrategy
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.FileProvider
import java.util.Locale
import java.util.concurrent.Executors

/**
 * Mesure de la chaîne de vision sur le téléphone.
 * Caméra : toute la chaîne réelle (capture, conversion, inférence). Fichier : une vidéo lue image par image,
 * pour juger la détection sans les reflets d'un écran filmé, et produire un det.json comparable au prototype.
 */
class MainActivity : ComponentActivity() {

    private enum class Mode(val nom: String) { CAMERA("Caméra"), FICHIER("Fichier") }

    /** Cadence plafonnée : l'app n'a besoin que de 10 à 15 images/s, le reste n'est que de la chaleur. */
    private enum class Cadence(val nom: String, val max: Int) { MAX("Max", 0), C15("15/s", 15), C10("10/s", 10) }

    private val travail = Executors.newSingleThreadExecutor()   // le modèle est créé et utilisé sur ce seul fil
    private val principal = Handler(Looper.getMainLooper())

    private var mode = Mode.CAMERA
    private var acceleration = Acceleration.GPU
    private var cadence = Cadence.C15
    @Volatile private var derniere = 0L
    private var video: Uri? = null
    private var detecteur: Detecteur? = null
    private var journal: Journal? = null
    private val suivi = Suivi()
    // Mode caméra : on part des constantes de la vidéo d'exemple ; l'auto-réglage les corrige dès les premières
    // lignes droites (horizon, point de fuite, hauteur), et le réglage est gardé d'une session à l'autre.
    private val voieCamera = Voie(Camera.UDACITY)
    // Lignes par le modèle de segmentation (par défaut) : sur le processeur, sur un fil à part, en parallèle de la
    // détection sur le GPU. Une image n'y part que si la précédente est finie : les lignes suivent à 5-8 images/s.
    private var voieIA = true
    private val fileSeg = Executors.newSingleThreadExecutor()
    private var segmenteur: Segmenteur? = null
    @Volatile private var segOccupe = false
    @Volatile private var lignesIA: List<DoubleArray?> = listOf(null, null)
    @Volatile private var msVoie = 0.0
    private lateinit var boutonIA: TextView
    private var cameras: ProcessCameraProvider? = null
    @Volatile private var enCours = false
    private var derniers: Journal? = null

    private lateinit var apercu: PreviewView
    private lateinit var imageFichier: ImageView
    private lateinit var calque: Calque
    private lateinit var stats: TextView
    private lateinit var lancer: TextView
    private lateinit var partager: TextView
    private val boutonsMode = HashMap<Mode, TextView>()
    private val boutonsAccel = HashMap<Acceleration, TextView>()
    private val boutonsCadence = HashMap<Cadence, TextView>()

    private val permission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        if (ok) demarrer() else afficher("Sans la caméra, seul le mode Fichier fonctionne.")
    }
    private val choisirVideo = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) { video = uri; afficher("Vidéo choisie. Appuie sur Démarrer.") }
    }

    private val chaqueSeconde = object : Runnable {
        override fun run() {
            val j = journal ?: return
            j.seconde()
            stats.text = texteStats(j.resume)
            principal.postDelayed(this, 1000)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.insetsController?.let {
            it.hide(WindowInsets.Type.systemBars())
            it.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }
        setContentView(interface_())
        afficher("Choisis un mode et une accélération, puis Démarrer.")
    }

    override fun onStop() {
        super.onStop()
        if (enCours) arreter()
    }

    override fun onDestroy() {
        super.onDestroy()
        travail.execute { detecteur?.close() }
        fileSeg.execute { segmenteur?.close() }
        fileSeg.shutdown()
        travail.shutdown()
    }

    // ——— Démarrage et arrêt

    private fun basculer() = if (enCours) arreter() else demarrer()

    private fun demarrer() {
        if (mode == Mode.CAMERA && checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) {
            permission.launch(Manifest.permission.CAMERA); return
        }
        if (mode == Mode.FICHIER && video == null) { choisirVideo.launch(arrayOf("video/*")); return }
        enCours = true
        majBoutons()
        afficher("Chargement du modèle sur : ${acceleration.nom}…")
        val accel = acceleration
        travail.execute {
            try {
                if (detecteur?.acceleration != accel) {
                    detecteur?.close(); detecteur = null
                    detecteur = Detecteur(this, accel)
                }
            } catch (e: Exception) {
                principal.post {
                    enCours = false; majBoutons()
                    afficher("${accel.nom} indisponible sur ce téléphone :\n${e.message ?: e.javaClass.simpleName}")
                }
                return@execute
            }
            suivi.vider()
            voieCamera.vider()
            lignesIA = listOf(null, null)
            if (voieIA) fileSeg.execute {
                try { if (segmenteur == null) segmenteur = Segmenteur(this) }
                catch (e: Exception) { principal.post { afficher("Modèle de voie indisponible : ${e.message}") } }
            }
            val j = Journal(this, accel, mode.name.lowercase() + if (mode == Mode.CAMERA) "-" + cadence.nom.removeSuffix("/s").lowercase() else "")
            derniere = 0L
            principal.post {
                journal = j
                principal.postDelayed(chaqueSeconde, 1000)
                if (mode == Mode.CAMERA) camera() else travail.execute { fichier(j) }
            }
        }
    }

    private fun arreter() {
        enCours = false
        cameras?.unbindAll()
        principal.removeCallbacks(chaqueSeconde)
        val j = journal ?: return
        journal = null
        travail.execute {
            // Passe après la dernière image en cours de traitement
            val bilan = j.fermer()
            principal.post {
                derniers = j
                majBoutons()
                stats.text = "$bilan\n${j.csv.name}"
            }
        }
    }

    // ——— Sources d'images

    private fun camera() {
        apercu.visibility = View.VISIBLE
        imageFichier.visibility = View.GONE
        val futur = ProcessCameraProvider.getInstance(this)
        futur.addListener({
            val p = futur.get()
            cameras = p
            val selection = ResolutionSelector.Builder()
                .setAspectRatioStrategy(AspectRatioStrategy.RATIO_16_9_FALLBACK_AUTO_STRATEGY)
                .setResolutionStrategy(ResolutionStrategy(Size(1280, 720), ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER))
                .build()
            val preview = Preview.Builder().setResolutionSelector(selection).build().also { it.setSurfaceProvider(apercu.surfaceProvider) }
            // L'analyse demande directement la largeur du modèle (640) : moins de pixels à convertir, aucune mise à l'échelle
            val petite = ResolutionSelector.Builder()
                .setAspectRatioStrategy(AspectRatioStrategy.RATIO_16_9_FALLBACK_AUTO_STRATEGY)
                .setResolutionStrategy(ResolutionStrategy(Size(640, 360), ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER))
                .build()
            val analyse = ImageAnalysis.Builder()
                .setResolutionSelector(petite)
                .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                .setOutputImageFormat(ImageAnalysis.OUTPUT_IMAGE_FORMAT_RGBA_8888)
                .build()
            analyse.setAnalyzer(travail) { img ->
                val maintenant = System.nanoTime()
                if (cadence.max > 0 && maintenant - derniere < 1_000_000_000L / cadence.max) { img.close(); return@setAnalyzer }
                derniere = maintenant
                val j = journal
                val d = detecteur
                if (enCours && j != null && d != null) {
                    var b = img.toBitmap()
                    val r = img.imageInfo.rotationDegrees
                    if (r != 0) b = Bitmap.createBitmap(b, 0, 0, b.width, b.height, Matrix().apply { postRotate(r.toFloat()) }, true)
                    val objets = d.detecter(b)
                    suivi.associer(objets)
                    val v = voieCamera
                    val lignes = if (voieIA) {
                        val s = segmenteur
                        if (s != null && !segOccupe) {
                            segOccupe = true
                            val copie = b.copy(Bitmap.Config.ARGB_8888, false)
                            fileSeg.execute {
                                try { lignesIA = v.depuisMasque(s.masque(copie), Segmenteur.L, Segmenteur.H); msVoie = s.ms }
                                finally { segOccupe = false }
                            }
                        }
                        lignesIA
                    } else v.lignes(b).also { msVoie = v.ms }
                    j.image(d, msVoie, null, null)
                    val l = b.width; val h = b.height
                    val c = v.camera
                    principal.post { calque.montrer(objets, l, h, lignes, c) }
                }
                img.close()
            }
            p.unbindAll()
            val cam = p.bindToLifecycle(this, CameraSelector.DEFAULT_BACK_CAMERA, preview, analyse)
            // Grand-angle : le plus petit zoom bascule sur l'objectif ultra grand-angle quand il existe
            cam.cameraControl.setZoomRatio(cam.cameraInfo.zoomState.value?.minZoomRatio ?: 1f)
            afficher("En cours. Les chiffres se mettent à jour chaque seconde.")
        }, mainExecutor)
    }

    /** Lit la vidéo image par image, sans en sauter une : le det.json reste aligné sur la vidéo. */
    private fun fichier(j: Journal) {
        val r = MediaMetadataRetriever()
        var seg: Segmenteur? = null
        try {
            r.setDataSource(this, video)
            val n = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_FRAME_COUNT)?.toInt() ?: 0
            val duree = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toDouble() ?: 0.0
            val l = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)?.toDouble() ?: 1280.0
            val h = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)?.toDouble() ?: 720.0
            val e = l / 1280.0
            j.fps = if (duree > 0) n / (duree / 1000) else 25.0
            j.camera = Camera(1150 * e, 1.18, 428 * e, 610 * e, l, h, 668 * e)   // à recaler pour une autre caméra
            principal.post { apercu.visibility = View.GONE; imageFichier.visibility = View.VISIBLE; afficher("Lecture de $n images…") }
            val voie = Voie(j.camera!!)
            seg = if (voieIA) try { Segmenteur(this) } catch (e: Exception) { null } else null
            var i = 0
            while (enCours && i < n) {
                val lot = r.getFramesAtIndex(i, minOf(LOT, n - i))
                for (b in lot) {
                    if (!enCours) break
                    val d = detecteur ?: break
                    val objets = d.detecter(b)
                    suivi.associer(objets)
                    val sg = seg
                    val lignes = if (sg != null) voie.depuisMasque(sg.masque(b), Segmenteur.L, Segmenteur.H) else voie.lignes(b)
                    j.camera = voie.camera                                  // réglage affiné par les lignes de la voie
                    j.image(d, sg?.ms ?: voie.ms, objets, lignes)
                    val c = voie.camera
                    principal.post { imageFichier.setImageBitmap(b); calque.montrer(objets, b.width, b.height, lignes, c) }
                }
                i += lot.size
            }
        } catch (e: Exception) {
            principal.post { afficher("Lecture impossible : ${e.message}") }
        } finally {
            r.release()
            seg?.close()
        }
        principal.post { if (enCours) arreter() }
    }

    private fun partager() {
        val j = derniers ?: return
        val fichiers = listOf(j.csv, j.json).filter { it.exists() }
            .map { FileProvider.getUriForFile(this, "fr.zelo.mesure.fichiers", it) }
        startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND_MULTIPLE).apply {
            type = "text/plain"
            putParcelableArrayListExtra(Intent.EXTRA_STREAM, ArrayList(fichiers))
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }, "Envoyer la mesure"))
    }

    // ——— Interface

    private fun texteStats(r: Journal.Resume): String = String.format(Locale.FRANCE,
        "%d images/s   inférence %.0f ms (p95 %.0f)   prép. %.0f ms   post %.0f ms   voie %.0f ms\nthermique : %s   batterie %d %% · %.0f °C%s   %d:%02d",
        r.images, r.p50, r.p95, r.prep, r.post, r.voie, Journal.THERMIQUE.getOrElse(r.thermique) { "?" },
        r.batterie, r.tempBatterie, if (r.enCharge) " · en charge" else "", r.t.toInt() / 60, r.t.toInt() % 60)

    private fun afficher(t: String) { stats.text = t }

    private fun interface_(): View {
        val d = resources.displayMetrics.density
        fun dp(v: Int) = (v * d).toInt()
        apercu = PreviewView(this).apply { scaleType = PreviewView.ScaleType.FIT_CENTER }
        imageFichier = ImageView(this).apply { scaleType = ImageView.ScaleType.FIT_CENTER; visibility = View.GONE }
        calque = Calque(this)
        stats = TextView(this).apply {
            setTextColor(Color.WHITE); textSize = 13f; typeface = Typeface.MONOSPACE
            setPadding(dp(12), dp(8), dp(12), dp(8))
            background = GradientDrawable().apply { setColor(0xB3000000.toInt()); cornerRadius = 12 * d }
        }
        fun pastille(texte: String, action: () -> Unit) = TextView(this).apply {
            text = texte; textSize = 14f; gravity = Gravity.CENTER; minHeight = dp(40)
            setPadding(dp(14), 0, dp(14), 0); setOnClickListener { action() }
        }
        val barre = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(8), dp(8), dp(8), dp(8))
            background = GradientDrawable().apply { setColor(0xE6202124.toInt()); cornerRadius = 28 * d }
        }
        fun ecart() = View(this).apply { layoutParams = LinearLayout.LayoutParams(dp(12), 1) }
        for (m in Mode.entries) barre.addView(pastille(m.nom) { if (!enCours) { mode = m; if (m == Mode.FICHIER) choisirVideo.launch(arrayOf("video/*")); majBoutons() } }.also { boutonsMode[m] = it })
        barre.addView(ecart())
        for (a in Acceleration.entries) barre.addView(pastille(a.nom) { if (!enCours) { acceleration = a; majBoutons() } }.also { boutonsAccel[a] = it })
        barre.addView(ecart())
        for (c in Cadence.entries) barre.addView(pastille(c.nom) { if (!enCours) { cadence = c; majBoutons() } }.also { boutonsCadence[c] = it })
        barre.addView(ecart())
        boutonIA = pastille("Voie IA") { if (!enCours) { voieIA = !voieIA; majBoutons() } }.also { barre.addView(it) }
        barre.addView(ecart())
        lancer = pastille("Démarrer") { basculer() }.also { barre.addView(it) }
        partager = pastille("Envoyer") { partager() }.also { barre.addView(it) }

        majBoutons()
        return FrameLayout(this).apply {
            setBackgroundColor(Color.BLACK)
            addView(apercu, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
            addView(imageFichier, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
            addView(calque, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
            addView(stats, FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.TOP or Gravity.START).apply { setMargins(dp(16), dp(16), dp(16), 0) })
            addView(barre, FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL).apply { bottomMargin = dp(16) })
        }
    }

    private fun majBoutons() {
        if (!::lancer.isInitialized) return
        val d = resources.displayMetrics.density
        fun style(v: TextView, choisi: Boolean, actif: Boolean = true) {
            v.setTextColor(if (!actif) 0x61FFFFFF else if (choisi) 0xFF062E6F.toInt() else Color.WHITE)
            v.background = if (choisi) GradientDrawable().apply { setColor(0xFFA8C7FA.toInt()); cornerRadius = 20 * d } else null
            v.isEnabled = actif
        }
        boutonsMode.forEach { (m, v) -> style(v, m == mode, !enCours) }
        boutonsAccel.forEach { (a, v) -> style(v, a == acceleration, !enCours) }
        boutonsCadence.forEach { (c, v) -> style(v, c == cadence, !enCours && mode == Mode.CAMERA) }
        style(boutonIA, voieIA, !enCours)
        lancer.text = if (enCours) "Arrêter" else "Démarrer"
        style(lancer, true)
        style(partager, false, !enCours && derniers != null)
    }

    private companion object { const val LOT = 4 }
}
