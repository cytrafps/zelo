package app.zelo.vision

import org.junit.Assert.assertEquals
import org.junit.Test
import java.security.KeyFactory
import java.security.spec.PKCS8EncodedKeySpec

class EvenementTest {
    private fun hex(s: String) = s.chunked(2).map { it.toInt(16).toByte() }.toByteArray()
    private fun ByteArray.hex() = joinToString("") { "%02x".format(it) }

    // Graine du test 1 de la RFC 8032, enveloppée en PKCS#8 pour l'API Java.
    private val graine = hex("9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60")
    private val clePrivee = KeyFactory.getInstance("Ed25519")
        .generatePrivate(PKCS8EncodedKeySpec(hex("302e020100300506032b657004220420") + graine))
    private val clePublique = hex("d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a")

    /** Le vecteur publié dans docs/securite/evenement-signe.md et vérifié en Go (evenement_test.go). */
    @Test fun memeOctetsQueLeServeur() {
        val e = Evenement.signer(
            Evenement.Type.BORNE_BLOQUEE, 0.82f, 1796981400L, 49.25368, 4.02976, 135, clePrivee, clePublique,
        )
        assertEquals(
            "0103d1006b1bc298000783f900009d6a0087" +
                "d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a" +
                "cfd8679b25206debce0f50057b31b591461a8a45bc10c5f76f8c21f0487137c1" +
                "b2aec60b0e0875ba49384a3c58e0ec9fa405f588b183c1fc50efa03c180d5105",
            e.hex(),
        )
    }

    @Test fun capInconnu() {
        val e = Evenement.signer(Evenement.Type.TRAVAUX, 1f, 1796981400L, 49.0, 4.0, null, clePrivee, clePublique)
        assertEquals("ffff", e.copyOfRange(16, 18).hex())
        assertEquals(Evenement.TAILLE, e.size)
    }
}
