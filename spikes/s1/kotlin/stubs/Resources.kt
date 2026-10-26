@file:Suppress("PackageDirectoryMismatch", "unused")

package android.content.res

class Resources(private val arrays: Map<Int, Array<String>>) {
    fun getStringArray(id: Int): Array<String> =
        arrays[id] ?: throw IllegalArgumentException("no string array $id")
}
