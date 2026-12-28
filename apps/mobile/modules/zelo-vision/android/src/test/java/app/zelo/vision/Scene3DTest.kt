package app.zelo.vision

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.atan

class Scene3DTest {
    private val s = 1_000_000_000L

    @Test fun objetLisseVersSaCible() {
        val sc = Scene3D()
        sc.publier(listOf(Scene3D.ObjetSol(1, "voiture", 0.0, 20.0)), listOf(null, null), 0)
        assertEquals(20.0, sc.avancer(0).objets.getValue(Scene3D.Modele.VOITURE)[0].z, 1e-9)    // nouvel objet : placé tel quel
        sc.publier(listOf(Scene3D.ObjetSol(1, "voiture", 0.0, 22.0)), listOf(null, null), s / 15)
        val z1 = sc.avancer(s / 60).objets.getValue(Scene3D.Modele.VOITURE)[0].z
        assertTrue(z1 > 20.0 && z1 < 22.0)                                                       // glisse sans sauter
        var z = z1
        for (i in 2..60) z = sc.avancer(i * s / 60).objets.getValue(Scene3D.Modele.VOITURE)[0].z
        assertEquals(22.0, z, 1e-3)
    }

    @Test fun objetOublieApresSixDixiemes() {
        val sc = Scene3D()
        sc.publier(listOf(Scene3D.ObjetSol(1, "camion", 1.0, 30.0)), listOf(null, null), 0)
        sc.avancer(0)
        sc.publier(emptyList(), listOf(null, null), s / 2)
        assertEquals(1, sc.avancer(s / 2).objets.getValue(Scene3D.Modele.CAMION).size)
        sc.publier(emptyList(), listOf(null, null), s)
        assertEquals(0, sc.avancer(s).objets.getValue(Scene3D.Modele.CAMION).size)
    }

    @Test fun classesNonDessineesIgnorees() {
        val sc = Scene3D()
        sc.publier(listOf(Scene3D.ObjetSol(1, "feu", 0.0, 10.0), Scene3D.ObjetSol(2, "bus", 0.0, 10.0)), listOf(null, null), 0)
        val img = sc.avancer(0)
        assertEquals(1, img.objets.values.sumOf { it.size })
        assertEquals(1, img.objets.getValue(Scene3D.Modele.CAMION).size)
    }

    @Test fun voieDeduiteEtOrientation() {
        val g = doubleArrayOf(0.001, 0.02, -1.7)
        val (gg, d) = Scene3D.lignesCompletes(listOf(g, null))
        assertEquals(-1.7, gg[2], 1e-12); assertEquals(1.8, d[2], 1e-12)
        val sc = Scene3D()
        sc.publier(listOf(Scene3D.ObjetSol(1, "voiture", 0.0, 25.0)), listOf(g, null), 0)
        val img = sc.avancer(0)
        assertEquals(atan(2 * 0.001 * 25 + 0.02), img.objets.getValue(Scene3D.Modele.VOITURE)[0].lacet, 1e-12)
        assertEquals(22, img.route.size)                               // −6 à 60 m par pas de 3 m
        assertEquals(Scene3D.BANDES, img.route.size)
        assertEquals(21, img.lignes.size)                              // une seule ligne détectée : −3 à 60 m
        val b = img.route.last()
        assertEquals(58.5, b.z, 1e-9)
        assertEquals(Scene3D.eval(doubleArrayOf(0.001, 0.02, 0.05), 58.5), b.x, 2e-2)
    }

    @Test fun routeEntreLesBords() {
        val sc = Scene3D()
        sc.publier(emptyList(), listOf(null, null), 0, listOf(doubleArrayOf(0.0, 0.0, -3.0), doubleArrayOf(0.0, 0.0, 5.0)))
        val r = sc.avancer(0).route
        assertEquals(22, r.size)
        assertTrue(r.all { Math.abs(it.x - 1.0) < 1e-9 && Math.abs(it.largeur - 8.0) < 1e-9 })
    }

    @Test fun matriceTourneVersLaDroite() {
        val m = FloatArray(16)
        Scene3D.matrice(2.0, 0.0, 10.0, Math.PI / 2, 1.0, 1.0, 1.0, m)
        // L'avant du modèle (−Z local) doit pointer vers +X après un lacet de 90° à droite
        val avantX = -m[8]; val avantZ = -m[10]
        assertEquals(1.0, avantX.toDouble(), 1e-6); assertEquals(0.0, avantZ.toDouble(), 1e-6)
        assertEquals(-10f, m[14])
    }

    @Test fun trajetTourneAuVirage() {
        val voie = doubleArrayOf(0.0, 0.0, 0.0)
        val droit = ArrayList<Scene3D.Pose>().also { Scene3D.chemin(voie, 100.0, 1, it) }
        assertEquals(20, droit.size)                                   // virage trop loin : la voie seule, jusqu'à 60 m
        assertTrue(droit.all { it.x == 0.0 })
        val virage = ArrayList<Scene3D.Pose>().also { Scene3D.chemin(voie, 30.0, 1, it) }
        assertTrue(virage.size <= Scene3D.BANDES_TRAJET)
        val dernier = virage.last()
        assertEquals(Math.PI / 2, dernier.lacet, 1e-9)                 // à droite, perpendiculaire à la voie
        assertTrue(dernier.x > 15 && dernier.z > 30 && dernier.z < 37)
        val gauche = ArrayList<Scene3D.Pose>().also { Scene3D.chemin(voie, 30.0, -1, it) }
        assertTrue(gauche.last().x < -15)
    }

    @Test fun trajetSeulementPendantLeGuidage() {
        val sc = Scene3D()
        sc.publier(emptyList(), listOf(null, null), 0)
        assertTrue(sc.avancer(0).trajet.isEmpty())
        sc.guider(40.0, -1)
        assertTrue(sc.avancer(1).trajet.isNotEmpty())
        sc.guider(null, 0)
        assertTrue(sc.avancer(2).trajet.isEmpty())
    }
}
