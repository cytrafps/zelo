package app.zelo.auto

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class RappelTest {
  private val t = 1_800_000_000_000L

  @Test fun desactiveParDefautRienNePart() = assertFalse(Rappel.aMontrer(false, 0, t))

  @Test fun premierArretOuApresUnDepart() = assertTrue(Rappel.aMontrer(true, 0, t))

  @Test fun uneSeuleFoisParArret() {
    assertFalse(Rappel.aMontrer(true, t - 5_000, t))
    assertFalse(Rappel.aMontrer(true, t - Rappel.MEME_ARRET_MS + 1, t))
    assertTrue(Rappel.aMontrer(true, t - Rappel.MEME_ARRET_MS, t))
  }
}
