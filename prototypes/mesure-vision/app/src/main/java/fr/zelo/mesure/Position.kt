package fr.zelo.mesure

import android.annotation.SuppressLint
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Looper
import kotlin.math.cos
import kotlin.math.sin

/**
 * Position de la voiture pour la mémoire de la route : le GPS du téléphone, une mesure par seconde, prolongée
 * entre deux mesures avec la vitesse et le cap. Le cap vient du déplacement mesuré par le GPS, pas de la
 * boussole : il reste cohérent avec la trajectoire. À l'arrêt ou au pas, le cap n'a pas de sens : pas de pose.
 */
class Position(private val gps: LocationManager) : LocationListener {

    @Volatile private var derniere: Location? = null
    @Volatile private var t0 = 0L

    @SuppressLint("MissingPermission")   // vérifiée par l'appelant
    fun demarrer() = gps.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000L, 0f, this, Looper.getMainLooper())

    fun arreter() { gps.removeUpdates(this); derniere = null; synchronized(points) { points.clear() } }

    // Derniers points sûrs, pour recaler la voiture sur la carte (Serveur) ; écrits sur le fil principal
    private val points = ArrayDeque<Location>()

    override fun onLocationChanged(l: Location) {
        derniere = l; t0 = l.elapsedRealtimeNanos
        if (l.accuracy <= PRECISION_MAX && l.speed >= VITESSE_MIN) synchronized(points) {
            points.addLast(l)
            if (points.size > TRACE_MAX) points.removeFirst()
        }
    }

    /** Points sûrs des [TRACE_S] dernières secondes avant [t] (elapsedRealtimeNanos), le plus récent en dernier : (lat, lon). */
    fun trace(t: Long): List<Pair<Double, Double>> = synchronized(points) {
        points.filter { (t - it.elapsedRealtimeNanos) / 1e9 <= TRACE_S }.map { it.latitude to it.longitude }
    }

    /** Dernier point connu, même à l'arrêt : (lat, lon). */
    fun dernier(): Pair<Double, Double>? = derniere?.let { it.latitude to it.longitude }

    /** Pose à l'instant [t] (horloge elapsedRealtimeNanos), ou null si le GPS est absent, imprécis ou à l'arrêt. */
    fun pose(t: Long): MemoireRoute.Pose? {
        val l = derniere ?: return null
        val dt = (t - t0) / 1e9
        if (dt !in -0.5..2.5 || !l.hasBearing() || !l.hasSpeed() || l.speed < VITESSE_MIN || l.accuracy > PRECISION_MAX) return null
        val (x, y) = MemoireRoute.plan(l.latitude, l.longitude)
        val cap = Math.toRadians(l.bearing.toDouble())
        val d = l.speed * dt
        return MemoireRoute.Pose(x + d * sin(cap), y + d * cos(cap), cap)
    }

    /** Précision du dernier point, en m, pour le journal. */
    val precision: Float get() = derniere?.accuracy ?: -1f

    companion object {
        const val VITESSE_MIN = 4f       // m/s, environ 15 km/h
        const val PRECISION_MAX = 15f    // m
        const val TRACE_MAX = 10         // points, un par seconde
        const val TRACE_S = 15.0         // au-delà, la voiture s'est arrêtée ou a perdu le GPS
    }
}
