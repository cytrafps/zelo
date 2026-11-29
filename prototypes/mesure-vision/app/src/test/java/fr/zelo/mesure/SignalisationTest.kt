package fr.zelo.mesure

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class SignalisationTest {
    private val s = 1_000_000_000L

    @Test fun limitationConfirmeeSurDeuxImages() {
        val g = Signalisation()
        g.observer("B14-50", 0.9f, 0)
        assertNull(g.limite)                                     // une seule image : pas encore
        g.observer("B14-50", 0.9f, s / 10)
        assertEquals(50, g.limite)
        g.observer("B14-70", 0.95f, 5 * s); g.observer("B14-70", 0.95f, 5 * s + s / 15)
        assertEquals(70, g.limite)
    }

    @Test fun incertainOuTropEspaceNeComptePas() {
        val g = Signalisation()
        g.observer("B14-30", 0.4f, 0); g.observer("B14-30", 0.4f, s / 10)
        assertNull(g.limite)
        g.observer("B14-30", 0.9f, 0); g.observer("B14-30", 0.9f, 2 * s)
        assertNull(g.limite)
    }

    @Test fun finDeLimitationEtAgglomeration() {
        val g = Signalisation()
        repeat(2) { g.observer("EB10", 0.9f, it * s / 10) }
        assertEquals(50, g.limite)
        repeat(2) { g.observer("B33-50", 0.9f, s + it * s / 10) }
        assertNull(g.limite)
        repeat(2) { g.observer("B30", 0.9f, 2 * s + it * s / 10) }
        assertEquals(30, g.limite)
    }

    @Test fun panneauxRecentsPuisOublies() {
        val g = Signalisation()
        repeat(2) { g.observer("AB4", 0.9f, it * s / 10) }
        repeat(2) { g.observer("AK5", 0.9f, s + it * s / 10) }
        assertEquals(listOf("AK5", "AB4"), g.recents)
        g.avancer(10 * s)
        assertTrue(g.recents.isEmpty())
        repeat(2) { g.observer("C99", 0.99f, 11 * s + it) }      // classe non affichée
        assertTrue(g.recents.isEmpty())
    }

    @Test fun couleurDesFeux() {
        val eteint = 0xFF202020.toInt()
        fun feu(allume: Int) = IntArray(144) { if (it in 20..40) allume else eteint }
        assertEquals(Signalisation.Companion.Feu.ROUGE, Signalisation.feu(feu(0xFFFF2A1E.toInt())))
        assertEquals(Signalisation.Companion.Feu.ORANGE, Signalisation.feu(feu(0xFFFFA020.toInt())))
        assertEquals(Signalisation.Companion.Feu.VERT, Signalisation.feu(feu(0xFF30E0B0.toInt())))
        assertEquals(Signalisation.Companion.Feu.INCONNU, Signalisation.feu(IntArray(144) { eteint }))
    }
}
