package fr.zelo.mesure

import android.graphics.Bitmap
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Lignes de la voie, suivies d'une image à l'autre.
 *
 * 1. **Marquages** : un pixel est candidat s'il est plus clair que ses deux voisins situés à une fois et demie
 *    la largeur attendue d'une ligne (15 cm projetés sur cette rangée), ou nettement plus jaune qu'eux.
 *    Ce filtre « chapeau » ignore les grandes zones claires (ciel, carrosseries, reflets) et tient
 *    quand le contraste baisse : nuit, ombre, écran filmé.
 * 2. **Projection au sol** (caméra sténopé, sol plat), puis rattachement à un côté : près de la ligne de
 *    l'image précédente si elle existe, sinon autour du pic d'un histogramme latéral.
 * 3. **Ajustement** d'un polynôme X(Z) = a·Z² + b·Z + c par côté, en trois passes qui écartent les points
 *    aberrants, puis contrôles : courbure et cap plausibles, points répartis en profondeur, largeur de voie
 *    entre 2,5 et 4,6 m, lignes parallèles, pas de saut par rapport à l'image précédente.
 * 4. **Lissage** : moyenne glissante des coefficients ; une ligne perdue est gardée 8 images au plus.
 * 5. **Auto-réglage** sur route droite : le point où les deux lignes se rejoignent donne l'horizon et le
 *    point de fuite, et la largeur standard d'une voie (3,5 m) donne la hauteur de la caméra.
 */
class Voie(initiale: Camera, private val autoReglage: Boolean = true) {

    /** Réglage courant, affiné au fil des images quand l'auto-réglage est actif. */
    @Volatile var camera = initiale; private set

    private var pixels = IntArray(0)
    private var lum = IntArray(0)
    private var jaune = IntArray(0)
    private var xs = FloatArray(0); private var zs = FloatArray(0)
    private var pxs = FloatArray(0); private var pys = FloatArray(0)
    private var cotes = ByteArray(0)

    private val lisse = arrayOfNulls<DoubleArray>(2)
    private val age = IntArray(2)
    private var largeur = 3.5

    /** Durée du dernier appel, en millisecondes. */
    var ms = 0.0; private set

    /** [gauche, droite], chacun [a, b, c] ou null. */
    fun lignes(image: Bitmap): List<DoubleArray?> {
        val t0 = System.nanoTime()
        val n = image.width * image.height
        if (pixels.size < n) pixels = IntArray(n)
        image.getPixels(pixels, 0, image.width, 0, 0, image.width, image.height)
        val res = depuisImage(pixels, image.width, image.height)
        ms = (System.nanoTime() - t0) / 1e6
        return res
    }

    /** Remplace le réglage (réglage du support fait par l'utilisateur) et oublie les lignes suivies. */
    fun fixer(c: Camera) { camera = c; vider() }

    /** Oublie les lignes suivies (nouvelle séquence, nouvelle vidéo). */
    fun vider() { lisse.fill(null); age.fill(0); largeur = 3.5 }

    /** Cœur du calcul, sans dépendance à Android : `px` contient l'image entière, en ARGB. */
    fun depuisImage(px: IntArray, l: Int, h: Int): List<DoubleArray?> {
        val c = camera
        val e = l / c.l
        val f = c.f * e; val yH = c.yHorizon * e; val xF = c.xFuite * e; val ht = c.h
        val y0 = max((yH + 0.03 * h).toInt() + 1, 0)
        val y1 = min((c.yCapot * e).toInt(), h)
        if (y1 - y0 < 10) return garder()
        val taille = (y1 - y0) * l
        if (xs.size < taille / 4) {
            val m = taille / 4
            xs = FloatArray(m); zs = FloatArray(m); pxs = FloatArray(m); pys = FloatArray(m); cotes = ByteArray(m)
        }
        if (lum.size < l) { lum = IntArray(l); jaune = IntArray(l) }

        // 1-2. Candidats, projetés au sol
        var k = 0
        for (y in y0 until y1) {
            val z = f * ht / (y - yH)
            if (z < Z_MIN || z > Z_MAX) continue
            val base = y * l
            var somme = 0
            for (x in 0 until l) {
                val p = px[base + x]
                val r = p shr 16 and 255; val g = p shr 8 and 255; val b = p and 255
                val v = (77 * r + 150 * g + 29 * b) shr 8
                lum[x] = v; somme += v
                jaune[x] = max(0, (r + g) / 2 - b)
            }
            val seuil = max(10, somme / l / 7)                       // environ 14 % de la luminance moyenne de la rangée
            val d = (1.5 * LARGEUR_MARQUAGE * f / z).roundToInt().coerceIn(2, l / 8)
            val pente = z / f
            val largeMax = 2 * d + 2                                   // une ligne, pas une zone claire
            // Un point par marquage et par rangée : le milieu de chaque suite de pixels candidats
            var debut = -1
            for (x in d..l - d) {
                val candidat = x < l - d && (lum[x] - max(lum[x - d], lum[x + d]) > seuil ||
                    jaune[x] > 35 && jaune[x] - max(jaune[x - d], jaune[x + d]) > 25)
                if (candidat) { if (debut < 0) debut = x; continue }
                if (debut >= 0 && x - debut <= largeMax && k < xs.size) {
                    val xc = (debut + x - 1) / 2.0
                    xs[k] = ((xc - xF) * pente).toFloat(); zs[k] = z.toFloat(); pxs[k] = xc.toFloat(); pys[k] = y.toFloat(); k++
                }
                debut = -1
            }
        }
        return suivre(k, l, h, e)
    }

    /**
     * Même chose à partir d'un masque de segmentation (modèle TwinLiteNet) : `masque[y·l + x] > 0` sur les marquages.
     * Le modèle reconnaît les lignes par leur forme et leur contexte, pas seulement leur contraste : il tient en ville,
     * à l'ombre et sur un écran filmé. On garde le milieu de chaque trait par rangée, puis le même suivi.
     */
    fun depuisMasque(masque: FloatArray, l: Int, h: Int): List<DoubleArray?> {
        val c = camera
        val e = l / c.l
        val f = c.f * e; val yH = c.yHorizon * e; val xF = c.xFuite * e; val ht = c.h
        val y0 = max((yH + 0.03 * h).toInt() + 1, 0)
        val y1 = min((c.yCapot * e).toInt(), h)
        if (y1 - y0 < 10) return garder()
        val taille = (y1 - y0) * l
        if (xs.size < taille / 4) {
            val m = taille / 4
            xs = FloatArray(m); zs = FloatArray(m); pxs = FloatArray(m); pys = FloatArray(m); cotes = ByteArray(m)
        }
        var k = 0
        for (y in y0 until y1) {
            val z = f * ht / (y - yH)
            if (z < Z_MIN || z > Z_MAX) continue
            val base = y * l
            val pente = z / f
            val largeMax = (4 * LARGEUR_MARQUAGE * f / z).roundToInt() + 4
            var debut = -1
            for (x in 0..l) {
                if (x < l && masque[base + x] > 0f) { if (debut < 0) debut = x; continue }
                if (debut >= 0 && x - debut <= largeMax && k < xs.size) {
                    val xc = (debut + x - 1) / 2.0
                    xs[k] = ((xc - xF) * pente).toFloat(); zs[k] = z.toFloat(); pxs[k] = xc.toFloat(); pys[k] = y.toFloat(); k++
                }
                debut = -1
            }
        }
        return suivre(k, l, h, e)
    }

    /** Rattachement, ajustement, contrôles, lissage et auto-réglage, communs aux deux sources de points. */
    /**
     * Lignes déjà séparées par le modèle (ligne gauche et ligne droite de notre voie), en points (x, y) normalisés
     * dans une image `l` × `h`. Pas de rattachement à deviner : on projette au sol, puis mêmes contrôles et lissage.
     */
    fun depuisVoies(gauche: FloatArray?, droite: FloatArray?, l: Int, h: Int): List<DoubleArray?> {
        val c = camera
        val e = l / c.l
        val f = c.f * e; val yH = c.yHorizon * e; val xF = c.xFuite * e; val ht = c.h
        val yMax = c.yCapot * e
        val n = ((gauche?.size ?: 0) + (droite?.size ?: 0)) / 2
        if (xs.size < n) { xs = FloatArray(n); zs = FloatArray(n); pxs = FloatArray(n); pys = FloatArray(n); cotes = ByteArray(n) }
        var k = 0
        for ((s, pts) in listOf(gauche, droite).withIndex()) {
            if (pts == null) continue
            for (i in 0 until pts.size / 2) {
                val x = pts[2 * i] * l; val y = pts[2 * i + 1] * h
                if (y > yMax) continue
                // Hors de la plage au sol (réglage faux, horizon trop bas) : le point sert quand même à l'auto-réglage,
                // qui travaille dans l'image, mais pas à l'ajustement au sol
                val z = if (y - yH < 1) Double.NaN else f * ht / (y - yH)
                val auSol = z in Z_MIN..Z_MAX
                xs[k] = if (auSol) ((x - xF) * z / f).toFloat() else Float.NaN; zs[k] = if (auSol) z.toFloat() else Float.NaN
                pxs[k] = x; pys[k] = y; cotes[k] = s.toByte(); k++
            }
        }
        return ajuster(k, l, h, e, MIN_POINTS_MODELE, ECART_REGLAGE_MODELE, MIN_POINTS_MODELE + 3)
    }

    private fun suivre(k: Int, l: Int, h: Int, e: Double): List<DoubleArray?> {
        // Rattachement à un côté : autour de la ligne précédente, sinon autour du pic de l'histogramme
        val centres = DoubleArray(2) { Double.NaN }
        for (s in 0..1) if (lisse[s] == null) centres[s] = pic(k, if (s == 0) -1 else 1)
        for (i in 0 until k) {
            val x = xs[i].toDouble(); val z = zs[i].toDouble()
            var cote: Byte = -1
            for (s in 0..1) {
                val prev = lisse[s]
                val ok = if (prev != null) abs(x - eval(prev, z)) < 0.45 + 0.015 * z
                         else !centres[s].isNaN() && abs(x - centres[s]) < 0.5
                if (ok) { cote = s.toByte(); break }
            }
            cotes[i] = cote
        }
        return ajuster(k, l, h, e, max(12, (40 * e).toInt()))          // un point par rangée : quelques dizaines de rangées
    }

    /** Ajustement, contrôles et lissage des points déjà rattachés à un côté (`cotes`). */
    private fun ajuster(k: Int, l: Int, h: Int, e: Double, minPts: Int, ecartReglage: Double = 1.5, minReglage: Int = 20): List<DoubleArray?> {
        // 3. Ajustement et contrôles par côté
        val nouv = arrayOfNulls<DoubleArray>(2)
        val nb = IntArray(2)
        for (s in 0..1) {
            var p = moindresCarres(k, s, null) ?: continue
            repeat(2) { p = moindresCarres(k, s, p, 0.3) ?: p }
            val (n, zMin, zMax) = etendue(k, s, p)
            if (n < minPts || zMax - zMin < 8) continue
            if (abs(p[0]) > 0.003 || abs(p[1]) > 0.35 || abs(p[2]) < 0.3 || abs(p[2]) > 3.2) continue
            if ((s == 0) != (p[2] < 0)) continue                    // la ligne gauche reste à gauche
            val prev = lisse[s]
            if (prev != null && age[s] < 4 && abs(eval(p, 10.0) - eval(prev, 10.0)) > 0.6) continue
            nouv[s] = p; nb[s] = n
        }
        val g = nouv[0]; val d = nouv[1]
        if (g != null && d != null) {
            val w = eval(d, 10.0) - eval(g, 10.0)
            val paralleles = abs(g[1] - d[1]) < 0.12 && abs(g[0] - d[0]) < 0.0015
            if (w !in 2.5..4.6 || !paralleles) {
                // Incohérentes : on garde la mieux appuyée
                if (nb[0] >= nb[1]) nouv[1] = null else nouv[0] = null
            } else largeur += 0.1 * (w - largeur)
        }
        // L'auto-réglage s'appuie sur l'image, pas sur la projection : il démarre même quand le réglage est faux
        if (autoReglage) regler(k, l, h, e, ecartReglage, minReglage)

        // 4. Lissage temporel
        for (s in 0..1) {
            val p = nouv[s]
            val prev = lisse[s]
            if (p != null) {
                lisse[s] = if (prev == null || age[s] > 0) p else DoubleArray(3) { prev[it] + 0.5 * (p[it] - prev[it]) }
                age[s] = 0
            } else if (prev != null && ++age[s] > GARDE) lisse[s] = null
        }
        return garder()
    }

    private fun garder(): List<DoubleArray?> = listOf(lisse[0]?.copyOf(), lisse[1]?.copyOf())

    /** Abscisse au sol du marquage le plus marqué d'un côté, sur les 20 premiers mètres, ou NaN. */
    private fun pic(k: Int, cote: Int): Double {
        val bacs = IntArray(32)                                      // de 0,4 à 3,6 m, par 10 cm
        for (i in 0 until k) {
            if (zs[i] > 20f) continue
            val a = xs[i] * cote
            if (a < 0.4f || a >= 3.6f) continue
            bacs[((a - 0.4f) * 10).toInt()]++
        }
        var meilleur = -1; var max = 0
        for (b in bacs.indices) {
            val v = bacs[b] + (if (b > 0) bacs[b - 1] else 0) + (if (b < bacs.size - 1) bacs[b + 1] else 0)
            if (v > max) { max = v; meilleur = b }
        }
        return if (max < 8) Double.NaN else cote * (0.45 + meilleur * 0.1)
    }

    private fun etendue(k: Int, s: Int, p: DoubleArray): Triple<Int, Double, Double> {
        var n = 0; var zMin = Double.MAX_VALUE; var zMax = 0.0
        for (i in 0 until k) {
            if (cotes[i].toInt() != s || zs[i].isNaN()) continue
            val z = zs[i].toDouble()
            if (abs(eval(p, z) - xs[i]) >= 0.3) continue
            n++; zMin = min(zMin, z); zMax = max(zMax, z)
        }
        return Triple(n, zMin, zMax)
    }

    /**
     * Auto-réglage, seulement sur route droite : une droite x = m·y + k par côté, ajustée dans l'image sur les
     * points rattachés à ce côté, et vraiment droite (écart moyen sous 1,5 px à 640 de large, 3 px pour les points du modèle). Leur intersection
     * donne l'horizon et le point de fuite ; la largeur en pixels près du capot, avec une voie de 3,5 m, la hauteur.
     */
    private fun regler(k: Int, l: Int, h: Int, e: Double, ecart: Double, minPts: Int) {
        val tol = ecart * l / 640.0
        val dg = droiteImage(k, 0, tol, minPts) ?: return
        val dd = droiteImage(k, 1, tol, minPts) ?: return
        if (dg[0] > -0.2 || dd[0] < 0.2) return                    // gauche penchée vers la droite en montant, et l'inverse
        val yv = (dd[1] - dg[1]) / (dg[0] - dd[0])
        val xv = dg[0] * yv + dg[1]
        if (yv !in 0.2 * h..0.7 * h || xv !in 0.2 * l..0.8 * l) return
        val c = camera
        val yH = c.yHorizon * e + ALPHA * (yv - c.yHorizon * e)
        val xF = c.xFuite * e + ALPHA * (xv - c.xFuite * e)
        val yRef = c.yCapot * e - 0.1 * h                            // une rangée proche, juste au-dessus du capot
        val wPx = (dd[0] * yRef + dd[1]) - (dg[0] * yRef + dg[1])
        var ht = c.h
        if (wPx > 10 && yRef > yH) ht = (c.h + ALPHA * (LARGEUR_VOIE * (yRef - yH) / wPx - c.h)).coerceIn(0.8, 2.2)
        camera = Camera(c.f, ht, yH / e, xF / e, c.l, c.haut, c.yCapot)
    }

    /** Droite x = m·y + k dans l'image, en deux passes ; null si trop peu de points ou si la ligne n'est pas droite. */
    private fun droiteImage(k: Int, s: Int, tol: Double, minPts: Int): DoubleArray? {
        var d: DoubleArray? = null
        repeat(2) { passe ->
            var n = 0; var sy = 0.0; var sx = 0.0; var syy = 0.0; var sxy = 0.0
            for (i in 0 until k) {
                if (cotes[i].toInt() != s) continue
                val y = pys[i].toDouble(); val x = pxs[i].toDouble()
                if (passe == 1 && abs(d!![0] * y + d!![1] - x) > 3 * tol) continue
                n++; sy += y; sx += x; syy += y * y; sxy += x * y
            }
            val den = n * syy - sy * sy
            if (n < minPts || abs(den) < 1e-6) return null
            val m = (n * sxy - sx * sy) / den
            d = doubleArrayOf(m, (sx - m * sy) / n)
        }
        val r = d!!
        var n = 0; var e2 = 0.0
        for (i in 0 until k) {
            if (cotes[i].toInt() != s) continue
            val ecart = r[0] * pys[i] + r[1] - pxs[i]
            if (abs(ecart) > 3 * tol) continue
            n++; e2 += ecart * ecart
        }
        return if (n >= minPts && Math.sqrt(e2 / n) < tol) r else null
    }

    /** Polynôme de degré 2 par les équations normales ; avec `filtre`, ne garde que les points proches de lui. */
    private fun moindresCarres(k: Int, cote: Int, filtre: DoubleArray?, tolerance: Double = 0.3): DoubleArray? {
        val s = DoubleArray(5); val t = DoubleArray(3)
        var n = 0
        for (i in 0 until k) {
            if (cotes[i].toInt() != cote || zs[i].isNaN()) continue
            val x = xs[i].toDouble(); val z = zs[i].toDouble()
            if (filtre != null && abs(eval(filtre, z) - x) >= tolerance) continue
            var zp = 1.0
            for (j in 0..4) { s[j] += zp; if (j < 3) t[j] += x * zp; zp *= z }
            n++
        }
        if (n < 3) return null
        val m = arrayOf(doubleArrayOf(s[4], s[3], s[2], t[2]), doubleArrayOf(s[3], s[2], s[1], t[1]), doubleArrayOf(s[2], s[1], s[0], t[0]))
        for (c in 0 until 3) {
            var piv = c
            for (r in c + 1 until 3) if (abs(m[r][c]) > abs(m[piv][c])) piv = r
            val tmp = m[c]; m[c] = m[piv]; m[piv] = tmp
            if (abs(m[c][c]) < 1e-12) return null
            for (r in 0 until 3) if (r != c) {
                val q = m[r][c] / m[c][c]
                for (j in c until 4) m[r][j] -= q * m[c][j]
            }
        }
        return doubleArrayOf(m[0][3] / m[0][0], m[1][3] / m[1][1], m[2][3] / m[2][2])
    }

    companion object {
        private const val Z_MIN = 5.0
        private const val Z_MAX = 40.0
        private const val LARGEUR_MARQUAGE = 0.15     // m
        private const val GARDE = 8                    // images
        private const val MIN_POINTS_MODELE = 5        // le modèle donne au plus 18 points par ligne
        private const val ECART_REGLAGE_MODELE = 3.0   // px à 640 : ses points tombent sur une grille de 4 px à 800
        private const val ALPHA = 0.05                 // vitesse de l'auto-réglage
        private const val LARGEUR_VOIE = 3.5           // m, voie standard hors agglomération

        fun eval(p: DoubleArray, z: Double) = (p[0] * z + p[1]) * z + p[2]
    }
}
