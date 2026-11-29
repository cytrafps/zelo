package fr.zelo.mesure

import org.junit.Assert.assertEquals
import org.junit.Test

class AffinerTest {
    private val r169 = 16f / 9f

    @Test fun cycliste_devient_un_velo() {
        val personne = Objet("pieton", 0.8f, 0.70f, 0.40f, 0.74f, 0.60f)
        val velo = Objet("velo", 0.6f, 0.69f, 0.50f, 0.75f, 0.62f)
        val res = Detecteur.affiner(listOf(personne, velo), r169)
        assertEquals(1, res.size)
        assertEquals("velo", res[0].classe)
        assertEquals(0.40f, res[0].y1, 1e-6f); assertEquals(0.62f, res[0].y2, 1e-6f)
    }

    @Test fun pieton_a_cote_dun_velo_reste_un_pieton() {
        val personne = Objet("pieton", 0.8f, 0.30f, 0.40f, 0.34f, 0.60f)
        val velo = Objet("velo", 0.6f, 0.69f, 0.50f, 0.75f, 0.62f)
        assertEquals(listOf("pieton", "velo"), Detecteur.affiner(listOf(personne, velo), r169).map { it.classe })
    }

    @Test fun feux_peu_surs_ou_couches_ecartes() {
        val vrai = Objet("feu", 0.7f, 0.50f, 0.30f, 0.51f, 0.34f)       // 12,8 × 28,8 px en 1280 × 720 : vertical
        val douteux = Objet("feu", 0.4f, 0.60f, 0.30f, 0.61f, 0.34f)
        val couche = Objet("feu", 0.9f, 0.70f, 0.30f, 0.76f, 0.34f)     // plus large que haut : fenêtre, poteau
        assertEquals(listOf(vrai), Detecteur.affiner(listOf(vrai, douteux, couche), r169))
    }
}
