// Prints the midline ring's side count for every body shape; cube 6, octahedron 4, icosahedron 10.
import { polyData, SHAPE_NAMES } from "../client/render/polyhedra.js";
for (const n of SHAPE_NAMES) console.log(String(polyData(n).ring.length).padStart(3), n);
