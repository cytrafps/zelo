package fr.zelo.mesure

import org.junit.Assume.assumeTrue
import org.junit.Test
import java.io.DataInputStream
import java.io.File

/**
 * Banc d'essai des lignes de la voie sur une vraie vidéo, lancé par outils/evaluer_voie.py.
 * Ignoré par défaut : il ne tourne que si VOIE_IMAGES désigne un fichier d'images brutes.
 * Format : largeur, hauteur, nombre d'images (entiers), puis les pixels RGB, rangée par rangée.
 * Avec VOIE_MASQUES=1 : deux plans d'un octet par pixel (route, lignes) de TwinLiteNet (0 ou 255), passés par LignesImage.
 * Avec VOIE_POINTS=1 : par image, 4 lignes × 18 rangées × (x, y) normalisés en float32, NaN sans point
 * (Ultra-Fast-Lane-Detection, lignes 1 et 2 = notre voie).
 */
class EvaluationVoieTest {
    @Test fun evaluer() {
        val chemin = System.getenv("VOIE_IMAGES")
        assumeTrue(chemin != null && File(chemin).exists())
        val sortie = File(System.getenv("VOIE_SORTIE") ?: "$chemin.jsonl").bufferedWriter()
        val auto = System.getenv("VOIE_AUTO") != "0"
        val masques = System.getenv("VOIE_MASQUES") == "1"
        val points = System.getenv("VOIE_POINTS") == "1"
        DataInputStream(File(chemin!!).inputStream().buffered(1 shl 20)).use { s ->
            val l = s.readInt(); val h = s.readInt(); val n = s.readInt()
            val rgb = ByteArray(if (points) 0 else l * h * if (masques) 2 else 3); val px = IntArray(l * h); val m = FloatArray(2 * l * h)
            val pts = FloatArray(4 * 18 * 2)
            val voie = Voie(Camera.UDACITY, auto)
            var total = 0L
            repeat(n) {
                if (points) for (i in pts.indices) pts[i] = s.readFloat()
                else {
                    s.readFully(rgb)
                    if (masques) for (i in m.indices) m[i] = if ((rgb[i].toInt() and 255) > 127) 1f else -1f
                    else for (i in 0 until l * h) px[i] = (0xFF shl 24) or ((rgb[3 * i].toInt() and 255) shl 16) or ((rgb[3 * i + 1].toInt() and 255) shl 8) or (rgb[3 * i + 2].toInt() and 255)
                }
                val t0 = System.nanoTime()
                val res = when {
                    points -> voie.depuisVoies(ligne(pts, 1), ligne(pts, 2), l, h)
                    masques -> {
                        val horizon = voie.camera.yHorizon / voie.camera.haut
                        val r = LignesImage.extraire(m, l, h, ((horizon + 0.03).coerceIn(0.3, 0.6) * h).toInt())
                        voie.depuisVoies(r.voies[1], r.voies[2], l, h)
                    }
                    else -> voie.depuisImage(px, l, h)
                }
                total += System.nanoTime() - t0
                val c = voie.camera
                sortie.write("{\"l\":[" + res.joinToString(",") { p -> p?.joinToString(",", "[", "]") ?: "null" } +
                    "],\"cam\":[${c.f},${c.h},${c.yHorizon},${c.xFuite},${c.l},${c.haut},${c.yCapot}]}\n")
            }
            sortie.close()
            println("VOIE ${n} images, ${"%.2f".format(total / 1e6 / n)} ms par image (JVM)")
        }
    }

    /** Points (x, y) d'une ligne, sans les rangées vides ; null si moins de deux points. */
    private fun ligne(pts: FloatArray, v: Int): FloatArray? {
        val r = ArrayList<Float>()
        for (k in 0 until 18) { val x = pts[(v * 18 + k) * 2]; if (!x.isNaN()) { r += x; r += pts[(v * 18 + k) * 2 + 1] } }
        return if (r.size >= 4) r.toFloatArray() else null
    }
}
