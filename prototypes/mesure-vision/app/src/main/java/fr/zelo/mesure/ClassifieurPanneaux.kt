package fr.zelo.mesure

import android.content.Context
import android.graphics.Bitmap
import com.google.ai.edge.litert.Accelerator
import com.google.ai.edge.litert.CompiledModel

/**
 * Type d'un panneau français à partir de son image (YOLO11n-cls entraîné par nous sur le jeu de Panoramax,
 * licence Etalab 2.0, 258 classes ; voir entrainement/classifieur_panneaux.py). Sur le processeur : une vignette de
 * 64 × 64 coûte moins d'une milliseconde.
 */
class ClassifieurPanneaux(ctx: Context) : AutoCloseable {
    private val modele = CompiledModel.create(ctx.assets, MODELE, CompiledModel.Options(Accelerator.CPU))
    private val entrees = modele.createInputBuffers()
    private val sorties = modele.createOutputBuffers()
    private val noms = ctx.assets.open(CLASSES).bufferedReader().readLines().filter { it.isNotBlank() }
    private val pixels = IntArray(T * T)
    private val entree = FloatArray(3 * T * T)

    /** Classe la plus probable de la zone (x1, y1, x2, y2) normalisée de l'image, élargie de 10 %. */
    fun classer(image: Bitmap, o: Objet): Pair<String, Float> {
        val w = image.width; val h = image.height
        val mx = (o.x2 - o.x1) * 0.1f; val my = (o.y2 - o.y1) * 0.1f
        val a = ((o.x1 - mx) * w).toInt().coerceIn(0, w - 2); val b = ((o.y1 - my) * h).toInt().coerceIn(0, h - 2)
        val c = ((o.x2 + mx) * w).toInt().coerceIn(a + 1, w); val d = ((o.y2 + my) * h).toInt().coerceIn(b + 1, h)
        Bitmap.createScaledBitmap(Bitmap.createBitmap(image, a, b, c - a, d - b), T, T, true).getPixels(pixels, 0, T, 0, 0, T, T)
        val n = T * T
        for (i in 0 until n) {
            val p = pixels[i]
            entree[i] = (p shr 16 and 255) / 255f; entree[n + i] = (p shr 8 and 255) / 255f; entree[2 * n + i] = (p and 255) / 255f
        }
        entrees[0].writeFloat(entree)
        modele.run(entrees, sorties)
        val s = sorties[0].readFloat()
        var k = 0
        for (i in s.indices) if (s[i] > s[k]) k = i
        return noms[k] to s[k]
    }

    override fun close() = modele.close()

    companion object {
        const val MODELE = "panneaux_classifieur.tflite"
        const val CLASSES = "panneaux_classes.txt"
        const val T = 64
    }
}
