package fr.zelo.mesure

import kotlin.math.abs
import kotlin.math.sqrt

/**
 * Ce que la caméra voit encore, pour le dire au lieu d'afficher des lignes inventées : luminosité, contraste et
 * netteté de l'image, et part des images où les deux lignes de notre voie sont validées. Moyennes sur environ 2 s.
 *
 * Seuils de départ, mesurés sur les vidéos du banc d'essai et sur des versions assombries, voilées et floutées
 * (resultats/README.md) : à recaler sur les trajets de référence de nuit et sous la pluie (ticket #123).
 */
class Visibilite {
    enum class Niveau(val nom: String) { BONNE("bonne"), REDUITE("réduite"), FAIBLE("faible") }

    class Etat(val niveau: Niveau, val raisons: List<String>, val luminosite: Double, val contraste: Double,
               val nettete: Double, val lignes: Double)

    private var lum = -1.0; private var con = 0.0; private var net = 0.0; private var lig = 1.0

    /** `y` : luminance d'une petite image `l` × `h` (0 à 255) ; `deuxLignes` : les deux lignes de notre voie validées. */
    fun mesurer(y: FloatArray, l: Int, h: Int, deuxLignes: Boolean): Etat {
        val (m, e, n) = mesures(y, l, h)
        if (lum < 0) { lum = m; con = e; net = n }
        lum += A * (m - lum); con += A * (e - con); net += A * (n - net)
        lig += A * ((if (deuxLignes) 1.0 else 0.0) - lig)
        val raisons = ArrayList<String>()
        val nuit = lum < NUIT
        if (nuit) raisons += "nuit"
        if (!nuit && con < CONTRASTE && lum > 90) raisons += "contraste faible (brouillard ?)"
        if (!nuit && net < NETTETE) raisons += "image floue (pluie ?)"
        if (lig < LIGNES) raisons += "lignes perdues"
        // Tant que les lignes tiennent, une image dégradée ne fait que réduire la visibilité
        val niveau = when {
            lig < LIGNES_FAIBLE || (lig < LIGNES && raisons.size >= 2) -> Niveau.FAIBLE
            raisons.isNotEmpty() -> Niveau.REDUITE
            else -> Niveau.BONNE
        }
        return Etat(niveau, raisons, lum, con, net, lig)
    }

    fun vider() { lum = -1.0; lig = 1.0 }

    companion object {
        const val L = 160
        const val H = 90
        private const val A = 0.07           // environ 2 s à 15 images/s
        const val NUIT = 30.0                // luminosité moyenne : jour ≥ 35, nuit simulée ≤ 26
        const val CONTRASTE = 20.0           // écart-type : jour ≥ 23, brouillard simulé ≤ 26 avec une image claire
        const val NETTETE = 11.0             // laplacien moyen : jour ≥ 13, flou simulé ≤ 13
        const val LIGNES = 0.5
        const val LIGNES_FAIBLE = 0.2

        /** Moyenne, écart-type et laplacien moyen (netteté) de la luminance. */
        fun mesures(y: FloatArray, l: Int, h: Int): Triple<Double, Double, Double> {
            var s = 0.0; var s2 = 0.0
            for (v in y) { s += v; s2 += v * v }
            val m = s / y.size
            var lap = 0.0
            for (j in 1 until h - 1) for (i in 1 until l - 1) {
                val k = j * l + i
                lap += abs(4 * y[k] - y[k - 1] - y[k + 1] - y[k - l] - y[k + l])
            }
            return Triple(m, sqrt(maxOf(0.0, s2 / y.size - m * m)), lap / ((l - 2) * (h - 2)))
        }
    }
}
