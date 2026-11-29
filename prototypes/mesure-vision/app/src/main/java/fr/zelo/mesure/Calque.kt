package fr.zelo.mesure

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.view.View

/** Dessine les boîtes par-dessus l'image, cadrée comme l'aperçu (centrée, sans rognage). */
class Calque(ctx: Context) : View(ctx) {
    private var objets: List<Objet> = emptyList()
    private var lignes: List<DoubleArray?> = emptyList()
    private var cam: Camera? = null
    private val chemin = android.graphics.Path()
    private val ligne = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 3 * resources.displayMetrics.density; color = 0xFF81C995.toInt() }
    private var ratio = 16f / 9f
    private val d = resources.displayMetrics.density
    private val trait = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 2 * d }
    private val texte = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE; textSize = 12 * d }
    private val fond = Paint().apply { color = 0x99000000.toInt() }

    fun montrer(o: List<Objet>, largeur: Int, hauteur: Int, v: List<DoubleArray?> = emptyList(), c: Camera? = null) {
        objets = o
        lignes = v
        cam = c
        ratio = largeur.toFloat() / hauteur
        invalidate()
    }

    override fun onDraw(c2: Canvas) {
        var l = width.toFloat(); var h = l / ratio
        if (h > height) { h = height.toFloat(); l = h * ratio }
        val ox = (width - l) / 2; val oy = (height - h) / 2
        // Lignes de la voie reprojetées dans l'image : y = horizon + F·H/Z, x = fuite + X·F/Z (coordonnées normalisées)
        cam?.let { c ->
            for (p in lignes) {
                if (p == null) continue
                chemin.reset()
                var z = 6.0
                while (z <= 45.0) {
                    val xn = (c.xFuite + Voie.eval(p, z) * c.f / z) / c.l
                    val yn = (c.yHorizon + c.f * c.h / z) / c.haut
                    val px = (ox + xn * l).toFloat(); val py = (oy + yn * h).toFloat()
                    if (z == 6.0) chemin.moveTo(px, py) else chemin.lineTo(px, py)
                    z += 1.0
                }
                c2.drawPath(chemin, ligne)
            }
        }
        for (o in objets) {
            trait.color = if (o.classe == "pieton" || o.classe == "velo") PIETON else VEHICULE
            val x1 = ox + o.x1 * l; val y1 = oy + o.y1 * h
            c2.drawRect(x1, y1, ox + o.x2 * l, oy + o.y2 * h, trait)
            val etiquette = "${o.classe} ${o.id}"
            val lt = texte.measureText(etiquette)
            c2.drawRect(x1, y1 - 16 * d, x1 + lt + 8 * d, y1, fond)
            c2.drawText(etiquette, x1 + 4 * d, y1 - 4 * d, texte)
        }
    }

    private companion object {
        const val VEHICULE = 0xFF8AB4F8.toInt()
        const val PIETON = 0xFFFDD663.toInt()
    }
}
