package expo.modules.editorengine.gl

/*
 * Named colour filters ("looks") as 3x3 colour matrices + offset.
 * We use matrices instead of .cube LUT files: they are tiny, need no assets, and run in the
 * same shader for preview and export. The result is packed as a column-major mat4 for GLSL.
 */
object ColorFilters {
  val names = listOf(
    "none", "vivid", "warm", "cool", "mono", "vintage", "cinematic",
    "fade", "noir", "sweet", "sunset", "emerald", "drama",
  )

  private val identity = floatArrayOf(1f, 0f, 0f, 0f, 1f, 0f, 0f, 0f, 1f)
  private const val LR = 0.299f
  private const val LG = 0.587f
  private const val LB = 0.114f

  private class Look(val m: FloatArray, val o: FloatArray)

  private fun sat(s: Float): FloatArray {
    val a = 1 - s
    return floatArrayOf(
      a * LR + s, a * LG, a * LB,
      a * LR, a * LG + s, a * LB,
      a * LR, a * LG, a * LB + s,
    )
  }

  private fun diag(r: Float, g: Float, b: Float) = floatArrayOf(r, 0f, 0f, 0f, g, 0f, 0f, 0f, b)

  private fun mul(a: FloatArray, b: FloatArray): FloatArray {
    val r = FloatArray(9)
    for (i in 0..2) for (j in 0..2) {
      var s = 0f
      for (k in 0..2) s += a[i * 3 + k] * b[k * 3 + j]
      r[i * 3 + j] = s
    }
    return r
  }

  private fun look(name: String): Look = when (name) {
    "vivid" -> Look(mul(diag(1.05f, 1.05f, 1.05f), sat(1.4f)), floatArrayOf(-0.02f, -0.02f, -0.02f))
    "warm" -> Look(diag(1.08f, 1.02f, 0.88f), floatArrayOf(0.03f, 0.01f, 0f))
    "cool" -> Look(diag(0.9f, 1.0f, 1.1f), floatArrayOf(0f, 0.01f, 0.03f))
    "mono" -> Look(sat(0f), floatArrayOf(0f, 0f, 0f))
    "vintage" -> {
      val sepia = floatArrayOf(0.393f, 0.769f, 0.189f, 0.349f, 0.686f, 0.168f, 0.272f, 0.534f, 0.131f)
      Look(FloatArray(9) { identity[it] * 0.4f + sepia[it] * 0.6f }, floatArrayOf(0.04f, 0.03f, 0.02f))
    }
    "cinematic" -> Look(mul(diag(1.1f, 1.0f, 0.92f), sat(1.1f)), floatArrayOf(-0.03f, 0.0f, 0.06f))
    "fade" -> Look(mul(diag(0.85f, 0.85f, 0.85f), sat(0.75f)), floatArrayOf(0.09f, 0.09f, 0.1f))
    "noir" -> Look(FloatArray(9) { sat(0f)[it] * 1.45f }, floatArrayOf(-0.2f, -0.2f, -0.2f))
    "sweet" -> Look(mul(diag(1.06f, 0.96f, 1.03f), sat(1.1f)), floatArrayOf(0.05f, 0.02f, 0.05f))
    "sunset" -> Look(mul(diag(1.15f, 1.0f, 0.82f), sat(1.15f)), floatArrayOf(0.04f, 0.0f, 0.0f))
    "emerald" -> Look(mul(diag(0.9f, 1.08f, 0.96f), sat(1.1f)), floatArrayOf(0f, 0.01f, 0f))
    "drama" -> Look(mul(diag(1.3f, 1.3f, 1.3f), sat(1.2f)), floatArrayOf(-0.15f, -0.15f, -0.15f))
    else -> Look(identity, floatArrayOf(0f, 0f, 0f))
  }

  /** Column-major 4x4 matrix: rgb' = M * rgb + offset, blended with identity by [strength]. */
  fun matrix(name: String, strength: Float): FloatArray {
    val l = look(name)
    val s = strength.coerceIn(0f, 1f)
    val m = FloatArray(9) { identity[it] * (1 - s) + l.m[it] * s }
    val o = FloatArray(3) { l.o[it] * s }
    // GLSL mat4 is column-major: column j holds m[row][j].
    return floatArrayOf(
      m[0], m[3], m[6], 0f,
      m[1], m[4], m[7], 0f,
      m[2], m[5], m[8], 0f,
      o[0], o[1], o[2], 1f,
    )
  }
}
