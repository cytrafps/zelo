package fr.zelo.mesure

import kotlin.math.abs

/**
 * Lignes de la voie et bords de la route dans l'image, à partir des deux masques de TwinLiteNet, sans géométrie au
 * sol : le résultat ne dépend pas du réglage du support (et reste juste sur un écran filmé).
 *
 * Lignes : on remonte l'image rangée par rangée et on suit chaque marquage d'une rangée à l'autre, en prolongeant sa
 * pente ; un pointillé reste la même ligne tant que le trou ne dépasse pas quelques rangées. La ligne gauche de notre
 * voie est la plus proche du centre à gauche en bas de l'image, la droite la plus proche à droite.
 * Bords : de chaque rangée, la plage de chaussée qui contient notre position ; ses deux extrémités.
 */
object LignesImage {
    /** `voies` au format de [DetecteurVoies] : 4 lignes de gauche à droite (1 et 2 : notre voie), points (x, y) normalisés. */
    class Resultat(val voies: List<FloatArray?>, val bords: List<FloatArray?>)

    private class Piste(y: Int, x: Float) {
        val xs = ArrayList<Float>().apply { add(x) }
        val ys = ArrayList<Int>().apply { add(y) }
        var trou = 0
        fun prevoir(y: Int): Float {
            val n = xs.size
            if (n < 4) return xs[n - 1]
            val k = maxOf(0, n - 8)                                   // pente sur les derniers points
            val pente = (xs[n - 1] - xs[k]) / (ys[n - 1] - ys[k]).toFloat()
            return xs[n - 1] + pente * (y - ys[n - 1])
        }
    }

    /**
     * `sortie` : 2 plans de `l` × `h` (route praticable, lignes), positifs là où le modèle les voit.
     * `yHaut` : rangée la plus haute à examiner (un peu sous l'horizon).
     */
    fun extraire(sortie: FloatArray, l: Int, h: Int, yHaut: Int): Resultat {
        val lignes = l * h
        val haut = yHaut.coerceIn(0, h - 2)
        val finies = ArrayList<Piste>()
        val actives = ArrayList<Piste>()
        val centres = FloatArray(l / 2 + 1)
        var y = h - 1
        while (y >= haut) {
            val rel = (y - haut).toFloat() / (h - haut)                // 1 en bas, 0 en haut
            val largeMax = 4 + 36 * rel
            var n = 0; var debut = -1
            val base = lignes + y * l
            for (x in 0..l) {
                if (x < l && sortie[base + x] > 0f) { if (debut < 0) debut = x; continue }
                if (debut >= 0 && x - debut <= largeMax && n < centres.size) centres[n++] = (debut + x - 1) / 2f
                debut = -1
            }
            // Rattachement glouton : chaque marquage à la piste la plus proche de sa prévision
            val tol = 5 + 15 * rel
            val prise = BooleanArray(n)
            for (p in actives) {
                val xp = p.prevoir(y)
                var meilleur = -1; var d = tol + 0.25f * p.trou        // après un trou, la prévision est moins sûre
                for (i in 0 until n) if (!prise[i] && abs(centres[i] - xp) < d) { d = abs(centres[i] - xp); meilleur = i }
                if (meilleur >= 0) { prise[meilleur] = true; p.xs += centres[meilleur]; p.ys += y; p.trou = 0 } else p.trou += PAS
            }
            val trouMax = (0.06f + 0.2f * rel) * h                    // les pointillés proches laissent de grands trous
            actives.removeAll { (it.trou > trouMax).also { fini -> if (fini) finies += it } }
            for (i in 0 until n) if (!prise[i]) actives += Piste(y, centres[i])
            y -= PAS
        }
        finies += actives
        val gardees = finies.filter { it.xs.size >= 6 && it.ys.first() - it.ys.last() >= 0.06 * h }

        // Position en bas de l'image (droite sur le bas de la piste) : notre voie est autour du centre
        val centre = l / 2f
        class Candidate(val p: Piste, val xBas: Float)
        val cand = gardees.mapNotNull { p ->
            val m = minOf(p.xs.size, maxOf(6, p.xs.size / 3))
            var sy = 0.0; var sx = 0.0; var syy = 0.0; var sxy = 0.0
            for (i in 0 until m) { val yy = p.ys[i].toDouble(); val xx = p.xs[i].toDouble(); sy += yy; sx += xx; syy += yy * yy; sxy += xx * yy }
            val den = m * syy - sy * sy
            if (abs(den) < 1e-6) null else {
                val a = (m * sxy - sx * sy) / den; val b = (sx - a * sy) / m
                Candidate(p, (a * (h - 1) + b).toFloat())
            }
        }
        // Pas de contrôle de pente : dans un virage serré, la ligne droite de notre voie peut monter vers la droite
        val gauches = cand.filter { it.xBas < centre }.sortedByDescending { it.xBas }
        val droites = cand.filter { it.xBas >= centre }.sortedBy { it.xBas }
        fun pts(c: Candidate?): FloatArray? = c?.p?.let { p ->
            val r = FloatArray(2 * p.xs.size)
            for (i in p.xs.indices) { val k = p.xs.size - 1 - i; r[2 * i] = p.xs[k] / l; r[2 * i + 1] = p.ys[k].toFloat() / h }
            r
        }
        val voies = listOf(pts(gauches.getOrNull(1)), pts(gauches.getOrNull(0)), pts(droites.getOrNull(0)), pts(droites.getOrNull(1)))
        return Resultat(voies, bords(sortie, l, h, haut))
    }

    /** Bords de la chaussée qui nous porte, du bas vers `haut`. Un bord collé au cadre n'est pas un bord : sauté. */
    private fun bords(sortie: FloatArray, l: Int, h: Int, haut: Int): List<FloatArray?> {
        val g = ArrayList<Float>(); val d = ArrayList<Float>()
        var c = l / 2
        var y = h - 1
        while (y >= haut) {
            val base = y * l
            if (sortie[base + c] <= 0f) {                             // perdu : la chaussée la plus proche sur la rangée
                var k = 1
                while (k < l / 4 && (c - k < 0 || sortie[base + c - k] <= 0f) && (c + k >= l || sortie[base + c + k] <= 0f)) k++
                if (k >= l / 4) break
                c = if (c - k >= 0 && sortie[base + c - k] > 0f) c - k else c + k
            }
            var a = c; while (a > 0 && sortie[base + a - 1] > 0f) a--
            var b = c; while (b < l - 1 && sortie[base + b + 1] > 0f) b++
            if (b - a < 6) break
            val yn = y.toFloat() / h
            if (a > 1) { g += a.toFloat() / l; g += yn }
            if (b < l - 2) { d += b.toFloat() / l; d += yn }
            c = (a + b) / 2
            y -= 2 * PAS
        }
        fun inverse(v: ArrayList<Float>): FloatArray? {
            if (v.size < 8) return null
            val n = v.size / 2
            return FloatArray(v.size) { i -> v[2 * (n - 1 - i / 2) + i % 2] }   // du loin vers le près, comme les voies
        }
        return listOf(inverse(g), inverse(d))
    }

    private const val PAS = 2
}
