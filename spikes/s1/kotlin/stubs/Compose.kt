// Stubs for the androidx types the Landroid sim files import.
// Offset mirrors androidx.compose.ui.geometry.Offset: two Floats behind a top-level factory
// function, equality by raw bits.
@file:Suppress("PackageDirectoryMismatch", "unused")

package androidx.compose.ui.geometry

import kotlin.math.sqrt

class Offset internal constructor(val x: Float, val y: Float, @Suppress("UNUSED_PARAMETER") marker: Unit) {
    companion object {
        val Zero = Offset(0f, 0f)
    }

    fun getDistance(): Float = sqrt(x * x + y * y)

    operator fun unaryMinus(): Offset = Offset(-x, -y)
    operator fun minus(other: Offset): Offset = Offset(x - other.x, y - other.y)
    operator fun plus(other: Offset): Offset = Offset(x + other.x, y + other.y)
    operator fun times(operand: Float): Offset = Offset(x * operand, y * operand)
    operator fun div(operand: Float): Offset = Offset(x / operand, y / operand)

    override fun equals(other: Any?): Boolean =
        other is Offset && x.toRawBits() == other.x.toRawBits() && y.toRawBits() == other.y.toRawBits()

    override fun hashCode(): Int = 31 * x.toRawBits() + y.toRawBits()

    override fun toString(): String = "Offset($x, $y)"
}

fun Offset(x: Float, y: Float): Offset = Offset(x, y, Unit)
