@file:Suppress("PackageDirectoryMismatch", "unused")

package androidx.compose.ui.graphics

class Color(val value: Long) {
    companion object {
        val White = Color(0xFFFFFFFF)
        val Gray = Color(0xFF888888)
        val Yellow = Color(0xFFFFFF00)
    }

    override fun toString(): String = "Color(0x" + value.toString(16) + ")"
}

fun Color(color: Int): Color = Color(color.toLong() and 0xFFFFFFFFL)
