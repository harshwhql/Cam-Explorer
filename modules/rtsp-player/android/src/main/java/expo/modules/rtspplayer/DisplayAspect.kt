package expo.modules.rtspplayer

import kotlin.math.abs

/** Width/height a decoded CCTV frame should be displayed at. */
object DisplayAspect {
  private const val HALF_WIDTH_16_9 = 8f / 9f

  fun of(width: Int, height: Int, pixelAspect: Float): Float {
    if (width <= 0 || height <= 0) return 0f
    val raw = width.toFloat() / height
    // "N" modes on CCTV recorders — 960×1080 (1080N), 640×720 (720N), 1280×1440 (4M-N) — are
    // half-width encodes of a 16:9 picture, but the stream claims square pixels.
    if (abs(raw - HALF_WIDTH_16_9) < 0.01f && (pixelAspect !in 0.8f..1.5f || abs(pixelAspect - 1f) < 0.01f)) {
      return 16f / 9f
    }
    // Encoders also signal bogus pixel aspect ratios (e.g. 1:2 on a 1080p stream): only honour sane ones.
    val par = if (pixelAspect in 0.8f..1.5f) pixelAspect else 1f
    return raw * par
  }
}
