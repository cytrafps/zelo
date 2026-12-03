package fr.zelo.mesure

import org.junit.Assert.assertEquals
import org.junit.Test

class RegulateurTest {

    @Test fun descendParPaliersAvantLeBridage() {
        val r = Regulateur(15)
        assertEquals(15, r.maj(0.50f))
        assertEquals(10, r.maj(0.67f))   // valeur relevée sur le Pixel 9a au bout de 4 min
        assertEquals(6, r.maj(0.81f))
        assertEquals(4, r.maj(0.95f))
    }

    @Test fun neRemontePasAuSeuilMeme() {
        val r = Regulateur(15)
        r.maj(0.65f)
        assertEquals(10, r.maj(0.58f))   // juste sous 0,60 : pas de yoyo
        assertEquals(15, r.maj(0.54f))   // nettement sous le seuil : on remonte
    }

    @Test fun margeInconnueNeChangeRien() {
        val r = Regulateur(15)
        r.maj(0.80f)
        assertEquals(6, r.maj(Float.NaN))
    }

    @Test fun neDepassePasLePlafondChoisi() {
        assertEquals(10, Regulateur(10).maj(0.10f))
        assertEquals(10, Regulateur(10).maj(0.70f))
    }
}
