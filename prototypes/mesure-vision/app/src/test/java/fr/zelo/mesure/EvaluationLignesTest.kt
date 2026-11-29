package fr.zelo.mesure

import org.junit.Assume.assumeTrue
import org.junit.Test
import java.io.DataInputStream
import java.io.File

/**
 * Banc d'essai de LignesImage sur des masques de TwinLiteNet produits sur ordinateur. Ignoré par défaut.
 * LIGNES_MASQUES : largeur, hauteur, nombre d'images (entiers), puis par image 2 plans d'un octet par pixel (route, lignes).
 * Écrit une ligne JSON par image : {"voies": [...], "bords": [...]}, points normalisés.
 */
class EvaluationLignesTest {
    @Test fun evaluer() {
        val chemin = System.getenv("LIGNES_MASQUES")
        assumeTrue(chemin != null && File(chemin).exists())
        val sortie = File("$chemin.jsonl").bufferedWriter()
        DataInputStream(File(chemin!!).inputStream().buffered(1 shl 20)).use { s ->
            val l = s.readInt(); val h = s.readInt(); val n = s.readInt()
            val octets = ByteArray(2 * l * h); val m = FloatArray(2 * l * h)
            var total = 0L
            repeat(n) {
                s.readFully(octets)
                for (i in m.indices) m[i] = if ((octets[i].toInt() and 255) > 127) 1f else -1f
                val t0 = System.nanoTime()
                val r = LignesImage.extraire(m, l, h, (0.45 * h).toInt())
                total += System.nanoTime() - t0
                fun js(v: List<FloatArray?>) = v.joinToString(",", "[", "]") { p -> p?.joinToString(",", "[", "]") ?: "null" }
                sortie.write("{\"voies\":${js(r.voies)},\"bords\":${js(r.bords)}}\n")
            }
            sortie.close()
            println("LIGNES $n images, ${"%.2f".format(total / 1e6 / n)} ms par image (JVM)")
        }
    }
}
