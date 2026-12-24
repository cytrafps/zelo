package app.zelo.auto

import android.app.Presentation
import android.graphics.Color
import android.graphics.Rect
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.view.Gravity
import android.widget.FrameLayout
import android.widget.ImageView
import androidx.car.app.CarContext
import androidx.car.app.SurfaceCallback
import androidx.car.app.SurfaceContainer
import org.maplibre.android.MapLibre
import org.maplibre.android.camera.CameraPosition
import org.maplibre.android.camera.CameraUpdateFactory
import org.maplibre.android.geometry.LatLng
import org.maplibre.android.maps.MapLibreMap
import org.maplibre.android.maps.MapLibreMapOptions
import org.maplibre.android.maps.MapView
import org.maplibre.android.maps.Style
import org.maplibre.android.style.expressions.Expression.interpolate
import org.maplibre.android.style.expressions.Expression.linear
import org.maplibre.android.style.expressions.Expression.stop
import org.maplibre.android.style.expressions.Expression.zoom
import org.maplibre.android.style.layers.FillExtrusionLayer
import org.maplibre.android.style.layers.LineLayer
import org.maplibre.android.style.layers.Property
import org.maplibre.android.style.layers.PropertyFactory.lineCap
import org.maplibre.android.style.layers.PropertyFactory.lineColor
import org.maplibre.android.style.layers.PropertyFactory.lineJoin
import org.maplibre.android.style.layers.PropertyFactory.lineWidth
import org.maplibre.android.style.sources.GeoJsonSource
import org.maplibre.geojson.LineString
import org.maplibre.geojson.Point

/**
 * La carte de Zelo sur l'écran de la voiture : une MapView posée dans une fenêtre dont l'écran est la
 * surface prêtée par Android Auto. Le style est celui de l'app, transmis par le moteur.
 */
internal class CarteVoiture(private val car: CarContext) : SurfaceCallback {
  private var ecran: VirtualDisplay? = null
  private var fenetre: Presentation? = null
  private var mapView: MapView? = null
  private var map: MapLibreMap? = null
  private var fleche: ImageView? = null
  private var surface: SurfaceContainer? = null
  private var libre = Rect()

  /** Style et tracé déjà posés : on ne les recharge que s'ils changent. */
  private var style: String? = null
  private var trace: List<Double> = emptyList()

  override fun onSurfaceAvailable(container: SurfaceContainer) {
    surface = container
    ouvre()
  }

  override fun onVisibleAreaChanged(visibleArea: Rect) {
    if (visibleArea.isEmpty) return
    libre = Rect(visibleArea)
    placeFleche()
  }

  override fun onSurfaceDestroyed(container: SurfaceContainer) {
    ferme()
    surface = null
  }

  /** L'autre façon de dessiner, pour comparer la fluidité. */
  fun changeRendu() {
    Mesures.rendu = if (Mesures.rendu == "surface") "texture" else "surface"
    ferme()
    ouvre()
  }

  fun ferme() {
    mapView?.run {
      onPause()
      onStop()
      onDestroy()
    }
    mapView = null
    map = null
    style = null
    trace = emptyList()
    fenetre?.dismiss()
    fenetre = null
    ecran?.release()
    ecran = null
  }

  private fun ouvre() {
    val s = surface ?: return
    val sortie = s.surface ?: return
    MapLibre.getInstance(car.applicationContext)
    ecran = car.getSystemService(DisplayManager::class.java)
      .createVirtualDisplay("zelo", s.width, s.height, s.dpi, sortie, DisplayManager.VIRTUAL_DISPLAY_FLAG_OWN_CONTENT_ONLY)
    val f = Presentation(car, ecran!!.display)
    val vue = MapView(f.context, MapLibreMapOptions.createFromAttributes(f.context).textureMode(Mesures.rendu == "texture").compassEnabled(false).logoEnabled(false))
    val image = ImageView(f.context).apply { setImageResource(R.drawable.auto_fleche) }
    f.setContentView(FrameLayout(f.context).apply {
      setBackgroundColor(if (car.isDarkMode) Color.parseColor("#0B0D11") else Color.parseColor("#D9DEE5"))
      addView(vue)
      addView(image, FrameLayout.LayoutParams(dp(74), dp(74), Gravity.TOP or Gravity.START))
    })
    vue.onCreate(null)
    vue.onStart()
    vue.onResume()
    f.show()
    fenetre = f
    mapView = vue
    fleche = image
    placeFleche()
    vue.getMapAsync {
      if (mapView !== vue) return@getMapAsync
      map = it
      it.uiSettings.setAllGesturesEnabled(false)
      it.setOnFpsChangedListener(Mesures::images)
      rafraichit()
    }
  }

  /** Appelé à chaque vue du moteur, et quand la voiture passe du jour à la nuit. */
  fun rafraichit() {
    val m = map ?: return
    val voulu = (if (car.isDarkMode) Guidage.styleSombre else Guidage.styleClair) ?: return
    if (style != voulu) {
      style = voulu
      trace = emptyList()
      m.setStyle(Style.Builder().fromJson(voulu)) {
        if (map !== m) return@setStyle
        poseTrace(it)
        suis(m, duree = 0)
      }
      return
    }
    m.style?.let(::poseTrace)
    suis(m, duree = 1000)
  }

  private fun poseTrace(s: Style) {
    val t = Guidage.trace
    if (t === trace || t.isEmpty()) return
    trace = t
    val ligne = LineString.fromLngLats(t.chunked(2) { Point.fromLngLat(it[0], it[1]) })
    s.getSourceAs<GeoJsonSource>(SOURCE)?.let { return it.setGeoJson(ligne) }
    s.addSource(GeoJsonSource(SOURCE, ligne))
    val sombre = car.isDarkMode
    // Sous les immeubles, comme dans l'app.
    val dessus = s.layers.firstOrNull { it is FillExtrusionLayer }?.id
    listOf(
      trait("trajet-bord", if (sombre) "#0A2A66" else "#083C94", 11f, 34f),
      trait("trajet-trait", if (sombre) "#5C9BFF" else "#1B6EF3", 8f, 27f),
    ).forEach { if (dessus != null) s.addLayerBelow(it, dessus) else s.addLayer(it) }
  }

  private fun trait(id: String, couleur: String, loin: Float, pres: Float) = LineLayer(id, SOURCE).withProperties(
    lineCap(Property.LINE_CAP_ROUND),
    lineJoin(Property.LINE_JOIN_ROUND),
    lineColor(couleur),
    lineWidth(interpolate(linear(), zoom(), stop(12, loin), stop(17, pres))),
  )

  /** La caméra avance d'une position à l'autre en ligne droite : la carte glisse sans à-coups. */
  private fun suis(m: MapLibreMap, duree: Int) {
    val v = Guidage.vue ?: return
    val s = surface ?: return
    val zoom = when {
      (v.vitesse ?: 0) > 90 -> 16.4
      (v.vitesse ?: 0) > 60 -> 16.9
      else -> 17.6
    }
    val (x, y) = ancre(s)
    val vers = CameraUpdateFactory.newCameraPosition(
      CameraPosition.Builder()
        .target(LatLng(v.lat, v.lon))
        .bearing(v.cap)
        .tilt(60.0)
        .zoom(zoom)
        // Le centre de ce qui reste après les marges tombe sur la flèche.
        .padding(max0(2 * x - s.width), max0(2 * y - s.height), max0(s.width - 2 * x), max0(s.height - 2 * y))
        .build(),
    )
    if (duree == 0) m.moveCamera(vers) else m.easeCamera(vers, duree, false)
  }

  /** Où poser la voiture : au milieu de ce que les cartes d'Android Auto laissent libre, vers le bas. */
  private fun ancre(s: SurfaceContainer): Pair<Int, Int> {
    val l = if (libre.isEmpty) Rect(0, 0, s.width, s.height) else libre
    return l.centerX() to l.top + l.height() * 3 / 4
  }

  private fun placeFleche() {
    val s = surface ?: return
    val image = fleche ?: return
    val (x, y) = ancre(s)
    image.translationX = x - dp(37).toFloat()
    image.translationY = y - dp(37).toFloat()
  }

  private fun max0(n: Int) = n.coerceAtLeast(0).toDouble()

  private fun dp(n: Int) = n * (surface?.dpi ?: 160) / 160

  private companion object {
    const val SOURCE = "trajet"
  }
}
