package fr.zelo.mesure

/**
 * Ce que disent les panneaux et les feux, à afficher en temps réel : la limitation en cours et les panneaux croisés
 * récemment. Un panneau ne compte qu'une fois reconnu sur deux images au moins en une seconde ; une limitation tient
 * jusqu'au prochain panneau qui la change. Sans Android : testé sur JVM.
 *
 * Codes des panneaux : ceux de la signalisation française (B14-50 = limitation à 50, AB4 = stop…), comme dans le
 * jeu de données de Panoramax qui a servi à entraîner le classifieur.
 */
class Signalisation {
    /** Limitation en cours en km/h, ou null si aucune n'est connue. */
    var limite: Int? = null; private set
    /** Panneaux reconnus dans les dernières secondes (hors limitations), du plus récent au plus ancien. */
    val recents: List<String> get() = vus.filter { tDernier - it.second < DUREE_RECENT }.map { it.first }

    private val candidats = HashMap<String, MutableList<Long>>()
    private val vus = ArrayDeque<Pair<String, Long>>()
    private var tDernier = 0L

    /** Un panneau classé `code` avec la probabilité `p`, à l'instant `t` (ns). */
    fun observer(code: String, p: Float, t: Long) {
        tDernier = maxOf(tDernier, t)
        if (p < PROBA_MIN || code !in CONNUS && LIMITE.matchEntire(code) == null && FIN.matchEntire(code) == null) return
        val l = candidats.getOrPut(code) { ArrayList() }
        l.removeAll { t - it > CONFIRMATION }
        l += t
        if (l.size < VUES_MIN) return
        l.clear()
        LIMITE.matchEntire(code)?.let { limite = it.groupValues[1].toInt(); return }
        when {
            FIN.matchEntire(code) != null -> limite = null                       // fin de limitation : on ne sait plus
            code == "B30" -> limite = 30                                         // zone 30
            code == "EB10" -> limite = 50                                        // entrée d'agglomération
            code == "EB20" -> limite = null                                      // sortie d'agglomération
        }
        vus.removeAll { it.first == code }
        vus.addFirst(code to t)
        while (vus.size > 4) vus.removeLast()
    }

    fun avancer(t: Long) { tDernier = maxOf(tDernier, t) }

    fun vider() { limite = null; candidats.clear(); vus.clear() }

    companion object {
        const val PROBA_MIN = 0.6f
        const val VUES_MIN = 2
        const val CONFIRMATION = 1_000_000_000L      // ns
        const val DUREE_RECENT = 6_000_000_000L      // ns
        private val LIMITE = Regex("B14-(\\d{2,3})")
        private val FIN = Regex("B33-(\\d{2,3})")

        /** Panneaux affichés, avec leur nom en clair. Les autres classes du modèle sont reconnues mais pas montrées. */
        val NOMS = mapOf(
            "AB4" to "Stop", "AB3" to "Cédez le passage", "AB6" to "Route prioritaire", "AB25" to "Carrefour giratoire",
            "AK5" to "Travaux", "AK14" to "Autres dangers", "B1" to "Sens interdit", "B3" to "Dépassement interdit",
            "B30" to "Zone 30", "EB10" to "Entrée d'agglomération", "EB20" to "Sortie d'agglomération",
            "A13a" to "Enfants", "A13b" to "Passage piéton", "A14" to "Danger", "A1a" to "Virage à droite",
            "A1b" to "Virage à gauche", "C12" to "Sens unique", "B6d" to "Arrêt et stationnement interdits",
        )
        private val CONNUS = NOMS.keys

        /** Couleur allumée d'un feu, d'après des pixels ARGB pris dans sa boîte. */
        enum class Feu(val nom: String) { ROUGE("rouge"), ORANGE("orange"), VERT("vert"), INCONNU("") }

        fun feu(px: IntArray): Feu {
            var r = 0; var o = 0; var v = 0
            val hsv = FloatArray(3)
            for (c in px) {
                rgbVersHsv(c, hsv)
                if (hsv[2] < 0.55f || hsv[1] < 0.45f) continue                   // seules les lampes allumées comptent
                val h = hsv[0]
                when {
                    h < 18 || h > 335 -> r++
                    h < 50 -> o++
                    h in 85f..200f -> v++                                       // les feux à LED tirent vers le cyan
                }
            }
            val n = maxOf(r, o, v)
            if (n < maxOf(2, px.size / 40)) return Feu.INCONNU
            return when (n) { r -> Feu.ROUGE; o -> Feu.ORANGE; else -> Feu.VERT }
        }

        private fun rgbVersHsv(c: Int, hsv: FloatArray) {
            val r = (c shr 16 and 255) / 255f; val g = (c shr 8 and 255) / 255f; val b = (c and 255) / 255f
            val max = maxOf(r, g, b); val min = minOf(r, g, b); val d = max - min
            hsv[2] = max; hsv[1] = if (max == 0f) 0f else d / max
            hsv[0] = when {
                d == 0f -> 0f
                max == r -> 60 * (((g - b) / d) % 6)
                max == g -> 60 * ((b - r) / d + 2)
                else -> 60 * ((r - g) / d + 4)
            }.let { if (it < 0) it + 360 else it }
        }
    }
}
