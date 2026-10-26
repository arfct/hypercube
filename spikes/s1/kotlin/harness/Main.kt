// Fixture generator: runs the vendored Landroid sim for seeds 0..49 and prints one JSON document.
// The TypeScript generator (spikes/s1/ts/src/fixture.ts) must produce the same structure.

import android.content.res.Resources
import com.android_baklava.egg.R
import com.android_baklava.egg.landroid.Autopilot
import com.android_baklava.egg.landroid.Namer
import com.android_baklava.egg.landroid.PIf
import com.android_baklava.egg.landroid.Planet
import com.android_baklava.egg.landroid.Universe
import com.android_baklava.egg.landroid.Vec2
import com.android_baklava.egg.landroid.distance
import com.android_baklava.egg.landroid.makeWithAngleMag
import java.io.File
import javax.xml.parsers.DocumentBuilderFactory
import kotlin.random.Random

const val SEED_COUNT = 50
const val DT_NANOS = 16_666_667L
const val STEPS = 3600

fun loadStringArrays(path: String): Resources {
    val doc = DocumentBuilderFactory.newInstance().newDocumentBuilder().parse(File(path))
    val byName = HashMap<String, Array<String>>()
    val arrays = doc.getElementsByTagName("string-array")
    for (i in 0 until arrays.length) {
        val node = arrays.item(i)
        val name = node.attributes.getNamedItem("name").nodeValue
        val items = ArrayList<String>()
        val children = node.childNodes
        for (j in 0 until children.length) {
            val child = children.item(j)
            if (child.nodeName == "item") items.add(child.textContent)
        }
        byName[name] = items.toTypedArray()
    }
    return Resources(R.array.names.mapValues { byName.getValue(it.value) })
}

class Json(private val out: StringBuilder) {
    fun str(s: String): String {
        val b = StringBuilder("\"")
        for (c in s) {
            when (c) {
                '"' -> b.append("\\\"")
                '\\' -> b.append("\\\\")
                '\n' -> b.append("\\n")
                else -> if (c < ' ') b.append(String.format("\\u%04x", c.code)) else b.append(c)
            }
        }
        return b.append('"').toString()
    }

    fun num(f: Float): String {
        val d = f.toDouble()
        if (d.isNaN() || d.isInfinite()) return str(d.toString())
        if (d == Math.rint(d) && Math.abs(d) < 1e15) return d.toLong().toString()
        return d.toString()
    }

    fun obj(vararg fields: Pair<String, String>): String =
        fields.joinToString(",", "{", "}") { str(it.first) + ":" + it.second }

    fun arr(items: List<String>): String = items.joinToString(",", "[", "]")
}

val json = Json(StringBuilder())

fun planetRecord(p: Planet): String =
    json.obj(
        "name" to json.str(p.name),
        "description" to json.str(p.description),
        "atmosphere" to json.str(p.atmosphere),
        "flora" to json.str(p.flora),
        "fauna" to json.str(p.fauna),
        "radius" to json.num(p.radius),
        "orbitRadius" to json.num(p.pos.distance(p.orbitCenter)),
        "speed" to json.num(p.speed),
        "mass" to json.num(p.mass),
        "x" to json.num(p.pos.x),
        "y" to json.num(p.pos.y),
    )

fun flightRecord(u: Universe, extra: List<Pair<String, String>>): String {
    val ship = u.ship
    val fields = mutableListOf(
        "now" to json.num(u.now),
        "x" to json.num(ship.pos.x),
        "y" to json.num(ship.pos.y),
        "vx" to json.num(ship.velocity.x),
        "vy" to json.num(ship.velocity.y),
        "angle" to json.num(ship.angle),
        "thrustX" to json.num(ship.thrust.x),
        "thrustY" to json.num(ship.thrust.y),
        "landedOn" to (ship.landing?.let { json.str(it.planet.name) } ?: "null"),
        "landingText" to (ship.landing?.let { json.str(it.text) } ?: "null"),
        "explored" to u.planets.count { it.explored }.toString(),
        "entities" to u.entities.size.toString(),
        "constraints" to u.constraints.size.toString(),
        "planets" to json.arr(u.planets.map { json.obj("x" to json.num(it.pos.x), "y" to json.num(it.pos.y)) }),
    )
    fields.addAll(extra)
    return json.obj(*fields.toTypedArray())
}

fun runSteps(u: Universe, beforeStep: (Int) -> Unit) {
    u.step(DT_NANOS) // first frame only records the clock
    for (k in 0 until STEPS) {
        beforeStep(k)
        u.step((k + 2) * DT_NANOS)
    }
}

// Scripted input: thrust and heading as a function of the step index, applied before each step.
fun scriptedInput(u: Universe, a0: Float, k: Int) {
    val ship = u.ship
    when {
        k < 600 -> { ship.angle = a0; ship.thrust = Vec2.makeWithAngleMag(ship.angle, 1f) }
        k < 1200 -> ship.thrust = Vec2.Zero
        k < 2100 -> { ship.angle = a0 + PIf / 2f; ship.thrust = Vec2.makeWithAngleMag(ship.angle, 0.5f) }
        k < 2400 -> ship.thrust = Vec2.Zero
        k < 3000 -> { ship.angle = a0 + PIf; ship.thrust = Vec2.makeWithAngleMag(ship.angle, 0.25f) }
        else -> ship.thrust = Vec2.Zero
    }
}

fun rngCheck(seed: Long): String {
    val r = Random(seed)
    val ints = (1..4).map { r.nextInt().toString() }
    val floats = (1..4).map { json.num(r.nextFloat()) }
    val ranged = listOf(r.nextInt(0, 26), r.nextInt(2, 5039), r.nextInt(7), r.nextInt(10), r.nextInt(1, 11))
    return json.obj(
        "ints" to json.arr(ints),
        "floats" to json.arr(floats),
        "ranged" to json.arr(ranged.map { it.toString() }),
    )
}

fun seedRecord(resources: Resources, seed: Long): String {
    val u = Universe(Namer(resources), seed)
    u.initRandom()
    val a0 = u.ship.angle

    val generated = json.obj(
        "systemName" to json.str(u.star.name),
        "starClass" to json.str(u.star.cls.name),
        "starRadius" to json.num(u.star.radius),
        "starMass" to json.num(u.star.mass),
        "planetCount" to u.planets.size.toString(),
        "planets" to json.arr(u.planets.map { planetRecord(it) }),
        "shipX" to json.num(u.ship.pos.x),
        "shipY" to json.num(u.ship.pos.y),
        "shipAngle" to json.num(a0),
    )

    runSteps(u) { k -> scriptedInput(u, a0, k) }
    val scripted = flightRecord(u, emptyList())

    val ua = Universe(Namer(resources), seed)
    ua.initRandom()
    val autopilot = Autopilot(ua.ship, ua)
    ua.ship.autopilot = autopilot
    ua.add(autopilot)
    autopilot.enabled = true
    runSteps(ua) {}
    val auto = flightRecord(
        ua,
        listOf(
            "strategy" to json.str(autopilot.strategy),
            "target" to (autopilot.target?.let { json.str(it.name) } ?: "null"),
            "brakingDistance" to json.num(autopilot.brakingDistance),
            "allExplored" to ua.planets.all { it.explored }.toString(),
        ),
    )

    return json.obj(
        "seed" to seed.toString(),
        "rng" to rngCheck(seed),
        "generated" to generated,
        "scripted" to scripted,
        "autopilot" to auto,
    )
}

fun main(args: Array<String>) {
    val resources = loadStringArrays(args[0])
    if (args.size > 1) return trace(resources, args[1].toLong())
    val seeds = (0 until SEED_COUNT).map { seedRecord(resources, it.toLong()) }
    val doc = json.obj(
        "generator" to json.str("kotlin"),
        "dtNanos" to DT_NANOS.toString(),
        "steps" to STEPS.toString(),
        "seeds" to json.arr(seeds),
    )
    println(doc)
}
