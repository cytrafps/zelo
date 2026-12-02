package fr.zelo.mesure

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import com.google.ai.edge.litert.Accelerator
import com.google.ai.edge.litert.CompiledModel
import kotlin.math.max
import kotlin.math.min

/** Un objet détecté. Boîte en coordonnées normalisées de l'image source (0 à 1). */
class Objet(val classe: String, val conf: Float, val x1: Float, val y1: Float, val x2: Float, val y2: Float) {
    var id = -1
}

/** Où tourne le réseau. Le GPU prend le modèle en float32 (il calcule en float16) ; processeur et NPU prennent l'INT8. */
enum class Acceleration(val nom: String, val modele: String, val accel: Accelerator) {
    CPU("Processeur", "yolo11n_int8.tflite", Accelerator.CPU),
    GPU("GPU", "yolo11n.tflite", Accelerator.GPU),
    NPU("Puce d'IA", "yolo11n_int8.tflite", Accelerator.NPU),
}

/**
 * YOLO11n via LiteRT (API CompiledModel).
 * Entrée 1×3×640×640 en float, image mise au format carré avec bandes grises (comme Ultralytics).
 * Sortie 1×84×8400 : cx, cy, l, h normalisés puis 80 scores de classe, rangés par canal.
 */
class Detecteur(ctx: Context, val acceleration: Acceleration) : AutoCloseable {

    /**
     * Là où le réseau tourne vraiment. `Options(NPU)` seul ajoute le processeur : quand la puce d'IA refuse le
     * modèle, il tourne en silence sur le processeur. C'est le cas sur les Pixel, où le service EdgeTPU refuse les
     * apps hors de sa liste (LiteRT #11251). `Options(NPU, NONE)` lève une exception dans ce cas, et on prend le GPU.
     */
    val effective: Acceleration
    private val modele: CompiledModel

    init {
        var m: CompiledModel? = null
        if (acceleration == Acceleration.NPU) {
            try { m = CompiledModel.create(ctx.assets, acceleration.modele, CompiledModel.Options(Accelerator.NPU, Accelerator.NONE)) }
            catch (e: Exception) { m = null }
        }
        effective = if (acceleration == Acceleration.NPU && m == null) Acceleration.GPU else acceleration
        modele = m ?: CompiledModel.create(ctx.assets, effective.modele, CompiledModel.Options(effective.accel))
    }
    private val entrees = modele.createInputBuffers()
    private val sorties = modele.createOutputBuffers()

    private val carre = Bitmap.createBitmap(T, T, Bitmap.Config.ARGB_8888)
    private val toile = Canvas(carre)
    private val pinceau = Paint(Paint.FILTER_BITMAP_FLAG)
    private val pixels = IntArray(T * T)
    private val entree = FloatArray(3 * T * T)
    private val cible = RectF()

    /** Durées de la dernière image, en millisecondes. */
    var msPrep = 0.0; private set
    var msInference = 0.0; private set
    var msPost = 0.0; private set

    private var bandesPour = 0L   // taille d'image pour laquelle les bandes grises sont déjà écrites

    /** `filtrerStop` : écarter les « stops » qui n'en sont pas par leur couleur, faute de classifieur de panneaux. */
    fun detecter(image: Bitmap, filtrerStop: Boolean = true): List<Objet> {
        val t0 = System.nanoTime()
        val e = T.toFloat() / max(image.width, image.height)
        val l = image.width * e
        val h = image.height * e
        val dx = (T - l) / 2
        val dy = (T - h) / 2
        // Seules les lignes de l'image changent d'une image à l'autre : les bandes grises sont écrites une fois.
        val y0 = dy.toInt()
        val lignes = minOf(T - y0, (h + .5f).toInt())
        val taille = image.width.toLong() shl 32 or image.height.toLong()
        if (taille != bandesPour) { entree.fill(GRIS_NORM); bandesPour = taille }
        if (image.width == T && image.height == lignes) {
            image.getPixels(pixels, 0, T, 0, 0, T, lignes)          // déjà à la bonne largeur : aucune mise à l'échelle
        } else {
            toile.drawColor(GRIS)
            cible.set(dx, dy, dx + l, dy + h)
            toile.drawBitmap(image, null, cible, pinceau)
            carre.getPixels(pixels, 0, T, 0, y0, T, lignes)
        }
        val n = T * T
        val debut = y0 * T
        for (k in 0 until lignes * T) {
            val c = pixels[k]
            val i = debut + k
            entree[i] = (c shr 16 and 255) * INV255
            entree[n + i] = (c shr 8 and 255) * INV255
            entree[2 * n + i] = (c and 255) * INV255
        }
        entrees[0].writeFloat(entree)
        val t1 = System.nanoTime()

        modele.run(entrees, sorties)
        val sortie = sorties[0].readFloat()
        val t2 = System.nanoTime()

        // YOLO entraîné sur COCO prend souvent un panneau de vitesse (cercle rouge, fond blanc) pour un stop : un stop
        // est rouge jusqu'en son centre
        val objets = decoder(sortie, dx / T, dy / T, l / T, h / T).filter { !filtrerStop || it.classe != "stop" || partRouge(image, it) >= STOP_ROUGE }
        val t3 = System.nanoTime()
        msPrep = (t1 - t0) / 1e6
        msInference = (t2 - t1) / 1e6
        msPost = (t3 - t2) / 1e6
        return objets
    }

    /** Garde les classes utiles à la route, puis supprime les doublons par classe (NMS). */
    private fun decoder(s: FloatArray, ox: Float, oy: Float, sl: Float, sh: Float): List<Objet> {
        val candidats = ArrayList<Objet>()
        for (j in 0 until N) {
            var meilleur = 0f
            var classe = -1
            for (c in CLASSES_COCO) {
                val v = s[(4 + c) * N + j]
                if (v > meilleur) { meilleur = v; classe = c }
            }
            if (meilleur < SEUIL) continue
            val cx = s[j]; val cy = s[N + j]; val w = s[2 * N + j] / 2; val hh = s[3 * N + j] / 2
            candidats += Objet(
                NOMS.getValue(classe), meilleur,
                ((cx - w - ox) / sl).coerceIn(0f, 1f), ((cy - hh - oy) / sh).coerceIn(0f, 1f),
                ((cx + w - ox) / sl).coerceIn(0f, 1f), ((cy + hh - oy) / sh).coerceIn(0f, 1f),
            )
        }
        candidats.sortByDescending { it.conf }
        val gardes = ArrayList<Objet>()
        for (o in candidats) {
            if (gardes.none { it.classe == o.classe && iou(it, o) > 0.5f }) gardes += o
            if (gardes.size == 100) break
        }
        return affiner(gardes, sl / sh)
    }

    override fun close() = modele.close()

    companion object {
        const val T = 640
        private const val N = 8400
        private const val SEUIL = 0.35f
        private const val INV255 = 1f / 255f
        private const val GRIS = 0xFF727272.toInt()           // gris 114 d'Ultralytics ; constante pure : testable sans Android
        private const val GRIS_NORM = 114f / 255f
        /** Mêmes classes que le prototype sur ordinateur (prototypes/vision/detect.py). */
        val NOMS = mapOf(0 to "pieton", 1 to "velo", 2 to "voiture", 3 to "moto", 5 to "bus", 7 to "camion", 9 to "feu", 11 to "stop")
        private val CLASSES_COCO = NOMS.keys.toIntArray()

        /**
         * Règles de la route, après la NMS (`ratio` : largeur / hauteur de l'image) :
         * - feux et panneaux stop demandent une confiance de 0,5 au lieu de 0,35 ;
         * - un feu est plus haut que large (feux verticaux en France), ce qui écarte poteaux couchés et fenêtres ;
         * - une personne sur un vélo ou une moto devient un seul objet, de la classe du deux-roues.
         */
        fun affiner(objets: List<Objet>, ratio: Float): List<Objet> {
            val absorbes = HashSet<Objet>()
            val fusions = ArrayList<Objet>()
            for (p in objets) {
                if (p.classe != "pieton") continue
                val roue = objets.filter { (it.classe == "velo" || it.classe == "moto") && it !in absorbes }
                    .maxByOrNull { recouvrement(p, it) }
                    ?.takeIf { recouvrement(p, it) > 0.2f && it.y1 < p.y2 && (it.x1 + it.x2) / 2 in p.x1..p.x2 }
                    ?: continue
                absorbes += p; absorbes += roue
                fusions += Objet(roue.classe, max(p.conf, roue.conf), min(p.x1, roue.x1), min(p.y1, roue.y1), max(p.x2, roue.x2), max(p.y2, roue.y2))
            }
            return objets.filter { o ->
                o !in absorbes && when (o.classe) {
                    "feu" -> o.conf >= 0.5f && (o.y2 - o.y1) >= 1.1f * (o.x2 - o.x1) * ratio
                    "stop" -> o.conf >= 0.5f
                    else -> true
                }
            } + fusions
        }

        const val STOP_ROUGE = 0.35f

        /** Part de pixels rouges au centre de la boîte (la moitié centrale, en largeur et en hauteur). */
        fun partRouge(image: Bitmap, o: Objet): Float {
            val w = image.width; val h = image.height
            val px = IntArray(12 * 12)
            for (j in 0 until 12) for (i in 0 until 12) {
                val x = ((o.x1 + (o.x2 - o.x1) * (0.25f + 0.5f * (i + 0.5f) / 12)) * w).toInt().coerceIn(0, w - 1)
                val y = ((o.y1 + (o.y2 - o.y1) * (0.25f + 0.5f * (j + 0.5f) / 12)) * h).toInt().coerceIn(0, h - 1)
                px[j * 12 + i] = image.getPixel(x, y)
            }
            return partRouge(px)
        }

        /** Part de pixels nettement rouges dans une liste de couleurs ARGB. */
        fun partRouge(px: IntArray): Float {
            var n = 0
            for (c in px) {
                val r = c shr 16 and 255; val g = c shr 8 and 255; val b = c and 255
                if (r > 110 && r > 2f * g && r > 1.6f * b) n++               // rouge franc, pas orange
            }
            return n.toFloat() / px.size
        }

        /** Part de la boîte `a` recouverte par `b`. */
        private fun recouvrement(a: Objet, b: Objet): Float {
            val l = max(0f, min(a.x2, b.x2) - max(a.x1, b.x1))
            val h = max(0f, min(a.y2, b.y2) - max(a.y1, b.y1))
            val aire = (a.x2 - a.x1) * (a.y2 - a.y1)
            return if (aire > 0f) l * h / aire else 0f
        }

        fun iou(a: Objet, b: Objet): Float {
            val l = max(0f, min(a.x2, b.x2) - max(a.x1, b.x1))
            val h = max(0f, min(a.y2, b.y2) - max(a.y1, b.y1))
            val inter = l * h
            val union = (a.x2 - a.x1) * (a.y2 - a.y1) + (b.x2 - b.x1) * (b.y2 - b.y1) - inter
            return if (union > 0f) inter / union else 0f
        }
    }
}
