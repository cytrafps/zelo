package fr.zelo.mesure

// Copie de apps/mobile/modules/zelo-vision (même code, autre paquet) : à garder identique.

import kotlin.math.atan
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.hypot
import kotlin.math.sin

/**
 * Ce que la vue 3D dessine, calculé sans Android ni Filament : objets placés au sol et lissés entre deux analyses,
 * lignes de la voie, bandes de route. La vision publie environ 15 fois par seconde, l'affichage lit à chaque image.
 *
 * Repère : x en mètres à droite de la caméra, z devant elle ; lacet en radians, positif vers la droite.
 */
class Scene3D {
    enum class Modele { VOITURE, CAMION, DEUX_ROUES, PIETON }

    class ObjetSol(val id: Int, val classe: String, val x: Double, val z: Double)

    /** Un élément posé au sol. Pour les bandes : `longueur` le long du lacet, `largeur` en travers. */
    class Pose(val x: Double, val z: Double, val lacet: Double, val longueur: Double = 0.0, val largeur: Double = 0.0)

    class Image(
        val objets: Map<Modele, List<Pose>>,
        val lignes: List<Pose>,
        val route: List<Pose>,
    )

    private class Publication(val objets: List<ObjetSol>, val lignes: List<DoubleArray?>, val bords: List<DoubleArray?>, val t: Long)

    private class Piste(val modele: Modele, var x: Double, var z: Double, var cx: Double, var cz: Double, var vu: Long)

    @Volatile private var publication = Publication(emptyList(), listOf(null, null), listOf(null, null), 0L)
    private val pistes = HashMap<Int, Piste>()
    private var dernier = Long.MIN_VALUE

    /**
     * Fil de la vision. `t` en nanosecondes. `bords` : bords de la chaussée au sol, x(z) comme les lignes, s'ils sont
     * connus ; la route dessinée va alors d'un bord à l'autre au lieu de faire trois voies.
     */
    fun publier(objets: List<ObjetSol>, lignes: List<DoubleArray?>, t: Long, bords: List<DoubleArray?> = listOf(null, null)) {
        publication = Publication(objets, lignes, bords, t)
    }

    /** Fil de l'affichage. `t` en nanosecondes, même horloge que [publier]. */
    fun avancer(t: Long): Image {
        val p = publication
        val dt = if (dernier == Long.MIN_VALUE) 0.0 else (t - dernier) / 1e9
        dernier = t
        val k = 1 - exp(-dt / LISSAGE)
        for (o in p.objets) {
            val m = modele(o.classe) ?: continue
            val s = pistes[o.id]
            if (s == null || s.modele != m) pistes[o.id] = Piste(m, o.x, o.z, o.x, o.z, p.t)
            else { s.cx = o.x; s.cz = o.z; s.vu = p.t }
        }
        pistes.values.removeAll { p.t - it.vu > OUBLI }
        for (s in pistes.values) { s.x += (s.cx - s.x) * k; s.z += (s.cz - s.z) * k }

        val (g, d) = lignesCompletes(p.lignes)
        val milieu = doubleArrayOf((g[0] + d[0]) / 2, (g[1] + d[1]) / 2, (g[2] + d[2]) / 2)
        val objets = Modele.entries.associateWith { m ->
            pistes.values.filter { it.modele == m && it.z > -2 }
                .sortedBy { it.z }
                .take(MAX.getValue(m))
                .map { Pose(it.x, it.z, if (m == Modele.PIETON) 0.0 else atan(pente(milieu, it.z))) }
        }
        val lignes = ArrayList<Pose>()
        for (l in p.lignes) if (l != null) bandes(l, Z_LIGNE, LARGEUR_LIGNE, lignes)
        val route = ArrayList<Pose>()
        val bg = p.bords.getOrNull(0); val bd = p.bords.getOrNull(1)
        if (bg != null && bd != null) chaussee(bg, bd, route) else bandes(milieu, Z_ROUTE, LARGEUR_ROUTE, route)
        return Image(objets, lignes, route)
    }

    companion object {
        /** Partagée entre la vision et la vue : une seule caméra, une seule scène. */
        val partagee = Scene3D()

        const val LISSAGE = 0.12          // s : constante de temps du lissage des positions
        const val OUBLI = 600_000_000L    // ns : un objet non revu depuis 0,6 s disparaît
        const val Z_MAX = 60.0
        const val PAS = 3.0
        // Bandes dessinées dès l'arrière de notre voiture, pour qu'elle roule dans sa voie
        const val Z_ROUTE = -6.0
        const val Z_LIGNE = -3.0
        const val LARGEUR_LIGNE = 0.15
        const val LARGEUR_VOIE = 3.5
        const val LARGEUR_ROUTE = 3 * LARGEUR_VOIE
        val MAX = mapOf(Modele.VOITURE to 12, Modele.CAMION to 4, Modele.DEUX_ROUES to 6, Modele.PIETON to 8)

        fun modele(classe: String) = when (classe) {
            "voiture" -> Modele.VOITURE
            "camion", "bus" -> Modele.CAMION
            "moto", "velo" -> Modele.DEUX_ROUES
            "pieton" -> Modele.PIETON
            else -> null                   // feux et panneaux : pas encore dessinés
        }

        fun eval(l: DoubleArray, z: Double) = (l[0] * z + l[1]) * z + l[2]
        fun pente(l: DoubleArray, z: Double) = 2 * l[0] * z + l[1]

        /** Une ligne manquante se déduit de l'autre, à une voie d'écart ; sans aucune, voie droite centrée. */
        fun lignesCompletes(l: List<DoubleArray?>): Pair<DoubleArray, DoubleArray> {
            val g = l.getOrNull(0); val d = l.getOrNull(1)
            return when {
                g != null && d != null -> g to d
                g != null -> g to doubleArrayOf(g[0], g[1], g[2] + LARGEUR_VOIE)
                d != null -> doubleArrayOf(d[0], d[1], d[2] - LARGEUR_VOIE) to d
                else -> doubleArrayOf(0.0, 0.0, -LARGEUR_VOIE / 2) to doubleArrayOf(0.0, 0.0, LARGEUR_VOIE / 2)
            }
        }

        /** Nombre de bandes de route au plus ; les lignes en ont moins chacune. */
        val BANDES = Math.ceil((Z_MAX - Z_ROUTE) / PAS).toInt()

        /** Découpe x(z) en bandes droites de [PAS] m, de `z0` à [Z_MAX]. */
        fun bandes(l: DoubleArray, z0: Double, largeur: Double, sortie: MutableList<Pose>) {
            var z = z0
            while (z < Z_MAX - 1e-9) {
                val z1 = minOf(z + PAS, Z_MAX)
                val x0 = eval(l, z); val x1 = eval(l, z1)
                sortie += Pose((x0 + x1) / 2, (z + z1) / 2, atan2(x1 - x0, z1 - z), hypot(x1 - x0, z1 - z), largeur)
                z = z1
            }
        }

        /** Bandes de chaussée entre deux bords : centre et largeur pris au milieu de chaque bande. */
        fun chaussee(g: DoubleArray, d: DoubleArray, sortie: MutableList<Pose>) {
            val m = doubleArrayOf((g[0] + d[0]) / 2, (g[1] + d[1]) / 2, (g[2] + d[2]) / 2)
            val debut = sortie.size
            bandes(m, Z_ROUTE, 0.0, sortie)
            for (k in debut until sortie.size) {
                val b = sortie[k]
                val w = (eval(d, b.z) - eval(g, b.z)).coerceIn(LARGEUR_VOIE, 4 * LARGEUR_VOIE)
                sortie[k] = Pose(b.x, b.z, b.lacet, b.longueur, w)
            }
        }

        /**
         * Matrice de transformation Filament (colonnes d'abord) : échelle, lacet, puis translation. Le repère de la
         * scène a y en haut et regarde vers −z : z devant → −Z ; un lacet vers la droite est une rotation de −lacet.
         */
        fun matrice(x: Double, y: Double, z: Double, lacet: Double, sx: Double, sy: Double, sz: Double, m: FloatArray) {
            val c = cos(-lacet); val s = sin(-lacet)
            m[0] = (c * sx).toFloat(); m[1] = 0f; m[2] = (-s * sx).toFloat(); m[3] = 0f
            m[4] = 0f; m[5] = sy.toFloat(); m[6] = 0f; m[7] = 0f
            m[8] = (s * sz).toFloat(); m[9] = 0f; m[10] = (c * sz).toFloat(); m[11] = 0f
            m[12] = x.toFloat(); m[13] = y.toFloat(); m[14] = (-z).toFloat(); m[15] = 1f
        }
    }
}
