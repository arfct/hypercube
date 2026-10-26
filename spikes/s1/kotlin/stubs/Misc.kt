@file:Suppress("PackageDirectoryMismatch", "unused")

package kotlinx.coroutines

fun interface DisposableHandle {
    fun dispose()
}
