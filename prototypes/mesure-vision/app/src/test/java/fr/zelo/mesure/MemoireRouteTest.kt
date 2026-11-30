package fr.zelo.mesure

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin

/**
 * Route simulée : un virage de 400 m de rayon vers la droite, voie de 3,5 m. La caméra voit les lignes
 * exactes. Le GPS se trompe de plusieurs mètres, différemment à chaque passage, avec une erreur qui dérive
 * lentement le long du trajet, et un cap bruité. Le cap vient du déplacement mesuré par le GPS : il n'a
 * donc pas de biais constant par rapport à la trajectoire.
 */
class MemoireRouteTest {

    private val rayon = 400.0
    private val jour0 = 20_000

    /** Point de la ligne à la distance [d] du centre du virage (gauche : rayon + 1,75), à l'angle [phi]. */
    private fun ligne(d: Double, phi: Double) = (rayon - d * cos(phi)) to d * sin(phi)

    private val gaucheVraie = (0..2400).map { ligne(rayon + 1.75, it * 0.5 / rayon) }
    private var droiteVraie = (0..2400).map { ligne(rayon - 1.75, it * 0.5 / rayon) }

    /** Vraie pose de la voiture, au milieu de la voie, à l'abscisse [s]. */
    private fun vraie(s: Double): MemoireRoute.Pose {
        val th = s / rayon
        return MemoireRoute.Pose(rayon - rayon * cos(th), rayon * sin(th), th)
    }

    /** Pose donnée par le GPS : décalée de (ex, ey) m, plus 1 m de dérive sur 500 m, cap bruité de ±[dcap] degrés. */
    private fun gps(s: Double, ex: Double, ey: Double, dcap: Double): MemoireRoute.Pose {
        val v = vraie(s)
        return MemoireRoute.Pose(v.x + ex + 0.002 * s, v.y + ey, v.cap + Math.toRadians(dcap) * sin(s / 7))
    }

    /** Ce que voit la caméra depuis la vraie pose : chaque ligne entre 5 et 40 m, ajustée en X(Z). */
    private fun vues(s: Double, droite: List<Pair<Double, Double>> = droiteVraie): List<DoubleArray?> {
        val p = vraie(s)
        return listOf(gaucheVraie, droite).map { l ->
            val zs = ArrayList<Double>(); val xs = ArrayList<Double>()
            for ((x, y) in l) {
                val z = (x - p.x) * p.fx + (y - p.y) * p.fy
                if (z in 5.0..40.0) { zs.add(z); xs.add((x - p.x) * p.rx + (y - p.y) * p.ry) }
            }
            MemoireRoute.ajuster(zs.toDoubleArray(), xs.toDoubleArray())
        }
    }

    private fun passage(m: MemoireRoute, ex: Double, ey: Double, dcap: Double, t0: Long, jour: Int = jour0,
                        droite: List<Pair<Double, Double>> = droiteVraie) {
        var s = 0.0; var t = t0
        while (s <= 600) {
            m.enregistrer(gps(s, ex, ey, dcap), vues(s, droite), jour, t)
            s += 2.5; t += 125_000_000L
        }
    }

    private fun deuxPassages() = MemoireRoute().also {
        passage(it, 2.5, -3.0, 1.0, 0L)
        passage(it, -2.0, 1.5, -1.0, 1_000_000_000_000L)
    }

    @Test fun ajusterRetrouveUneParabole() {
        val zs = DoubleArray(20) { 5.0 + it * 2 }
        val p = MemoireRoute.ajuster(zs, DoubleArray(20) { 0.001 * zs[it] * zs[it] - 0.02 * zs[it] + 1.5 })!!
        assertEquals(0.001, p[0], 1e-9); assertEquals(-0.02, p[1], 1e-9); assertEquals(1.5, p[2], 1e-9)
    }

    @Test fun relitLaRouteMalgreLErreurDuGps() {
        val m = deuxPassages()
        val s = 300.0
        val r = m.relire(gps(s, 3.0, 3.0, 0.8), vues(s), jour0 + 3)
        assertNotNull(r); r!!
        assertTrue("écart ${r.ecart}", r.ok && r.ecart < 0.10)
        assertEquals(3, r.ageJours)
        // La mémoire recalée prolonge juste au-delà de ce qui sert à la recaler
        val v = vues(s)
        for (cote in 0..1) assertEquals(Voie.eval(v[cote]!!, 35.0), Voie.eval(r.lignes[cote]!!, 35.0), 0.15)
    }

    @Test fun unSeulPassageNeSuffitPas() {
        val m = MemoireRoute().also { passage(it, 2.5, -3.0, 1.0, 0L) }
        assertNull(m.relire(gps(300.0, 0.0, 0.0, 0.0), vues(300.0), jour0))
    }

    @Test fun tropVieilleNestPasRelue() {
        val m = deuxPassages()
        assertNotNull(m.relire(gps(300.0, 0.0, 0.0, 0.0), vues(300.0), jour0 + MemoireRoute.A))
        assertNull(m.relire(gps(300.0, 0.0, 0.0, 0.0), vues(300.0), jour0 + MemoireRoute.A + 1))
    }

    @Test fun sansRienDeVuRienNestRelu() {
        assertNull(deuxPassages().relire(gps(300.0, 0.0, 0.0, 0.0), listOf(null, null), jour0))
    }

    @Test fun uneSeuleLigneVueSuffitPourRecaler() {
        val v = vues(300.0)
        val r = deuxPassages().relire(gps(300.0, -4.0, 2.0, 0.0), listOf(v[0], null), jour0)
        assertNotNull(r); r!!
        assertTrue(r.ok)
        assertEquals(Voie.eval(v[1]!!, 15.0), Voie.eval(r.lignes[1]!!, 15.0), 0.10)   // la ligne non vue est rendue
    }

    @Test fun laCameraGagneQuandLeMarquageChange() {
        val m = deuxPassages()
        // Travaux : la ligne droite se rapproche de 80 cm, la voie passe de 3,5 à 2,7 m
        val droiteTravaux = (0..2400).map { ligne(rayon - 0.95, it * 0.5 / rayon) }
        passage(m, 1.0, 1.0, 0.0, 2_000_000_000_000L, jour0 + 1, droiteTravaux)
        val r = m.relire(gps(300.0, 0.0, 0.0, 0.0), vues(300.0, droiteTravaux), jour0 + 1)
        assertTrue("la mémoire périmée ne doit pas être affichée", r == null || !r.ok)
    }

    @Test fun ecrireEtRelireLeFichier() {
        val m = deuxPassages()
        val f = File.createTempFile("memoire", ".bin").apply { deleteOnExit() }
        m.ecrire(f)
        val l = MemoireRoute().apply { lire(f) }
        assertEquals(m.taille, l.taille)
        val a = m.relire(gps(300.0, 1.0, 1.0, 0.0), vues(300.0), jour0)!!
        val b = l.relire(gps(300.0, 1.0, 1.0, 0.0), vues(300.0), jour0)!!
        assertTrue(abs(Voie.eval(a.lignes[0]!!, 30.0) - Voie.eval(b.lignes[0]!!, 30.0)) < 0.02)
    }

    @Test fun effacerVideTout() {
        val m = deuxPassages()
        m.effacer()
        assertEquals(0, m.taille)
        assertNull(m.relire(gps(300.0, 0.0, 0.0, 0.0), vues(300.0), jour0))
    }
}
