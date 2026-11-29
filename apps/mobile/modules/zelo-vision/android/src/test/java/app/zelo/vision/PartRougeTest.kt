package app.zelo.vision

import org.junit.Assert.assertTrue
import org.junit.Test

class PartRougeTest {
    private val rouge = 0xFFC8201E.toInt(); private val blanc = 0xFFF2F2F2.toInt(); private val noir = 0xFF141414.toInt()

    @Test fun centreDUnStop() {
        // Fond rouge, lettres blanches sur une bande : environ 60 % de rouge
        val px = IntArray(144) { if (it / 12 in 4..7 && it % 3 != 0) blanc else rouge }
        assertTrue(Detecteur.partRouge(px) >= Detecteur.STOP_ROUGE)
    }

    @Test fun centreDUnPanneauDeVitesse() {
        // Fond blanc, chiffres noirs, un peu d'anneau rouge aux coins
        val px = IntArray(144) { i -> when { i == 0 || i == 11 || i == 132 || i == 143 -> rouge; i % 5 == 0 -> noir; else -> blanc } }
        assertTrue(Detecteur.partRouge(px) < Detecteur.STOP_ROUGE)
    }

    @Test fun orangeEtPeauNeComptentPas() {
        val px = IntArray(144) { if (it % 2 == 0) 0xFFE0782A.toInt() else 0xFFD9A07E.toInt() }
        assertTrue(Detecteur.partRouge(px) < 0.05f)
    }
}
