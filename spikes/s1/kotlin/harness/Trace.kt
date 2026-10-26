// Debug trace: per-step entity count and ship state for one seed's autopilot flight.
import com.android_baklava.egg.landroid.Autopilot
import com.android_baklava.egg.landroid.Namer
import com.android_baklava.egg.landroid.Spark
import com.android_baklava.egg.landroid.Universe
import com.android_baklava.egg.landroid.mag

fun trace(resources: android.content.res.Resources, seed: Long) {
    val ua = Universe(Namer(resources), seed)
    ua.initRandom()
    val autopilot = Autopilot(ua.ship, ua)
    ua.ship.autopilot = autopilot
    ua.add(autopilot)
    autopilot.enabled = true
    ua.step(DT_NANOS)
    for (k in 0 until STEPS) {
        ua.step((k + 2) * DT_NANOS)
        val sparks = ua.entities.filterIsInstance<Spark>()
        println("$k ${ua.entities.size} ${autopilot.strategy} ${ua.ship.pos.x} ${ua.ship.pos.y} landing=${ua.ship.landing != null} angle=${ua.ship.angle.toRawBits()} tx=${ua.ship.thrust.x.toRawBits()} ty=${ua.ship.thrust.y.toRawBits()} mag=${ua.ship.thrust.mag().toRawBits()} sparkTtl=${sparks.joinToString(",") { it.fuse.lifetime.toString() }}")
    }
}
