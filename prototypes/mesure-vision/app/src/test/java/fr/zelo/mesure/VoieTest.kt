package fr.zelo.mesure

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test
import kotlin.math.abs
import kotlin.math.roundToInt

class VoieTest {
    private val l = 640
    private val h = 360
    private val gauche = doubleArrayOf(-0.0003, 0.02, -1.6)
    private val droite = doubleArrayOf(-0.0003, 0.03, 1.9)

    /** Route de synthèse vue par `cam` : bitume, lignes de 15 cm (gauche jaune, droite blanche). */
    private fun route(cam: Camera, bitume: Int = 0x50, ligne: Int = 0xFF, lignes: List<DoubleArray> = listOf(gauche, droite)): IntArray {
        val e = l / cam.l
        val px = IntArray(l * h) { gris(bitume) }
        for (y in (cam.yHorizon * e).toInt() + 3 until h) {
            val z = cam.f * e * cam.h / (y - cam.yHorizon * e)
            for ((i, p) in lignes.withIndex()) {
                val x = cam.xFuite * e + Voie.eval(p, z) * cam.f * e / z
                val demi = maxOf(0.6, 0.075 * cam.f * e / z)
                val couleur = if (i == 0) argb(ligne, ligne * 9 / 10, ligne / 5) else gris(ligne)
                for (xi in (x - demi).roundToInt()..(x + demi).roundToInt()) if (xi in 0 until l) px[y * l + xi] = couleur
            }
        }
        return px
    }

    private fun gris(v: Int) = argb(v, v, v)
    private fun argb(r: Int, g: Int, b: Int) = (0xFF shl 24) or (r shl 16) or (g shl 8) or b

    private fun proche(trouve: DoubleArray?, vrai: DoubleArray, tol: Double = 0.15) {
        assertNotNull(trouve)
        for (z in listOf(8.0, 20.0, 35.0)) {
            val ecart = abs(Voie.eval(trouve!!, z) - Voie.eval(vrai, z))
            assert(ecart < tol) { "écart de %.2f m à %.0f m".format(ecart, z) }
        }
    }

    @Test fun retrouve_les_lignes_dessinees() {
        val res = Voie(Camera.UDACITY, autoReglage = false).depuisImage(route(Camera.UDACITY), l, h)
        proche(res[0], gauche); proche(res[1], droite)
    }

    @Test fun rien_sans_marquage() {
        val res = Voie(Camera.UDACITY).depuisImage(IntArray(l * h) { gris(0x50) }, l, h)
        assertNull(res[0]); assertNull(res[1])
    }

    /** Une grande zone claire (carrosserie, ciel, reflet) n'est pas un marquage. */
    @Test fun ignore_les_grandes_zones_claires() {
        val px = IntArray(l * h) { gris(0x50) }
        for (y in 230 until 330) for (x in 380 until 520) px[y * l + x] = gris(0xF0)
        val res = Voie(Camera.UDACITY).depuisImage(px, l, h)
        assertNull(res[0]); assertNull(res[1])
    }

    /** Écran filmé ou nuit : lignes à peine plus claires que le bitume. */
    @Test fun tient_avec_peu_de_contraste() {
        val res = Voie(Camera.UDACITY, autoReglage = false).depuisImage(route(Camera.UDACITY, bitume = 0x60, ligne = 0x80), l, h)
        proche(res[0], gauche, 0.25); proche(res[1], droite, 0.25)
    }

    /** Une ligne perdue quelques images reste affichée, puis disparaît. */
    @Test fun garde_puis_oublie_une_ligne_perdue() {
        val v = Voie(Camera.UDACITY, autoReglage = false)
        v.depuisImage(route(Camera.UDACITY), l, h)
        val vide = IntArray(l * h) { gris(0x50) }
        repeat(8) { assertNotNull(v.depuisImage(vide, l, h)[1]) }
        assertNull(v.depuisImage(vide, l, h)[1])
    }

    /** Sur route droite, l'horizon, le point de fuite et la hauteur de la caméra convergent vers les vrais. */
    @Test fun auto_reglage_converge() {
        val vraie = Camera(1150.0, 1.40, 380.0, 660.0, 1280.0, 720.0, 668.0)
        val droites = listOf(doubleArrayOf(0.0, 0.0, -1.75), doubleArrayOf(0.0, 0.0, 1.75))
        val img = route(vraie, lignes = droites)
        val v = Voie(Camera.UDACITY)
        repeat(300) { v.depuisImage(img, l, h) }
        val c = v.camera
        assertEquals(380.0, c.yHorizon, 8.0)
        assertEquals(660.0, c.xFuite, 8.0)
        assertEquals(1.40, c.h, 0.1)
    }
}
