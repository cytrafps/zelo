package app.zelo.auto

import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.res.Configuration
import androidx.car.app.CarAppService
import androidx.car.app.Screen
import androidx.car.app.Session
import androidx.car.app.validation.HostValidator

/** Point d'entrée Android Auto. Prototype (#392) : la session s'ouvre sur l'essai du guidage, pas sur les lieux autour. */
class ZeloCarAppService : CarAppService() {
  override fun onCreate() {
    super.onCreate()
    // Zelo affiché dans la voiture : la déconnexion qui suivra dira où la voiture est garée.
    CarWatch.start(this)
  }

  override fun createHostValidator(): HostValidator =
    if (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0) {
      // En développement : l'unité de test d'Android Auto (DHU) n'est pas signée par Google.
      HostValidator.ALLOW_ALL_HOSTS_VALIDATOR
    } else {
      HostValidator.Builder(applicationContext)
        .addAllowedHosts(R.array.zelo_car_hosts)
        .build()
    }

  override fun onCreateSession(): Session = object : Session() {
    override fun onCreateScreen(intent: Intent): Screen = EssaiScreen(carContext)

    // Passage du jour à la nuit : la carte change de style.
    override fun onCarConfigurationChanged(newConfiguration: Configuration) {
      Guidage.ecouteur?.invoke()
    }
  }
}
