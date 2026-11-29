package app.zelo.vision

import android.graphics.Bitmap
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min

/**
 * Lignes de la voie, comme prototypes/vision/detect.py : pixels jaunes et blancs (critères HLS d'OpenCV)
 * entre l'horizon et le capot, projetés au sol, puis un polynôme X(Z) = a·Z² + b·Z + c de chaque côté,
 * ajusté deux fois pour écarter les points aberrants. Vérifié contre la version OpenCV : 3 cm d'écart médian.
 */
class Voie(private val cam: Camera) {

    private var pixels = IntArray(0)
    private var xs = FloatArray(0)
    private var zs = FloatArray(0)

    /** Durée du dernier appel, en millisecondes. */
    var ms = 0.0; private set

    /** [gauche, droite], chacun [a, b, c] ou null si trop peu de points. */
    fun lignes(image: Bitmap): List<DoubleArray?> {
        val t0 = System.nanoTime()
        val l = image.width
        val e = l / cam.l                       // les constantes sont données pour la largeur de calibrage
        val y0 = (cam.yHorizon * e + 20 * e).toInt(); val y1 = min((cam.yCapot * e).toInt(), image.height)
        val n = (y1 - y0) * l
        if (n <= 0) return listOf(null, null)
        if (pixels.size < n) pixels = IntArray(n)
        image.getPixels(pixels, 0, l, 0, y0, l, y1 - y0)
        val res = depuisPixels(pixels, l, y0, y1)
        ms = (System.nanoTime() - t0) / 1e6
        return res
    }

    /** Cœur du calcul, sans dépendance à Android : `px` contient les lignes y0 à y1 de l'image, en ARGB. */
    fun depuisPixels(px: IntArray, l: Int, y0: Int, y1: Int): List<DoubleArray?> {
        val e = l / cam.l
        val f = cam.f * e; val yH = cam.yHorizon * e; val xF = cam.xFuite * e
        if (xs.size < px.size) { xs = FloatArray(px.size); zs = FloatArray(px.size) }
        var k = 0
        for (y in y0 until y1) {
            val z = f * cam.h / (y - yH)
            if (z <= 6 || z >= 45) continue
            val base = (y - y0) * l
            val pente = z / f
            for (x in 0 until l) {
                if (!marquage(px[base + x])) continue
                val xm = (x - xF) * pente
                val a = abs(xm)
                if (a > 0.6 && a < 3.4) { xs[k] = xm.toFloat(); zs[k] = z.toFloat(); k++ }
            }
        }
        val min1 = (150 * e * e).toInt(); val min2 = (100 * e * e).toInt()
        return listOf(ajuster(k, -1, min1, min2), ajuster(k, 1, min1, min2))
    }

    private fun ajuster(k: Int, cote: Int, min1: Int, min2: Int): DoubleArray? {
        if (compter(k, cote) < min1) return null
        val p = moindresCarres(k, cote, null) ?: return null
        return moindresCarres(k, cote, p)?.takeIf { compterProches(k, cote, p) > min2 } ?: p
    }

    private fun compter(k: Int, cote: Int): Int { var c = 0; for (i in 0 until k) if (xs[i] * cote > 0) c++; return c }

    private fun compterProches(k: Int, cote: Int, p: DoubleArray): Int {
        var c = 0
        for (i in 0 until k) if (xs[i] * cote > 0 && abs(eval(p, zs[i].toDouble()) - xs[i]) < 0.35) c++
        return c
    }

    /** Polynôme de degré 2 par les équations normales ; avec `filtre`, ne garde que les points à moins de 35 cm. */
    private fun moindresCarres(k: Int, cote: Int, filtre: DoubleArray?): DoubleArray? {
        val s = DoubleArray(5); val t = DoubleArray(3)
        var n = 0
        for (i in 0 until k) {
            val x = xs[i].toDouble()
            if (x * cote <= 0) continue
            val z = zs[i].toDouble()
            if (filtre != null && abs(eval(filtre, z) - x) >= 0.35) continue
            var zp = 1.0
            for (j in 0..4) { s[j] += zp; if (j < 3) t[j] += x * zp; zp *= z }
            n++
        }
        if (n < 3) return null
        // [s4 s3 s2][a]   [t2]
        // [s3 s2 s1][b] = [t1]
        // [s2 s1 s0][c]   [t0]
        val m = arrayOf(doubleArrayOf(s[4], s[3], s[2], t[2]), doubleArrayOf(s[3], s[2], s[1], t[1]), doubleArrayOf(s[2], s[1], s[0], t[0]))
        for (c in 0 until 3) {
            var piv = c
            for (r in c + 1 until 3) if (abs(m[r][c]) > abs(m[piv][c])) piv = r
            val tmp = m[c]; m[c] = m[piv]; m[piv] = tmp
            if (abs(m[c][c]) < 1e-12) return null
            for (r in 0 until 3) if (r != c) {
                val q = m[r][c] / m[c][c]
                for (j in c until 4) m[r][j] -= q * m[c][j]
            }
        }
        return doubleArrayOf(m[0][3] / m[0][0], m[1][3] / m[1][1], m[2][3] / m[2][2])
    }

    companion object {
        fun eval(p: DoubleArray, z: Double) = (p[0] * z + p[1]) * z + p[2]

        /** Blanc : L ≥ 195. Jaune : 15 ≤ H ≤ 35, 80 ≤ L ≤ 220, S ≥ 90 (échelles et arrondis d'OpenCV : H sur 180, L et S sur 255). */
        fun marquage(c: Int): Boolean {
            val r = c shr 16 and 255; val g = c shr 8 and 255; val b = c and 255
            val mx = max(r, max(g, b)); val mn = min(r, min(g, b))
            val l2 = mx + mn                                   // 2·L
            if (l2 >= 390) return true
            if (l2 < 160 || l2 > 440) return false
            val d = mx - mn
            if (d == 0) return false
            val s = if (l2 < 256) d * 255f / l2 else d * 255f / (510 - l2)
            if (s + 0.5f < 90f) return false                  // OpenCV arrondit S et H à l'entier avant de comparer
            val h = when (mx) {                                // teinte en degrés / 2
                r -> (60f * (g - b) / d + 360f) % 360f
                g -> 60f * (b - r) / d + 120f
                else -> 60f * (r - g) / d + 240f
            } / 2f
            return (h + 0.5f).toInt() in 15..35
        }
    }
}
