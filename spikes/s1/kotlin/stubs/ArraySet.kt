@file:Suppress("PackageDirectoryMismatch", "unused")

package androidx.collection

// The real ArraySet iterates in hash order, which for these entities is identity-hash order and
// so differs from run to run. This stub iterates in insertion order; the port does the same. The
// README states when the order matters.
class ArraySet<E>(private val set: LinkedHashSet<E>) : MutableSet<E> by set {
    constructor(capacity: Int = 0) : this(LinkedHashSet<E>())
    constructor(source: Collection<E>) : this(LinkedHashSet<E>(source))
}
