package app.zelo.vision

/**
 * Caméra sténopé sur sol plat, comme le prototype : Z = F·H / (y − horizon), X = (x − fuite)·Z / F.
 * Constantes en pixels pour une image de l × haut ; celles par défaut sont celles de la vidéo Udacity.
 */
class Camera(val f: Double, val h: Double, val yHorizon: Double, val xFuite: Double, val l: Double, val haut: Double, val yCapot: Double) {
    fun sol(xn: Float, yn: Float, classe: String): Pair<Double, Double>? {
        val y = minOf(yn * haut, yCapot)
        val dy = y - yHorizon
        if (dy <= 2) return null
        var z = f * h / dy
        val x = (xn * l - xFuite) * z / f
        if (z < 90) z += DEMI_LONGUEUR[classe] ?: 0.0      // du pare-chocs au centre du véhicule
        return x to z
    }

    companion object {
        val UDACITY = Camera(1150.0, 1.18, 428.0, 610.0, 1280.0, 720.0, 668.0)
        private val DEMI_LONGUEUR = mapOf("voiture" to 2.3, "camion" to 4.0, "bus" to 5.0, "moto" to 1.0, "velo" to 0.9, "pieton" to 0.2)
    }
}
