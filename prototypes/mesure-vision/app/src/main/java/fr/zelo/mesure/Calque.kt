package fr.zelo.mesure

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.view.View

/** Dessine les boîtes par-dessus l'image, cadrée comme l'aperçu (centrée, sans rognage). */
class Calque(ctx: Context) : View(ctx) {
    private var objets: List<Objet> = emptyList()
    private var ratio = 16f / 9f
    private val d = resources.displayMetrics.density
    private val trait = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 2 * d }
    private val texte = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE; textSize = 12 * d }
    private val fond = Paint().apply { color = 0x99000000.toInt() }

    fun montrer(o: List<Objet>, largeur: Int, hauteur: Int) {
        objets = o
        ratio = largeur.toFloat() / hauteur
        invalidate()
    }

    override fun onDraw(c: Canvas) {
        var l = width.toFloat(); var h = l / ratio
        if (h > height) { h = height.toFloat(); l = h * ratio }
        val ox = (width - l) / 2; val oy = (height - h) / 2
        for (o in objets) {
            trait.color = if (o.classe == "pieton" || o.classe == "velo") PIETON else VEHICULE
            val x1 = ox + o.x1 * l; val y1 = oy + o.y1 * h
            c.drawRect(x1, y1, ox + o.x2 * l, oy + o.y2 * h, trait)
            val etiquette = "${o.classe} ${o.id}"
            val lt = texte.measureText(etiquette)
            c.drawRect(x1, y1 - 16 * d, x1 + lt + 8 * d, y1, fond)
            c.drawText(etiquette, x1 + 4 * d, y1 - 4 * d, texte)
        }
    }

    private companion object {
        const val VEHICULE = 0xFF8AB4F8.toInt()
        const val PIETON = 0xFFFDD663.toInt()
    }
}
