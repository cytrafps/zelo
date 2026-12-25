package app.zelo.auto

import android.graphics.Color
import androidx.car.app.AppManager
import androidx.car.app.CarContext
import androidx.car.app.Screen
import androidx.car.app.model.Action
import androidx.car.app.model.ActionStrip
import androidx.car.app.model.CarColor
import androidx.car.app.model.CarIcon
import androidx.car.app.model.DateTimeWithZone
import androidx.car.app.model.Distance
import androidx.car.app.model.MessageTemplate
import androidx.car.app.model.Template
import androidx.car.app.navigation.NavigationManager
import androidx.car.app.navigation.NavigationManagerCallback
import androidx.car.app.navigation.model.Destination
import androidx.car.app.navigation.model.Maneuver
import androidx.car.app.navigation.model.MessageInfo
import androidx.car.app.navigation.model.NavigationTemplate
import androidx.car.app.navigation.model.RoutingInfo
import androidx.car.app.navigation.model.Step
import androidx.car.app.navigation.model.TravelEstimate
import androidx.car.app.navigation.model.Trip
import androidx.core.graphics.drawable.IconCompat
import androidx.lifecycle.DefaultLifecycleObserver
import androidx.lifecycle.LifecycleOwner
import java.util.TimeZone

/** Premier écran du prototype : deux façons de le mettre à l'épreuve. */
internal class EssaiScreen(car: CarContext) : Screen(car) {
  override fun onGetTemplate(): Template =
    MessageTemplate.Builder("Prototype du guidage. Destination : gare de Bazancourt.")
      .setTitle("Zelo")
      .setHeaderAction(Action.APP_ICON)
      .addAction(partir("Trajet réel", simule = false))
      .addAction(partir("Conduite simulée", simule = true))
      .build()

  private fun partir(titre: String, simule: Boolean) =
    Action.Builder().setTitle(titre).setOnClickListener { screenManager.push(GuidageScreen(carContext, simule)) }.build()
}

/** Le guidage : la carte est à Zelo, les cartes et les boutons à Android Auto. */
internal class GuidageScreen(car: CarContext, private val simule: Boolean) : Screen(car) {
  private val carte = CarteVoiture(car)
  private val navigation = car.getCarService(NavigationManager::class.java)

  init {
    lifecycle.addObserver(object : DefaultLifecycleObserver {
      override fun onCreate(owner: LifecycleOwner) {
        carContext.getCarService(AppManager::class.java).setSurfaceCallback(carte)
        navigation.setNavigationManagerCallback(object : NavigationManagerCallback {
          // Une autre app guide : tout s'arrête, voix comprise (NF-5).
          override fun onStopNavigation() = termine()
        })
        navigation.navigationStarted()
        Guidage.ecouteur = ::nouvelleVue
        Guidage.demarrer(carContext, simule)
      }

      override fun onDestroy(owner: LifecycleOwner) {
        Guidage.ecouteur = null
        Guidage.arreter(carContext)
        navigation.navigationEnded()
        navigation.clearNavigationManagerCallback()
        carContext.getCarService(AppManager::class.java).setSurfaceCallback(null)
        carte.ferme()
      }
    })
  }

  private fun termine() {
    if (screenManager.top === this) screenManager.pop() else screenManager.remove(this)
  }

  private fun nouvelleVue() {
    carte.rafraichit()
    Guidage.vue?.let { v ->
      if (v.arrive) Guidage.arreter(carContext)
      val duree = arrivee(v.reste, v.duree)
      navigation.updateTrip(
        Trip.Builder()
          .addStep(etape(v.type, v.sortie, v.texte), arrivee(v.dans, v.duree * v.dans / v.reste.coerceAtLeast(1.0)))
          .addDestination(Destination.Builder().setName(DESTINATION).build(), duree)
          .build(),
      )
    }
    invalidate()
  }

  override fun onGetTemplate(): Template {
    val v = Guidage.vue
    val message = Guidage.message
    val template = NavigationTemplate.Builder()
      .setBackgroundColor(CarColor.createCustom(FOND, FOND))
      .setActionStrip(
        ActionStrip.Builder()
          .addAction(Action.Builder().setTitle(Mesures.rendu).setOnClickListener { carte.changeRendu(); invalidate() }.build())
          .addAction(Action.Builder().setIcon(icone(R.drawable.auto_fermer)).setOnClickListener(::termine).build())
          .build(),
      )
    when {
      message != null -> template.setNavigationInfo(MessageInfo.Builder(message).build())
      v == null -> template.setNavigationInfo(RoutingInfo.Builder().setLoading(true).build())
      v.arrive -> template.setNavigationInfo(MessageInfo.Builder("Arrivée").setText(DESTINATION).build())
      else -> {
        val info = RoutingInfo.Builder().setCurrentStep(etape(v.type, v.sortie, v.texte), distance(v.dans))
        v.puis?.let { info.setNextStep(etape(it.type, it.sortie, it.texte)) }
        template.setNavigationInfo(info.build()).setDestinationTravelEstimate(arrivee(v.reste, v.duree))
      }
    }
    return template.build()
  }

  private fun etape(type: Int, sortie: Int?, texte: String): Step {
    val (manoeuvre, dessin) = manoeuvre(type)
    val m = Maneuver.Builder(manoeuvre).setIcon(icone(dessin))
    if (manoeuvre == Maneuver.TYPE_ROUNDABOUT_ENTER_AND_EXIT_CCW) m.setRoundaboutExitNumber(sortie ?: 1)
    return Step.Builder(texte).setManeuver(m.build()).build()
  }

  /** Types de Valhalla vers ceux d'Android Auto, avec le dessin à montrer. */
  private fun manoeuvre(type: Int): Pair<Int, Int> = when (type) {
    in 4..6 -> Maneuver.TYPE_DESTINATION to R.drawable.auto_arrivee
    9 -> Maneuver.TYPE_TURN_SLIGHT_RIGHT to R.drawable.auto_fourche_droite
    10 -> Maneuver.TYPE_TURN_NORMAL_RIGHT to R.drawable.auto_droite
    11 -> Maneuver.TYPE_TURN_SHARP_RIGHT to R.drawable.auto_droite
    12 -> Maneuver.TYPE_U_TURN_RIGHT to R.drawable.auto_demi_tour
    13 -> Maneuver.TYPE_U_TURN_LEFT to R.drawable.auto_demi_tour
    14 -> Maneuver.TYPE_TURN_SHARP_LEFT to R.drawable.auto_gauche
    15 -> Maneuver.TYPE_TURN_NORMAL_LEFT to R.drawable.auto_gauche
    16 -> Maneuver.TYPE_TURN_SLIGHT_LEFT to R.drawable.auto_fourche_gauche
    18, 20 -> Maneuver.TYPE_OFF_RAMP_NORMAL_RIGHT to R.drawable.auto_fourche_droite
    19, 21 -> Maneuver.TYPE_OFF_RAMP_NORMAL_LEFT to R.drawable.auto_fourche_gauche
    23 -> Maneuver.TYPE_KEEP_RIGHT to R.drawable.auto_fourche_droite
    24 -> Maneuver.TYPE_KEEP_LEFT to R.drawable.auto_fourche_gauche
    26, 27 -> Maneuver.TYPE_ROUNDABOUT_ENTER_AND_EXIT_CCW to R.drawable.auto_rond_point
    else -> Maneuver.TYPE_STRAIGHT to R.drawable.auto_tout_droit
  }

  private fun icone(id: Int) = CarIcon.Builder(IconCompat.createWithResource(carContext, id)).build()

  private fun arrivee(metres: Double, secondes: Double) =
    TravelEstimate.Builder(distance(metres), DateTimeWithZone.create(System.currentTimeMillis() + (secondes * 1000).toLong(), TimeZone.getDefault()))
      .setRemainingTimeSeconds(secondes.toLong().coerceAtLeast(0))
      .build()

  /** Mêmes arrondis que sur le téléphone : à la dizaine de mètres, puis au dixième de kilomètre. */
  private fun distance(m: Double): Distance =
    if (m < 995) Distance.create((m / 10).toLong() * 10.0, Distance.UNIT_METERS) else Distance.create(m / 1000, if (m < 10_000) Distance.UNIT_KILOMETERS_P1 else Distance.UNIT_KILOMETERS)

  private companion object {
    const val DESTINATION = "Gare de Bazancourt"
    val FOND = Color.parseColor("#16191F")
  }
}
