package fr.zelo.mesure

import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import android.os.PowerManager
import android.os.SystemClock
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Enregistre chaque seconde ce que le plan de test demande (docs/produit/vision/test-pixel9a.md) :
 * cadence, temps d'inférence, état thermique, batterie. Écrit un CSV, et en mode fichier un det.json
 * au format du prototype sur ordinateur, pour comparer les deux dans la même page.
 */
class Journal(private val ctx: Context, acceleration: Acceleration, mode: String) {

    private val power = ctx.getSystemService(PowerManager::class.java)
    private val debut = System.nanoTime()
    private val dossier = File(ctx.getExternalFilesDir(null), "mesures").apply { mkdirs() }
    private val nom = "mesure-" + SimpleDateFormat("yyyyMMdd-HHmmss", Locale.ROOT).format(Date()) +
        "-" + acceleration.name.lowercase() + "-" + mode
    val csv = File(dossier, "$nom.csv")
    val json = File(dossier, "$nom.json")
    private val sortie = csv.bufferedWriter().apply {
        write("t_s,images_par_s,inference_p50_ms,inference_p95_ms,prep_ms,post_ms,etat_thermique,marge_thermique,batterie_pct,batterie_c,en_charge,voie_ms," +
            "luminosite,contraste,nettete,lignes_pct,visibilite,gps_precision_m,memoire_points,memoire_relue_pct,memoire_ecart_p95_cm," +
            "plafond_images_s,basse_lumiere,meteo_code,meteo_visibilite_m,meteo_libelles,route_voies,route_classe,route_age_s\n")
    }

    // Fenêtre de la seconde en cours, puis toute la session
    private val fenetre = ArrayList<Double>()
    private var prep = 0.0
    private var post = 0.0
    private var voie = 0.0
    private val cadences = ArrayList<Int>()
    private val inferences = ArrayList<Double>()
    private var pireThermique = 0
    private var batterieDebut = -1
    private var batterieFin = -1

    // Mode fichier : détections image par image, pour det.json
    private val images = JSONArray()
    var camera: Camera? = null
    /** Dernier état de visibilité, écrit avec la seconde en cours. */
    @Volatile var visibilite: Visibilite.Etat? = null
    // Mémoire de la route, sur la seconde en cours
    private var memImages = 0
    private var memRelues = 0
    private val memEcarts = ArrayList<Double>()
    private var memPoints = -1
    private var gpsPrecision = -1f
    var fps = 0.0
    /** Marge thermique lue à la dernière seconde (NaN si Android ne la donne pas). */
    @Volatile var marge = Float.NaN; private set
    /** Plafond de cadence en vigueur (0 : aucun), et état de Low Light Boost : "", non_supporte, refuse, inactif, actif. */
    @Volatile var plafond = 0
    @Volatile var basseLumiere = ""
    /** Météo et route d'après le serveur, si une adresse est réglée. */
    @Volatile var serveur: Serveur? = null

    /** Dernière seconde, pour l'affichage. */
    @Volatile var resume = Resume(); private set

    @Synchronized fun image(d: Detecteur, msVoie: Double, objets: List<Objet>?, lignes: List<DoubleArray?>?) {
        fenetre += d.msInference
        prep += d.msPrep
        post += d.msPost
        voie += msVoie
        if (objets != null) images.put(JSONObject()
            .put("o", JSONArray().apply { objets.forEach { put(enJson(it)) } })
            .put("l", JSONArray().apply { (lignes ?: listOf(null, null)).forEach { put(if (it == null) JSONObject.NULL else JSONArray().apply { it.forEach { c -> put(arrondi(c, 5)) } }) } }))
    }

    /** Mémoire de la route pour cette image : [relue] null si rien à relire ou pas de position. */
    @Synchronized fun memoire(relue: MemoireRoute.Relue?, points: Int, precision: Float) {
        memImages++; memPoints = points; gpsPrecision = precision
        if (relue != null) { memEcarts += relue.ecart; if (relue.ok) memRelues++ }
    }

    /** Appelé chaque seconde. */
    @Synchronized fun seconde() {
        val t = (System.nanoTime() - debut) / 1e9
        val n = fenetre.size
        val tri = fenetre.sorted()
        val p50 = centile(tri, .5)
        val p95 = centile(tri, .95)
        val thermique = power.currentThermalStatus
        val marge = power.getThermalHeadroom(0).also { this.marge = it }
        val b = ctx.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val niveau = b?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val temp = (b?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) ?: 0) / 10.0
        val charge = (b?.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) ?: 0) != 0
        val v = visibilite
        val ecart = if (memEcarts.isEmpty()) -1.0 else centile(memEcarts.sorted(), .95)
        val relue = if (memImages > 0) memRelues.toDouble() / memImages else 0.0
        sortie.write(String.format(Locale.ROOT, "%.0f,%d,%.1f,%.1f,%.1f,%.1f,%d,%.2f,%d,%.1f,%d,%.1f,%.1f,%.1f,%.1f,%.0f,%s,%.1f,%d,%.0f,%s,%d,%s,",
            t, n, p50, p95, if (n > 0) prep / n else 0.0, if (n > 0) post / n else 0.0, thermique, marge, niveau, temp, if (charge) 1 else 0, if (n > 0) voie / n else 0.0,
            v?.luminosite ?: 0.0, v?.contraste ?: 0.0, v?.nettete ?: 0.0, (v?.lignes ?: 0.0) * 100, v?.niveau?.name?.lowercase() ?: "",
            gpsPrecision, memPoints, relue * 100, if (ecart < 0) "" else String.format(Locale.ROOT, "%.0f", ecart * 100), plafond, basseLumiere))
        sortie.write(colonnesServeur(serveur?.meteo, serveur?.route, SystemClock.elapsedRealtime()) + "\n")
        if (n > 0) cadences += n
        inferences += fenetre
        pireThermique = maxOf(pireThermique, thermique)
        if (batterieDebut < 0) batterieDebut = niveau
        batterieFin = niveau
        resume = Resume(n, p50, p95, if (n > 0) prep / n else 0.0, if (n > 0) post / n else 0.0, thermique, temp, niveau, charge, t, if (n > 0) voie / n else 0.0, v,
            memPoints, relue, ecart, plafond, basseLumiere)
        fenetre.clear(); prep = 0.0; post = 0.0; voie = 0.0
        memImages = 0; memRelues = 0; memEcarts.clear()
    }

    /** Ferme les fichiers et renvoie le bilan de la session. */
    @Synchronized fun fermer(): String {
        val t = (System.nanoTime() - debut) / 1e9
        val bilan = String.format(Locale.FRANCE,
            "Durée %.0f min · cadence médiane %d images/s · inférence p95 %.0f ms · pire état thermique : %s · batterie %+d %% (%+.0f %%/h)",
            t / 60, cadences.sorted().getOrElse(cadences.size / 2) { 0 }, centile(inferences.sorted(), .95),
            THERMIQUE.getOrElse(pireThermique) { "?" }, batterieFin - batterieDebut, (batterieFin - batterieDebut) * 3600 / maxOf(t, 1.0))
        sortie.write("# $bilan\n")
        sortie.close()
        if (images.length() > 0) {
            val c = camera ?: Camera.UDACITY
            json.writeText(JSONObject()
                .put("fps", fps)
                .put("camera", JSONObject().put("F", c.f).put("H", c.h).put("yHorizon", c.yHorizon).put("xFuite", c.xFuite).put("w", c.l).put("h", c.haut))
                .put("frames", images).toString())
        }
        return bilan
    }

    private fun enJson(o: Objet): JSONArray {
        val c = camera ?: Camera.UDACITY
        val sol = if (o.classe == "feu" || o.classe == "stop") null else c.sol((o.x1 + o.x2) / 2, o.y2, o.classe)
        return JSONArray().put(o.id).put(o.classe).put(arrondi(o.conf.toDouble(), 2))
            .put(JSONArray().put(arrondi(o.x1.toDouble(), 4)).put(arrondi(o.y1.toDouble(), 4)).put(arrondi(o.x2.toDouble(), 4)).put(arrondi(o.y2.toDouble(), 4)))
            .put(if (sol == null) JSONObject.NULL else JSONArray().put(arrondi(sol.first, 2)).put(arrondi(sol.second, 2)))
    }

    class Resume(
        val images: Int = 0, val p50: Double = 0.0, val p95: Double = 0.0, val prep: Double = 0.0, val post: Double = 0.0,
        val thermique: Int = 0, val tempBatterie: Double = 0.0, val batterie: Int = -1, val enCharge: Boolean = false, val t: Double = 0.0,
        val voie: Double = 0.0, val visibilite: Visibilite.Etat? = null,
        val memoirePoints: Int = -1, val memoireRelue: Double = 0.0, val memoireEcart: Double = -1.0,
        val plafond: Int = 0, val basseLumiere: String = "",
    )

    companion object {
        val THERMIQUE = listOf("aucun", "léger", "modéré", "sévère", "critique", "urgence", "arrêt")
        fun centile(tri: List<Double>, p: Double) = if (tri.isEmpty()) 0.0 else tri[((tri.size - 1) * p).toInt()]
        /** Les six colonnes du serveur, vides quand il n'a rien dit. Libellés séparés par « | ». */
        fun colonnesServeur(m: Serveur.Meteo?, r: Serveur.Route?, maintenant: Long): String = listOf(
            m?.code?.toString() ?: "", m?.visibiliteM?.toString() ?: "", m?.libelles?.joinToString("|") ?: "",
            r?.voies?.toString() ?: "", r?.classe ?: "", r?.let { ((maintenant - it.t) / 1000).toString() } ?: "",
        ).joinToString(",")
        fun arrondi(v: Double, d: Int): Double { val m = Math.pow(10.0, d.toDouble()); return Math.round(v * m) / m }
    }
}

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

    /**
     * Ligne au sol x(z) = a·z² + b·z + c d'après des points (x, y) normalisés dans l'image (un bord de route, par
     * exemple), par moindres carrés ; null s'il y a trop peu de points entre 4 et 50 m ou si la courbe est absurde.
     */
    fun auSol(pts: FloatArray): DoubleArray? {
        val s = DoubleArray(5); val t = DoubleArray(3); var n = 0
        for (i in 0 until pts.size / 2) {
            val dy = pts[2 * i + 1] * haut - yHorizon
            if (dy <= 2) continue
            val z = f * h / dy
            if (z < 4 || z > 50) continue
            val x = (pts[2 * i] * l - xFuite) * z / f
            var zp = 1.0
            for (j in 0..4) { s[j] += zp; if (j < 3) t[j] += x * zp; zp *= z }
            n++
        }
        if (n < 5) return null
        // Système 3 × 3 des équations normales, par la règle de Cramer
        val a = arrayOf(doubleArrayOf(s[4], s[3], s[2]), doubleArrayOf(s[3], s[2], s[1]), doubleArrayOf(s[2], s[1], s[0]))
        fun det(m: Array<DoubleArray>) = m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0])
        val d = det(a)
        if (Math.abs(d) < 1e-9) return null
        val p = DoubleArray(3) { k -> det(Array(3) { r -> DoubleArray(3) { c -> if (c == k) t[2 - r] else a[r][c] } }) / d }
        return if (Math.abs(p[0]) < 0.01 && Math.abs(p[1]) < 1.0) p else null
    }

    companion object {
        val UDACITY = Camera(1150.0, 1.18, 428.0, 610.0, 1280.0, 720.0, 668.0)
        private val DEMI_LONGUEUR = mapOf("voiture" to 2.3, "camion" to 4.0, "bus" to 5.0, "moto" to 1.0, "velo" to 0.9, "pieton" to 0.2)
    }
}
