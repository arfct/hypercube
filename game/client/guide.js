// The guide (plan 52 as amended 2026-11-15; plan 71, workstream C): the next step on your ship's track, read from the
// sim's guideFor once per state message, and told to whoever draws it when it changes.
import { guideFor } from "./sim/index.js";

/**
 * o.state(): the newest world state or null; o.me(): your ship or null; o.editing(): build mode;
 * o.onChange(guide): called when the step, its missing items or build mode change.
 */
export function createGuide(o) {
  let at = null, now = null, key = "";
  /** The next step's guide for your ship, recomputed once per state message. */
  const guide = () => {
    const s = o.state();
    if (s !== at) { at = s; const me = o.me(); now = s && me ? guideFor(s, me) : null; }
    return now;
  };
  const update = () => {
    const g = guide(), editing = o.editing(), k = g ? `${g.step}|${g.items.join(",")}|${editing}` : `|${editing}`;
    if (k === key) return;
    key = k;
    o.onChange(g);
  };
  return { guide, update };
}
