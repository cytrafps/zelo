package fr.zelo.mesure

import android.os.SystemClock
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import kotlin.math.abs

/**
 * Ce que le serveur Zelo sait du point où roule la voiture, pour l'écrire à côté de ce que voit la caméra :
 * le temps qu'il fait (`GET /v1/conditions`, #140) et la route d'après la carte (`POST /v1/road`, #141).
 *
 * Seulement si une adresse est réglée : sans elle, aucune position ne quitte le téléphone. Le serveur ne garde
 * ni l'une ni l'autre. La météo part arrondie à 0,01° (environ 1 km), le serveur la cherche par maille de 2 km.
 */
class Serveur(adresse: String, private val position: Position) {

    class Meteo(val code: Int, val visibiliteM: Int?, val libelles: List<String>)

    /** Route sous la voiture ; `t` : horloge elapsedRealtime de la réponse, en ms. */
    class Route(val voies: Int, val classe: String, val t: Long)

    private val base = adresse.trim().trimEnd('/')
    private val fil = Executors.newSingleThreadScheduledExecutor()
    private var derniereMeteo = 0L
    private var lieuMeteo: Pair<Double, Double>? = null

    @Volatile var meteo: Meteo? = null; private set
    @Volatile var route: Route? = null; private set
    /** Dernier échec, pour l'écran ; null quand tout répond. */
    @Volatile var erreur: String? = null; private set

    fun demarrer() { fil.scheduleWithFixedDelay({ runCatching { tour() }.onFailure { erreur = "injoignable" } }, 0, PERIODE_S, TimeUnit.SECONDS) }

    fun arreter() { fil.shutdownNow() }

    private fun tour() {
        val trace = position.trace(SystemClock.elapsedRealtimeNanos())
        if (trace.size >= 2) {
            val (code, corps) = appel("/v1/road", corpsRoute(trace))
            when (code) {
                200 -> { route = lireRoute(corps, SystemClock.elapsedRealtime()); erreur = null }
                422 -> { route = null; erreur = "hors de la carte" }
                else -> erreur = "route : HTTP $code"
            }
        }
        val ici = trace.lastOrNull() ?: position.dernier() ?: return
        val loin = lieuMeteo?.let { abs(it.first - ici.first) > 0.02 || abs(it.second - ici.second) > 0.03 } ?: true
        if (loin || SystemClock.elapsedRealtime() - derniereMeteo > METEO_MS) {
            val (code, corps) = appel(String.format(Locale.ROOT, "/v1/conditions?at=%.2f,%.2f", ici.first, ici.second), null)
            if (code == 200) { meteo = lireMeteo(corps); derniereMeteo = SystemClock.elapsedRealtime(); lieuMeteo = ici }
            else erreur = "météo : HTTP $code"
        }
    }

    /** GET si [corps] est null, sinon POST JSON. Renvoie le code HTTP et le corps. */
    private fun appel(chemin: String, corps: String?): Pair<Int, String> {
        val c = URL(base + chemin).openConnection() as HttpURLConnection
        try {
            c.connectTimeout = 3000; c.readTimeout = 4000
            c.setRequestProperty("User-Agent", "ZeloMesure (+https://github.com/cytrafps/zelo)")
            if (corps != null) {
                c.requestMethod = "POST"; c.doOutput = true
                c.setRequestProperty("Content-Type", "application/json")
                c.outputStream.use { it.write(corps.toByteArray()) }
            }
            val code = c.responseCode
            val texte = (if (code < 400) c.inputStream else c.errorStream)?.bufferedReader()?.use { it.readText() } ?: ""
            return code to texte
        } finally { c.disconnect() }
    }

    companion object {
        const val PERIODE_S = 5L                 // /v1/road : 20 appels puis 1 par seconde et par IP côté serveur
        const val METEO_MS = 5 * 60_000L         // le serveur garde la météo 15 min par maille de 2 km

        fun corpsRoute(trace: List<Pair<Double, Double>>): String = JSONObject().put("points", JSONArray().apply {
            trace.forEach { (lat, lon) -> put(JSONObject().put("lat", lat).put("lon", lon)) }
        }).toString()

        fun lireRoute(json: String, t: Long): Route {
            val o = JSONObject(json)
            return Route(o.optInt("lanes", 0), o.optString("class", ""), t)
        }

        /** null si le serveur n'a pas de météo au point (hors zone, Open-Meteo muet). */
        fun lireMeteo(json: String): Meteo? {
            val c = JSONObject(json).optJSONObject("conditions") ?: return null
            val l = c.optJSONArray("labels")
            return Meteo(
                c.optInt("weatherCode", -1),
                if (c.isNull("visibilityM")) null else c.getDouble("visibilityM").toInt(),
                List(l?.length() ?: 0) { l!!.getString(it) },
            )
        }
    }
}
