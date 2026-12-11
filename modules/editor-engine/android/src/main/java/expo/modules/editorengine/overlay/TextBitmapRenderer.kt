package expo.modules.editorengine.overlay

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.net.Uri
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import expo.modules.editorengine.model.TextClip
import kotlin.math.ceil
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * Draws a text / caption / sticker item into a Bitmap with Android's Canvas.
 * The same bitmap is used by the preview and the export, so both look identical.
 * Sizes in the JSON are for a 1080px-wide canvas; [pxScale] = real canvas width / 1080.
 */
class TextBitmapRenderer(private val context: Context, private val canvasWidth: Int) {
  private val pxScale = canvasWidth / 1080f
  private val typefaces = HashMap<String, Typeface>()

  fun typeface(font: String): Typeface = typefaces.getOrPut(font) {
    try {
      Typeface.createFromAsset(context.assets, "fonts/$font.ttf")
    } catch (_: Exception) {
      Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
    }
  }

  fun render(item: TextClip, visibleChars: Int = Int.MAX_VALUE): Bitmap {
    item.image?.let { uri -> renderImage(uri, item)?.let { return it } }
    val s = item.style
    val full = if (s.uppercase) item.text.uppercase() else item.text
    val text = if (visibleChars >= full.length) full else full.substring(0, visibleChars.coerceAtLeast(0))
    val paint = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
      typeface = typeface(s.font)
      textSize = s.size * pxScale
      color = safeColor(s.color, Color.WHITE)
    }
    val maxWidth = (canvasWidth * 0.86f).roundToInt()
    // Measure with the FULL text so typewriter frames keep the same box size.
    val measureLayout = layout(full.ifEmpty { " " }, paint, maxWidth, s.align)
    val textW = (0 until measureLayout.lineCount).maxOfOrNull { measureLayout.getLineWidth(it) } ?: 0f
    val textH = measureLayout.height.toFloat()
    val pad = if (s.box != null) s.boxPadding * pxScale else 0f
    val stroke = s.strokeWidth * pxScale
    val shadowPad = if (s.shadow) 18f * pxScale else 0f
    val margin = stroke + shadowPad + 4f
    val w = ceil(textW + pad * 2 + margin * 2).toInt().coerceAtLeast(2)
    val h = ceil(textH + pad * 1.4f + margin * 2).toInt().coerceAtLeast(2)
    val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
    val c = Canvas(bmp)

    s.box?.let { box ->
      val boxPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = safeColor(box, Color.BLACK) }
      if (s.shadow) boxPaint.setShadowLayer(14f * pxScale, 0f, 6f * pxScale, 0x66000000)
      val r = s.boxRadius * pxScale
      c.drawRoundRect(RectF(margin, margin, w - margin, h - margin), r, r, boxPaint)
    }

    val drawLayout = layout(text.ifEmpty { " " }, paint, max(1, textW.roundToInt() + 2), s.align)
    c.save()
    c.translate(margin + pad - 1f, margin + pad * 0.7f)
    if (stroke > 0f && s.strokeColor != null) {
      val sp = TextPaint(paint).apply {
        style = Paint.Style.STROKE
        strokeWidth = stroke * 2
        strokeJoin = Paint.Join.ROUND
        color = safeColor(s.strokeColor, Color.BLACK)
      }
      layout(text.ifEmpty { " " }, sp, max(1, textW.roundToInt() + 2), s.align).draw(c)
    }
    if (s.shadow && s.box == null) paint.setShadowLayer(12f * pxScale, 0f, 5f * pxScale, 0xAA000000.toInt())
    drawLayout.draw(c)
    c.restore()
    return bmp
  }

  private fun renderImage(uri: String, item: TextClip): Bitmap? = try {
    val src = context.contentResolver.openInputStream(Uri.parse(uri))?.use { BitmapFactory.decodeStream(it) }
    src?.let {
      val target = item.style.size * 4f * pxScale
      val k = target / max(it.width, it.height)
      Bitmap.createScaledBitmap(it, max(1, (it.width * k).roundToInt()), max(1, (it.height * k).roundToInt()), true)
    }
  } catch (_: Exception) {
    null
  }

  private fun layout(text: String, paint: TextPaint, width: Int, align: String): StaticLayout {
    val a = when (align) {
      "left" -> Layout.Alignment.ALIGN_NORMAL
      "right" -> Layout.Alignment.ALIGN_OPPOSITE
      else -> Layout.Alignment.ALIGN_CENTER
    }
    return StaticLayout.Builder.obtain(text, 0, text.length, paint, width)
      .setAlignment(a)
      .setLineSpacing(0f, 1.05f)
      .setIncludePad(true)
      .build()
  }

  companion object {
    fun safeColor(hex: String?, fallback: Int): Int = try {
      if (hex == null) fallback else Color.parseColor(hex)
    } catch (_: Exception) {
      fallback
    }
  }
}
