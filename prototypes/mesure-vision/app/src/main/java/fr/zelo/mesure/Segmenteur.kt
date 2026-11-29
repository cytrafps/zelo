package fr.zelo.mesure

import android.content.Context
import android.graphics.Bitmap
import com.google.ai.edge.litert.Accelerator
import com.google.ai.edge.litert.CompiledModel

/**
 * TwinLiteNet (licence MIT), entrée 640 × 360 : route praticable et lignes de la voie, pixel par pixel.
 * Sortie : 2 plans de 640 × 360 (route, lignes), positifs là où le modèle les voit ; [LignesImage] en tire les lignes
 * et les bords. Sur le GPU s'il l'accepte, sinon sur le processeur.
 */
class Segmenteur(ctx: Context) : AutoCloseable {

    private val modele: CompiledModel
    /** Circuit qui fait vraiment tourner le modèle. */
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

    fun sortie(image: Bitmap): FloatArray {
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
        const val MODELE = "twinlite_route_lignes.tflite"
        const val L = 640
        const val H = 360
        private const val INV255 = 1f / 255f
    }
}
