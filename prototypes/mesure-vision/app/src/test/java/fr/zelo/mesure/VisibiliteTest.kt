package fr.zelo.mesure

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.random.Random

class VisibiliteTest {
    private val l = Visibilite.L; private val h = Visibilite.H

    /** Image factice : fond `fond`, bruit d'amplitude `detail` (texture), dégradé vertical `degrade`. */
    private fun image(fond: Float, detail: Float, degrade: Float, graine: Int = 1): FloatArray {
        val r = Random(graine)
        return FloatArray(l * h) { k -> (fond + degrade * ((k / l).toFloat() / h - 0.5f) + detail * (r.nextFloat() - 0.5f)).coerceIn(0f, 255f) }
    }

    private fun stable(v: Visibilite, y: FloatArray, lignes: Boolean): Visibilite.Etat {
        var e = v.mesurer(y, l, h, lignes)
        repeat(80) { e = v.mesurer(y, l, h, lignes) }
        return e
    }

    @Test fun jourAvecLignes() {
        val e = stable(Visibilite(), image(110f, 60f, 120f), true)
        assertEquals(Visibilite.Niveau.BONNE, e.niveau)
        assertTrue(e.raisons.isEmpty())
    }

    @Test fun nuitEtLignesPerdues() {
        val e = stable(Visibilite(), image(15f, 10f, 10f), false)
        assertEquals(Visibilite.Niveau.FAIBLE, e.niveau)
        assertTrue("nuit" in e.raisons && "lignes perdues" in e.raisons)
    }

    @Test fun brouillardMaisLignesTenues() {
        val e = stable(Visibilite(), image(150f, 4f, 30f), true)
        assertEquals(Visibilite.Niveau.REDUITE, e.niveau)
        assertTrue(e.raisons.any { it.startsWith("contraste faible") })
    }

    @Test fun pasDeClignotementSurUneImage() {
        val v = Visibilite()
        stable(v, image(110f, 60f, 120f), true)
        // une seule image noire (tunnel, passage sous un pont) ne fait pas basculer
        assertEquals(Visibilite.Niveau.BONNE, v.mesurer(image(5f, 2f, 0f), l, h, false).niveau)
    }

    @Test fun mesuresDeBase() {
        val (m, e, n) = Visibilite.mesures(FloatArray(l * h) { 100f }, l, h)
        assertEquals(100.0, m, 1e-6); assertEquals(0.0, e, 1e-6); assertEquals(0.0, n, 1e-6)
    }
}
