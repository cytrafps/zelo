package app.zelo.auto

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.os.Build

/**
 * Consigne vocale du guidage : la musique (Spotify, radio) baisse le temps de la phrase, puis
 * reprend. expo-speech ne demande pas le focus audio : sans lui, la voix passe sous la musique.
 */
internal object Voix {
  private var demande: AudioFocusRequest? = null

  fun baisser(context: Context) {
    if (demande != null || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val audio = context.getSystemService(AudioManager::class.java) ?: return
    val d = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
      .setAudioAttributes(
        AudioAttributes.Builder()
          .setUsage(AudioAttributes.USAGE_ASSISTANCE_NAVIGATION_GUIDANCE)
          .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
          .build(),
      )
      .build()
    if (audio.requestAudioFocus(d) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED) demande = d
  }

  fun rendre(context: Context) {
    val d = demande ?: return
    demande = null
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      context.getSystemService(AudioManager::class.java)?.abandonAudioFocusRequest(d)
    }
  }
}
