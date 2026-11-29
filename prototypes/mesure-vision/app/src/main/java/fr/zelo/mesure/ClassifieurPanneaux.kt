package fr.zelo.mesure

import android.content.Context
import android.graphics.Bitmap
import com.google.ai.edge.litert.Accelerator
import com.google.ai.edge.litert.CompiledModel

/**
 * Type d'un panneau français à partir de son image, en deux temps, avec des modèles entraînés par nous sur le jeu de
 * Panoramax (licence Etalab 2.0 ; voir entrainement/) :
 * 1. le classifieur général (258 types, vignette de 64 px) ;
 * 2. s'il voit une limitation, le classifieur des vitesses (vignette de 96 px), qui lit mieux les chiffres.
 * Sur le processeur : moins de 2 ms par panneau.
 */
class ClassifieurPanneaux(ctx: Context) : AutoCloseable {
    private val general = Vignettes(ctx, "panneaux_classifieur.tflite", "panneaux_classes.txt", 64)
    private val vitesses = try { Vignettes(ctx, "panneaux_vitesses.tflite", "panneaux_vitesses.txt", 96) } catch (e: Exception) { null }

    /** Code du panneau dans la zone `o` de l'image (normalisée), et sa probabilité. */
    fun classer(image: Bitmap, o: Objet): Pair<String, Float> {
        val r = general.classer(image, o)
        if (vitesses == null || !(r.first.startsWith("B14-") || r.first.startsWith("B33-"))) return r
        val v = vitesses.classer(image, o)
        return v.first to minOf(v.second, r.second + 0.2f)            // la limitation doit être sûre aux deux étages
    }

    override fun close() { general.close(); vitesses?.close() }

    /** Un classifieur YOLO11n-cls exporté pour LiteRT : vignette carrée, RGB de 0 à 1, sortie softmax. */
    private class Vignettes(ctx: Context, modele: String, classes: String, private val t: Int) : AutoCloseable {
        private val m = CompiledModel.create(ctx.assets, modele, CompiledModel.Options(Accelerator.CPU))
        private val entrees = m.createInputBuffers()
        private val sorties = m.createOutputBuffers()
        private val noms = ctx.assets.open(classes).bufferedReader().readLines().filter { it.isNotBlank() }
        private val pixels = IntArray(t * t)
        private val entree = FloatArray(3 * t * t)

        fun classer(image: Bitmap, o: Objet): Pair<String, Float> {
            val w = image.width; val h = image.height
            val mx = (o.x2 - o.x1) * 0.1f; val my = (o.y2 - o.y1) * 0.1f      // un peu de marge, comme les vignettes du jeu
            val a = ((o.x1 - mx) * w).toInt().coerceIn(0, w - 2); val b = ((o.y1 - my) * h).toInt().coerceIn(0, h - 2)
            val c = ((o.x2 + mx) * w).toInt().coerceIn(a + 1, w); val d = ((o.y2 + my) * h).toInt().coerceIn(b + 1, h)
            Bitmap.createScaledBitmap(Bitmap.createBitmap(image, a, b, c - a, d - b), t, t, true).getPixels(pixels, 0, t, 0, 0, t, t)
            val n = t * t
            for (i in 0 until n) {
                val p = pixels[i]
                entree[i] = (p shr 16 and 255) / 255f; entree[n + i] = (p shr 8 and 255) / 255f; entree[2 * n + i] = (p and 255) / 255f
            }
            entrees[0].writeFloat(entree)
            m.run(entrees, sorties)
            val s = sorties[0].readFloat()
            var k = 0
            for (i in s.indices) if (s[i] > s[k]) k = i
            return noms[k] to s[k]
        }

        override fun close() = m.close()
    }
}
