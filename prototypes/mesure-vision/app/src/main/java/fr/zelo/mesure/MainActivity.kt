package fr.zelo.mesure

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.hardware.camera2.CameraCaptureSession
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraMetadata
import android.hardware.camera2.CaptureRequest
import android.hardware.camera2.CaptureResult
import android.hardware.camera2.TotalCaptureResult
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PerformanceHintManager
import android.os.Process
import android.os.SystemClock
import android.app.AlertDialog
import android.location.LocationManager
import android.util.Size
import android.view.Gravity
import android.view.View
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.view.ViewGroup.LayoutParams.WRAP_CONTENT
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.text.InputType
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.camera2.interop.Camera2CameraInfo
import androidx.camera.camera2.interop.Camera2Interop
import androidx.camera.camera2.interop.ExperimentalCamera2Interop
import androidx.camera.core.CameraInfo
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.Preview
import androidx.camera.core.resolutionselector.AspectRatioStrategy
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.FileProvider
import java.io.File
import java.util.Locale
import java.util.concurrent.Executors

/**
 * Mesure de la chaîne de vision sur le téléphone.
 * Caméra : toute la chaîne réelle (capture, conversion, inférence). Fichier : une vidéo lue image par image,
 * pour juger la détection sans les reflets d'un écran filmé, et produire un det.json comparable au prototype.
 */
class MainActivity : ComponentActivity() {

    private enum class Mode(val nom: String) { CAMERA("Caméra"), FICHIER("Fichier") }

    /** Cadence plafonnée : l'app n'a besoin que de 10 à 15 images/s, le reste n'est que de la chaleur. « Auto » part
     *  de 15/s et descend avec la marge thermique (Regulateur), avant qu'Android ne bride le téléphone. */
    private enum class Cadence(val nom: String, val max: Int) { MAX("Max", 0), C15("15/s", 15), C10("10/s", 10), AUTO("Auto", 15) }

    private val travail = Executors.newSingleThreadExecutor()   // le modèle est créé et utilisé sur ce seul fil
    private val principal = Handler(Looper.getMainLooper())

    private var mode = Mode.CAMERA
    private var acceleration = Acceleration.GPU
    private var cadence = Cadence.C15
    @Volatile private var derniere = 0L
    @Volatile private var plafond = 0                              // images/s analysées au plus (0 : sans limite)
    @Volatile private var regulateur: Regulateur? = null
    // Indice de performance (ADPF, Android 12+) : le système vise des fréquences stables pour tenir la durée par image,
    // plutôt que des pics qui chauffent. Créé sur le fil d'analyse, dont il suit le travail.
    @Volatile private var indice: PerformanceHintManager.Session? = null
    // Low Light Boost (Android 15+) : l'exposition éclaircit le flux en continu dans le noir, au prix de la cadence.
    // À comparer de nuit, avec et sans ; l'état réel (actif ou non) part dans le journal et à l'écran.
    private var basseLumiere = false
    private var video: Uri? = null
    private var detecteur: Detecteur? = null
    private var journal: Journal? = null
    private val suivi = Suivi()
    // Mode caméra : on part du réglage du support (focale de l'objectif, horizon, capot), ou à défaut des constantes
    // de la vidéo d'exemple. L'auto-réglage l'affine sur les lignes droites ; il est gardé d'une session à l'autre.
    private val prefs by lazy { getSharedPreferences("reglage", MODE_PRIVATE) }
    private val voieCamera by lazy { Voie(cameraEnregistree() ?: Camera.UDACITY) }
    private var enReglage = false
    private var focale = 0.0                                       // en pixels à 1280 de large, lue sur la caméra
    private val capteurs by lazy { getSystemService(SensorManager::class.java) }
    private val gravite = object : SensorEventListener {
        override fun onSensorChanged(e: SensorEvent) = majGravite(e.values)
        override fun onAccuracyChanged(s: Sensor?, precision: Int) {}
    }
    // Lignes de la voie, sur un fil à part : une image n'y part que si la précédente est finie, la détection des
    // véhicules ne l'attend jamais. Deux modèles à comparer sur la route, ou l'analyse de contraste.
    enum class SourceVoies(val nom: String) { TWINLITE("Lignes : TwinLiteNet"), UFLD("Lignes : UFLD"), CONTRASTE("Lignes : contraste") }
    private var source = SourceVoies.TWINLITE           // le plus juste sur les captures en ville, et donne les bords
    private val fileSeg = Executors.newSingleThreadExecutor()
    private var detVoies: DetecteurVoies? = null
    private var segmenteur: Segmenteur? = null
    @Volatile private var voiesImage: List<FloatArray?> = emptyList()
    @Volatile private var bordsImage: List<FloatArray?> = emptyList()
    @Volatile private var segOccupe = false
    @Volatile private var lignesIA: List<DoubleArray?> = listOf(null, null)
    @Volatile private var msVoie = 0.0
    private lateinit var boutonIA: TextView
    // Vue 3D à la place de l'image : la même scène que l'app Zelo, alimentée par la détection et les lignes
    private var vue3D = false
    private lateinit var cadre3D: FrameLayout
    // Créée au premier usage seulement : le moteur 3D ne démarre pas pour qui ne s'en sert pas
    private val vue3d by lazy { Vue3D(this).also { cadre3D.addView(it, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT)) } }
    private lateinit var bouton3D: TextView
    private var cameras: ProcessCameraProvider? = null
    // Mémoire de la route (ADR 0018) : lue et écrite sur le fil d'analyse seulement, gardée dans l'app
    private val memoire = MemoireRoute()
    private val fichierMemoire by lazy { File(filesDir, "memoire-route.bin") }
    private var memoireChargee = false
    private val position by lazy { Position(getSystemService(LocationManager::class.java)) }
    @Volatile private var gpsActif = false
    private lateinit var boutonMemoire: TextView
    @Volatile private var enCours = false
    private var derniers: Journal? = null
    // Météo et route d'après le serveur Zelo (#140, #141) : seulement si une adresse est réglée
    @Volatile private var serveur: Serveur? = null
    private lateinit var boutonServeur: TextView

    private lateinit var apercu: PreviewView
    private lateinit var imageFichier: ImageView
    private lateinit var calque: Calque
    private lateinit var stats: TextView
    private lateinit var lancer: TextView
    private lateinit var partager: TextView
    private lateinit var barre: LinearLayout
    private val defilement by lazy { android.widget.HorizontalScrollView(this).apply { isHorizontalScrollBarEnabled = false } }
    private lateinit var reglage: Reglage
    private lateinit var panneau: LinearLayout
    private lateinit var controles: TextView
    private lateinit var boutonReglage: TextView
    private val boutonsMode = HashMap<Mode, TextView>()
    private val boutonsAccel = HashMap<Acceleration, TextView>()
    private val boutonsCadence = HashMap<Cadence, TextView>()
    private lateinit var boutonNuit: TextView

    private val permission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        if (!ok) afficher("Sans la caméra, seul le mode Fichier fonctionne.") else if (enReglage) ouvrirReglage() else demarrer()
    }
    // Android 12 et plus ignore une demande de position précise faite sans la position approximative
    private val permissionGps = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { r ->
        val ok = r[Manifest.permission.ACCESS_FINE_LOCATION] == true
        if (ok && enCours && mode == Mode.CAMERA) { position.demarrer(); gpsActif = true }
        else if (!ok) afficher("Sans la position précise, la mémoire de la route reste éteinte.")
    }
    private val choisirVideo = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) { video = uri; afficher("Vidéo choisie. Appuie sur Démarrer.") }
    }

    private val chaqueSeconde = object : Runnable {
        override fun run() {
            val j = journal ?: return
            j.seconde()
            regulateur?.let { r ->
                plafond = r.maj(j.marge)
                j.plafond = plafond
                val s = indice
                if (s != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) s.updateTargetWorkDuration(1_000_000_000L / plafond)
            }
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
        fileSeg.execute { detVoies?.close(); segmenteur?.close() }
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
            val effective = detecteur!!.effective
            if (effective != accel) principal.post { afficher("${accel.nom} refusée par ce téléphone : le modèle tourne sur ${effective.nom}.") }
            if (!memoireChargee) { runCatching { memoire.lire(fichierMemoire) }; memoireChargee = true }
            suivi.vider()
            voieCamera.vider()
            visibilite.vider()
            signalisation.vider()
            chargerClassifieur()
            lignesIA = listOf(null, null); voiesImage = emptyList(); bordsImage = emptyList()
            if (source != SourceVoies.CONTRASTE) fileSeg.execute {
                try {
                    val circuit = if (source == SourceVoies.UFLD) (detVoies ?: DetecteurVoies(this).also { detVoies = it }).circuit
                                  else (segmenteur ?: Segmenteur(this).also { segmenteur = it }).circuit
                    if (circuit != "GPU") principal.post { afficher("Lignes de la voie sur le processeur : le GPU a refusé le modèle.") }
                } catch (e: Exception) { principal.post { afficher("Modèle de voie indisponible : ${e.message}") } }
            }
            val j = Journal(this, effective, mode.name.lowercase() +
                if (mode == Mode.CAMERA) "-" + cadence.nom.removeSuffix("/s").lowercase() + (if (basseLumiere) "-bl" else "") else "")
            derniere = 0L
            plafond = cadence.max
            regulateur = if (cadence == Cadence.AUTO) Regulateur(cadence.max) else null
            j.plafond = plafond
            principal.post {
                journal = j
                principal.postDelayed(chaqueSeconde, 1000)
                if (mode == Mode.CAMERA) {
                    if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED) { position.demarrer(); gpsActif = true }
                    else permissionGps.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION))
                    val adresse = prefs.getString("serveur", "").orEmpty()
                    if (adresse.isNotBlank()) serveur = Serveur(adresse, position).also { it.demarrer(); j.serveur = it }
                    camera()
                } else travail.execute { fichier(j) }
            }
        }
    }

    private fun arreter() {
        enCours = false
        cameras?.unbindAll()
        regulateur = null
        travail.execute { if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) indice?.close(); indice = null }
        serveur?.arreter(); serveur = null
        if (gpsActif) { position.arreter(); gpsActif = false }
        if (mode == Mode.CAMERA && prefs.contains("f")) enregistrer(voieCamera.camera)   // garde l'auto-réglage
        principal.removeCallbacks(chaqueSeconde)
        val j = journal ?: return
        journal = null
        travail.execute {
            // Passe après la dernière image en cours de traitement
            if (memoire.taille > 0) runCatching { memoire.ecrire(fichierMemoire) }
            val bilan = j.fermer()
            principal.post {
                derniers = j
                majBoutons()
                stats.text = "$bilan\n${j.csv.name}"
            }
        }
    }

    // ——— Sources d'images

    private fun camera(analyser: Boolean = true) {
        val en3D = analyser && vue3D                                    // le réglage du support garde l'aperçu
        apercu.visibility = if (en3D) View.GONE else View.VISIBLE
        if (en3D) vue3d
        cadre3D.visibility = if (en3D) View.VISIBLE else View.GONE
        calque.visibility = if (en3D) View.GONE else View.VISIBLE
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
            val constructeur = ImageAnalysis.Builder()
                .setResolutionSelector(petite)
                .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                .setOutputImageFormat(ImageAnalysis.OUTPUT_IMAGE_FORMAT_RGBA_8888)
            if (analyser) eclaircir(constructeur, p)
            val analyse = constructeur.build()
            analyse.setAnalyzer(travail) { img ->
                val maintenant = System.nanoTime()
                val max = plafond
                if (max > 0 && maintenant - derniere < 1_000_000_000L / max) { img.close(); return@setAnalyzer }
                derniere = maintenant
                val j = journal
                val d = detecteur
                if (enCours && j != null && d != null) {
                    var b = img.toBitmap()
                    val r = img.imageInfo.rotationDegrees
                    if (r != 0) b = Bitmap.createBitmap(b, 0, 0, b.width, b.height, Matrix().apply { postRotate(r.toFloat()) }, true)
                    val objets = lirePanneaux(b, d.detecter(b, filtrerStop = classifieur == null), System.nanoTime())
                    suivi.associer(objets)
                    val v = voieCamera
                    val lignes = if (source != SourceVoies.CONTRASTE) {
                        if (!segOccupe && (detVoies != null || segmenteur != null)) {
                            segOccupe = true
                            val copie = b.copy(Bitmap.Config.ARGB_8888, false)
                            val cam = v.camera
                            fileSeg.execute {
                                try {
                                    val r = analyserVoies(copie, cam)
                                    if (r != null) {
                                        voiesImage = r.voies; bordsImage = r.bords; msVoie = r.ms
                                        lignesIA = v.depuisVoies(r.voies[1], r.voies[2], copie.width, copie.height)
                                    }
                                } finally { segOccupe = false }
                            }
                        }
                        lignesIA
                    } else v.lignes(b).also { msVoie = v.ms }
                    j.image(d, msVoie, null, null)
                    val vis = mesurerVisibilite(b, lignes.all { it != null }).also { j.visibilite = it }
                    memoriser(lignes, vis.niveau, maintenant, j)
                    val l = b.width; val h = b.height
                    val c = v.camera
                    val vi = voiesImage; val bi = bordsImage
                    publier3D(objets, lignes, c, bi, vis.niveau)
                    val lim = signalisation.limite; val rec = signalisation.recents
                    principal.post { calque.panneaux(lim, rec); calque.montrer(objets, l, h, lignes, c, vi, bi, vis.niveau) }
                    if (regulateur != null) signalerTravail(System.nanoTime() - maintenant)   // Auto seulement : 15/s reste la référence
                }
                img.close()
            }
            p.unbindAll()
            // En 3D, la vidéo n'est pas affichée : l'analyse seule suffit
            val cam = if (en3D) p.bindToLifecycle(this, CameraSelector.DEFAULT_BACK_CAMERA, analyse)
                else if (analyser) p.bindToLifecycle(this, CameraSelector.DEFAULT_BACK_CAMERA, preview, analyse)
                else p.bindToLifecycle(this, CameraSelector.DEFAULT_BACK_CAMERA, preview)
            // Grand-angle : le plus petit zoom bascule sur l'objectif ultra grand-angle quand il existe
            val zoom = cam.cameraInfo.zoomState.value?.minZoomRatio ?: 1f
            cam.cameraControl.setZoomRatio(zoom)
            focale = lireFocale(cam.cameraInfo, zoom)
            if (analyser) afficher("En cours. Les chiffres se mettent à jour chaque seconde.")
        }, mainExecutor)
    }

    /** Lit la vidéo image par image, sans en sauter une : le det.json reste aligné sur la vidéo. */
    private fun fichier(j: Journal) {
        val r = MediaMetadataRetriever()

        try {
            r.setDataSource(this, video)
            val n = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_FRAME_COUNT)?.toInt() ?: 0
            val duree = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toDouble() ?: 0.0
            val l = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)?.toDouble() ?: 1280.0
            val h = r.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)?.toDouble() ?: 720.0
            val e = l / 1280.0
            j.fps = if (duree > 0) n / (duree / 1000) else 25.0
            j.camera = Camera(1150 * e, 1.18, 428 * e, 610 * e, l, h, 668 * e)   // à recaler pour une autre caméra
            principal.post {
                apercu.visibility = View.GONE
                imageFichier.visibility = if (vue3D) View.GONE else View.VISIBLE
                if (vue3D) vue3d
                cadre3D.visibility = if (vue3D) View.VISIBLE else View.GONE
                calque.visibility = if (vue3D) View.GONE else View.VISIBLE
                afficher("Lecture de $n images…")
            }
            val voie = Voie(j.camera!!)
            try {
                if (source == SourceVoies.UFLD && detVoies == null) detVoies = DetecteurVoies(this)
                if (source == SourceVoies.TWINLITE && segmenteur == null) segmenteur = Segmenteur(this)
            } catch (e: Exception) { principal.post { afficher("Modèle de voie indisponible : ${e.message}") } }
            var i = 0
            while (enCours && i < n) {
                val lot = r.getFramesAtIndex(i, minOf(LOT, n - i))
                for (b in lot) {
                    if (!enCours) break
                    val d = detecteur ?: break
                    val objets = lirePanneaux(b, d.detecter(b, filtrerStop = classifieur == null), System.nanoTime())
                    suivi.associer(objets)
                    val rv = analyserVoies(b, voie.camera)
                    val lignes = if (rv != null) voie.depuisVoies(rv.voies[1], rv.voies[2], b.width, b.height) else voie.lignes(b)
                    j.camera = voie.camera                                  // réglage affiné par les lignes de la voie
                    j.image(d, rv?.ms ?: voie.ms, objets, lignes)
                    val vis = mesurerVisibilite(b, lignes.all { it != null }).also { j.visibilite = it }
                    val c = voie.camera
                    publier3D(objets, lignes, c, rv?.bords.orEmpty(), vis.niveau)
                    val lim = signalisation.limite; val rec = signalisation.recents
                    if (!vue3D) principal.post {
                        imageFichier.setImageBitmap(b)
                        calque.panneaux(lim, rec)
                        calque.montrer(objets, b.width, b.height, lignes, c, rv?.voies.orEmpty(), rv?.bords.orEmpty(), vis.niveau)
                    }
                }
                i += lot.size
            }
        } catch (e: Exception) {
            principal.post { afficher("Lecture impossible : ${e.message}") }
        } finally {
            r.release()
        }
        principal.post { if (enCours) arreter() }
    }

    // ——— Feux et panneaux : couleur des feux, type des panneaux ronds que YOLO prend pour des stops

    private var classifieur: ClassifieurPanneaux? = null
    private val signalisation = Signalisation()
    private val pixelsBoite = IntArray(144)

    private fun chargerClassifieur() {
        if (classifieur != null) return
        classifieur = try { ClassifieurPanneaux(this) } catch (e: Exception) { null }     // modèle absent : couleur seule
    }

    /**
     * Feux : leur couleur allumée. Panneaux ronds (classe « stop » de YOLO, qui couvre aussi vitesses et sens interdits) :
     * leur type, lu par le classifieur ; un stop reste un stop, une limitation devient « limitation 50 », le reste part.
     */
    private fun lirePanneaux(b: Bitmap, objets: List<Objet>, t: Long): List<Objet> {
        val cl = classifieur
        val sortie = ArrayList<Objet>(objets.size)
        for (o in objets) when (o.classe) {
            "feu" -> {
                val f = Signalisation.feu(echantillon(b, o))
                sortie += if (f == Signalisation.Companion.Feu.INCONNU) o else Objet("feu ${f.nom}", o.conf, o.x1, o.y1, o.x2, o.y2)
            }
            "stop" -> if (cl == null) sortie += o else {
                val (code, p) = cl.classer(b, o)
                signalisation.observer(code, p, t)
                val nom = when {
                    p < Signalisation.PROBA_MIN -> null
                    code.startsWith("B14-") -> "limitation ${code.substringAfter('-')}"
                    else -> Signalisation.NOMS[code]?.lowercase()
                }
                if (nom != null) sortie += Objet(nom, o.conf, o.x1, o.y1, o.x2, o.y2)
            }
            else -> sortie += o
        }
        signalisation.avancer(t)
        return sortie
    }

    /** 12 × 12 pixels pris dans la boîte. */
    private fun echantillon(b: Bitmap, o: Objet): IntArray {
        for (j in 0 until 12) for (i in 0 until 12) {
            val x = ((o.x1 + (o.x2 - o.x1) * (i + 0.5f) / 12) * b.width).toInt().coerceIn(0, b.width - 1)
            val y = ((o.y1 + (o.y2 - o.y1) * (j + 0.5f) / 12) * b.height).toInt().coerceIn(0, b.height - 1)
            pixelsBoite[j * 12 + i] = b.getPixel(x, y)
        }
        return pixelsBoite
    }

    /**
     * Mémoire de la route : relue d'abord (comparée à ce que voit la caméra, c'est la mesure de l'écart S),
     * puis complétée si la visibilité est bonne et les deux lignes validées. L'affichage viendra avec #150.
     */
    private fun memoriser(lignes: List<DoubleArray?>, niveau: Visibilite.Niveau, t: Long, j: Journal) {
        val pose = if (gpsActif) position.pose(SystemClock.elapsedRealtimeNanos()) else null
        if (pose == null) { j.memoire(null, memoire.taille, position.precision); return }
        val jour = (System.currentTimeMillis() / 86_400_000L).toInt()
        val relue = memoire.relire(pose, lignes, jour)
        if (niveau == Visibilite.Niveau.BONNE && lignes.all { it != null }) memoire.enregistrer(pose, lignes, jour, t)
        j.memoire(relue, memoire.taille, position.precision)
    }

    private fun effacerMemoire() {
        AlertDialog.Builder(this)
            .setTitle("Effacer la mémoire de la route ?")
            .setMessage("Les lignes gardées sur ce téléphone seront oubliées. Il faudra deux nouveaux passages pour les réapprendre.")
            .setNegativeButton("Annuler", null)
            .setPositiveButton("Effacer") { _, _ ->
                travail.execute { memoire.effacer(); memoireChargee = true; fichierMemoire.delete() }
                afficher("Mémoire de la route effacée.")
            }
            .show()
    }

    private class Voies(val voies: List<FloatArray?>, val bords: List<FloatArray?>, val ms: Double)

    /**
     * Lignes (4, de gauche à droite) et bords de la route dans l'image, selon la source choisie ; null avec l'analyse
     * de contraste ou si le modèle n'est pas prêt. Fil des lignes, ou fil de lecture en mode Fichier.
     */
    private fun analyserVoies(b: Bitmap, c: Camera): Voies? {
        val horizon = c.yHorizon / c.haut
        return when (source) {
            SourceVoies.UFLD -> detVoies?.let { Voies(it.voies(b, DetecteurVoies.bande(horizon, b.width.toDouble(), b.height.toDouble())), emptyList(), it.ms) }
            SourceVoies.TWINLITE -> segmenteur?.let {
                val yHaut = ((horizon + 0.03).coerceIn(0.3, 0.6) * Segmenteur.H).toInt()   // juste sous l'horizon
                val r = LignesImage.extraire(it.sortie(b), Segmenteur.L, Segmenteur.H, yHaut)
                Voies(r.voies, r.bords, it.ms)
            }
            SourceVoies.CONTRASTE -> null
        }
    }

    /** Objets posés au sol et lignes de la voie, pour la vue 3D (feux et panneaux pas encore dessinés). */
    private val bordsSol = arrayOfNulls<DoubleArray>(2)

    // Visibilité : luminosité, contraste et netteté sur une petite copie de l'image, et part des lignes validées
    private val visibilite = Visibilite()
    private val petite = IntArray(Visibilite.L * Visibilite.H)
    private val luminance = FloatArray(Visibilite.L * Visibilite.H)

    private fun mesurerVisibilite(b: Bitmap, deuxLignes: Boolean): Visibilite.Etat {
        Bitmap.createScaledBitmap(b, Visibilite.L, Visibilite.H, true).getPixels(petite, 0, Visibilite.L, 0, 0, Visibilite.L, Visibilite.H)
        for (i in petite.indices) {
            val c = petite[i]
            luminance[i] = 0.299f * (c shr 16 and 255) + 0.587f * (c shr 8 and 255) + 0.114f * (c and 255)
        }
        return visibilite.mesurer(luminance, Visibilite.L, Visibilite.H, deuxLignes)
    }

    private fun publier3D(objets: List<Objet>, lignes: List<DoubleArray?>, c: Camera, bords: List<FloatArray?> = emptyList(),
                          niveau: Visibilite.Niveau = Visibilite.Niveau.BONNE) {
        if (!vue3D) return
        // Visibilité faible : la vue 3D garde la route par défaut plutôt que des lignes peu sûres
        if (niveau == Visibilite.Niveau.FAIBLE) {
            bordsSol.fill(null)
            Scene3D.partagee.publier(sols3D(objets, c), listOf(null, null), System.nanoTime())
            return
        }
        // Bords de route au sol, lissés (ils viennent de la chaussée vue par TwinLiteNet, qui bouge d'une image à l'autre)
        for (s in 0..1) {
            val p = bords.getOrNull(s)?.let { c.auSol(it) }
            val prev = bordsSol[s]
            bordsSol[s] = when { p == null -> null; prev == null -> p; else -> DoubleArray(3) { prev[it] + 0.3 * (p[it] - prev[it]) } }
        }
        Scene3D.partagee.publier(sols3D(objets, c), lignes, System.nanoTime(), bordsSol.toList())
    }

    private fun sols3D(objets: List<Objet>, c: Camera) = objets.mapNotNull { o ->
        if (o.classe == "feu" || o.classe == "stop") null
        else c.sol((o.x1 + o.x2) / 2, o.y2, o.classe)?.let { Scene3D.ObjetSol(o.id, o.classe, it.first, it.second) }
    }

    // ——— Réglage du support : focale lue sur l'objectif, horizon d'après l'inclinaison, capot placé à la main

    @androidx.annotation.OptIn(ExperimentalCamera2Interop::class)
    private fun lireFocale(info: CameraInfo, zoom: Float): Double {
        val c = Camera2CameraInfo.from(info)
        val f = c.getCameraCharacteristic(CameraCharacteristics.LENS_INFO_AVAILABLE_FOCAL_LENGTHS)?.firstOrNull() ?: return 0.0
        val w = c.getCameraCharacteristic(CameraCharacteristics.SENSOR_INFO_PHYSICAL_SIZE)?.width ?: return 0.0
        return Montage.focalePx(f.toDouble(), w.toDouble(), zoom.toDouble())
    }

    private fun cameraEnregistree(): Camera? {
        if (!prefs.contains("f")) return null
        fun v(k: String) = prefs.getFloat(k, 0f).toDouble()
        return Camera(v("f"), v("h"), v("horizon"), v("fuite"), Montage.L, Montage.H, v("capot"))
    }

    private fun enregistrer(c: Camera) {
        val e = Montage.L / c.l                                     // toujours rangé dans l'image de référence 1280 × 720
        prefs.edit().putFloat("f", (c.f * e).toFloat()).putFloat("h", c.h.toFloat()).putFloat("horizon", (c.yHorizon * e).toFloat())
            .putFloat("fuite", (c.xFuite * e).toFloat()).putFloat("capot", (c.yCapot * e).toFloat()).apply()
    }

    private fun ouvrirReglage() {
        enReglage = true
        if (checkSelfPermission(Manifest.permission.CAMERA) != PackageManager.PERMISSION_GRANTED) { permission.launch(Manifest.permission.CAMERA); return }
        val c = cameraEnregistree()
        reglage.yCapot = c?.let { it.yCapot / it.haut } ?: 0.92
        reglage.yHorizon = c?.let { it.yHorizon / it.haut } ?: 0.5
        reglage.horizonManuel = false
        defilement.visibility = View.GONE; calque.visibility = View.GONE; stats.visibility = View.GONE
        reglage.visibility = View.VISIBLE; panneau.visibility = View.VISIBLE
        capteurs.getDefaultSensor(Sensor.TYPE_GRAVITY)?.let { capteurs.registerListener(gravite, it, SensorManager.SENSOR_DELAY_UI) }
        camera(analyser = false)
    }

    private fun majGravite(g: FloatArray) {
        val r = Montage.roulis(g[0], g[1])
        if (focale > 0 && !reglage.horizonManuel) reglage.yHorizon = Montage.horizon(g[0], g[1], g[2], focale) / Montage.H
        reglage.invalidate()
        fun ligne(ok: Boolean, t: String) = (if (ok) "✓  " else "·  ") + t
        controles.text = listOf(
            ligne(Montage.droit(r), String.format(Locale.FRANCE, "Téléphone droit (%.1f°)", r)),
            ligne(reglage.yHorizon in 0.15..0.48, "Horizon au-dessus du milieu"),
            ligne(reglage.yCapot > 0.8, "Capot à peine visible"),
        ).joinToString("\n")
    }

    private fun fermerReglage(valider: Boolean) {
        if (valider) {
            val ancien = cameraEnregistree()
            val c = Camera(if (focale > 0) focale else Camera.UDACITY.f, ancien?.h ?: 1.25, reglage.yHorizon * Montage.H,
                ancien?.xFuite ?: (Montage.L / 2), Montage.L, Montage.H, reglage.yCapot * Montage.H)
            enregistrer(c)
            voieCamera.fixer(c)
        }
        enReglage = false
        capteurs.unregisterListener(gravite)
        cameras?.unbindAll()
        reglage.visibility = View.GONE; panneau.visibility = View.GONE
        defilement.visibility = View.VISIBLE; calque.visibility = View.VISIBLE; stats.visibility = View.VISIBLE
        afficher(if (!valider) "Réglage annulé." else String.format(Locale.FRANCE,
            "Réglage enregistré : focale %.0f px, horizon à %.0f %% de la hauteur.%s", voieCamera.camera.f, reglage.yHorizon * 100,
            if (focale > 0) "" else "\nFocale introuvable sur cet objectif : valeur par défaut."))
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

    /** Sur le fil d'analyse : durée réelle de l'image, pour l'indice de performance d'Android. */
    private fun signalerTravail(ns: Long) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return
        val s = indice ?: getSystemService(PerformanceHintManager::class.java)
            ?.createHintSession(intArrayOf(Process.myTid()), 1_000_000_000L / (plafond.takeIf { it > 0 } ?: 30))
            ?.also { indice = it } ?: return
        s.reportActualWorkDuration(ns)
    }

    /** Demande Low Light Boost si le réglage est choisi et que la caméra arrière le propose ; l'état réel est relu
     *  sur chaque image (le mode peut être refusé par une configuration de la caméra). */
    @androidx.annotation.OptIn(ExperimentalCamera2Interop::class)
    private fun eclaircir(b: ImageAnalysis.Builder, p: ProcessCameraProvider) {
        val j = journal
        if (!basseLumiere) { j?.basseLumiere = ""; return }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.VANILLA_ICE_CREAM) { j?.basseLumiere = "non_supporte"; return }
        val modes = runCatching { Camera2CameraInfo.from(p.getCameraInfo(CameraSelector.DEFAULT_BACK_CAMERA))
            .getCameraCharacteristic(CameraCharacteristics.CONTROL_AE_AVAILABLE_MODES) }.getOrNull()
        val llb = CameraMetadata.CONTROL_AE_MODE_ON_LOW_LIGHT_BOOST_BRIGHTNESS_PRIORITY
        if (modes == null || llb !in modes) { j?.basseLumiere = "non_supporte"; return }
        Camera2Interop.Extender(b)
            .setCaptureRequestOption(CaptureRequest.CONTROL_AE_MODE, llb)
            .setSessionCaptureCallback(object : CameraCaptureSession.CaptureCallback() {
                override fun onCaptureCompleted(s: CameraCaptureSession, r: CaptureRequest, res: TotalCaptureResult) {
                    journal?.basseLumiere = when {
                        res.get(CaptureResult.CONTROL_AE_MODE) != llb -> "refuse"
                        res.get(CaptureResult.CONTROL_LOW_LIGHT_BOOST_STATE) == CameraMetadata.CONTROL_LOW_LIGHT_BOOST_STATE_ACTIVE -> "actif"
                        else -> "inactif"
                    }
                }
            })
    }

    private fun texteStats(r: Journal.Resume): String = String.format(Locale.FRANCE,
        "%d images/s   inférence %.0f ms (p95 %.0f)   prép. %.0f ms   post %.0f ms   voie %.0f ms\nthermique : %s   batterie %d %% · %.0f °C%s   %d:%02d",
        r.images, r.p50, r.p95, r.prep, r.post, r.voie, Journal.THERMIQUE.getOrElse(r.thermique) { "?" },
        r.batterie, r.tempBatterie, if (r.enCharge) " · en charge" else "", r.t.toInt() / 60, r.t.toInt() % 60) +
        (if (r.plafond > 0) "\nplafond : ${r.plafond} images/s" else "") +
        (when (r.basseLumiere) { "actif" -> "   image éclaircie (basse lumière)"; "refuse" -> "   basse lumière refusée par la caméra"
            "non_supporte" -> "   basse lumière non proposée par ce téléphone"; else -> "" }) +
        (r.visibilite?.let { v -> "\nvisibilité : ${v.niveau.nom}" + if (v.raisons.isEmpty()) "" else " (${v.raisons.joinToString(", ")})" } ?: "") +
        (if (r.memoirePoints >= 0) String.format(Locale.FRANCE, "\nmémoire : %d points · relue %.0f %%%s", r.memoirePoints, r.memoireRelue * 100,
            if (r.memoireEcart >= 0) String.format(Locale.FRANCE, " · écart %.0f cm", r.memoireEcart * 100) else "") else "") +
        (serveur?.let { "\n" + texteServeur(it) } ?: "")

    private fun texteServeur(s: Serveur): String {
        val m = s.meteo
        val r = s.route
        val meteo = when { m == null -> "météo inconnue"; m.libelles.isEmpty() -> "temps clair"; else -> m.libelles.joinToString(", ") } +
            (m?.visibiliteM?.let { " · visibilité ${it} m" } ?: "")
        val route = if (r == null) "" else "   carte : ${r.voies} voie${if (r.voies > 1) "s" else ""} (${r.classe}), il y a ${(SystemClock.elapsedRealtime() - r.t) / 1000} s"
        return "serveur : $meteo$route" + (s.erreur?.let { "   ($it)" } ?: "")
    }

    /** Adresse du serveur Zelo, gardée sur le téléphone. Vide : rien ne part. */
    private fun reglerServeur() {
        val champ = EditText(this).apply {
            setText(prefs.getString("serveur", "")); hint = "http://192.168.1.88:8080"
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI; isSingleLine = true
        }
        AlertDialog.Builder(this)
            .setTitle("Serveur Zelo")
            .setMessage("Pendant une mesure en caméra, l'app envoie les dernières positions à cette adresse, pour la météo et la route d'après la carte. Le serveur ne les garde pas. Laisse vide pour ne rien envoyer.")
            .setView(champ)
            .setNegativeButton("Annuler", null)
            .setPositiveButton("Enregistrer") { _, _ ->
                val a = champ.text.toString().trim()
                if (a.isEmpty() || a.startsWith("http://") || a.startsWith("https://")) {
                    prefs.edit().putString("serveur", a).apply()
                    afficher(if (a.isEmpty()) "Aucun serveur : rien ne quitte le téléphone." else "Serveur : $a")
                } else afficher("Adresse refusée : elle doit commencer par http:// ou https://.")
                majBoutons()
            }
            .show()
    }

    private fun afficher(t: String) { stats.text = t }

    private fun interface_(): View {
        val d = resources.displayMetrics.density
        fun dp(v: Int) = (v * d).toInt()
        apercu = PreviewView(this).apply { scaleType = PreviewView.ScaleType.FIT_CENTER }
        imageFichier = ImageView(this).apply { scaleType = ImageView.ScaleType.FIT_CENTER; visibility = View.GONE }
        cadre3D = FrameLayout(this).apply { visibility = View.GONE }
        calque = Calque(this)
        stats = TextView(this).apply {
            setTextColor(Color.WHITE); textSize = 13f; typeface = Typeface.MONOSPACE
            setPadding(dp(12), dp(8), dp(12), dp(8))
            background = GradientDrawable().apply { setColor(0xB3000000.toInt()); cornerRadius = 12 * d }
        }
        fun pastille(texte: String, action: () -> Unit) = TextView(this).apply {
            text = texte; textSize = 14f; gravity = Gravity.CENTER; minHeight = dp(40); maxLines = 1
            setPadding(dp(14), 0, dp(14), 0); setOnClickListener { action() }
        }
        barre = LinearLayout(this).apply {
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
        boutonNuit = pastille("Basse lumière") { if (!enCours) { basseLumiere = !basseLumiere; majBoutons() } }.also { barre.addView(it) }
        barre.addView(ecart())
        boutonIA = pastille(source.nom) {
            if (!enCours) { source = SourceVoies.entries[(source.ordinal + 1) % SourceVoies.entries.size]; boutonIA.text = source.nom; majBoutons() }
        }.also { barre.addView(it) }
        bouton3D = pastille("3D") { if (!enCours) { vue3D = !vue3D; majBoutons() } }.also { barre.addView(it) }
        barre.addView(ecart())
        boutonReglage = pastille("Régler") { if (!enCours) ouvrirReglage() }.also { barre.addView(it) }
        lancer = pastille("Démarrer") { basculer() }.also { barre.addView(it) }
        partager = pastille("Envoyer") { partager() }.also { barre.addView(it) }
        boutonMemoire = pastille("Effacer la mémoire") { if (!enCours) effacerMemoire() }.also { barre.addView(it) }
        boutonServeur = pastille("Serveur") { if (!enCours) reglerServeur() }.also { barre.addView(it) }

        reglage = Reglage(this).apply { visibility = View.GONE }
        controles = TextView(this).apply { setTextColor(0xE6FFFFFF.toInt()); textSize = 14f; setLineSpacing(4 * d, 1f) }
        panneau = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL; visibility = View.GONE
            setPadding(dp(20), dp(16), dp(20), dp(12))
            background = GradientDrawable().apply { setColor(0xE6202124.toInt()); cornerRadius = 20 * d }
            addView(TextView(context).apply { text = "Réglage du support"; setTextColor(Color.WHITE); textSize = 18f; typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL) })
            addView(TextView(context).apply {
                text = "À l'arrêt, une fois par voiture. L'horizon suit l'inclinaison du téléphone ; place la ligne du bas sur le bord du capot."
                setTextColor(0xB3FFFFFF.toInt()); textSize = 13f; setPadding(0, dp(4), 0, dp(12)); maxWidth = dp(360)
            })
            addView(controles)
            addView(LinearLayout(context).apply {
                orientation = LinearLayout.HORIZONTAL; setPadding(0, dp(12), 0, 0)
                val ok = pastille("C'est bon") { fermerReglage(true) }.apply {
                    setTextColor(0xFF062E6F.toInt()); background = GradientDrawable().apply { setColor(0xFFA8C7FA.toInt()); cornerRadius = 20 * d }
                }
                addView(ok); addView(pastille("Annuler") { fermerReglage(false) }.apply { setTextColor(Color.WHITE) })
            })
        }
        majBoutons()
        return FrameLayout(this).apply {
            setBackgroundColor(Color.BLACK)
            addView(apercu, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
            addView(imageFichier, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
            addView(cadre3D, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
            addView(calque, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
            addView(reglage, FrameLayout.LayoutParams(MATCH_PARENT, MATCH_PARENT))
            addView(panneau, FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.TOP or Gravity.END).apply { setMargins(dp(16), dp(16), dp(16), 0) })
            addView(stats, FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.TOP or Gravity.START).apply { setMargins(dp(16), dp(16), dp(16), 0) })
            // Trop de boutons pour un écran étroit : la barre défile au lieu de couper les mots
            addView(defilement.apply { addView(barre) },
                FrameLayout.LayoutParams(WRAP_CONTENT, WRAP_CONTENT, Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL).apply { setMargins(dp(16), 0, dp(16), dp(16)) })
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
        style(boutonNuit, basseLumiere, !enCours && mode == Mode.CAMERA)
        style(boutonIA, source != SourceVoies.CONTRASTE, !enCours)
        style(bouton3D, vue3D, !enCours)
        lancer.text = if (enCours) "Arrêter" else "Démarrer"
        style(lancer, true)
        style(boutonReglage, false, !enCours)
        style(partager, false, !enCours && derniers != null)
        style(boutonMemoire, false, !enCours)
        style(boutonServeur, !prefs.getString("serveur", "").isNullOrBlank(), !enCours)
    }

    private companion object { const val LOT = 4 }
}
