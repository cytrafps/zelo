package fr.zelo.mesure

import android.content.Context
import android.graphics.Bitmap
import com.google.ai.edge.litert.Accelerator
import com.google.ai.edge.litert.CompiledModel

/**
 * Masque des lignes de la voie par TwinLiteNet (licence MIT), entrée 640 × 360.
 * Tourne sur le processeur, en parallèle de la détection sur le GPU : les deux ne se disputent pas le même circuit.
 * Sortie : pour chaque pixel, un nombre positif sur les marquages.
 */
class Segmenteur(ctx: Context, accel: Accelerator = Accelerator.CPU) : AutoCloseable {

    private val modele = CompiledModel.create(ctx.assets, "twinlite_voie.tflite", CompiledModel.Options(accel))
    private val entrees = modele.createInputBuffers()
    private val sorties = modele.createOutputBuffers()
    private val pixels = IntArray(L * H)
    private val entree = FloatArray(3 * L * H)

    /** Durée du dernier appel, en millisecondes. */
    var ms = 0.0; private set

    fun masque(image: Bitmap): FloatArray {
        val t0 = System.nanoTime()
        val b = if (image.width == L && image.height == H) image else Bitmap.createScaledBitmap(image, L, H, true)
        b.getPixels(pixels, 0, L, 0, 0, L, H)
        val n = L * H
        for (i in 0 until n) {
            val c = pixels[i]
            entree[i] = (c shr 16 and 255) * INV255
            entree[n + i] = (c shr 8 and 255) * INV255
            entree[2 * n + i] = (c and 255) * INV255
        }
        entrees[0].writeFloat(entree)
        modele.run(entrees, sorties)
        val m = sorties[0].readFloat()
        ms = (System.nanoTime() - t0) / 1e6
        return m
    }

    override fun close() = modele.close()

    companion object {
        const val L = 640
        const val H = 360
        private const val INV255 = 1f / 255f
    }
}
