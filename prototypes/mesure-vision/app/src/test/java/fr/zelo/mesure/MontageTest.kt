package fr.zelo.mesure

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class MontageTest {
    @Test fun focale() {
        // Ultra grand-angle typique : 2,0 mm sur un capteur de 6,4 mm de large, zoom 1 → 400 px à 1280 de large (≈ 116°)
        assertEquals(400.0, Montage.focalePx(2.0, 6.4, 1.0), 1e-9)
        assertEquals(200.0, Montage.focalePx(4.0, 6.4, 0.25), 1e-9)
    }

    @Test fun horizonSelonInclinaison() {
        assertEquals(360.0, Montage.horizon(9.81f, 0f, 0f, 500.0), 1e-6)       // téléphone vertical, en paysage
        // Objectif baissé de 10° vers la route : l'écran regarde un peu vers le haut, gz > 0
        val g = 9.81f; val a = Math.toRadians(10.0)
        val y = Montage.horizon((g * Math.cos(a)).toFloat(), 0f, (g * Math.sin(a)).toFloat(), 500.0)
        assertEquals(360 - 500 * Math.tan(a), y, 1e-3)
        assertTrue(y < 360)
    }

    @Test fun roulis() {
        assertEquals(0.0, Montage.roulis(9.81f, 0f), 1e-9)
        assertEquals(0.0, Montage.roulis(-9.81f, 0f), 1e-9)                    // paysage dans l'autre sens
        val r = Montage.roulis(9.81f * Math.cos(Math.toRadians(3.0)).toFloat(), 9.81f * Math.sin(Math.toRadians(3.0)).toFloat())
        assertEquals(3.0, r, 1e-3)
        assertTrue(Montage.droit(1.5) && !Montage.droit(-2.5))
    }
}

class AuSolTest {
    @Test fun bordDroitRetrouveAuSol() {
        // Bord à x = 4 m, droit : ses points image, reprojetés, redonnent x(z) = 4
        val c = Camera(1150.0, 1.18, 428.0, 610.0, 1280.0, 720.0, 668.0)
        val pts = ArrayList<Float>()
        for (z in listOf(6.0, 9.0, 13.0, 18.0, 25.0, 35.0)) {
            pts += ((610 + 4.0 * 1150 / z) / 1280).toFloat(); pts += ((428 + 1150 * 1.18 / z) / 720).toFloat()
        }
        val p = c.auSol(pts.toFloatArray())!!
        assertEquals(4.0, p[2] + p[1] * 10 + p[0] * 100, 1e-3)
        assertEquals(0.0, p[0], 1e-6)
    }
}
