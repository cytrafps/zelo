package app.zelo.auto

import android.app.KeyguardManager
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import kotlin.math.max
import kotlin.math.min

/**
 * Les réponses du prototype (ADR 0037), écrites toutes les 10 s : `adb logcat -s ZeloProto`.
 * Le moteur démarre-t-il app fermée et téléphone verrouillé, et tient-il ? La carte reste-t-elle fluide ?
 */
internal object Mesures {
  private const val TAG = "ZeloProto"
  private const val PERIODE_MS = 10_000L
  private val main = Handler(Looper.getMainLooper())
  private var context: Context? = null

  /** Le service a pu passer au premier plan : sans cela, Android peut couper le guidage. */
  var premierPlan = false

  private var debut = 0L
  private var demande = 0L
  private var froid = false
  private var pretMs = -1L
  private var premiereVueMs = -1L
  private var positions = 0
  private var vues = 0
  private var dernierePosition = 0L
  private var derniereVue = 0L
  private var trouPosition = 0L
  private var trouVue = 0L
  private var reponseMax = 0L
  private var reponses = 0L
  private var images = 0.0
  private var mesuresImages = 0
  private var imagesMin = Double.MAX_VALUE

  /** Changé par l'écran : MapLibre dessine sur une surface à lui, ou dans une texture. */
  var rendu = "surface"
    set(v) {
      field = v
      razImages()
    }

  private val ligne = object : Runnable {
    override fun run() {
      Log.i(TAG, resume())
      main.postDelayed(this, PERIODE_MS)
    }
  }

  fun debut(c: Context) {
    context = c.applicationContext
    debut = SystemClock.elapsedRealtime()
    premierPlan = false
    pretMs = -1
    premiereVueMs = -1
    positions = 0
    vues = 0
    dernierePosition = 0
    derniereVue = 0
    trouPosition = 0
    trouVue = 0
    reponseMax = 0
    reponses = 0
    razImages()
    Log.i(TAG, "départ, téléphone ${verrou()}")
    main.postDelayed(ligne, PERIODE_MS)
  }

  fun moteurDemande(aFroid: Boolean) {
    froid = aFroid
    demande = SystemClock.elapsedRealtime()
  }

  fun moteurPret() {
    if (pretMs < 0) pretMs = SystemClock.elapsedRealtime() - demande
  }

  fun position() {
    val t = SystemClock.elapsedRealtime()
    if (dernierePosition > 0) trouPosition = max(trouPosition, t - dernierePosition)
    dernierePosition = t
    positions++
  }

  fun vue(v: Vue) {
    val t = SystemClock.elapsedRealtime()
    if (premiereVueMs < 0) premiereVueMs = t - demande
    if (derniereVue > 0) trouVue = max(trouVue, t - derniereVue)
    derniereVue = t
    vues++
    val r = t - v.at.toLong()
    reponses += r
    reponseMax = max(reponseMax, r)
  }

  fun images(parSeconde: Double) {
    images += parSeconde
    mesuresImages++
    imagesMin = min(imagesMin, parSeconde)
  }

  private fun razImages() {
    images = 0.0
    mesuresImages = 0
    imagesMin = Double.MAX_VALUE
  }

  fun echec(ou: String, e: Exception) {
    Log.e(TAG, "échec $ou, téléphone ${verrou()}", e)
  }

  fun fin() {
    main.removeCallbacks(ligne)
    Log.i(TAG, "FIN ${resume()}")
  }

  private fun resume(): String {
    val s = (SystemClock.elapsedRealtime() - debut) / 1000
    val carte = if (mesuresImages > 0) "carte ${(images / mesuresImages).toInt()} images/s, min ${imagesMin.toInt()} ($rendu)" else "carte immobile ($rendu)"
    return "$s s, service ${if (premierPlan) "au premier plan" else "refusé au premier plan"}, moteur ${if (froid) "à froid" else "à chaud"} $pretMs ms, première vue $premiereVueMs ms, " +
      "$positions positions (trou $trouPosition ms), $vues vues (trou $trouVue ms), " +
      "réponse ${if (vues > 0) reponses / vues else 0} ms, max $reponseMax, $carte, téléphone ${verrou()}"
  }

  private fun verrou() =
    if (context?.getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == true) "verrouillé" else "déverrouillé"
}
