package fr.zelo.mesure

import android.content.Context
import android.graphics.Bitmap
import com.google.ai.edge.litert.Accelerator
import com.google.ai.edge.litert.CompiledModel

/**
 * Lignes de la voie par Ultra-Fast-Lane-Detection (licence MIT, ResNet18 entraîné sur CULane, poids en entiers 8 bits).
 * Le modèle sort directement jusqu'à 4 lignes, rangées de gauche à droite : 1 et 2 sont celles de notre voie,
 * 0 et 3 celles des voies voisines ou les bords de la route. Il voit une ligne pointillée comme une seule ligne.
 *
 * Entrée : une bande de l'image au format de CULane (800 × 288), placée autour de l'horizon du réglage.
 * Sortie : pour chaque ligne trouvée, des points (x, y) normalisés dans l'image entière, du loin vers le près.
 */
class DetecteurVoies(ctx: Context) : AutoCloseable {

    private val modele: CompiledModel
    /** Circuit qui fait vraiment tourner le modèle (le GPU, sinon le processeur). */
    val circuit: String

    init {
        var m: CompiledModel? = null; var nom = "GPU"
        try { m = CompiledModel.create(ctx.assets, MODELE, CompiledModel.Options(Accelerator.GPU)) }
        catch (e: Exception) { nom = "processeur" }
        modele = m ?: CompiledModel.create(ctx.assets, MODELE, CompiledModel.Options(Accelerator.CPU))
        circuit = nom
    }

    private val entrees = modele.createInputBuffers()
    private val sorties = modele.createOutputBuffers()
    private val pixels = IntArray(L * H)
    private val entree = FloatArray(3 * L * H)

    /** Durée du dernier appel, en millisecondes. */
    var ms = 0.0; private set

    /** `y0` : haut de la bande, en fraction de la hauteur de l'image (voir [bande]). */
    fun voies(image: Bitmap, y0: Double): List<FloatArray?> {
        val t0 = System.nanoTime()
        val haut = (y0 * image.height).toInt().coerceIn(0, image.height - 2)
        val hb = minOf((image.width / RATIO).toInt(), image.height - haut)
        val bande = Bitmap.createScaledBitmap(Bitmap.createBitmap(image, 0, haut, image.width, hb), L, H, true)
        bande.getPixels(pixels, 0, L, 0, 0, L, H)
        val n = L * H
        for (i in 0 until n) {
            val c = pixels[i]
            entree[i] = ((c shr 16 and 255) * INV255 - 0.485f) / 0.229f
            entree[n + i] = ((c shr 8 and 255) * INV255 - 0.456f) / 0.224f
            entree[2 * n + i] = ((c and 255) * INV255 - 0.406f) / 0.225f
        }
        entrees[0].writeFloat(entree)
        modele.run(entrees, sorties)
        val res = decoder(sorties[0].readFloat(), haut.toFloat() / image.height, hb.toFloat() / image.height)
        ms = (System.nanoTime() - t0) / 1e6
        return res
    }

    override fun close() = modele.close()

    companion object {
        const val MODELE = "ufld_culane.tflite"
        const val L = 800
        const val H = 288
        const val RATIO = 1640.0 / 590.0          // format des images de CULane
        private const val CASES = 200
        private const val RANGEES = 18
        private const val LIGNES = 4
        private const val INV255 = 1f / 255f
        private val ANCRES = intArrayOf(121, 131, 141, 150, 160, 170, 180, 189, 199, 209, 219, 228, 238, 248, 258, 267, 277, 287)

        /**
         * Haut de la bande d'entrée : l'horizon à 38 % de sa hauteur, comme dans les images de CULane.
         * `yHorizon` en fraction de la hauteur ; image au format `largeur / hauteur`.
         */
        fun bande(yHorizon: Double, largeur: Double, hauteur: Double): Double {
            val hb = minOf(1.0, largeur / RATIO / hauteur)
            return (yHorizon - 0.38 * hb).coerceIn(0.0, 1.0 - hb)
        }

        /**
         * Sortie (201 cases × 18 rangées × 4 lignes) → points. Par ligne et par rangée : softmax sur les 200 cases,
         * position = espérance ; la case 201 veut dire « pas de ligne ». `y0`, `hb` : la bande, en fraction de l'image.
         */
        fun decoder(o: FloatArray, y0: Float, hb: Float): List<FloatArray?> = List(LIGNES) { v ->
            val pts = ArrayList<Float>(2 * RANGEES)
            for (r in 0 until RANGEES) {
                fun at(c: Int) = o[(c * RANGEES + r) * LIGNES + v]
                var arg = 0; var max = at(0)
                for (c in 1..CASES) if (at(c) > max) { max = at(c); arg = c }
                if (arg == CASES) continue
                var m = Float.NEGATIVE_INFINITY
                for (c in 0 until CASES) m = maxOf(m, at(c))
                var somme = 0.0; var esp = 0.0
                for (c in 0 until CASES) { val p = Math.exp((at(c) - m).toDouble()); somme += p; esp += p * (c + 1) }
                val x = (esp / somme * (799.0 / 199.0) - 1) / L
                pts += x.toFloat(); pts += y0 + ANCRES[r] / 288f * hb
            }
            if (pts.size >= 4) pts.toFloatArray() else null
        }
    }
}
