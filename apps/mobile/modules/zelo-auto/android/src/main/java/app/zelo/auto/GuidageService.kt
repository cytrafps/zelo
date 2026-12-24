package app.zelo.auto

import android.Manifest
import android.annotation.SuppressLint
import android.app.Notification
import android.app.Service
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationChannelCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.ServiceCompat

/**
 * Service au premier plan du guidage dans la voiture : une position par seconde, téléphone verrouillé.
 * En conduite simulée (exigence NF-7 de Google), la voiture suit le tracé à vitesse constante.
 */
internal class GuidageService : Service(), LocationListener {
  private val main = Handler(Looper.getMainLooper())
  private var simule = false
  private var lance = false

  /** Mètres parcourus en conduite simulée. */
  private var parcouru = 0.0

  private val pas = object : Runnable {
    override fun run() {
      if (Guidage.trace.isNotEmpty()) {
        Guidage.position(surLeTrace(Guidage.trace, parcouru))
        parcouru += SIMULATION_MS
      }
      main.postDelayed(this, 1000)
    }
  }

  override fun onBind(intent: Intent?): IBinder? = null

  @SuppressLint("MissingPermission") // vérifiée ci-dessous
  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    simule = intent?.getBooleanExtra(SIMULE, false) == true
    try {
      ServiceCompat.startForeground(this, ID, notification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
      if (simule) {
        lancer(DEPART_LAT, DEPART_LON)
        main.post(pas)
      } else if (checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
        getSystemService(LocationManager::class.java).requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000L, 0f, this, Looper.getMainLooper())
      } else {
        Guidage.poserMessage("Localisation à autoriser dans Zelo, sur le téléphone")
      }
    } catch (e: RuntimeException) {
      // Passage au premier plan ou position refusés, app fermée : c'est justement ce que le prototype cherche à savoir.
      Mesures.echec("service", e)
      Guidage.poserMessage("Guidage refusé par Android")
      stopSelf()
    }
    return START_NOT_STICKY
  }

  override fun onDestroy() {
    main.removeCallbacks(pas)
    getSystemService(LocationManager::class.java).removeUpdates(this)
  }

  override fun onLocationChanged(location: Location) {
    lancer(location.latitude, location.longitude)
    Guidage.position(location)
  }

  // Android 9 et avant les appellent encore.
  override fun onProviderEnabled(provider: String) = Unit
  override fun onProviderDisabled(provider: String) = Unit

  private fun lancer(lat: Double, lon: Double) {
    if (lance) return
    lance = true
    Guidage.lancerMoteur(this, lat, lon)
  }

  private fun notification(): Notification {
    NotificationManagerCompat.from(this).createNotificationChannel(
      NotificationChannelCompat.Builder(CANAL, NotificationManagerCompat.IMPORTANCE_LOW).setName("Guidage dans la voiture").build(),
    )
    return NotificationCompat.Builder(this, CANAL)
      .setSmallIcon(R.drawable.auto_tout_droit)
      .setContentTitle("Guidage Zelo en cours")
      .setCategory(NotificationCompat.CATEGORY_NAVIGATION)
      .setOngoing(true)
      .build()
  }

  companion object {
    const val SIMULE = "simule"
    private const val CANAL = "guidage-voiture"
    private const val ID = 4720

    /** Conduite simulée : 72 km/h, depuis la gare de Reims. */
    private const val SIMULATION_MS = 20.0
    private const val DEPART_LAT = 49.2591
    private const val DEPART_LON = 4.0245

    /** Position à `metres` du départ, avec son cap ; la fin du tracé au-delà. */
    private fun surLeTrace(t: List<Double>, metres: Double): Location {
      val a = Location("simulation")
      val b = Location("simulation")
      var reste = metres
      for (i in 0 until t.size / 2 - 1) {
        a.longitude = t[2 * i]
        a.latitude = t[2 * i + 1]
        b.longitude = t[2 * i + 2]
        b.latitude = t[2 * i + 3]
        val d = a.distanceTo(b)
        if (reste <= d || i == t.size / 2 - 2) {
          val k = if (d > 0) (reste / d).coerceAtMost(1.0) else 0.0
          return Location("simulation").apply {
            latitude = a.latitude + (b.latitude - a.latitude) * k
            longitude = a.longitude + (b.longitude - a.longitude) * k
            bearing = (a.bearingTo(b) + 360) % 360
            speed = SIMULATION_MS.toFloat()
            accuracy = 5f
          }
        }
        reste -= d
      }
      return a
    }
  }
}
