package fr.zelo.mesure

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.view.MotionEvent
import android.view.View
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.sqrt
import kotlin.math.tan

/**
 * Géométrie du support, sans Android : tout est exprimé dans l'image de référence de [Camera] (1280 × 720).
 * La focale vient de l'objectif, l'horizon de l'inclinaison du téléphone : l'utilisateur n'ajuste que le capot.
 */
object Montage {
    const val L = 1280.0
    const val H = 720.0

    /** Focale en pixels pour une image de [largeur] px : l'image 16:9 garde toute la largeur du capteur 4:3. */
    fun focalePx(focaleMm: Double, capteurMm: Double, zoom: Double, largeur: Double = L) = focaleMm * zoom / capteurMm * largeur

    /**
     * Ligne d'horizon, en pixels depuis le haut, d'après la gravité (capteur TYPE_GRAVITY, axes du téléphone, vers le haut).
     * L'objectif arrière regarde vers −z : tangage = asin(−gz/|g|). Objectif baissé vers la route → horizon au-dessus du centre.
     */
    fun horizon(gx: Float, gy: Float, gz: Float, f: Double): Double {
        val n = sqrt((gx * gx + gy * gy + gz * gz).toDouble())
        if (n < 1e-3) return H / 2
        val s = (-gz / n).coerceIn(-0.99, 0.99)
        return H / 2 + f * tan(kotlin.math.asin(s))
    }

    /** Roulis en degrés : écart du haut de l'image à la verticale, quel que soit le sens du paysage. */
    fun roulis(gx: Float, gy: Float): Double {
        val a = Math.toDegrees(atan2(gy.toDouble(), gx.toDouble()))
        val r = ((a % 90) + 90) % 90
        return if (r > 45) r - 90 else r
    }

    fun droit(roulis: Double) = abs(roulis) < 2.0
}

/** Deux lignes à placer sur l'aperçu (cadré comme lui : centré, sans rognage) : l'horizon et le bord du capot. */
class Reglage(ctx: Context) : View(ctx) {
    /** Positions normalisées, de 0 (haut) à 1 (bas). */
    var yHorizon = 0.5
    var yCapot = 0.92
    /** Vrai dès que l'utilisateur a déplacé l'horizon : il ne suit plus l'inclinaison du téléphone. */
    var horizonManuel = false

    private val d = resources.displayMetrics.density
    private val ligneH = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFFA8C7FA.toInt(); strokeWidth = 2 * d }
    private val ligneC = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xCCFFFFFF.toInt(); strokeWidth = 2 * d }
    private val ombre = Paint().apply { color = 0x73000000 }
    private val texte = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFFFFFFFF.toInt(); textSize = 13 * d }
    private var prise = -1                                            // 0 : horizon, 1 : capot

    private fun cadre(): FloatArray {
        var l = width.toFloat(); var h = l * 9 / 16
        if (h > height) { h = height.toFloat(); l = h * 16 / 9 }
        return floatArrayOf((width - l) / 2, (height - h) / 2, l, h)
    }

    override fun onDraw(c: Canvas) {
        val (ox, oy, l, h) = cadre()
        val yh = oy + (yHorizon * h).toFloat(); val yc = oy + (yCapot * h).toFloat()
        c.drawRect(ox, yc, ox + l, oy + h, ombre)
        c.drawLine(ox, yh, ox + l, yh, ligneH)
        c.drawLine(ox, yc, ox + l, yc, ligneC)
        c.drawText("Horizon", ox + 16 * d, yh - 8 * d, texte)
        c.drawText("Capot", ox + 16 * d, yc - 8 * d, texte)
    }

    @SuppressLint("ClickableViewAccessibility")
    override fun onTouchEvent(e: MotionEvent): Boolean {
        val (_, oy, _, h) = cadre()
        val y = ((e.y - oy) / h).toDouble().coerceIn(0.05, 0.99)
        when (e.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                val dh = abs(y - yHorizon) * h; val dc = abs(y - yCapot) * h
                prise = when { minOf(dh, dc) > 40 * d -> -1; dh <= dc -> 0; else -> 1 }
            }
            MotionEvent.ACTION_MOVE -> when (prise) {
                0 -> { yHorizon = y.coerceAtMost(yCapot - 0.1); horizonManuel = true }
                1 -> yCapot = y.coerceAtLeast(yHorizon + 0.1)
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> prise = -1
        }
        invalidate()
        return prise >= 0 || e.actionMasked == MotionEvent.ACTION_DOWN
    }
}
