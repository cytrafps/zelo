package app.zelo.vision

/**
 * Suivi minimal d'une image à l'autre : chaque objet reprend l'identifiant de la piste de même classe
 * qu'il recouvre le plus. Suffisant pour mesurer le coût du suivi ; l'app finale prendra ByteTrack.
 */
class Suivi {
    private class Piste(var objet: Objet, val id: Int, var manquee: Int = 0)

    private val pistes = ArrayList<Piste>()
    private var suivant = 1

    fun associer(objets: List<Objet>) {
        val libres = pistes.toMutableList()
        for (o in objets) {
            val p = libres.filter { it.objet.classe == o.classe }
                .maxByOrNull { Detecteur.iou(it.objet, o) }
                ?.takeIf { Detecteur.iou(it.objet, o) > 0.3f }
            if (p != null) {
                libres -= p
                p.objet = o; p.manquee = 0; o.id = p.id
            } else {
                o.id = suivant++
                pistes += Piste(o, o.id)
            }
        }
        for (p in libres) p.manquee++
        pistes.removeAll { it.manquee > 8 }
    }

    fun vider() { pistes.clear(); suivant = 1 }
}
