// Pure tap rule (issue #174): a tap selects a field only when it lands on the field itself. The tap's
// ground point (gx, gy, in cells, floats) must lie within the field's disc, the same disc the sim's
// fieldAt uses. A pixel floor round a small field picked it from bare ground beside it, and the
// second tap of a double-click then ran Go on a field the player had not tapped.
export function onField(fd, gx, gy) {
  return Math.hypot(gx - fd.x - 0.5, gy - fd.y - 0.5) <= fd.r;
}
