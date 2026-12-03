package fr.zelo.mesure

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ServeurTest {

    @Test fun corpsRoute() {
        val o = JSONObject(Serveur.corpsRoute(listOf(49.25 to 4.03, 49.2501 to 4.0302)))
        val p = o.getJSONArray("points")
        assertEquals(2, p.length())
        assertEquals(4.0302, p.getJSONObject(1).getDouble("lon"), 1e-9)
    }

    @Test fun route() {
        // Réponse réelle de /v1/road, raccourcie
        val r = Serveur.lireRoute("""{"lanes":2,"class":"primary","use":"road","names":["Boulevard Louis Roederer"],"roundabout":false,
            "tunnel":false,"bridge":false,"shape":[[4.02,49.25],[4.021,49.251]],"signs":[{"kind":"limite","speed":50,"alongM":12,"side":"droite"}]}""", 1234L)
        assertEquals(2, r.voies)
        assertEquals("primary", r.classe)
        assertEquals(1234L, r.t)
    }

    @Test fun meteo() {
        val m = Serveur.lireMeteo("""{"conditions":{"at":"2026-12-03T07:00:00Z","weatherCode":45,"visibilityM":420.5,"day":false,
            "snowfallCm":0,"precipitationMm":0,"temperature":1.2,"labels":["brouillard","nuit"]}}""")!!
        assertEquals(45, m.code)
        assertEquals(420, m.visibiliteM)
        assertEquals(listOf("brouillard", "nuit"), m.libelles)
    }

    @Test fun meteoSansVisibiliteNiLibelles() {
        val m = Serveur.lireMeteo("""{"conditions":{"weatherCode":0,"visibilityM":null,"day":true,"labels":[]}}""")!!
        assertNull(m.visibiliteM)
        assertEquals(emptyList<String>(), m.libelles)
    }

    @Test fun meteoHorsZone() = assertNull(Serveur.lireMeteo("""{"conditions":null}"""))

    @Test fun colonnes() {
        assertEquals(",,,,,", Journal.colonnesServeur(null, null, 0L))
        val c = Journal.colonnesServeur(Serveur.Meteo(45, 420, listOf("brouillard", "nuit")), Serveur.Route(2, "primary", 1_000L), 4_500L)
        assertEquals("45,420,brouillard|nuit,2,primary,3", c)
    }
}
