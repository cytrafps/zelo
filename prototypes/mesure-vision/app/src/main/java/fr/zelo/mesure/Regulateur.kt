package fr.zelo.mesure

/**
 * Cadence « Auto » : baisse le plafond d'images analysées par seconde avant qu'Android ne bride le téléphone.
 *
 * [marge] est la marge thermique prévue par Android (PowerManager.getThermalHeadroom) : 1,0 annonce un bridage
 * sévère. Sur le Pixel 9a elle monte de 0,67 à 0,81 en 4 min à 15 images/s (resultats/README.md) : on descend
 * par paliers dès 0,6, plutôt que de laisser le noyau couper les fréquences d'un coup.
 *
 * On descend tout de suite, on ne remonte qu'avec 0,05 de marge en dessous du seuil : la cadence ne fait pas le
 * yoyo autour d'une limite. Une marge inconnue (NaN, appel refusé) ne change rien.
 */
class Regulateur(private val max: Int = 15) {

    /** Plafond actuel, en images par seconde. */
    var plafond = max; private set

    fun maj(marge: Float): Int {
        if (marge.isNaN()) return plafond
        val vise = cible(marge)
        if (vise < plafond) plafond = vise
        else cible(marge + REMONTEE).let { if (it > plafond) plafond = it }
        return plafond
    }

    private fun cible(marge: Float) = PALIERS.firstOrNull { marge < it.first }?.second?.coerceAtMost(max) ?: MIN

    private companion object {
        const val REMONTEE = 0.05f
        const val MIN = 4
        // (marge en dessous de laquelle, plafond)
        val PALIERS = listOf(0.60f to Int.MAX_VALUE, 0.75f to 10, 0.90f to 6)
    }
}
