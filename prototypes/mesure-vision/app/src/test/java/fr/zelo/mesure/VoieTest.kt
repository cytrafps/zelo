package fr.zelo.mesure

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import kotlin.math.abs
import kotlin.math.roundToInt

class VoieTest {

    /** Couleurs et verdicts calculés avec OpenCV (cv2.inRange sur HLS), comme le prototype sur ordinateur. */
    @Test fun marquage_comme_opencv() {
        val cas = mapOf(
            0xFFFFFF to true, 0xC8C8BE to true, 0xE6C828 to true, 0xFAD250 to true, 0x787878 to false,
            0xB4961E to true, 0x5A5AC8 to false, 0xD2B446 to true, 0xFFBE3C to true, 0xA08C5A to false,
            0xD2F23F to true, 0xBFF617 to false, 0x9CC5EA to true, 0xA4C5DA to false, 0xC0D689 to false,
            0x4FDE6C to false, 0xF30824 to false, 0x74C65C to false, 0x226267 to false, 0x6B844A to false,
        )
        for ((c, attendu) in cas) assertEquals("couleur %06X".format(c), attendu, Voie.marquage(c or (0xFF shl 24)))
    }

    /** Image de synthèse : deux lignes connues dessinées en perspective, à retrouver au centimètre près. */
    @Test fun retrouve_les_lignes_dessinees() {
        val cam = Camera.UDACITY
        val l = 640; val h = 360; val e = l / cam.l
        val gauche = doubleArrayOf(-0.0003, 0.02, -1.6)
        val droite = doubleArrayOf(-0.0003, 0.03, 1.9)
        val px = IntArray(l * h) { 0xFF505050.toInt() }                 // bitume gris
        for (y in (cam.yHorizon * e).toInt() + 3 until h) {
            val z = cam.f * e * cam.h / (y - cam.yHorizon * e)
            for ((p, couleur) in listOf(gauche to 0xFFE6C828.toInt(), droite to 0xFFFFFFFF.toInt())) {
                val x = cam.xFuite * e + Voie.eval(p, z) * cam.f * e / z
                val demi = maxOf(1.0, 0.075 * cam.f * e / z)            // ligne de 15 cm de large
                for (xi in (x - demi).roundToInt()..(x + demi).roundToInt()) if (xi in 0 until l) px[y * l + xi] = couleur
            }
        }
        val y0 = (cam.yHorizon * e + 20 * e).toInt(); val y1 = (cam.yCapot * e).toInt()
        val res = Voie(cam).depuisPixels(px.copyOfRange(y0 * l, y1 * l), l, y0, y1)
        for ((trouve, vrai) in res.zip(listOf(gauche, droite))) {
            requireNotNull(trouve)
            for (z in listOf(8.0, 20.0, 40.0)) {
                val ecart = abs(Voie.eval(trouve, z) - Voie.eval(vrai, z))
                assert(ecart < 0.15) { "écart de %.2f m à %.0f m".format(ecart, z) }
            }
        }
    }

    @Test fun rien_sans_marquage() {
        val l = 640; val y0 = 234; val y1 = 334
        val res = Voie(Camera.UDACITY).depuisPixels(IntArray(l * (y1 - y0)) { 0xFF505050.toInt() }, l, y0, y1)
        assertNull(res[0]); assertNull(res[1])
    }
}
