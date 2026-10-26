@file:Suppress("PackageDirectoryMismatch", "unused")

package androidx.compose.ui.util

// Verbatim from androidx.compose.ui.util.MathHelpers.
fun lerp(start: Float, stop: Float, fraction: Float): Float {
    return (1 - fraction) * start + fraction * stop
}

inline fun <T> List<T>.fastForEach(action: (T) -> Unit) {
    for (i in indices) action(get(i))
}
