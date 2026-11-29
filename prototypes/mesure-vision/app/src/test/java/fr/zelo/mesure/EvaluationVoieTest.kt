package fr.zelo.mesure

import org.junit.Assume.assumeTrue
import org.junit.Test
import java.io.DataInputStream
import java.io.File

/**
 * Banc d'essai des lignes de la voie sur une vraie vidéo, lancé par outils/evaluer_voie.py.
 * Ignoré par défaut : il ne tourne que si VOIE_IMAGES désigne un fichier d'images brutes.
 * Format : largeur, hauteur, nombre d'images (entiers), puis les pixels RGB, rangée par rangée.
 * Avec VOIE_MASQUES=1 : un octet par pixel, le masque de lignes du modèle de segmentation (0 ou 255).
 */
class EvaluationVoieTest {
    @Test fun evaluer() {
        val chemin = System.getenv("VOIE_IMAGES")
        assumeTrue(chemin != null && File(chemin).exists())
        val sortie = File(System.getenv("VOIE_SORTIE") ?: "$chemin.jsonl").bufferedWriter()
        val auto = System.getenv("VOIE_AUTO") != "0"
        val masques = System.getenv("VOIE_MASQUES") == "1"
        DataInputStream(File(chemin!!).inputStream().buffered(1 shl 20)).use { s ->
            val l = s.readInt(); val h = s.readInt(); val n = s.readInt()
            val rgb = ByteArray(l * h * if (masques) 1 else 3); val px = IntArray(l * h); val m = FloatArray(l * h)
            val voie = Voie(Camera.UDACITY, auto)
            var total = 0L
            repeat(n) {
                s.readFully(rgb)
                if (masques) for (i in 0 until l * h) m[i] = if ((rgb[i].toInt() and 255) > 127) 1f else 0f
                else for (i in 0 until l * h) px[i] = (0xFF shl 24) or ((rgb[3 * i].toInt() and 255) shl 16) or ((rgb[3 * i + 1].toInt() and 255) shl 8) or (rgb[3 * i + 2].toInt() and 255)
                val t0 = System.nanoTime()
                val res = if (masques) voie.depuisMasque(m, l, h) else voie.depuisImage(px, l, h)
                total += System.nanoTime() - t0
                val c = voie.camera
                sortie.write("{\"l\":[" + res.joinToString(",") { p -> p?.joinToString(",", "[", "]") ?: "null" } +
                    "],\"cam\":[${c.f},${c.h},${c.yHorizon},${c.xFuite},${c.l},${c.haut},${c.yCapot}]}\n")
            }
            sortie.close()
            println("VOIE ${n} images, ${"%.2f".format(total / 1e6 / n)} ms par image (JVM)")
        }
    }
}
