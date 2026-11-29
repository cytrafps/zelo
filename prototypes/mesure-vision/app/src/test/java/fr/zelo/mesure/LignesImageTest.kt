package fr.zelo.mesure

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.abs

class LignesImageTest {
    private val l = 640; private val h = 360

    /** Masques factices : chaussée entre deux bords, lignes `x(y)` épaisses de 4 px, pointillées si demandé. */
    private fun masques(lignes: List<(Int) -> Double>, pointilles: Set<Int> = emptySet(), bords: Pair<(Int) -> Double, (Int) -> Double>? = null): FloatArray {
        val m = FloatArray(2 * l * h) { -1f }
        for (y in 0 until h) {
            bords?.let { (g, d) -> for (x in g(y).toInt()..d(y).toInt()) if (x in 0 until l) m[y * l + x] = 1f }
            for ((i, f) in lignes.withIndex()) {
                if (i in pointilles && (y / 20) % 2 == 0) continue                       // 20 rangées pleines, 20 vides
                val xc = f(y).toInt()
                for (x in xc - 2..xc + 2) if (x in 0 until l) m[l * h + y * l + x] = 1f
            }
        }
        return m
    }

    @Test fun voieDroitePointillee() {
        // Deux lignes convergentes vers (320, 160) ; la gauche pointillée ; une voisine à droite
        val g = { y: Int -> 320 - (y - 160) * 1.3 }; val d = { y: Int -> 320 + (y - 160) * 1.3 }
        val vd = { y: Int -> 320 + (y - 160) * 3.2 }
        val r = LignesImage.extraire(masques(listOf(g, d, vd), pointilles = setOf(0)), l, h, 170)
        val gauche = r.voies[1]!!
        val droite = r.voies[2]!!
        // une seule piste pour toute la ligne pointillée, du loin (y petit) vers le près
        assertTrue(gauche[1] < gauche[gauche.size - 1])
        assertTrue(gauche[gauche.size - 1] - gauche[1] > 0.4f)
        assertEquals(g(358) / l, gauche[gauche.size - 2].toDouble(), 0.02)
        assertEquals(d(358) / l, droite[droite.size - 2].toDouble(), 0.02)
        assertNotNull(r.voies[3]); assertNull(r.voies[0])
    }

    @Test fun virageSerreGardeLeBonCote() {
        // Ligne droite de notre voie qui part vers la droite en montant (virage à droite) : elle reste à droite
        val g = { y: Int -> 250.0 - (360 - y) * 0.2 }; val d = { y: Int -> 390.0 + (360 - y) * 0.6 }
        val r = LignesImage.extraire(masques(listOf(g, d)), l, h, 180)
        assertEquals(g(358) / l, r.voies[1]!!.let { it[it.size - 2] }.toDouble(), 0.02)
        assertEquals(d(358) / l, r.voies[2]!!.let { it[it.size - 2] }.toDouble(), 0.02)
    }

    @Test fun bordsDeLaChaussee() {
        val r = LignesImage.extraire(masques(emptyList(), bords = { y: Int -> 320 - (y - 150) * 1.4 } to { y: Int -> 320 + (y - 150) * 1.1 }), l, h, 160)
        val g = r.bords[0]!!; val d = r.bords[1]!!
        // en bas, le bord gauche touche le cadre (x < 0) : sauté ; le point le plus proche reste juste
        assertTrue(abs(g[g.size - 1] * h - 360) < 140)
        for (k in 0 until d.size / 2) {
            val y = d[2 * k + 1] * h
            assertEquals((320 + (y - 150) * 1.1) / l, d[2 * k].toDouble(), 0.01)
        }
        assertTrue(r.voies.all { it == null })
    }
}
