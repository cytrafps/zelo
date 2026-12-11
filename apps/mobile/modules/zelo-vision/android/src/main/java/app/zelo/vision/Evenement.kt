package app.zelo.vision

import java.nio.ByteBuffer
import java.security.PrivateKey
import java.security.Signature
import kotlin.math.roundToInt
import kotlin.math.roundToLong

/**
 * Événement anonyme et signé que la caméra envoie à la carte (#125, docs/securite/evenement-signe.md) :
 * 114 octets, lus et vérifiés côté API par `internal/evenement`. Le format est le même octet pour octet ;
 * `EvenementTest` le vérifie contre le vecteur de test publié.
 */
object Evenement {
    const val TAILLE = 114
    private const val VERSION: Byte = 1
    private val DOMAINE = "zelo-evenement-v1".toByteArray(Charsets.US_ASCII)

    /** Ce que la caméra peut partager. Jamais la police ni un radar (ADR 0003). */
    enum class Type(val code: Byte) { TRAVAUX(1), PLACE_LIBRE(2), BORNE_BLOQUEE(3), OBSTACLE(4) }

    /**
     * Construit et signe un événement avec la clé du jour (Ed25519). [clePublique] : les 32 octets
     * bruts de la clé publique, envoyés tels quels pour que le serveur vérifie la signature.
     * [cap] en degrés, ou null à l'arrêt.
     */
    fun signer(
        type: Type, confiance: Float, secondesUnix: Long, lat: Double, lon: Double, cap: Int?,
        clePrivee: PrivateKey, clePublique: ByteArray,
    ): ByteArray {
        require(clePublique.size == 32) { "clé publique Ed25519 : 32 octets" }
        val b = ByteBuffer.allocate(TAILLE) // gros boutiste par défaut, comme le format
        b.put(VERSION).put(type.code)
        b.put((confiance.coerceIn(0f, 1f) * 255).roundToInt().toByte())
        b.put(0) // réservé
        b.putInt(secondesUnix.toInt())
        // Arrondie au dix-millième de degré (~11 m) : rien de plus précis ne quitte le téléphone.
        b.putInt((lat * 1e4).roundToLong().toInt())
        b.putInt((lon * 1e4).roundToLong().toInt())
        b.putShort((cap?.mod(360) ?: 0xFFFF).toShort())
        b.put(clePublique)
        val signature = Signature.getInstance("Ed25519").run {
            initSign(clePrivee)
            update(DOMAINE)
            update(b.array(), 0, 50)
            sign()
        }
        b.put(signature)
        return b.array()
    }
}
