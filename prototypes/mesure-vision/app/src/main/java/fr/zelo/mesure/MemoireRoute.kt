package fr.zelo.mesure

import java.io.DataInputStream
import java.io.DataOutputStream
import java.io.File
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Mémoire de la route (ADR 0018) : les lignes de notre voie vues par bonne visibilité, gardées sur le téléphone
 * et relues aux passages suivants.
 *
 * Le GPS se trompe de plusieurs mètres, alors qu'une ligne affichée doit être juste à [ecartMax] près. Une ligne
 * n'est donc jamais placée au GPS seul : le GPS dit seulement *où chercher* dans la mémoire. Ensuite, à
 * l'enregistrement comme à la relecture, la mémoire est recalée sur ce que la caméra voit encore de près
 * (décalage latéral et petit écart de cap, entre [Z_ANCRE_MIN] et [Z_ANCRE_MAX]), puis contrôlée jusqu'à
 * [Z_CONTROLE] mètres. Elle prolonge ce qui est à peine vu, et ne remplace jamais ce qui n'est pas vu du tout :
 * sans aucune ligne vue pour la recaler, rien n'est relu.
 *
 * Repère : un plan métrique fixe, en mètres, x vers l'est et y vers le nord, le même d'une session à l'autre.
 * Une ligne n'est relue qu'après [PASSAGES_MIN] passages qui s'accordent, si elle a moins de [ageMaxJours] jours
 * et si la caméra ne l'a pas contredite (travaux, nouveau marquage) : la caméra gagne toujours.
 *
 * Un seul fil à la fois : la mémoire est lue et écrite sur le fil d'analyse.
 */
class MemoireRoute(val ecartMax: Double = S, val ageMaxJours: Int = A) {

    /** Position et cap de la voiture dans le plan ; cap en radians depuis le nord, dans le sens horaire. */
    class Pose(val x: Double, val y: Double, val cap: Double) {
        val fx = sin(cap); val fy = cos(cap)     // vers l'avant
        val rx = fy; val ry = -fx                // vers la droite
    }

    /**
     * Résultat d'une relecture. [lignes] : [gauche, droite] dans le repère de la voiture, X(Z) = a·Z² + b·Z + c,
     * déjà recalées ; [ecart] : plus grand écart entre la mémoire recalée et la caméra, en m ; [ok] : affichable.
     */
    class Relue(val lignes: List<DoubleArray?>, val ecart: Double, val ageJours: Int, val ok: Boolean)

    private class Point(
        var x: Double, var y: Double, var tx: Double, var ty: Double, val cote: Int,
        var jour: Int, var passages: Int, var vues: Int, var contre: Int, var passage: Int,
    )

    private val cases = HashMap<Long, MutableList<Point>>()
    private var passage = 0
    private var dernier: Pose? = null
    private var tDernier = 0L

    /** Nombre de points gardés. */
    var taille = 0; private set

    /** Oublie tout (« Tout effacer »). */
    fun effacer() { cases.clear(); taille = 0; dernier = null }

    /**
     * Garde les lignes vues de cette image. À n'appeler que si la visibilité est « bonne » et les deux lignes
     * validées. Mode sobre : une image tous les [PAS_ENREGISTREMENT] mètres au plus. [t] en nanosecondes.
     */
    fun enregistrer(pose: Pose, lignes: List<DoubleArray?>, jour: Int, t: Long) {
        val d = dernier
        if (d != null && (pose.x - d.x) * (pose.x - d.x) + (pose.y - d.y) * (pose.y - d.y) < PAS_ENREGISTREMENT * PAS_ENREGISTREMENT) return
        if (d == null || t - tDernier > NOUVEAU_PASSAGE_NS) passage++    // un arrêt long ou une nouvelle session
        dernier = pose; tDernier = t
        val proches = voisins(pose, jour, tous = true)
        val r = aligner(pose, proches, lignes)
        if (r != null && r.ecart > ecartMax) {
            // La caméra voit autre chose que la mémoire : elle gagne. Après quelques images qui le confirment, ce
            // tronçon est oublié, et le nouveau marquage pourra être appris aux passages suivants.
            for (p in r.utilises) if (++p.contre >= CONTRE_MAX) oublier(p)
            return
        }
        for (cote in 0..1) {
            val l = lignes[cote] ?: continue
            var z = Z_ANCRE_MIN
            while (z <= Z_ENREGISTREMENT + 1e-9) {
                // Recalée sur la mémoire si elle existe : tous les passages finissent dans le repère du premier
                val xv = Voie.eval(l, z) - (if (r != null) r.d0 + r.d1 * z else 0.0)
                val dxv = 2 * l[0] * z + l[1] - (r?.d1 ?: 0.0)
                val n = sqrt(1 + dxv * dxv)
                fusionner(
                    pose.x + xv * pose.rx + z * pose.fx, pose.y + xv * pose.ry + z * pose.fy,
                    (dxv * pose.rx + pose.fx) / n, (dxv * pose.ry + pose.fy) / n, cote, jour,
                )
                z += PAS_ECHANTILLON
            }
        }
    }

    /**
     * Relit la mémoire autour de [pose], recalée sur les lignes [vues] par la caméra (null si elle ne voit rien).
     * Null s'il n'y a rien à relire ou rien pour recaler.
     */
    fun relire(pose: Pose, vues: List<DoubleArray?>, jour: Int): Relue? {
        val proches = voisins(pose, jour, tous = false)
        val r = aligner(pose, proches, vues) ?: return null
        val lignes = r.memoire.map { m -> m?.let { doubleArrayOf(it[0], it[1] + r.d1, it[2] + r.d0) } }
        val age = r.utilises.maxOf { jour - it.jour }
        return Relue(lignes, r.ecart, age, r.ecart <= ecartMax)
    }

    // ——— Recalage

    private class Alignement(val d0: Double, val d1: Double, val ecart: Double, val memoire: List<DoubleArray?>, val utilises: List<Point>)

    /**
     * Courbes de la mémoire dans le repère de la voiture, puis correction d(Z) = d0 + d1·Z qui les amène sur les
     * lignes vues, ajustée de près et contrôlée plus loin. Null si la mémoire ou la caméra n'ont rien d'utile.
     */
    private fun aligner(pose: Pose, proches: List<Point>, vues: List<DoubleArray?>): Alignement? {
        if (proches.isEmpty()) return null
        val memoire = arrayOfNulls<DoubleArray>(2)
        val utilises = ArrayList<Point>()
        for (cote in 0..1) {
            val zs = ArrayList<Double>(); val xs = ArrayList<Double>(); val pts = ArrayList<Point>()
            for (p in proches) {
                if (p.cote != cote) continue
                val ex = p.x - pose.x; val ey = p.y - pose.y
                val z = ex * pose.fx + ey * pose.fy
                if (z < Z_RELECTURE_MIN || z > Z_RELECTURE_MAX) continue
                zs.add(z); xs.add(ex * pose.rx + ey * pose.ry); pts.add(p)
            }
            if (zs.size < 6 || zs.max() - zs.min() < 10) continue
            memoire[cote] = ajuster(zs.toDoubleArray(), xs.toDoubleArray()) ?: continue
            utilises.addAll(pts)
        }
        // Écarts caméra − mémoire, de près pour recaler, plus loin pour contrôler
        val za = ArrayList<Double>(); val ea = ArrayList<Double>()
        val zc = ArrayList<Double>(); val ec = ArrayList<Double>()
        for (cote in 0..1) {
            val m = memoire[cote] ?: continue
            val v = vues[cote] ?: continue
            var z = Z_ANCRE_MIN
            while (z <= Z_CONTROLE + 1e-9) {
                val e = Voie.eval(v, z) - Voie.eval(m, z)
                if (z <= Z_ANCRE_MAX + 1e-9) { za.add(z); ea.add(e) }
                zc.add(z); ec.add(e)
                z += 1.0
            }
        }
        if (za.size < 4) return null
        // Droite e = d0 + d1·z par moindres carrés
        val n = za.size.toDouble()
        val sz = za.sum(); val se = ea.sum()
        val szz = za.sumOf { it * it }; val sze = za.indices.sumOf { za[it] * ea[it] }
        val den = n * szz - sz * sz
        var d1 = if (abs(den) > 1e-9) (n * sze - sz * se) / den else 0.0
        d1 = d1.coerceIn(-CAP_MAX, CAP_MAX)
        val d0 = (se - d1 * sz) / n
        if (abs(d0) > DECALAGE_MAX) return null    // ce n'est pas la même ligne : le GPS n'erre pas autant
        var ecart = 0.0
        for (i in zc.indices) ecart = max(ecart, abs(ec[i] - d0 - d1 * zc[i]))
        return Alignement(d0, d1, ecart, memoire.toList(), utilises)
    }

    // ——— Stockage par cases de [CASE] mètres

    private fun voisins(pose: Pose, jour: Int, tous: Boolean): List<Point> {
        val res = ArrayList<Point>()
        val cx = pose.x + pose.fx * Z_RELECTURE_MAX / 2; val cy = pose.y + pose.fy * Z_RELECTURE_MAX / 2
        val ray = Z_RELECTURE_MAX / 2 + CASE
        val i0 = floor((cx - ray) / CASE).toInt(); val i1 = floor((cx + ray) / CASE).toInt()
        val j0 = floor((cy - ray) / CASE).toInt(); val j1 = floor((cy + ray) / CASE).toInt()
        val cosMax = cos(Math.toRadians(ANGLE_MAX))
        for (i in i0..i1) for (j in j0..j1) {
            val c = cases[cle(i, j)] ?: continue
            for (p in c) {
                if (p.tx * pose.fx + p.ty * pose.fy < cosMax) continue          // même sens de circulation
                if (!tous && (p.passages < PASSAGES_MIN || jour - p.jour > ageMaxJours)) continue
                res.add(p)
            }
        }
        return res
    }

    private fun fusionner(x: Double, y: Double, tx: Double, ty: Double, cote: Int, jour: Int) {
        val k = cle(floor(x / CASE).toInt(), floor(y / CASE).toInt())
        val c = cases.getOrPut(k) { ArrayList() }
        val cosMax = cos(Math.toRadians(ANGLE_MAX))
        var meilleur: Point? = null; var d2min = FUSION * FUSION
        for (p in c) {
            if (p.cote != cote || p.tx * tx + p.ty * ty < cosMax) continue
            val d2 = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y)
            if (d2 < d2min) { d2min = d2; meilleur = p }
        }
        val p = meilleur
        if (p == null) {
            c.add(Point(x, y, tx, ty, cote, jour, 1, 1, 0, passage)); taille++
            return
        }
        // Moyenne courante, plafonnée pour qu'un marquage refait finisse par l'emporter
        val w = 1.0 / minOf(p.vues + 1, POIDS_MAX)
        p.x += (x - p.x) * w; p.y += (y - p.y) * w
        p.tx += (tx - p.tx) * w; p.ty += (ty - p.ty) * w
        val n = sqrt(p.tx * p.tx + p.ty * p.ty); p.tx /= n; p.ty /= n
        p.vues++; p.jour = jour; p.contre = 0
        if (p.passage != passage) { p.passage = passage; p.passages++ }
    }

    private fun oublier(p: Point) {
        if (cases[cle(floor(p.x / CASE).toInt(), floor(p.y / CASE).toInt())]?.remove(p) == true) taille--
    }

    // ——— Fichier

    /** Écrit la mémoire dans [f], d'un bloc (fichier temporaire puis renommage). */
    fun ecrire(f: File) {
        val tmp = File(f.path + ".tmp")
        DataOutputStream(tmp.outputStream().buffered()).use { o ->
            o.writeInt(VERSION); o.writeInt(taille)
            for (c in cases.values) for (p in c) {
                o.writeDouble(p.x); o.writeDouble(p.y); o.writeFloat(p.tx.toFloat()); o.writeFloat(p.ty.toFloat())
                o.writeByte(p.cote); o.writeInt(p.jour); o.writeShort(minOf(p.passages, Short.MAX_VALUE.toInt()))
                o.writeShort(minOf(p.vues, Short.MAX_VALUE.toInt())); o.writeByte(minOf(p.contre, 127))
            }
        }
        tmp.renameTo(f)
    }

    /** Relit [f] ; ignore un fichier absent ou d'une autre version. */
    fun lire(f: File) {
        if (!f.exists()) return
        effacer()
        DataInputStream(f.inputStream().buffered()).use { i ->
            if (i.readInt() != VERSION) return
            repeat(i.readInt()) {
                val x = i.readDouble(); val y = i.readDouble()
                val p = Point(x, y, i.readFloat().toDouble(), i.readFloat().toDouble(), i.readByte().toInt(),
                    i.readInt(), i.readShort().toInt(), i.readShort().toInt(), i.readByte().toInt(), -1)
                cases.getOrPut(cle(floor(x / CASE).toInt(), floor(y / CASE).toInt())) { ArrayList() }.add(p)
                taille++
            }
        }
    }

    companion object {
        /** Seuils fixés avant le test (`docs/produit/vision/test-pixel9a.md`). */
        const val S = 0.30                  // m, écart maximal
        const val A = 30                    // jours, âge maximal
        const val PASSAGES_MIN = 2

        const val Z_ANCRE_MIN = 6.0         // m : de près, la caméra est la plus juste, même de nuit aux phares
        const val Z_ANCRE_MAX = 12.0
        const val Z_CONTROLE = 20.0         // contrôlée au-delà de l'ancrage : c'est là que la mémoire sert
        const val Z_ENREGISTREMENT = 20.0
        const val Z_RELECTURE_MIN = 3.0
        const val Z_RELECTURE_MAX = 60.0
        const val PAS_ENREGISTREMENT = 2.0  // m entre deux images gardées (mode sobre)
        const val PAS_ECHANTILLON = 2.0     // m entre deux points d'une ligne
        const val FUSION = 0.9              // m : un point plus proche est le même point de ligne
        const val POIDS_MAX = 20
        const val ANGLE_MAX = 25.0          // degrés entre le sens de la ligne et celui de la voiture
        const val DECALAGE_MAX = 12.0       // m : écart latéral admis entre les erreurs du GPS de deux passages
        const val CAP_MAX = 0.06            // rad, environ 3,4°
        const val CONTRE_MAX = 5            // images contradictoires avant « à revoir »
        const val CASE = 20.0               // m
        const val NOUVEAU_PASSAGE_NS = 120_000_000_000L
        private const val VERSION = 1

        // Plan fixe centré sur le nord-est de la France : l'échelle varie de moins de 3 % de 47 à 51° de latitude,
        // et c'est sans effet ici, car enregistrement et relecture d'un même lieu utilisent la même projection.
        private const val LAT0 = 49.0
        private const val LON0 = 4.0
        private const val R = 6_371_000.0

        /** Latitude et longitude en degrés vers le plan (x vers l'est, y vers le nord, en m). */
        fun plan(lat: Double, lon: Double): Pair<Double, Double> =
            R * Math.toRadians(lon - LON0) * cos(Math.toRadians(LAT0)) to R * Math.toRadians(lat - LAT0)

        private fun cle(i: Int, j: Int) = (i.toLong() shl 32) or (j.toLong() and 0xffffffffL)

        /** X(Z) = a·Z² + b·Z + c par moindres carrés ; null si le système est mal posé. */
        fun ajuster(zs: DoubleArray, xs: DoubleArray): DoubleArray? {
            val s = DoubleArray(5); val t = DoubleArray(3)
            for (i in zs.indices) {
                var zp = 1.0
                for (j in 0..4) { s[j] += zp; if (j < 3) t[j] += xs[i] * zp; zp *= zs[i] }
            }
            val m = arrayOf(doubleArrayOf(s[4], s[3], s[2]), doubleArrayOf(s[3], s[2], s[1]), doubleArrayOf(s[2], s[1], s[0]))
            fun det(a: Array<DoubleArray>) = a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1]) -
                a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0]) + a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0])
            val d = det(m)
            if (abs(d) < 1e-9) return null
            return DoubleArray(3) { k -> det(Array(3) { r -> DoubleArray(3) { c -> if (c == k) t[2 - r] else m[r][c] } }) / d }
        }
    }
}
