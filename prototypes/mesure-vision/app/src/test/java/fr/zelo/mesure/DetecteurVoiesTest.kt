package fr.zelo.mesure

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class DetecteurVoiesTest {
    /** Sortie factice : la ligne `v` dans la case `c` à chaque rangée (logit fort), les autres « pas de ligne ». */
    private fun sortie(cases: Map<Int, Int>): FloatArray {
        val o = FloatArray(201 * 18 * 4)
        for (r in 0 until 18) for (v in 0 until 4) {
            val c = cases[v] ?: 200
            o[(c * 18 + r) * 4 + v] = 20f
        }
        return o
    }

    @Test fun decodePositionsEtAbsences() {
        val res = DetecteurVoies.decoder(sortie(mapOf(1 to 49, 2 to 149)), 0.25f, 0.5f)
        assertNull(res[0]); assertNull(res[3])
        val g = res[1]!!; val d = res[2]!!
        assertEquals(36, g.size)
        // case 49 → espérance 50 → x = (50 · 799/199 − 1) / 800
        assertEquals((50 * 799.0 / 199 - 1) / 800, g[0].toDouble(), 1e-3)
        assertEquals((150 * 799.0 / 199 - 1) / 800, d[0].toDouble(), 1e-3)
        // rangées : de 121/288 à 287/288 de la bande, placée de 0,25 à 0,75 de l'image
        assertEquals(0.25 + 121.0 / 288 * 0.5, g[1].toDouble(), 1e-6)
        assertEquals(0.25 + 287.0 / 288 * 0.5, g[35].toDouble(), 1e-6)
    }

    @Test fun bandeAutourDeLHorizon() {
        // Image 16:9 : la bande fait 64 % de la hauteur, l'horizon à 38 % de la bande
        val hb = 1280 / (1640.0 / 590) / 720
        assertEquals(0.5 - 0.38 * hb, DetecteurVoies.bande(0.5, 1280.0, 720.0), 1e-9)
        assertEquals(0.0, DetecteurVoies.bande(0.1, 1280.0, 720.0), 1e-9)          // ne sort pas de l'image
        assertEquals(1 - hb, DetecteurVoies.bande(0.95, 1280.0, 720.0), 1e-9)
    }
}
