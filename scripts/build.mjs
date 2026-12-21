// Athletic Charts builder
// Reads your 3 Notion databases (READ-ONLY) and writes static chart pages into ./dist
// Usage:  node scripts/build.mjs            (real data, needs NOTION_TOKEN + 3 DB ids)
//         node scripts/build.mjs --sample   (fake data, no token needed - for testing)

import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
// Edit these word lists to change how a test name is sorted into a section (only used when the "Section" column in Notion is empty).
const config = {
  secretFolder: "REPLACE-ME",
  sectionOrder: ["saq", "posture", "balance", "core", "movement-skills", "flexibility-mobility", "power", "muscular-strength", "muscular-endurance", "cardiovascular"],
  sections: {
    saq: { keywords: ["agility", "shuttle", "cone", "ladder", "t-test", "5-10-5", "reaction", "sprint", "saq", "change of direction", "illinois"] },
    posture: { keywords: ["posture", "forward head", "kyphosis", "lordosis", "plumb", "scapular", "wall angel", "rounded shoulder", "pelvic tilt"] },
    balance: { keywords: ["balance", "single leg stand", "single-leg stand", "y-balance", "star excursion", "bosu", "stork", "tandem"] },
    core: { keywords: ["plank", "dead bug", "hollow", "side plank", "mcgill", "core", "bird dog", "pallof", "sorensen", "flexor endurance"] },
    "movement-skills": { keywords: ["handstand", "l-sit", "l sit", "muscle up", "muscle-up", "pistol", "planche", "lever", "bridge", "skill", "crow", "headstand", "cartwheel", "flow", "movement", "portal"] },
    "flexibility-mobility": { keywords: ["mobility", "rom", "ankle", "dorsiflexion", "thoracic", "overhead reach", "deep squat hold", "shoulder flex", "hip internal", "hip external", "flexib", "sit and reach", "sit-and-reach", "split", "toe touch", "stretch", "hamstring"] },
    power: { keywords: ["jump", "throw", "clean", "snatch", "jerk", "broad", "vertical", "swing", "plyo", "bound", "slam", "power"] },
    "muscular-strength": { keywords: ["squat", "deadlift", "bench", "press", "row", "1rm", "pull up", "pull-up", "pullup", "chin up", "chin-up", "dip", "curl", "lunge", "hip thrust", "strength"] },
    "muscular-endurance": { keywords: ["push up", "push-up", "pushup", "sit up", "sit-up", "situp", "curl up", "max reps", "rep max", "endurance"] },
    cardiovascular: { keywords: ["run", "row erg", "bike", "cycle", "swim", "cooper", "beep", "vo2", "walk", "hike", "ski", "step test", "rockport", "cardio", "rower"] },
  },
};
// Names of the Notion "Section" options -> section pages
const SECTION_LABELS = {
  "posture": "posture", "flexibility & mobility": "flexibility-mobility", "balance": "balance",
  "core endurance & stability": "core", "movement & skills": "movement-skills", "cardiovascular": "cardiovascular",
  "muscular endurance": "muscular-endurance", "muscular strength": "muscular-strength", "saq": "saq", "power": "power",
  // old names, kept so nothing breaks
  "strength": "muscular-strength", "endurance": "muscular-endurance", "mobility": "flexibility-mobility", "flexibility": "flexibility-mobility", "movement": "movement-skills",
};
const FALLBACK_BY_TYPE = { Weighted: "muscular-strength", Cardio: "cardiovascular", Bodyweight: "muscular-endurance", Isometric: "core" };
const SAMPLE = process.argv.includes("--sample");

// ---------- 1. Notion access (read-only calls only) ----------
const TOKEN = process.env.NOTION_TOKEN;
// The Heart & Cardio health table id is not a secret, so it is built in (override with NOTION_HEART_DB if you ever rebuild that table).
const HEART_DB = process.env.NOTION_HEART_DB || "43cd769fcf23812a9970dc5f7c4af92b";
const POSTURE_DB = process.env.NOTION_POSTURE_DB || "43cd769fcf23810cb032cfcdf0560a89";
const POWER_DB = process.env.NOTION_POWER_DB || "43cd769fcf23814897f9d7a1c570c4df";
const SAQ_DB = process.env.NOTION_SAQ_DB || "43cd769fcf238143bc4af4ce0d48c488";
const STRENGTH_DB = process.env.NOTION_STRENGTH_DB || "43cd769fcf238124abbae2f1ddbed974";
const ENDURANCE_DB = process.env.NOTION_ENDURANCE_DB || "43cd769fcf2381e38be6f0ebc57ae43b";
const CARDIO_DB = process.env.NOTION_CARDIO_DB || "43cd769fcf2381ad9bbeefc394b45e55";
const COND_DB = process.env.NOTION_COND_DB || "43cd769fcf2381e5bd7bc5065a02c4a2";
const HYROX_DB = process.env.NOTION_HYROX_DB || "43cd769fcf23812186fed80190635418";
const SKILL_DB = process.env.NOTION_SKILL_DB || "43cd769fcf23813e9d6ae17bcee2cc5a";
const SCREEN_DB = process.env.NOTION_SCREEN_DB || "43cd769fcf23819486cbf5c35d1a4213";
const CORE_DB = process.env.NOTION_CORE_DB || "43cd769fcf23815380bbd40417b13980";
const MCGILL_DB = process.env.NOTION_MCGILL_DB || "43cd769fcf238126aea9fa6a4c7246a0";
const BALANCE_DB = process.env.NOTION_BALANCE_DB || "43cd769fcf2381d1bbf2ee43a5571d2b";
const MOBILITY_DB = process.env.NOTION_MOBILITY_DB || "43cd769fcf23816ab13dc120662ae60a";
const NUTRITION_DB = process.env.NOTION_NUTRITION_DB || "435d769fcf2381afabd9edf0d8d29fe7";
const TARGETS_DB = process.env.NOTION_TARGETS_DB || "43cd769fcf23813aac2fd8bba7c00b75";
const SESSIONS_DB = process.env.NOTION_SESSIONS_DB || "436d769fcf23816e9344d263220df951";
const WATER_GOAL = Number(process.env.WATER_GOAL_L || 3);
const UTC_OFFSET_H = Number(process.env.UTC_OFFSET_HOURS || 4);
const HABITS_DB = process.env.NOTION_HABITS_DB || "434d769fcf2380788b70ee1c747950db";
const SLEEP_GOAL_H = Number(process.env.SLEEP_GOAL_H || 7);
const HABIT_FIELDS = ["Wake up 5:30 AM", "Qirah", "Personal hygiene", "Philosophy book", "Learning", "No SDPF", "5 Salah"];
const IDS = {
  bca: process.env.NOTION_BCA_DB,
  meas: process.env.NOTION_MEASUREMENTS_DB,
  perf: process.env.NOTION_PERFORMANCE_DB,
};

async function notion(path, { method = "GET", body, version = "2025-09-03" } = {}) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch((process.env.NOTION_API_BASE || "https://api.notion.com") + path, {
      method,
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        "Notion-Version": version,
        "Content-Type": "application/json",
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 429 || res.status >= 500) {
      const wait = Number(res.headers.get("retry-after") || 2 ** attempt);
      await new Promise((r) => setTimeout(r, wait * 1000));
      continue;
    }
    if (!res.ok) throw new Error(`Notion ${res.status} on ${path}: ${(await res.text()).slice(0, 300)}`);
    return res.json();
  }
  throw new Error("Notion kept rate-limiting or failing: " + path);
}

async function fetchAllRows(dbId) {
  // New Notion API: database -> data source -> query. Falls back to the old route.
  let rows = [];
  let cursor;
  let dsId = null;
  try {
    const db = await notion(`/v1/databases/${dbId}`);
    dsId = db.data_sources?.[0]?.id ?? null;
  } catch (e) {
    console.warn("Could not read data source id, trying legacy route:", e.message);
  }
  do {
    const body = { page_size: 100, ...(cursor ? { start_cursor: cursor } : {}) };
    const out = dsId
      ? await notion(`/v1/data_sources/${dsId}/query`, { method: "POST", body })
      : await notion(`/v1/databases/${dbId}/query`, { method: "POST", body, version: "2022-06-28" });
    rows = rows.concat(out.results);
    cursor = out.has_more ? out.next_cursor : undefined;
  } while (cursor);
  return rows;
}

const num = (p) => (p && typeof p.number === "number" ? p.number : p?.formula?.number ?? null);
const dateOf = (p) => (p?.date?.start ? p.date.start.slice(0, 10) : null);
const textOf = (p) => (p?.title ?? p?.rich_text ?? []).map((t) => t.plain_text).join("").trim();

// ---------- 2. Turn Notion rows into plain numbers ----------
function readBody(rows) {
  return rows.map((r) => {
    const p = r.properties;
    return {
      date: dateOf(p["Date"]),
      v: {
        "Body weight (kg)": num(p["Body weight (kg)"]),
        "Body fat (%)": num(p["Body fat (%)"]),
        "Body fat (kg)": num(p["Body fat (kg)"]),
        "Muscle mass (kg)": num(p["Muscle mass (kg)"]),
        "Skeletal muscle mass (kg)": num(p["Skeletal muscle mass (kg)"]),
        "BMI": num(p["BMI"]),
        "Visceral fat": num(p["Visceral fat"]),
        ...readCirc(p),
      },
    };
  });
}
const CIRC = ["Chest", "Shoulders", "Neck", "Waist", "Hips", "Right arm", "Left arm", "Right thigh", "Left thigh", "Right calf", "Left calf"];
function readCirc(p) {
  const o = {};
  for (const name of Object.keys(p)) {
    // any numeric property whose name ends in "(in)" or "(cm)" counts as a measurement
    if (/\((in|cm)\)\s*$/i.test(name) && p[name]?.type === "number") o[name] = num(p[name]);
  }
  return o;
}
function readMeas(rows) {
  return rows.map((r) => ({ date: dateOf(r.properties["Date"]), v: readCirc(r.properties) }));
}
function readHeart(rows) {
  return rows.map((r) => {
    const v = {};
    for (const [name, prop] of Object.entries(r.properties)) if (prop?.type === "number") v[name] = num(prop);
    return { date: dateOf(r.properties["Date"]), v };
  });
}
function heartCharts(heart) {
  const names = new Set();
  for (const r of heart) for (const k of Object.keys(r.v)) names.add(k);
  return [...names].map((k) => {
    const lower = /resting/i.test(k), higher = /recovery|vo2|hrv/i.test(k);
    return { title: cleanLabel(k), unit: unitOf(k), points: seriesFrom(heart, k), decimals: 1, keep: true, note: lower ? "Lower is usually better" : higher ? "Higher is usually better" : "" };
  });
}
function readPosture(rows) {
  return rows.map((r) => ({
    issue: textOf(r.properties["Region"]),
    date: dateOf(r.properties["Date"]),
    status: r.properties["Status"]?.select?.name ?? "",
    pct: num(r.properties["Improvement (%)"]),
  })).filter((r) => r.issue && r.date && typeof r.pct === "number");
}
// One card per issue: improvement % over time (0-100). Notes are never published.
function postureCharts(rows) {
  const groups = new Map();
  for (const r of rows) {
    const k = r.issue.toLowerCase();
    if (!groups.has(k)) groups.set(k, { name: r.issue, rows: [] });
    groups.get(k).rows.push(r);
  }
  return [...groups.values()].map(({ name, rows }) => {
    const latest = [...rows].sort((a, b) => (a.date < b.date ? 1 : -1))[0];
    const points = seriesFrom(rows.map((r) => ({ date: r.date, v: { x: r.pct } })), "x");
    return { title: name, unit: "% improved", points, decimals: 0, range: [0, 100], note: latest.status ? "Latest status: " + latest.status : "", keep: true };
  });
}
function readMobility(rows) {
  return rows.map((r) => ({
    test: textOf(r.properties["Test"]),
    date: dateOf(r.properties["Date"]),
    unit: r.properties["Unit"]?.select?.name ?? "",
    left: num(r.properties["Left"]),
    right: num(r.properties["Right"]),
  })).filter((r) => r.test && r.date && (typeof r.left === "number" || typeof r.right === "number"));
}
// One card per test and unit (units are never mixed). Left and Right are two lines. Notes are never published.
function mobilityCharts(rows) {
  const groups = new Map();
  for (const r of rows) {
    const k = r.test.toLowerCase() + "|" + (r.unit || "").toLowerCase();
    if (!groups.has(k)) groups.set(k, { name: r.test, unit: r.unit, rows: [] });
    groups.get(k).rows.push(r);
  }
  const units = new Map();
  for (const g of groups.values()) units.set(g.name.toLowerCase(), (units.get(g.name.toLowerCase()) || 0) + 1);
  return [...groups.values()].map(({ name, unit, rows }) => {
    const mk = (side) => seriesFrom(rows.filter((r) => typeof r[side] === "number").map((r) => ({ date: r.date, v: { x: r[side] } })), "x");
    const left = mk("left"), right = mk("right");
    const u = unit || "value";
    const m = { title: units.get(name.toLowerCase()) > 1 ? name + " (" + u + ")" : name, unit: u, decimals: u === "score 0-5" ? 0 : 1, keep: true };
    if (u === "score 0-5") { m.range = [0, 5]; m.note = "Score 0-5: higher is better"; }
    else if (u === "errors") { m.decimals = 0; m.note = "Errors: lower is better"; }
    else if (u === "sec") m.note = "Seconds held: higher is better";
    else if (u === "reps") { m.decimals = 0; m.note = "Reps: higher is better"; }
    if (left.length && right.length) { m.points = left; m.label1 = "Left"; m.extra = [{ label: "Right", points: right }]; }
    else m.points = left.length ? left : right;
    return m;
  });
}
function readMcgill(rows) {
  return rows.map((r) => {
    const p = r.properties;
    return { date: dateOf(p["Date"]), flexor: num(p["Flexor hold (sec)"]), extensor: num(p["Extensor hold (sec)"]), right: num(p["Right side bridge (sec)"]), left: num(p["Left side bridge (sec)"]) };
  }).filter((r) => r.date && [r.flexor, r.extensor, r.right, r.left].some((v) => typeof v === "number"));
}
const isN = (v) => typeof v === "number";
const ratio = (a, b) => (isN(a) && isN(b) && b > 0 ? Math.round((a / b) * 100) / 100 : null);
// One card with tab buttons. Ratios are worked out here from the raw times. Notes are never published.
function mcgillCard(rows) {
  if (!rows.length) return [];
  const ser = (fn) => seriesFrom(rows.map((r) => ({ date: r.date, v: { x: fn(r) } })).filter((r) => isN(r.v.x)), "x");
  const avgSide = (r) => (isN(r.left) && isN(r.right) ? (r.left + r.right) / 2 : null);
  return [{
    title: "McGill torso endurance", keep: true,
    tabs: [
      { label: "Flexor", unit: "sec", decimals: 0, points: ser((r) => r.flexor), note: "Trunk flexor hold: higher is better" },
      { label: "Extensor", unit: "sec", decimals: 0, points: ser((r) => r.extensor), note: "Trunk extensor hold: higher is better" },
      { label: "Side bridge", unit: "sec", decimals: 0, points: ser((r) => r.left), label1: "Left", extra: [{ label: "Right", points: ser((r) => r.right) }], note: "Side bridge hold: higher is better" },
      { label: "Flexor : Extensor", unit: "ratio", decimals: 2, points: ser((r) => ratio(r.flexor, r.extensor)), note: "McGill goal: under 1.0" },
      { label: "Side bridge : Extensor", unit: "ratio", decimals: 2, points: ser((r) => { const a = avgSide(r); return ratio(a, r.extensor); }), note: "McGill goal: under 0.75 (average of both sides)" },
      { label: "Right : Left", unit: "ratio", decimals: 2, points: ser((r) => ratio(r.right, r.left)), note: "Goal: close to 1.0 (sides within 5%)" },
    ],
  }];
}
const SCREEN = [
  ["Deep squat", "Deep squat", null],
  ["Hurdle step", "Hurdle step L", "Hurdle step R"],
  ["In-line lunge", "In-line lunge L", "In-line lunge R"],
  ["Shoulder mobility", "Shoulder mobility L", "Shoulder mobility R"],
  ["Straight-leg raise", "Straight-leg raise L", "Straight-leg raise R"],
  ["Trunk stability push-up", "Trunk stability push-up", null],
  ["Rotary stability", "Rotary stability L", "Rotary stability R"],
];
function readScreen(rows) {
  return rows.map((r) => {
    const o = { date: dateOf(r.properties["Date"]) };
    for (const [, a, b] of SCREEN) { o[a] = num(r.properties[a]); if (b) o[b] = num(r.properties[b]); }
    return o;
  }).filter((r) => r.date && SCREEN.some(([, a, b]) => isN(r[a]) || (b && isN(r[b]))));
}
// One card with tab buttons: total out of 21 (the lower side of each pair counts), then each pattern 0-3.
function screenCard(rows) {
  if (!rows.length) return [];
  const ser = (fn) => seriesFrom(rows.map((r) => ({ date: r.date, v: { x: fn(r) } })).filter((r) => isN(r.v.x)), "x");
  const pat = ([, a, b], r) => (b ? (isN(r[a]) && isN(r[b]) ? Math.min(r[a], r[b]) : null) : isN(r[a]) ? r[a] : null);
  const total = (r) => { const v = SCREEN.map((p) => pat(p, r)); return v.every(isN) ? v.reduce((x, y) => x + y, 0) : null; };
  const tabs = [{ label: "Total", unit: "points", decimals: 0, range: [0, 21], points: ser(total), note: "Total out of 21 (lower side of each pair). Higher is better" }];
  for (const p of SCREEN) {
    const [name, a, b] = p;
    const t = { label: name, unit: "score 0-3", decimals: 0, range: [0, 3], points: ser((r) => r[a]), note: "Score 0-3: higher is better" };
    if (b) { t.label1 = "Left"; t.extra = [{ label: "Right", points: ser((r) => r[b]) }]; }
    tabs.push(t);
  }
  return [{ title: "Movement screen", keep: true, tabs }];
}
function readCardio(rows) {
  return rows.map((r) => {
    const p = r.properties;
    return { activity: textOf(p["Activity"]), date: dateOf(p["Date"]), km: num(p["Distance (km)"]), min: num(p["Duration (min)"]), avg: num(p["Average heart rate (bpm)"]), max: num(p["Max heart rate (bpm)"]), rpe: num(p["Effort (1-10)"]) };
  }).filter((r) => r.activity && r.date);
}
// One card per activity with tab buttons. Pace and the Cooper estimate are worked out here. Notes are never published.
function cardioCharts(rows) {
  const groups = new Map();
  for (const r of rows) {
    const k = r.activity.toLowerCase();
    if (!groups.has(k)) groups.set(k, { name: r.activity, rows: [] });
    groups.get(k).rows.push(r);
  }
  const pos = (v) => (isN(v) && v > 0 ? v : null);
  return [...groups.values()].map(({ name, rows }) => {
    const ser = (fn) => seriesFrom(rows.map((r) => ({ date: r.date, v: { x: fn(r) } })).filter((r) => isN(r.v.x)), "x");
    const tabs = [
      { label: "Distance", unit: "km", decimals: 2, points: ser((r) => pos(r.km)), note: "" },
      { label: "Duration", unit: "min", decimals: 1, points: ser((r) => pos(r.min)), note: "" },
      { label: "Pace", unit: "min/km", decimals: 2, points: ser((r) => (pos(r.km) && pos(r.min) ? r.min / r.km : null)), note: "Lower is faster" },
      { label: "Avg heart rate", unit: "bpm", decimals: 0, points: ser((r) => pos(r.avg)), note: "Same pace at a lower heart rate usually means better fitness" },
      { label: "Max heart rate", unit: "bpm", decimals: 0, points: ser((r) => pos(r.max)), note: "" },
      { label: "Effort", unit: "score 1-10", decimals: 0, range: [0, 10], points: ser((r) => pos(r.rpe)), note: "How hard it felt" },
    ];
    if (/cooper/i.test(name)) tabs.push({ label: "Est. VO2 max", unit: "ml/kg/min", decimals: 1, points: ser((r) => (pos(r.km) ? Math.round(((r.km * 1000 - 504.9) / 44.73) * 10) / 10 : null)), note: "Estimate from Cooper 12-min distance, not a lab test. Higher is better" });
    return { title: name, keep: true, tabs: tabs.filter((t) => t.points.length) };
  }).filter((c) => c.tabs.length);
}
function readCond(rows) {
  return rows.map((r) => {
    const p = r.properties;
    return { test: textOf(p["Workout"]), date: dateOf(p["Date"]), unit: p["Unit"]?.select?.name ?? "", left: num(p["Score"]), right: undefined };
  }).filter((r) => r.test && r.date && isN(r.left));
}
function condCharts(rows) {
  return mobilityCharts(rows).map((m) => {
    if (m.unit === "min" || m.unit === "sec") { m.note = "Time: lower is better"; m.decimals = m.unit === "min" ? 2 : 0; }
    else if (m.unit === "rounds") { m.decimals = 1; m.note = "Rounds: higher is better"; }
    return m;
  });
}
const STATIONS = ["SkiErg", "Sled push", "Sled pull", "Burpee broad jumps", "Rowing", "Farmers carry", "Sandbag lunges", "Wall balls"];
function readHyrox(rows) {
  return rows.map((r) => {
    const p = r.properties;
    const o = { date: dateOf(p["Date"]), total: num(p["Total time (min)"]), run: num(p["Running total (min)"]) };
    for (const st of STATIONS) o[st] = num(p[st + " (min)"]);
    return o;
  }).filter((r) => r.date);
}
function hyroxCard(rows) {
  if (!rows.length) return [];
  const ser = (fn) => seriesFrom(rows.map((r) => ({ date: r.date, v: { x: fn(r) } })).filter((r) => isN(r.v.x)), "x");
  const tabs = [{ label: "Total time", unit: "min", decimals: 2, points: ser((r) => r.total), note: "Lower is better" }, { label: "Running", unit: "min", decimals: 2, points: ser((r) => r.run), note: "All 8 runs added together. Lower is better" }];
  for (const st of STATIONS) tabs.push({ label: st, unit: "min", decimals: 2, points: ser((r) => r[st]), note: "Lower is better" });
  return [{ title: "Hyrox", keep: true, tabs: tabs.filter((t) => t.points.length) }];
}
function readEndurance(rows) {
  return rows.map((r) => {
    const p = r.properties;
    return { test: textOf(p["Exercise"]), date: dateOf(p["Date"]), side: (p["Side"]?.select?.name ?? "").toLowerCase(), reps: num(p["Reps"]), load: num(p["Load (kg)"]), hold: num(p["Hold time (sec)"]) };
  }).filter((r) => r.test && r.date && (isN(r.reps) || isN(r.hold)));
}
// One card per exercise. Tab buttons appear only for what you filled: Reps, Hold time, Load, Volume (reps x load).
// If Side is Left or Right, those rows become two lines on the same card. Notes are never published.
function enduranceCharts(rows) {
  const groups = new Map();
  for (const r of rows) {
    const k = r.test.toLowerCase();
    if (!groups.has(k)) groups.set(k, { name: r.test, rows: [] });
    groups.get(k).rows.push(r);
  }
  const pos = (v) => (isN(v) && v > 0 ? v : null);
  return [...groups.values()].map(({ name, rows }) => {
    const ser = (list, fn) => seriesFrom(list.map((r) => ({ date: r.date, v: { x: fn(r) } })).filter((r) => isN(r.v.x)), "x");
    const left = rows.filter((r) => r.side === "left"), right = rows.filter((r) => r.side === "right");
    const rest = rows.filter((r) => r.side !== "left" && r.side !== "right");
    const sided = left.length && right.length;
    const tab = (label, unit, decimals, note, fn) => {
      const t = { label, unit, decimals, note };
      if (sided) {
        t.points = ser(left, fn); t.label1 = "Left"; t.extra = [{ label: "Right", points: ser(right, fn) }];
        if (!t.points.length || !t.extra[0].points.length) { t.points = ser(left.concat(right, rest), fn); delete t.extra; delete t.label1; }
      } else t.points = ser(rows, fn);
      return t;
    };
    const tabs = [
      tab("Reps", "reps", 0, "Higher is better", (r) => (isN(r.reps) ? r.reps : null)),
      tab("Hold time", "sec", 0, "Higher is better", (r) => (isN(r.hold) ? r.hold : null)),
      tab("Load", "kg", 1, "Weight added", (r) => pos(r.load)),
      tab("Volume", "kg (reps x load)", 0, "Reps x load. Higher is better", (r) => (isN(r.reps) && pos(r.load) ? r.reps * r.load : null)),
    ];
    return { title: name, keep: true, tabs: tabs.filter((t) => t.points.length) };
  }).filter((c) => c.tabs.length);
}
function readStrength(rows) {
  return rows.map((r) => {
    const p = r.properties;
    return { test: textOf(p["Exercise"]), date: dateOf(p["Date"]), side: (p["Side"]?.select?.name ?? "").toLowerCase(), load: num(p["Load (kg)"]), reps: num(p["Reps"]), sets: num(p["Sets"]) };
  }).filter((r) => r.test && r.date && isN(r.load) && r.load > 0);
}
// One card per exercise with tab buttons: Load, Est. 1RM (Epley, 1-10 reps), Relative strength (1RM / body weight), Volume (sets x reps x load).
// Side Left/Right rows become two lines on the same card. Notes are never published.
function strengthCharts(rows, body) {
  const bw = seriesFrom(body, "Body weight (kg)");
  const bwOn = (d) => { let last = null; for (const [bd, v] of bw) { if (bd <= d) last = v; else break; } return last ?? (bw[0]?.[1] ?? null); };
  const e1rm = (r) => (isN(r.reps) && r.reps === 1 ? r.load : isN(r.reps) && r.reps >= 2 && r.reps <= 10 ? r.load * (1 + r.reps / 30) : null);
  const groups = new Map();
  for (const r of rows) {
    const k = r.test.toLowerCase();
    if (!groups.has(k)) groups.set(k, { name: r.test, rows: [] });
    groups.get(k).rows.push(r);
  }
  return [...groups.values()].map(({ name, rows }) => {
    const ser = (list, fn) => seriesFrom(list.map((r) => ({ date: r.date, v: { x: fn(r) } })).filter((r) => isN(r.v.x) && isFinite(r.v.x)), "x");
    const left = rows.filter((r) => r.side === "left"), right = rows.filter((r) => r.side === "right");
    const rest = rows.filter((r) => r.side !== "left" && r.side !== "right");
    const sided = left.length && right.length;
    const tab = (label, unit, decimals, note, fn) => {
      const t = { label, unit, decimals, note };
      if (sided) {
        t.points = ser(left, fn); t.label1 = "Left"; t.extra = [{ label: "Right", points: ser(right, fn) }];
        if (!t.points.length || !t.extra[0].points.length) { t.points = ser(left.concat(right, rest), fn); delete t.extra; delete t.label1; }
      } else t.points = ser(rows, fn);
      return t;
    };
    const tabs = [
      tab("Load", "kg", 1, "Weight lifted. Higher is better", (r) => r.load),
      tab("Est. 1RM", "kg", 1, "Estimate (Epley formula) from sets of 1 to 10 reps, not a tested max", e1rm),
      tab("Relative strength", "x body weight", 2, "Est. 1RM divided by your body weight on that date (from Body BCA)", (r) => { const w = bwOn(r.date), m = e1rm(r); return m && w ? m / w : null; }),
      tab("Volume", "kg (sets x reps x load)", 0, "Sets x reps x load. Needs Sets filled in", (r) => (isN(r.sets) && r.sets > 0 && isN(r.reps) ? r.sets * r.reps * r.load : null)),
    ];
    return { title: name, keep: true, tabs: tabs.filter((t) => t.points.length) };
  }).filter((c) => c.tabs.length);
}
function readSaq(rows) {
  return rows.map((r) => {
    const p = r.properties;
    return { test: textOf(p["Test"]), date: dateOf(p["Date"]), side: (p["Side"]?.select?.name ?? "").toLowerCase(), sec: num(p["Time (sec)"]), m: num(p["Distance (m)"]), ms: num(p["Reaction time (ms)"]), count: num(p["Count"]) };
  }).filter((r) => r.test && r.date && (isN(r.sec) || isN(r.ms) || isN(r.count)));
}
// One card per test with tab buttons for what you filled: Time, Speed (distance / time), Reaction time, Count.
// Side Left/Right rows become two lines on the same card. Notes are never published.
function saqCharts(rows) {
  const groups = new Map();
  for (const r of rows) {
    const k = r.test.toLowerCase();
    if (!groups.has(k)) groups.set(k, { name: r.test, rows: [] });
    groups.get(k).rows.push(r);
  }
  return [...groups.values()].map(({ name, rows }) => {
    const ser = (list, fn) => seriesFrom(list.map((r) => ({ date: r.date, v: { x: fn(r) } })).filter((r) => isN(r.v.x) && isFinite(r.v.x)), "x");
    const left = rows.filter((r) => r.side === "left"), right = rows.filter((r) => r.side === "right");
    const rest = rows.filter((r) => r.side !== "left" && r.side !== "right");
    const sided = left.length && right.length;
    const tab = (label, unit, decimals, note, fn) => {
      const t = { label, unit, decimals, note };
      if (sided) {
        t.points = ser(left, fn); t.label1 = "Left"; t.extra = [{ label: "Right", points: ser(right, fn) }];
        if (!t.points.length || !t.extra[0].points.length) { t.points = ser(left.concat(right, rest), fn); delete t.extra; delete t.label1; }
      } else t.points = ser(rows, fn);
      return t;
    };
    const tabs = [
      tab("Time", "sec", 2, "Lower is better", (r) => (isN(r.sec) && r.sec > 0 ? r.sec : null)),
      tab("Speed", "m/s", 2, "Distance divided by time. Higher is better", (r) => (isN(r.sec) && r.sec > 0 && isN(r.m) && r.m > 0 ? r.m / r.sec : null)),
      tab("Reaction time", "ms", 0, "Lower is better", (r) => (isN(r.ms) && r.ms > 0 ? r.ms : null)),
      tab("Count", "reps", 0, "Higher is better", (r) => (isN(r.count) ? r.count : null)),
    ];
    return { title: name, keep: true, tabs: tabs.filter((t) => t.points.length) };
  }).filter((c) => c.tabs.length);
}
function readPower(rows) {
  return rows.map((r) => {
    const p = r.properties;
    return { test: textOf(p["Test"]), date: dateOf(p["Date"]), side: (p["Side"]?.select?.name ?? "").toLowerCase(), h: num(p["Jump height (cm)"]), d: num(p["Jump distance (cm)"]), t: num(p["Throw distance (m)"]), w: num(p["Power (watts)"]), gct: num(p["Ground contact time (sec)"]) };
  }).filter((r) => r.test && r.date && [r.h, r.d, r.t, r.w].some(isN));
}
// One card per test with tab buttons for what you filled: Jump height, Jump distance, Throw distance, Power, RSI (height m / contact sec).
// Side Left/Right rows become two lines on the same card (Both or empty = normal). Notes are never published.
function powerCharts(rows) {
  const groups = new Map();
  for (const r of rows) {
    const k = r.test.toLowerCase();
    if (!groups.has(k)) groups.set(k, { name: r.test, rows: [] });
    groups.get(k).rows.push(r);
  }
  const pos = (v) => (isN(v) && v > 0 ? v : null);
  return [...groups.values()].map(({ name, rows }) => {
    const ser = (list, fn) => seriesFrom(list.map((r) => ({ date: r.date, v: { x: fn(r) } })).filter((r) => isN(r.v.x) && isFinite(r.v.x)), "x");
    const left = rows.filter((r) => r.side === "left"), right = rows.filter((r) => r.side === "right");
    const rest = rows.filter((r) => r.side !== "left" && r.side !== "right");
    const sided = left.length && right.length;
    const tab = (label, unit, decimals, note, fn) => {
      const t = { label, unit, decimals, note };
      if (sided) {
        t.points = ser(left, fn); t.label1 = "Left"; t.extra = [{ label: "Right", points: ser(right, fn) }];
        if (!t.points.length || !t.extra[0].points.length) { t.points = ser(left.concat(right, rest), fn); delete t.extra; delete t.label1; }
      } else t.points = ser(rows, fn);
      return t;
    };
    const tabs = [
      tab("Jump height", "cm", 1, "Higher is better", (r) => pos(r.h)),
      tab("Jump distance", "cm", 0, "Higher is better", (r) => pos(r.d)),
      tab("Throw distance", "m", 2, "Higher is better", (r) => pos(r.t)),
      tab("Power", "watts", 0, "Higher is better", (r) => pos(r.w)),
      tab("RSI", "m/s", 2, "Reactive strength index: jump height (m) divided by ground contact time (sec). Higher is better", (r) => (pos(r.h) && pos(r.gct) ? r.h / 100 / r.gct : null)),
    ];
    return { title: name, keep: true, tabs: tabs.filter((t) => t.points.length) };
  }).filter((c) => c.tabs.length);
}
// Generic table with a Side column (Both/Left/Right) and several optional number columns.
function readSided(rows, fields) {
  return rows.map((r) => {
    const p = r.properties;
    const o = { test: textOf(p["Test"]), date: dateOf(p["Date"]), side: (p["Side"]?.select?.name ?? "").toLowerCase() };
    for (const [key, prop] of Object.entries(fields)) o[key] = num(p[prop]);
    return o;
  }).filter((r) => r.test && r.date && Object.keys(fields).some((k) => isN(r[k])));
}
// One card per test with tab buttons for what you filled. Side Left/Right rows become two lines on the same card. Notes are never published.
function sidedCharts(rows, specs) {
  const groups = new Map();
  for (const r of rows) {
    const k = r.test.toLowerCase();
    if (!groups.has(k)) groups.set(k, { name: r.test, rows: [] });
    groups.get(k).rows.push(r);
  }
  return [...groups.values()].map(({ name, rows }) => {
    const ser = (list, fn) => seriesFrom(list.map((r) => ({ date: r.date, v: { x: fn(r) } })).filter((r) => isN(r.v.x) && isFinite(r.v.x)), "x");
    const left = rows.filter((r) => r.side === "left"), right = rows.filter((r) => r.side === "right");
    const rest = rows.filter((r) => r.side !== "left" && r.side !== "right");
    const sided = left.length && right.length;
    const tabs = specs.map((sp) => {
      const fn = (r) => (isN(r[sp.key]) ? r[sp.key] : null);
      const t = { label: sp.label, unit: sp.unit, decimals: sp.decimals, note: sp.note };
      if (sp.range) t.range = sp.range;
      if (sided) {
        t.points = ser(left, fn); t.label1 = "Left"; t.extra = [{ label: "Right", points: ser(right, fn) }];
        if (!t.points.length || !t.extra[0].points.length) { t.points = ser(left.concat(right, rest), fn); delete t.extra; delete t.label1; }
      } else t.points = ser(rows, fn);
      return t;
    });
    return { title: name, keep: true, tabs: tabs.filter((t) => t.points.length) };
  }).filter((c) => c.tabs.length);
}
const SCORE_TAB = { key: "score", label: "Score", unit: "score 0-5", decimals: 0, range: [0, 5], note: "Score 0-5: higher is better" };
const SKILL_FIELDS = { hold: "Hold time (sec)", reps: "Reps", quality: "Quality (0-10)", level: "Level" };
const SKILL_TABS = [
  { key: "hold", label: "Hold time", unit: "sec", decimals: 0, note: "Higher is better" },
  { key: "reps", label: "Reps", unit: "reps", decimals: 0, note: "Higher is better" },
  { key: "quality", label: "Quality", unit: "score 0-10", decimals: 0, range: [0, 10], note: "Quality 0-10: higher is better" },
  { key: "level", label: "Level", unit: "step", decimals: 0, note: "Step on the progression ladder" },
];
const BALANCE_FIELDS = { hold: "Hold time (sec)", reach: "Reach distance (cm)", errors: "Errors", score: "Score (0-5)" };
const BALANCE_TABS = [
  { key: "hold", label: "Hold time", unit: "sec", decimals: 0, note: "Higher is better" },
  { key: "reach", label: "Reach distance", unit: "cm", decimals: 1, note: "Higher is better" },
  { key: "errors", label: "Errors", unit: "count", decimals: 0, note: "Lower is better" },
  SCORE_TAB,
];
const CORE_FIELDS = { hold: "Hold time (sec)", reps: "Reps", errors: "Errors", score: "Score (0-5)" };
const CORE_TABS = [
  { key: "hold", label: "Hold time", unit: "sec", decimals: 0, note: "Higher is better" },
  { key: "reps", label: "Reps", unit: "reps", decimals: 0, note: "Higher is better" },
  { key: "errors", label: "Errors", unit: "count", decimals: 0, note: "Lower is better" },
  SCORE_TAB,
];
const MOBILITY_FIELDS = { angle: "Angle (degrees)", dist: "Distance (cm)", score: "Score (0-5)" };
const MOBILITY_TABS = [
  { key: "angle", label: "Angle", unit: "degrees", decimals: 0, note: "Higher usually means more range" },
  { key: "dist", label: "Distance", unit: "cm", decimals: 1, note: "" },
  SCORE_TAB,
];
function readPerf(rows) {
  return rows
    .map((r) => {
      const p = r.properties;
      return {
        test: textOf(p["Test"]),
        type: p["Type"]?.select?.name ?? "",
        section: p["Section"]?.select?.name ?? "",
        date: dateOf(p["Date"]),
        reps: num(p["Reps"]),
        kg: num(p["Weight (kg)"]),
        sec: num(p["Time (sec)"]),
        min: num(p["Duration (min)"]),
        km: num(p["Distance (km)"]),
        mi: num(p["Distance (miles)"]),
      };
    })
    .filter((r) => r.test && r.date);
}

// ---------- 3. Sample data (for testing only) ----------
function sampleData() {
  const days = (n) => new Date(Date.UTC(2026, 8, 1) + n * 86400000).toISOString().slice(0, 10);
  const body = [], meas = [], perf = [];
  for (let i = 0; i < 12; i++) {
    const d = days(i * 10);
    body.push({ date: d, v: { "Body weight (kg)": 82 - i * 0.4, "Body fat (%)": 20 - i * 0.3, "Body fat (kg)": 16.4 - i * 0.3, "Muscle mass (kg)": 36 + i * 0.15, "Skeletal muscle mass (kg)": 33 + i * 0.12, BMI: 25.4 - i * 0.12, "Visceral fat": 8 - (i > 6 ? 1 : 0) } });
    meas.push({ date: d, v: { "Chest (in)": 40 + i * 0.1, "Waist (in)": 34 - i * 0.25, "Hips (in)": 38, "Right arm (in)": 14 + i * 0.08, "Left arm (in)": 13.9 + i * 0.08, "Right thigh (in)": 23, "Left thigh (in)": 23, "Right calf (in)": 15, "Left calf (in)": 15 } });
    perf.push({ test: "Back squat", type: "Weighted", date: d, reps: 5, kg: 80 + i * 2.5, sec: null, min: null, km: null, mi: null });
    perf.push({ test: "Pull up", type: "Bodyweight", date: d, reps: 6 + Math.floor(i / 2), kg: null, sec: null, min: null, km: null, mi: null });
    perf.push({ test: "Vertical jump", type: "Bodyweight", date: d, reps: 40 + i, kg: null, sec: null, min: null, km: null, mi: null });
    perf.push({ test: "5 km run", type: "Cardio", date: d, reps: null, kg: null, sec: null, min: 32 - i * 0.3, km: 5, mi: null });
    perf.push({ test: "Plank hold", type: "Isometric", date: d, reps: null, kg: null, sec: 60 + i * 8, min: null, km: null, mi: null });
    perf.push({ test: "Sit and reach", type: "Bodyweight", date: d, reps: 22 + i * 0.5, kg: null, sec: null, min: null, km: null, mi: null });
    perf.push({ test: "Handstand hold", type: "Isometric", date: d, reps: null, kg: null, sec: 10 + i * 3, min: null, km: null, mi: null });
    perf.push({ test: "Wall angel", type: "Bodyweight", date: d, reps: 8 + i * 0.3, kg: null, sec: null, min: null, km: null, mi: null });
    perf.push({ test: "Single leg balance", type: "Isometric", date: d, reps: null, kg: null, sec: 20 + i * 2, min: null, km: null, mi: null });
    perf.push({ test: "5-10-5 agility", type: "Isometric", date: d, reps: null, kg: null, sec: 5.6 - i * 0.05, min: null, km: null, mi: null });
    perf.push({ test: "Push up", type: "Bodyweight", date: d, reps: 25 + i, kg: null, sec: null, min: null, km: null, mi: null });
    perf.push({ test: "Ankle mobility", type: "Bodyweight", date: d, reps: 9 + i * 0.2, kg: null, sec: null, min: null, km: null, mi: null });
  }
  const heart = [];
  for (let i = 0; i < 12; i++) heart.push({ date: days(i * 10), v: { "Resting heart rate (bpm)": 62 - i * 0.4, "Heart rate recovery (bpm)": 24 + i, "VO2 max (ml/kg/min)": 44 + i * 0.3, "Max heart rate (bpm)": 190 } });
  const posture = [];
  for (let i = 0; i < 6; i++) { posture.push({ issue: "Neck - forward head", date: days(i * 14), status: i > 4 ? "Solved" : "On process", pct: 10 + i * 16 }); posture.push({ issue: "Shoulders - rounded shoulders", date: days(i * 14), status: "On process", pct: 5 + i * 9 }); }
  const endur = [], strength = [], saq = [], power = [];
  for (let i = 0; i < 6; i++) {
    endur.push({ test: "Push-ups to failure", date: days(i * 14), reps: 25 + i * 3 });
    endur.push({ test: "Bench press max reps", date: days(i * 14), reps: 12 + i, load: 60 + i * 2.5 });
    endur.push({ test: "Curl-ups in 60 sec", date: days(i * 14), reps: 35 + i * 2 });
    endur.push({ test: "Wall sit", date: days(i * 14), hold: 60 + i * 10 });
    power.push({ test: "Countermovement jump", date: days(i * 14), side: "both", h: 35 + i });
    power.push({ test: "Depth jump", date: days(i * 14), side: "both", h: 30 + i, gct: 0.25 - i * 0.01 });
    power.push({ test: "Single-leg hop for distance", date: days(i * 14), side: "left", d: 180 + i * 4 });
    power.push({ test: "Single-leg hop for distance", date: days(i * 14), side: "right", d: 172 + i * 6 });
    power.push({ test: "Med ball chest throw 3 kg", date: days(i * 14), side: "both", t: 7 + i * 0.2 });
    saq.push({ test: "20 m sprint", date: days(i * 14), sec: 3.5 - i * 0.04, m: 20 });
    saq.push({ test: "505 change-of-direction", date: days(i * 14), side: "left", sec: 2.5 - i * 0.03 });
    saq.push({ test: "505 change-of-direction", date: days(i * 14), side: "right", sec: 2.6 - i * 0.04 });
    saq.push({ test: "Reaction drop test", date: days(i * 14), ms: 220 - i * 4 });
    saq.push({ test: "Ladder foot touches in 10 sec", date: days(i * 14), count: 28 + i });
    strength.push({ test: "Back squat", date: days(i * 14), side: "", load: 60 + i * 5, reps: 5, sets: 3 });
    strength.push({ test: "Grip strength", date: days(i * 14), side: "left", load: 40 + i, reps: undefined, sets: undefined });
    strength.push({ test: "Grip strength", date: days(i * 14), side: "right", load: 43 + i, reps: undefined, sets: undefined });
    endur.push({ test: "Single-leg calf raise", date: days(i * 14), side: "left", reps: 20 + i * 2 });
    endur.push({ test: "Single-leg calf raise", date: days(i * 14), side: "right", reps: 18 + i * 3 });
  }
  const cardio = [], cond = [], hyrox = [];
  for (let i = 0; i < 6; i++) {
    cardio.push({ activity: "Run", date: days(i * 14), km: 5 + i * 0.3, min: 32 - i * 0.6, avg: 160 - i, max: 180, rpe: 7 });
    cardio.push({ activity: "Cooper 12-min test", date: days(i * 14), km: 2.4 + i * 0.05, min: 12, avg: 175, max: 190, rpe: 9 });
    cond.push({ test: "AMRAP 20 min: 5 pull-ups, 10 push-ups, 15 squats", date: days(i * 14), unit: "rounds", left: 8 + i * 0.5, right: undefined });
    cond.push({ test: "For time: 3 rounds of 400 m run + 21 swings", date: days(i * 14), unit: "min", left: 14 - i * 0.4, right: undefined });
    hyrox.push({ date: days(i * 14), total: 90 - i * 2, run: 40 - i, "SkiErg": 5 - i * 0.1, "Sled push": 4, "Sled pull": 5, "Burpee broad jumps": 6, "Rowing": 5.5, "Farmers carry": 3, "Sandbag lunges": 6, "Wall balls": 7 });
  }
  const skill = [], screen = [];
  for (let i = 0; i < 6; i++) {
    skill.push({ test: "Handstand hold", date: days(i * 14), side: "both", hold: 5 + i * 4, level: 1 + Math.floor(i / 2), quality: 4 + i });
    skill.push({ test: "Pistol squat", date: days(i * 14), side: "left", reps: i });
    skill.push({ test: "Pistol squat", date: days(i * 14), side: "right", reps: Math.max(0, i - 1) });
    screen.push({ date: days(i * 14), "Deep squat": Math.min(3, 1 + (i > 2 ? 1 : 0)), "Hurdle step L": 2, "Hurdle step R": i > 3 ? 2 : 1, "In-line lunge L": 2, "In-line lunge R": 2, "Shoulder mobility L": 2, "Shoulder mobility R": i > 1 ? 2 : 1, "Straight-leg raise L": 2, "Straight-leg raise R": 2, "Trunk stability push-up": i > 4 ? 3 : 2, "Rotary stability L": 2, "Rotary stability R": 2 });
  }
  const core = [], mcgill = [];
  for (let i = 0; i < 6; i++) {
    core.push({ test: "Plank", date: days(i * 14), side: "both", hold: 60 + i * 12 });
    core.push({ test: "Side plank", date: days(i * 14), side: "left", hold: 30 + i * 6 });
    core.push({ test: "Side plank", date: days(i * 14), side: "right", hold: 24 + i * 7 });
    core.push({ test: "Dead bug (control)", date: days(i * 14), side: "both", score: Math.min(5, 1 + i) });
    mcgill.push({ date: days(i * 14), flexor: 80 + i * 10, extensor: 100 + i * 12, right: 50 + i * 6, left: 45 + i * 7 });
  }
  const balance = [];
  for (let i = 0; i < 6; i++) {
    balance.push({ test: "Single-leg stance (eyes open)", date: days(i * 14), side: "left", hold: 20 + i * 5 });
    balance.push({ test: "Single-leg stance (eyes open)", date: days(i * 14), side: "right", hold: 15 + i * 6 });
    balance.push({ test: "Single-leg stance (eyes closed)", date: days(i * 14), side: "left", hold: 4 + i * 2, errors: 6 - i });
    balance.push({ test: "Single-leg stance (eyes closed)", date: days(i * 14), side: "right", hold: 3 + i * 2, errors: 7 - i });
    balance.push({ test: "Y-balance front", date: days(i * 14), side: "left", reach: 60 + i });
    balance.push({ test: "Y-balance front", date: days(i * 14), side: "right", reach: 58 + i });
    balance.push({ test: "Tandem stance", date: days(i * 14), side: "both", hold: 30 + i * 5 });
  }
  const mobility = [];
  for (let i = 0; i < 5; i++) {
    mobility.push({ test: "Wide sit", date: days(i * 14), side: "both", score: Math.min(5, 1 + i) });
    mobility.push({ test: "Hip internal rotation", date: days(i * 14), side: "left", angle: 30 + i * 3 });
    mobility.push({ test: "Hip internal rotation", date: days(i * 14), side: "right", angle: 26 + i * 4 });
    mobility.push({ test: "Sit and reach", date: days(i * 14), side: "both", dist: 12 + i });
  }
  return { body, meas, perf, heart, posture, mobility, balance, core, mcgill, skill, screen, cardio, cond, hyrox, endur, strength, saq, power };
}

// ---------- 4. Build charts (one chart = one measurement = one unit) ----------
const sortPts = (a) => a.sort((x, y) => (x[0] < y[0] ? -1 : 1));

function unitOf(label) {
  const m = label.match(/\(([^)]+)\)\s*$/);
  return m ? m[1] : "";
}
const cleanLabel = (label) => label.replace(/\s*\([^)]*\)\s*$/, "");

function seriesFrom(records, key) {
  // average duplicates on same date so the line stays clean
  const byDate = new Map();
  for (const r of records) {
    const val = r.v[key];
    if (r.date && typeof val === "number") {
      const e = byDate.get(r.date) ?? [0, 0];
      e[0] += val; e[1] += 1;
      byDate.set(r.date, e);
    }
  }
  return sortPts([...byDate].map(([d, [s, n]]) => [d, Math.round((s / n) * 100) / 100]));
}

function bodyCharts(body) {
  const keys = ["Body weight (kg)", "Body fat (%)", "Body fat (kg)", "Muscle mass (kg)", "Skeletal muscle mass (kg)", "Visceral fat", "BMI"];
  const unitFix = { "Visceral fat": "level", BMI: "kg/m²" };
  return keys.map((k) => ({
    title: cleanLabel(k),
    unit: unitFix[k] ?? unitOf(k),
    points: seriesFrom(body, k),
    decimals: 1,
  }));
}

function measCharts(body, meas) {
  // Body Measurement DB wins; BCA DB fills any dates it lacks.
  const names = new Set();
  for (const r of [...body, ...meas]) for (const k of Object.keys(r.v)) if (/\((in|cm)\)\s*$/i.test(k)) names.add(k);
  const order = (k) => { const i = CIRC.findIndex((c) => k.toLowerCase().startsWith(c.toLowerCase())); return i < 0 ? 99 : i; };
  const list = [...names].sort((a, b) => order(a) - order(b) || a.localeCompare(b)).map((k) => {
    const m = new Map(seriesFrom(body, k));
    for (const [d, v] of seriesFrom(meas, k)) m.set(d, v);
    return { title: cleanLabel(k), unit: unitOf(k), points: sortPts([...m]), decimals: 1 };
  });
  // Waist-to-hip ratio (waist / hips from the same date)
  const find = (t) => list.find((c) => c.title.toLowerCase() === t);
  const waist = find("waist"), hips = find("hips") || find("hip");
  if (waist && hips) {
    const hm = new Map(hips.points);
    const pts = waist.points.filter(([d]) => hm.get(d) > 0).map(([d, v]) => [d, Math.round((v / hm.get(d)) * 1000) / 1000]);
    list.push({ title: "Waist-to-hip ratio", unit: "ratio", points: pts, decimals: 2, note: "Waist ÷ hips, using entries from the same date" });
  }
  return list;
}

function pickSection(testName, type, chosen) {
  const c = SECTION_LABELS[(chosen || "").trim().toLowerCase()];
  if (c) return c; // the "Section" column in Notion wins over keywords
  const n = testName.toLowerCase();
  for (const sec of config.sectionOrder) {
    if (config.sections[sec]?.keywords.some((w) => n.includes(w.toLowerCase()))) return sec;
  }
  return FALLBACK_BY_TYPE[type] || "muscular-endurance";
}

function perfCharts(perf, body) {
  const bw = seriesFrom(body, "Body weight (kg)");
  const bwOn = (d) => { let last = null; for (const [bd, v] of bw) { if (bd <= d) last = v; else break; } return last ?? (bw[0]?.[1] ?? null); };
  const groups = new Map();
  for (const r of perf) {
    const key = r.test.toLowerCase();
    if (!groups.has(key)) groups.set(key, { name: r.test, rows: [] });
    groups.get(key).rows.push(r);
  }
  const sections = Object.fromEntries(config.sectionOrder.map((k) => [k, []]));
  for (const { name, rows } of groups.values()) {
    const sec = pickSection(name, rows[0].type, rows.find((r) => r.section)?.section);
    const metrics = [];
    const add = (suffix, unit, fn, decimals = 1, note) => {
      const recs = rows.map((r) => ({ date: r.date, v: { x: fn(r) } })).filter((r) => typeof r.v.x === "number" && isFinite(r.v.x));
      const points = seriesFrom(recs, "x");
      if (points.length) metrics.push({ label: unit === suffix ? suffix : suffix + " (" + unit + ")", unit, points, decimals, note });
    };
    add("Load", "kg", (r) => r.kg);
    add("Reps", "reps", (r) => r.reps);
    if (rows.some((r) => r.kg != null && r.reps != null)) {
      add("Estimated 1RM", "kg", (r) => (r.kg != null && r.reps ? (r.reps === 1 ? r.kg : r.kg * (1 + r.reps / 30)) : null), 1, "Calculated (Epley formula) from your load and reps");
      add("Relative strength", "× body weight", (r) => { const w = bwOn(r.date); return r.kg != null && r.reps && w ? (r.reps === 1 ? r.kg : r.kg * (1 + r.reps / 30)) / w : null; }, 2, "Estimated 1RM ÷ your body weight at that date");
      add("Volume load", "kg × reps", (r) => (r.kg != null && r.reps != null ? r.kg * r.reps : null), 0, "Weight × reps (hypertrophy-related)");
    }
    add("Hold time", "sec", (r) => r.sec);
    add("Distance", "km", (r) => r.km, 2);
    add("Distance", "miles", (r) => r.mi, 2);
    add("Duration", "min", (r) => r.min);
    if (rows.some((r) => r.km && r.min)) add("Pace", "min/km", (r) => (r.km && r.min ? r.min / r.km : null), 2, "Duration ÷ distance (lower is faster)");
    if (metrics.length) sections[sec].push({ title: name, tabs: metrics });
  }
  return sections;
}

// ---------- Nutrition (calories and macros) ----------
// Reads the Nutrition Log (Total columns work out the food list maths in Notion) and Daily targets. Meal names and notes are never published.
function readNutrition(rows) {
  return rows.map((r) => {
    const p = r.properties;
    return { date: dateOf(p["Date"]), kcal: num(p["Total kcal"]) ?? num(p["Calories (kcal)"]), pro: num(p["Total protein (g)"]) ?? num(p["Protein (g)"]), carb: num(p["Total carbs (g)"]) ?? num(p["Carbs (g)"]), fat: num(p["Total fats (g)"]) ?? num(p["Fats (g)"]), water: num(p["Water (L)"]) };
  }).filter((r) => r.date);
}
function readTargets(rows) {
  return rows.map((r) => {
    const p = r.properties;
    return { from: dateOf(p["Starts on"]) || "0000-00-00", kcal: num(p["Calories (kcal)"]), pro: num(p["Protein (g)"]), carb: num(p["Carbs (g)"]), fat: num(p["Fats (g)"]), water: num(p["Water (L)"]) };
  }).sort((a, b) => (a.from < b.from ? -1 : 1));
}
// One record per logged day: totals plus the target that was active on that day.
function nutritionDays(rows, targets) {
  const by = new Map();
  for (const r of rows) {
    const e = by.get(r.date) ?? { d: r.date, kcal: null, pro: null, carb: null, fat: null, water: null };
    for (const k of ["kcal", "pro", "carb", "fat", "water"]) if (isN(r[k])) e[k] = (e[k] ?? 0) + r[k];
    by.set(r.date, e);
  }
  const days = [...by.values()].sort((a, b) => (a.d < b.d ? -1 : 1));
  for (const d of days) {
    const t = [...targets].reverse().find((x) => x.from <= d.d) || {};
    d.t = { kcal: t.kcal ?? null, pro: t.pro ?? null, carb: t.carb ?? null, fat: t.fat ?? null, water: t.water ?? null };
    for (const k of ["kcal", "pro", "carb", "fat", "water"]) if (isN(d[k])) d[k] = Math.round(d[k] * 10) / 10;
  }
  return days;
}
function sampleNutrition() {
  const rows = [], targets = [{ from: "2025-01-01", kcal: 2600, pro: 160, carb: 300, fat: 80, water: 3 }, { from: "2026-06-01", kcal: 2300, pro: 175, carb: 240, fat: 70, water: 3.5 }];
  const start = Date.UTC(2025, 0, 1);
  for (let i = 0; i < 700; i++) {
    if (i % 9 === 4) continue;
    const date = new Date(start + i * 86400000).toISOString().slice(0, 10);
    const w = Math.sin(i / 6);
    rows.push({ date, kcal: Math.round(2450 + w * 260 - (i > 500 ? 150 : 0)), pro: Math.round(165 + w * 15), carb: Math.round(275 + w * 40), fat: Math.round(75 + w * 8), water: Math.round((3 + w * 0.5) * 10) / 10 });
  }
  return { rows, targets };
}

function nutritionPage(sec, days, updated) {
  const payload = JSON.stringify(days).replace(/</g, "\\u003c");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta http-equiv="refresh" content="900"><title>${esc(sec.title)}</title>
<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js"></script>
<style>
*{box-sizing:border-box}body{margin:0;background:#0b0d10;color:#e8ecf1;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Roboto,sans-serif;padding:20px}
header{display:flex;align-items:baseline;gap:12px;margin-bottom:14px;flex-wrap:wrap}
h1{font-size:15px;letter-spacing:.14em;text-transform:uppercase;margin:0;font-weight:700}
.num{color:${sec.accent};font-weight:800}.upd{margin-left:auto;font-size:11px;color:#6b7683}
.rng{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:14px}.rng button{background:#171c22;color:#9aa5b1;border:1px solid #232b34;border-radius:999px;padding:7px 14px;font-size:12px;font-family:inherit}.rng button.on{background:${sec.accent};color:#0b0d10;border-color:${sec.accent};font-weight:700}
.hint{font-size:11px;color:#6b7683;margin:-6px 0 14px}
.tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:10px;margin-bottom:14px}
.tile{background:#12161b;border:1px solid #1d232b;border-radius:12px;padding:12px}
.tile .k{font-size:11px;color:#6b7683}.tile .v{font-size:22px;font-weight:800;margin-top:2px}.tile .v small{font-size:11px;color:#6b7683;font-weight:500;margin-left:3px}.tile .s{font-size:11px;color:#6b7683;margin-top:2px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px}
.card{background:#12161b;border:1px solid #1d232b;border-radius:14px;padding:16px 16px 10px}
.top{display:flex;justify-content:space-between;align-items:flex-start;gap:8px}
.t{font-size:13px;font-weight:600}.u{font-size:11px;color:#6b7683;margin-top:2px}
.big{font-size:26px;font-weight:800;text-align:right;line-height:1}.big small{font-size:11px;color:#6b7683;font-weight:500;margin-left:3px}
.d{font-size:11px;text-align:right;margin-top:4px;color:#6b7683}
.cv{position:relative;height:170px;margin-top:10px}
.empty{color:#6b7683;font-size:13px;border:1px dashed #2a323c;border-radius:14px;padding:28px;text-align:center}
</style></head><body>
<header><h1><span class="num">${String(sec.n).padStart(2, "0")}</span> &nbsp;${esc(sec.title)}</h1><span class="upd">Updated ${esc(updated)}</span></header>
<div class="rng" id="rng"></div><div class="hint" id="hint"></div>
<div class="tiles" id="tiles"></div>
<div class="grid" id="g"></div>
<script>
const DAYS=${payload};const ACCENT=${JSON.stringify(sec.accent)};
const METRICS=[
 {k:"kcal",title:"Calories",unit:"kcal",dec:0,color:"#fbbf24",bar:true},
 {k:"pro",title:"Protein",unit:"g",dec:0,color:"#f87171"},
 {k:"carb",title:"Carbs",unit:"g",dec:0,color:"#60a5fa"},
 {k:"fat",title:"Fats",unit:"g",dec:0,color:"#a3e635"},
 {k:"water",title:"Water",unit:"L",dec:1,color:"#67e8f9"}];
const RANGES=[["7 days",7],["30 days",30],["90 days",90],["1 year",365],["All",0]];
const fmtD=(s)=>new Date(s+"T00:00:00Z").toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"2-digit",timeZone:"UTC"});
const fmtM=(s)=>new Date(s+"T00:00:00Z").toLocaleDateString("en-GB",{month:"short",year:"2-digit",timeZone:"UTC"});
const addDays=(s,n)=>new Date(Date.parse(s+"T00:00:00Z")+n*86400000).toISOString().slice(0,10);
const weekStart=(s)=>{const d=new Date(s+"T00:00:00Z");const w=(d.getUTCDay()+6)%7;return addDays(s,-w);};
const g=document.getElementById("g"),tiles=document.getElementById("tiles"),rngEl=document.getElementById("rng"),hint=document.getElementById("hint");
let charts=[],sel=1;
const avg=(a)=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
function bucketed(rows,mode){
  if(mode==="day")return rows.map((r)=>({label:r.d,r:[r]}));
  const m=new Map();
  for(const r of rows){const key=mode==="week"?weekStart(r.d):r.d.slice(0,7)+"-01";if(!m.has(key))m.set(key,[]);m.get(key).push(r);}
  return [...m].map(([label,r])=>({label,r}));
}
function render(){
  charts.forEach((c)=>c.destroy());charts=[];g.innerHTML="";
  [...rngEl.children].forEach((b,i)=>b.classList.toggle("on",i===sel));
  if(!DAYS.length){g.outerHTML='<div class="empty">No meals logged yet. Add meals in Notion and they appear here after the next update.</div>';tiles.innerHTML="";return;}
  const last=DAYS[DAYS.length-1].d,n=RANGES[sel][1];
  const rows=n?DAYS.filter((r)=>r.d>addDays(last,-n)):DAYS;
  const span=rows.length?(Date.parse(rows[rows.length-1].d)-Date.parse(rows[0].d))/86400000+1:0;
  const mode=span<=100?"day":span<=400?"week":"month";
  hint.textContent=(mode==="day"?"Each point is one day you logged.":mode==="week"?"Each point is the average of the days you logged that week.":"Each point is the average of the days you logged that month.")+" Dashed line = your target.";
  // tiles: latest logged day and average of the chosen range
  const L=DAYS[DAYS.length-1];
  tiles.innerHTML="";
  METRICS.forEach((m)=>{
    const v=L[m.k],t=L.t[m.k],a=avg(rows.map((r)=>r[m.k]).filter((x)=>typeof x==="number"));
    const el=document.createElement("div");el.className="tile";
    el.innerHTML='<div class="k"></div><div class="v"><span></span><small></small></div><div class="s"></div>';
    el.querySelector(".k").textContent=m.title+" · "+fmtD(L.d);
    el.querySelector(".v span").textContent=typeof v==="number"?v.toFixed(m.dec):"-";
    el.querySelector("small").textContent=m.unit+(t?" / "+t.toFixed(m.dec):"");
    el.querySelector(".s").textContent=(a===null?"":"Average "+a.toFixed(m.dec)+" "+m.unit)+(t&&typeof v==="number"?" · "+(v>=t?"+":"")+(v-t).toFixed(m.dec)+" vs target":"");
    tiles.appendChild(el);
  });
  const buckets=bucketed(rows,mode);
  METRICS.forEach((m)=>{
    const pts=buckets.map((b)=>({label:b.label,y:avg(b.r.map((r)=>r[m.k]).filter((x)=>typeof x==="number")),t:avg(b.r.map((r)=>r.t[m.k]).filter((x)=>typeof x==="number"))}));
    const data=pts.filter((p)=>p.y!==null);
    const card=document.createElement("div");card.className="card";
    card.innerHTML='<div class="top"><div><div class="t"></div><div class="u"></div></div><div><div class="big"><span></span><small></small></div><div class="d"></div></div></div><div class="cv"><canvas></canvas></div>';
    card.querySelector(".t").textContent=m.title;
    g.appendChild(card);
    if(!data.length){card.querySelector(".cv").outerHTML='<div class="empty" style="margin-top:12px">No '+m.title.toLowerCase()+' logged in this range.</div>';return;}
    const av=avg(data.map((p)=>p.y));
    card.querySelector(".u").textContent="Unit: "+m.unit+" · "+rows.length+" day"+(rows.length===1?"":"s")+" logged";
    card.querySelector(".big span").textContent=av.toFixed(m.dec);card.querySelector("small").textContent=m.unit+" avg";
    const tAvg=avg(pts.map((p)=>p.t).filter((x)=>x!==null));
    card.querySelector(".d").textContent=tAvg?"Target "+tAvg.toFixed(m.dec)+" "+m.unit:"No target set";
    const labelFmt=(l)=>mode==="month"?fmtM(l):fmtD(l);
    const ds=[{type:m.bar?"bar":"line",label:m.title,data:pts.map((p)=>p.y),borderColor:m.color,backgroundColor:m.bar?m.color+"aa":m.color+"22",fill:!m.bar,tension:.3,pointRadius:pts.length>40?0:3,borderWidth:2,spanGaps:true,order:2}];
    if(tAvg)ds.push({type:"line",label:"Target",data:pts.map((p)=>p.t),borderColor:"#e8ecf1",borderDash:[5,4],pointRadius:0,borderWidth:1.5,spanGaps:true,order:1});
    charts.push(new Chart(card.querySelector("canvas"),{data:{labels:pts.map((p)=>p.label),datasets:ds},
      options:{responsive:true,maintainAspectRatio:false,animation:false,
        plugins:{legend:{display:!!tAvg,labels:{color:"#9aa5b1",boxWidth:12,font:{size:10}}},tooltip:{callbacks:{title:(i)=>(mode==="week"?"Week of ":"")+labelFmt(pts[i[0].dataIndex].label),label:(i)=>i.dataset.label+": "+(i.parsed.y===null?"-":i.parsed.y.toFixed(m.dec))+" "+m.unit}}},
        scales:{x:{grid:{display:false},ticks:{maxTicksLimit:4,color:"#6b7683",font:{size:10},callback:function(v){return labelFmt(this.getLabelForValue(v));}}},
                y:{beginAtZero:!!m.bar,grace:"10%",grid:{color:"#1d232b"},ticks:{maxTicksLimit:4,color:"#6b7683",font:{size:10}},title:{display:true,text:m.unit,color:"#6b7683",font:{size:10}}}}}}));
  });
}
RANGES.forEach(([label],i)=>{const b=document.createElement("button");b.textContent=label;b.onclick=()=>{sel=i;render();};rngEl.appendChild(b);});
render();
</script></body></html>`;
}

// ---------- Streaks (habits and training | meals, water and recovery) ----------
// Reads only dates and yes/no results. Session names, meal names and notes are never published.
const dayAdd = (iso, n) => new Date(Date.parse(iso + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
function readSessions(rows) {
  return rows.map((r) => ({ date: dateOf(r.properties["Date"]), done: r.properties["Status"]?.select?.name === "Done" })).filter((r) => r.date);
}
function readHabits(rows) {
  return rows.map((r) => {
    const p = r.properties;
    const date = dateOf(p["Date"]) || (r.created_time ? new Date(Date.parse(r.created_time) + UTC_OFFSET_H * 3600000).toISOString().slice(0, 10) : null);
    const checks = {};
    for (const h of HABIT_FIELDS) checks[h] = p[h]?.checkbox === true;
    return { date, checks, sleep: num(p["Sleep (h)"]), mood: num(p["Mood (1-5)"]), energy: num(p["Energy (1-5)"]) };
  }).filter((r) => r.date);
}
function streakStats(set, today) {
  let cur = 0, d = set.has(today) ? today : dayAdd(today, -1);
  while (set.has(d)) { cur++; d = dayAdd(d, -1); }
  let best = 0, run = 0, prev = null;
  for (const x of [...set].filter((x) => x <= today).sort()) { run = prev && dayAdd(prev, 1) === x ? run + 1 : 1; best = Math.max(best, run); prev = x; }
  const last = [];
  for (let i = 6; i >= 0; i--) { const x = dayAdd(today, -i); last.push({ d: x, on: set.has(x) }); }
  const n30 = Array.from({ length: 30 }, (_, i) => dayAdd(today, -i)).filter((x) => set.has(x)).length;
  return { cur, best, last, n30, todayDone: set.has(today) };
}
// Notion-style line icons (stroke follows the text colour, no emoji)
const ICON_PATHS = {
  train: '<path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/>',
  meal: '<path d="M3 2v7a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6a2 2 0 0 0 2 2h3zm0 0v7"/>',
  water: '<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>',
  sleep: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4"/>',
  bookopen: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2zM22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
  sparkle: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/>',
  bulb: '<path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.8.7 1 1.3 1 2.3h6c0-1 .2-1.6 1-2.3A7 7 0 0 0 12 2z"/>',
  ban: '<circle cx="12" cy="12" r="10"/><path d="M4.9 4.9l14.2 14.2"/>',
  star: '<path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8-6.2-3.2-6.2 3.2L7 14.2 2 9.3l6.9-1z"/>',
  dot: '<circle cx="12" cy="12" r="2"/>',
};
const HABIT_ICON = { "Wake up 5:30 AM": "sun", "Qirah": "bookopen", "Personal hygiene": "sparkle", "Philosophy book": "book", "Learning": "bulb", "No SDPF": "ban", "5 Salah": "star" };
const svgIcon = (k) => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[k] || ICON_PATHS.dot}</svg>`;
function buildStreaks(sessions, nutrition, habits, today) {
  const train = new Set(sessions.filter((r) => r.done).map((r) => r.date));
  const waterBy = new Map(), meal = new Set();
  for (const r of nutrition) {
    if (isN(r.water)) waterBy.set(r.date, (waterBy.get(r.date) ?? 0) + r.water);
    if (isN(r.kcal) && r.kcal > 0) meal.add(r.date);
  }
  const water = new Set([...waterBy].filter(([, v]) => v >= WATER_GOAL - 1e-9).map(([k]) => k));
  const sleep = new Set(habits.filter((r) => isN(r.sleep) && r.sleep >= SLEEP_GOAL_H).map((r) => r.date));
  const left = [{ icon: "train", title: "Training", rule: "Counts when a session is marked Done. Rest days break it.", color: "#ffa344", ...streakStats(train, today) }];
  for (const h of HABIT_FIELDS) left.push({ icon: HABIT_ICON[h] || "dot", title: h, rule: "Counts when the habit is ticked.", color: "#ffa344", ...streakStats(new Set(habits.filter((r) => r.checks[h]).map((r) => r.date)), today) });
  const right = [
    { icon: "meal", title: "Meals logged", rule: "Counts when at least one meal is in your Nutrition Log.", color: "#4dab9a", ...streakStats(meal, today) },
    { icon: "water", title: WATER_GOAL + " L Water", rule: "Counts when the day's water adds up to " + WATER_GOAL + " L or more.", color: "#529cca", ...streakStats(water, today) },
    { icon: "sleep", title: "Recovery · sleep " + SLEEP_GOAL_H + " h+", rule: "Counts when Sleep (h) in Habits is " + SLEEP_GOAL_H + " or more.", color: "#9a6dd7", ...streakStats(sleep, today) },
  ];
  return { left, right };
}
function sampleStreaks(today) {
  const sess = [], nut = [], hab = [];
  for (let i = 0; i < 120; i++) {
    const d = dayAdd(today, -i);
    if (i > 2 && i % 3 !== 0) sess.push({ date: d, done: true });
    if (i !== 5 && i !== 6) nut.push({ date: d, kcal: 2200, water: i % 7 === 3 ? 2 : 3.2 });
    const checks = {};
    HABIT_FIELDS.forEach((h, k) => { checks[h] = i % (k + 4) !== 2; });
    hab.push({ date: d, checks, sleep: i % 5 === 1 ? 6 : 7.5 });
  }
  return buildStreaks(sess, nut, hab, today);
}
function streaksPage(sec, st, today, updated) {
  const row = (s) => `<div class="s" style="--a:${s.color}" title="${esc(s.rule)}">
<span class="i">${svgIcon(s.icon)}</span>
<div class="n"><div class="t">${esc(s.title)}</div><div class="m">best ${s.best} · ${s.n30}/30 days${s.todayDone ? ' · <span class="ok">done today</span>' : ""}</div></div>
<div class="dots">${s.last.map((x) => `<i class="${x.on ? "on" : ""}" title="${x.d}"></i>`).join("")}</div>
<div class="v"><b>${s.cur}</b> <span>${s.cur === 1 ? "day" : "days"}</span></div></div>`;
  const warn = st.missing && st.missing.length ? `<div class="w">Cannot read: <b>${st.missing.map(esc).join(", ")}</b>. In Notion, open that table, tap ••• then Connections, and add Athletic Charts. Then run the update again.</div>` : "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta http-equiv="refresh" content="900"><title>${esc(sec.title)}</title>
<style>
:root{--bg:#191919;--tx:rgba(255,255,255,.81);--mu:rgba(255,255,255,.46);--ln:rgba(255,255,255,.094);--off:rgba(255,255,255,.1);--ok:#4dab9a;--wbg:rgba(255,163,68,.12)}
@media(prefers-color-scheme:light){:root{--bg:#fff;--tx:#37352f;--mu:rgba(55,53,47,.55);--ln:rgba(55,53,47,.09);--off:rgba(55,53,47,.1);--ok:#0f7b6c;--wbg:rgba(217,115,13,.1)}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--tx);font-family:ui-sans-serif,-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif;font-size:16px;line-height:1.5;padding:8px 6px;-webkit-font-smoothing:antialiased}
.g{display:grid;grid-template-columns:1fr 1fr;gap:12px 40px}
@media(max-width:620px){.g{grid-template-columns:1fr}}
h2{font-size:16px;font-weight:600;margin:0 0 6px;padding-bottom:6px;border-bottom:1px solid var(--ln)}
.s{display:flex;align-items:center;gap:10px;padding:8px 2px;border-bottom:1px solid var(--ln)}
.i{width:24px;height:24px;display:flex;align-items:center;justify-content:center;color:var(--tx);opacity:.8;flex:none}
.n{flex:1;min-width:0}.t{font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.m{font-size:12px;color:var(--mu)}.ok{color:var(--ok)}
.dots{display:flex;gap:3px}.dots i{width:9px;height:9px;border-radius:2px;background:var(--off)}.dots i.on{background:var(--a)}
.v{min-width:64px;text-align:right;white-space:nowrap}.v b{font-size:18px;font-weight:600;color:var(--a)}.v span{font-size:12px;color:var(--mu)}
.w{background:var(--wbg);border-radius:6px;padding:10px 12px;margin-bottom:12px;font-size:14px}
.f{color:var(--mu);font-size:12px;margin-top:12px}
</style></head><body>
${warn}
<div class="g"><section><h2>Habits and training</h2>${st.left.map(row).join("")}</section>
<section><h2>Nutrition, water and recovery</h2>${st.right.map(row).join("")}</section></div>
<div class="f">Squares show the last 7 days, newest on the right. Streaks count up to ${today}. Updated ${updated}.</div></body></html>`;
}

// ---------- Daily check-in trackers (sleep, mood, energy) ----------
const TRACKERS = [
  { id: "sleep", n: 14, title: "Sleep", unit: "hours", key: "sleep", color: "#9a6dd7", min: 0, max: 12, step: 2, dec: 1, help: "Fill in Sleep (h) on today's card in Habits." },
  { id: "mood", n: 15, title: "Mood", unit: "out of 5", key: "mood", color: "#ffdc49", min: 0, max: 5, step: 1, dec: 1, help: "Fill in Mood (1-5) on today's card in Habits." },
  { id: "energy", n: 16, title: "Energy", unit: "out of 5", key: "energy", color: "#ffa344", min: 0, max: 5, step: 1, dec: 1, help: "Fill in Energy (1-5) on today's card in Habits." },
];
function trackerDays(habits, key) {
  const by = new Map();
  for (const r of habits) if (isN(r[key])) { const e = by.get(r.date) ?? []; e.push(r[key]); by.set(r.date, e); }
  return [...by].map(([d, a]) => ({ d, v: Math.round((a.reduce((x, y) => x + y, 0) / a.length) * 10) / 10 })).sort((a, b) => (a.d < b.d ? -1 : 1));
}
function sampleHabits(today) {
  const out = [];
  for (let i = 150; i >= 0; i--) if (i % 6 !== 4) out.push({ date: dayAdd(today, -i), checks: {}, sleep: Math.round((7 + Math.sin(i / 5) * 1.2) * 10) / 10, mood: Math.max(1, Math.min(5, Math.round(3.5 + Math.sin(i / 7) * 1.4))), energy: Math.max(1, Math.min(5, Math.round(3.3 + Math.cos(i / 6) * 1.5))) });
  return out;
}
function trackerPage(sec, days, updated) {
  const t = sec.tracker;
  const payload = JSON.stringify(days).replace(/</g, "\\u003c");
  const cfg = JSON.stringify({ title: t.title, unit: t.unit, color: t.color, min: t.min, max: t.max, step: t.step, dec: t.dec, help: t.help }).replace(/</g, "\\u003c");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta http-equiv="refresh" content="900"><title>${esc(sec.title)}</title>
<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js"></script>
<style>
:root{--bg:#191919;--tx:rgba(255,255,255,.81);--mu:rgba(255,255,255,.46);--ln:rgba(255,255,255,.094);--btn:rgba(255,255,255,.08)}
@media(prefers-color-scheme:light){:root{--bg:#fff;--tx:#37352f;--mu:rgba(55,53,47,.55);--ln:rgba(55,53,47,.09);--btn:rgba(55,53,47,.07)}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--tx);font-family:ui-sans-serif,-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif;font-size:16px;line-height:1.5;padding:8px 6px;-webkit-font-smoothing:antialiased}
.top{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;border-bottom:1px solid var(--ln);padding-bottom:8px;margin-bottom:10px}
.tiles{display:flex;gap:28px}.tiles b{display:block;font-size:22px;font-weight:600;color:${t.color};line-height:1.2}.tiles small{color:var(--mu);font-size:12px}
.btns{display:flex;gap:6px}.btns button{font:inherit;font-size:13px;color:var(--tx);background:var(--btn);border:0;border-radius:6px;padding:4px 10px}
.btns button.on{background:${t.color};color:#191919;font-weight:600}
.box{position:relative;height:240px}
.e{color:var(--mu);font-size:14px;padding:30px 4px}
.f{color:var(--mu);font-size:12px;margin-top:8px}
</style></head><body>
<div class="top"><div class="tiles"><div><b id="a">-</b><small>latest</small></div><div><b id="b">-</b><small id="bl">average</small></div><div><b id="c">-</b><small>days logged</small></div></div><div class="btns" id="r"></div></div>
<div class="box"><canvas id="cv"></canvas></div><div class="e" id="e" hidden></div>
<div class="f">Dotted line is the 7-day average. Updated ${updated}.</div>
<script>
const D=${payload},C=${cfg};
const RANGES=[["30 days",30],["90 days",90],["1 year",365],["All",0]];
let sel=0,chart=null;
const cs=getComputedStyle(document.documentElement);
const iso=(d)=>d.toISOString().slice(0,10);
const fmt=(s)=>{const d=new Date(s+"T00:00:00Z");return d.getUTCDate()+" "+d.toLocaleString("en",{month:"short",timeZone:"UTC"});};
const avg=(a)=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
const roll=D.map((r,i)=>({d:r.d,v:avg(D.slice(Math.max(0,i-6),i+1).map((x)=>x.v))}));
const rb=document.getElementById("r");
RANGES.forEach(([l],i)=>{const b=document.createElement("button");b.textContent=l;b.onclick=()=>{sel=i;render();};rb.appendChild(b);});
function render(){
  [...rb.children].forEach((b,i)=>b.classList.toggle("on",i===sel));
  const days=RANGES[sel][1],cut=days?iso(new Date(Date.now()-days*864e5)):"0000";
  const rows=D.filter((r)=>r.d>=cut),rl=roll.filter((r)=>r.d>=cut);
  document.getElementById("a").textContent=D.length?D[D.length-1].v.toFixed(C.dec):"-";
  const av=avg(rows.map((r)=>r.v));
  document.getElementById("b").textContent=av===null?"-":av.toFixed(C.dec);
  document.getElementById("bl").textContent="average · "+RANGES[sel][0].toLowerCase();
  document.getElementById("c").textContent=rows.length;
  const empty=!rows.length;
  document.getElementById("e").hidden=!empty;document.querySelector(".box").style.display=empty?"none":"block";
  if(empty){document.getElementById("e").textContent="No entries in this range yet. "+C.help;if(chart){chart.destroy();chart=null;}return;}
  const mu=cs.getPropertyValue("--mu").trim(),ln=cs.getPropertyValue("--ln").trim();
  if(chart)chart.destroy();
  chart=new Chart(document.getElementById("cv"),{type:"line",data:{labels:rows.map((r)=>r.d),datasets:[
    {label:C.title,data:rows.map((r)=>r.v),borderColor:C.color,backgroundColor:C.color+"33",pointBackgroundColor:C.color,pointRadius:rows.length>60?0:3,borderWidth:2,tension:.3,fill:false,spanGaps:true},
    ...(rows.length>7?[{label:"7-day average",data:rl.map((r)=>r.v),borderColor:mu,borderDash:[2,4],pointRadius:0,borderWidth:1.5,tension:.3,fill:false}]:[])]},
    options:{responsive:true,maintainAspectRatio:false,animation:false,plugins:{legend:{display:false},tooltip:{callbacks:{title:(i)=>fmt(rows[i[0].dataIndex].d),label:(i)=>i.dataset.label+": "+i.parsed.y.toFixed(C.dec)+" "+C.unit}}},
      scales:{x:{grid:{display:false},ticks:{maxTicksLimit:5,color:mu,font:{size:11},callback:function(v){return fmt(this.getLabelForValue(v));}}},
        y:{min:C.min,max:C.max,grid:{color:ln},border:{display:false},ticks:{stepSize:C.step,color:mu,font:{size:11}}}}}});
}
render();
</script></body></html>`;
}

// ---------- 5. HTML ----------
const SECTIONS = [
  { id: "body-composition", n: 1, title: "BCA · Body Composition", accent: "#5eead4" },
  { id: "body-measurements", n: 1, title: "BCA · Body Measurements", accent: "#7dd3fc" },
  { id: "posture", n: 2, title: "Posture", accent: "#86efac" },
  { id: "flexibility-mobility", n: 3, title: "Flexibility & Mobility", accent: "#a78bfa" },
  { id: "balance", n: 4, title: "Balance", accent: "#67e8f9" },
  { id: "core", n: 5, title: "Core Endurance & Stability · all", accent: "#fcd34d" },
  { id: "core-tracker", n: 5, title: "Core · Core tracker", accent: "#fcd34d" },
  { id: "core-mcgill", n: 5, title: "Core · McGill torso endurance", accent: "#fcd34d" },
  { id: "movement-skills", n: 6, title: "Movement & Skills · all", accent: "#4ade80" },
  { id: "movement-skill", n: 6, title: "Movement · Skill tracker", accent: "#4ade80" },
  { id: "movement-screen", n: 6, title: "Movement · Movement screen", accent: "#4ade80" },
  { id: "cardiovascular", n: 7, title: "Cardiovascular · all", accent: "#f87171" },
  { id: "cardio-heart", n: 7, title: "Cardio · Heart readings", accent: "#f87171" },
  { id: "cardio-sessions", n: 7, title: "Cardio · Sessions and tests", accent: "#f87171" },
  { id: "cardio-conditioning", n: 7, title: "Cardio · Conditioning workouts", accent: "#f87171" },
  { id: "cardio-hyrox", n: 7, title: "Cardio · Hyrox", accent: "#f87171" },
  { id: "muscular-endurance", n: 8, title: "Muscular Endurance", accent: "#fb7185" },
  { id: "muscular-strength", n: 9, title: "Muscular Strength", accent: "#fb923c" },
  { id: "saq", n: 10, title: "SAQ · Speed, Agility, Quickness", accent: "#f0abfc" },
  { id: "power", n: 11, title: "Power", accent: "#facc15" },
  { id: "nutrition", n: 12, title: "Nutrition · Calories and macros", accent: "#fbbf24" },
  { id: "streaks", n: 13, title: "Streaks · Habits, training, nutrition, recovery", accent: "#fb923c" },
  ...TRACKERS.map((t) => ({ id: t.id, n: t.n, title: t.title + " · Daily check-in", accent: t.color, tracker: t })),
];

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function page(sec, charts, updated) {
  const payload = JSON.stringify(charts).replace(/</g, "\\u003c");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta http-equiv="refresh" content="900"><title>${esc(sec.title)}</title>
<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js"></script>
<style>
*{box-sizing:border-box}body{margin:0;background:#0b0d10;color:#e8ecf1;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Roboto,sans-serif;padding:20px}
header{display:flex;align-items:baseline;gap:12px;margin-bottom:18px;flex-wrap:wrap}
h1{font-size:15px;letter-spacing:.14em;text-transform:uppercase;margin:0;font-weight:700}
.num{color:${sec.accent};font-weight:800}.upd{margin-left:auto;font-size:11px;color:#6b7683}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:14px}
.card{background:#12161b;border:1px solid #1d232b;border-radius:14px;padding:16px 16px 10px}
.top{display:flex;justify-content:space-between;align-items:flex-start;gap:8px}
.t{font-size:13px;font-weight:600}.u{font-size:11px;color:#6b7683;margin-top:2px}
.big{font-size:26px;font-weight:800;text-align:right;line-height:1}.big small{font-size:11px;color:#6b7683;font-weight:500;margin-left:3px}
.d{font-size:11px;text-align:right;margin-top:4px;color:#6b7683}
.up{color:${sec.accent}}
.cv{position:relative;height:150px;margin-top:10px}
.note{font-size:10.5px;color:#6b7683;margin:2px 0 4px}
.tabs{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}.tabs button{background:#171c22;color:#9aa5b1;border:1px solid #232b34;border-radius:999px;padding:5px 11px;font-size:11px;font-family:inherit}.tabs button.on{background:${sec.accent};color:#0b0d10;border-color:${sec.accent};font-weight:700}
.none{color:#6b7683;font-size:12px;border:1px dashed #2a323c;border-radius:10px;padding:34px 12px;margin:12px 0 8px;text-align:center}
.empty{color:#6b7683;font-size:13px;border:1px dashed #2a323c;border-radius:14px;padding:28px;text-align:center}
</style></head><body>
<header><h1><span class="num">${String(sec.n).padStart(2, "0")}</span> &nbsp;${esc(sec.title)}</h1><span class="upd">Updated ${esc(updated)}</span></header>
<div class="grid" id="g"></div>
<script>
const CHARTS=${payload};const ACCENT=${JSON.stringify(sec.accent)};
const fmtD=(ms)=>new Date(ms).toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"2-digit",timeZone:"UTC"});
const g=document.getElementById("g");
if(!CHARTS.length){g.outerHTML='<div class="empty">No entries for this section yet. Add records in Notion and they appear here after the next update.</div>';}
for(const c of CHARTS){
  const tabs=c.tabs||[{label:"",unit:c.unit,points:c.points,decimals:c.decimals,note:c.note,range:c.range,extra:c.extra,label1:c.label1}];
  const card=document.createElement("div");card.className="card";
  card.innerHTML='<div class="t"></div><div class="tabs"></div><div class="bd"></div>';
  card.querySelector(".t").textContent=c.title;
  const tabsEl=card.querySelector(".tabs"),bd=card.querySelector(".bd");
  g.appendChild(card);
  let chart=null;
  const show=(i)=>{
    const m=tabs[i];
    if(chart){chart.destroy();chart=null;}
    [...tabsEl.children].forEach((b,j)=>b.classList.toggle("on",j===i));
    if(!m.points.length){bd.innerHTML='<div class="u"></div><div class="none">No entries yet. Add this value in Notion and it will appear here.</div>';bd.querySelector(".u").textContent="Unit: "+m.unit;return;}
    const pts=m.points.map(([d,v])=>({x:Date.parse(d),y:v}));
    const ex=(m.extra||[]).map((e)=>({label:e.label,pts:e.points.map(([d,v])=>({x:Date.parse(d),y:v}))}));
    const allx=pts.concat(...ex.map((e)=>e.pts)).map((p)=>p.x);
    const last=pts[pts.length-1],first=pts[0];
    const diff=last.y-first.y;
    bd.innerHTML='<div class="top"><div class="u"></div><div><div class="big"><span></span><small></small></div><div class="d"></div></div></div><div class="note"></div><div class="cv"><canvas></canvas></div>';
    bd.querySelector(".u").textContent="Unit: "+m.unit+" · "+pts.length+" entr"+(pts.length===1?"y":"ies");
    bd.querySelector(".big span").textContent=last.y.toFixed(m.decimals);
    bd.querySelector("small").textContent=m.unit;
    bd.querySelector(".d").textContent=pts.length>1?((diff>=0?"+":"")+diff.toFixed(m.decimals)+" "+m.unit+" since "+fmtD(first.x)):"First entry "+fmtD(first.x);
    bd.querySelector(".note").textContent=[m.note||"",ex.length?"Left "+last.y.toFixed(m.decimals)+" · Right "+ex[0].pts[ex[0].pts.length-1].y.toFixed(m.decimals):""].filter(Boolean).join(" · ");
    const pad=pts.length===1?3*86400000:0;
    chart=new Chart(bd.querySelector("canvas"),{type:"line",
      data:{datasets:[{label:m.label1||"",data:pts,borderColor:ACCENT,backgroundColor:ACCENT+"22",fill:!ex.length,tension:.3,pointRadius:pts.length>25?0:3,pointBackgroundColor:ACCENT,borderWidth:2}].concat(ex.map((e)=>({label:e.label,data:e.pts,borderColor:"#e8ecf1",backgroundColor:"#e8ecf122",fill:false,tension:.3,pointRadius:e.pts.length>25?0:3,pointBackgroundColor:"#e8ecf1",borderWidth:2,borderDash:[5,4]})))},
      options:{responsive:true,maintainAspectRatio:false,animation:false,
        plugins:{legend:{display:ex.length>0,labels:{color:"#9aa5b1",boxWidth:12,font:{size:10}}},tooltip:{callbacks:{title:(i)=>fmtD(i[0].parsed.x),label:(i)=>i.parsed.y.toFixed(m.decimals)+" "+m.unit}}},
        scales:{x:{type:"linear",min:Math.min(...allx)-pad,max:Math.max(...allx)+pad,grid:{display:false},ticks:{maxTicksLimit:4,color:"#6b7683",font:{size:10},callback:(v)=>fmtD(v)}},
                y:{...(m.range?{min:m.range[0],max:m.range[1]}:{grace:"10%"}),grid:{color:"#1d232b"},ticks:{maxTicksLimit:4,color:"#6b7683",font:{size:10}},title:{display:true,text:m.unit,color:"#6b7683",font:{size:10}}}}}});
  };
  if(tabs.length>1)tabs.forEach((m,i)=>{const b=document.createElement("button");b.textContent=m.label;b.onclick=()=>show(i);tabsEl.appendChild(b);});
  show(0);
}
</script></body></html>`;
}

function indexPage(updated) {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="robots" content="noindex,nofollow"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Athletic Mode charts</title>
<style>body{background:#0b0d10;color:#e8ecf1;font-family:-apple-system,Segoe UI,sans-serif;padding:24px}a{display:block;color:#e8ecf1;text-decoration:none;padding:14px 16px;margin:8px 0;background:#12161b;border:1px solid #1d232b;border-radius:12px}small{color:#6b7683}</style></head><body>
<h2>ATHLETIC MODE · ANALYTICS</h2><small>Updated ${esc(updated)}</small>
${SECTIONS.map((s) => `<a href="${s.id}.html"><b style="color:${s.accent}">${String(s.n).padStart(2, "0")}</b> &nbsp;${esc(s.title)}</a>`).join("")}
</body></html>`;
}

// ---------- 6. Run ----------
// ---------- Client workspaces (one page per client; numbers and dates only, no names or notes) ----------
const ATHLETES_DB = process.env.NOTION_ATHLETES_DB || "434d769fcf2381889036fbc1a1932a11";
const CHECKINS_DB = process.env.NOTION_CHECKINS_DB || "43dd769fcf2381efb9d5fad098742126";
const ASSESS_DB = process.env.NOTION_ASSESS_DB || "434d769fcf2381678e92f958f5c7aa01";
const PERFLOG_DB = process.env.NOTION_PERFLOG_DB || "434d769fcf238146a23fc27dc4970a1e";
const CLIENT_SESS_DB = process.env.NOTION_CLIENT_SESS_DB || "434d769fcf23819faad5fff2b548fdb3";
const relIds = (p) => (p?.relation ?? []).map((x) => x.id);
async function readClients() {
  const miss = [];
  const ath = await fetchAllRows(ATHLETES_DB);
  const clients = new Map();
  for (const r of ath) {
    const n = r.properties["Athlete ID"]?.unique_id?.number;
    if (r.properties["Coaching Type"]?.select?.name === "Personal" || n == null) continue;
    clients.set(r.id, { n, rowId: r.id, checkins: [], assess: [], perf: [], sess: [] });
  }
  const each = async (db, label, fn) => {
    let rows = [];
    try { rows = await fetchAllRows(db); } catch (e) { miss.push(label); console.warn(label + " not readable (is it shared with the integration?):", e.message); return; }
    for (const r of rows) for (const id of relIds(r.properties["Athlete"])) { const c = clients.get(id); if (c) fn(c, r.properties); }
  };
  await each(CHECKINS_DB, "Client check-ins", (c, p) => { const d = dateOf(p["Date"]); if (d) c.checkins.push({ d, sleep: num(p["Sleep (h)"]), mood: num(p["Mood (1-5)"]), energy: num(p["Energy (1-5)"]), sore: num(p["Soreness (1-5)"]), weight: num(p["Body weight (kg)"]) }); });
  await each(ASSESS_DB, "Assessments", (c, p) => { const d = dateOf(p["Assessment Date"]); if (d) c.assess.push({ d, weight: num(p["Body Weight"]), fat: num(p["Body Fat Percentage"]), lean: num(p["Lean Body Mass"]), smm: num(p["Skeletal Muscle Mass"]), waist: num(p["Waist Circumference"]), chest: num(p["Chest Circumference"]), hip: num(p["Hip Circumference"]), thigh: num(p["Thigh Circumference"]), arm: num(p["Arm Circumference"]), mscore: num(p["Movement Score (1-5)"]), mpat: p["Movement Pattern"]?.select?.name || "" }); });
  await each(PERFLOG_DB, "Performance Log", (c, p) => { const d = dateOf(p["Test Date"]); const t = textOf(p["Test Name"]) || textOf(p["Record Name"]); if (d && t && isN(num(p["Result"]))) c.perf.push({ d, test: t, unit: p["Unit"]?.select?.name || "", v: num(p["Result"]), cat: p["Performance Category"]?.select?.name || "" }); });
  await each(CLIENT_SESS_DB, "Daily Sessions", (c, p) => { const d = dateOf(p["Session Date"]); if (d) c.sess.push({ d, done: p["Session Status"]?.select?.name === "Completed", rpe: num(p["Session RPE"]) }); });
  return { list: [...clients.values()].sort((a, b) => a.n - b.n), missing: miss };
}
function sampleClients(today) {
  const mk = (n, k) => {
    const c = { n, checkins: [], assess: [], perf: [], sess: [] };
    for (let i = 90; i >= 0; i--) {
      const d = dayAdd(today, -i);
      if (i % 3 !== 1) c.checkins.push({ d, sleep: Math.round((7 + Math.sin(i / 5 + k) * 1.1) * 10) / 10, mood: Math.max(1, Math.min(5, Math.round(3.5 + Math.sin(i / 7 + k) * 1.3))), energy: Math.max(1, Math.min(5, Math.round(3.3 + Math.cos(i / 6 + k) * 1.4))), sore: Math.max(1, Math.min(5, Math.round(2.5 + Math.sin(i / 4) * 1.5))), weight: i % 7 === 0 ? Math.round((80 - (90 - i) * 0.05 * k) * 10) / 10 : null });
      if (i % 3 === 0) c.sess.push({ d, done: i % 9 !== 0, rpe: 6 + (i % 4) });
      if (i % 30 === 0) { c.assess.push({ d, weight: 80 - (90 - i) * 0.05 * k, fat: 24 - (90 - i) * 0.03 * k, lean: 60 + (90 - i) * 0.02, smm: 32 + (90 - i) * 0.01, waist: 90 - (90 - i) * 0.04 * k }); c.perf.push({ d, test: "Back squat 5RM", unit: "kg", v: 80 + (90 - i) * 0.3 * k }); c.perf.push({ d, test: "Plank hold", unit: "seconds", v: 60 + (90 - i) * 0.5 }); }
    }
    return c;
  };
  return { list: [mk(1, 1), mk(2, 1.5)], missing: [] };
}
const weekStart = (iso) => { const d = new Date(Date.parse(iso + "T00:00:00Z")); const k = (d.getUTCDay() + 6) % 7; return dayAdd(iso, -k); };
function clientSections(c) {
  const line = (rows, key) => rows.filter((r) => isN(r[key])).map((r) => [r.d, r[key]]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const S = (label, color, pts) => ({ label, color, pts });
  const out = [];
  const wk = new Map();
  for (const s of c.sess) if (s.done) { const w = weekStart(s.d); wk.set(w, (wk.get(w) ?? 0) + 1); }
  const train = [];
  if (wk.size) train.push({ key: "training", title: "Sessions completed per week", unit: "sessions", dec: 0, bar: true, series: [S("Sessions", "#529cca", [...wk].sort((a, b) => (a[0] < b[0] ? -1 : 1)))] });
  const rpe = line(c.sess.filter((s) => s.done), "rpe");
  if (rpe.length) train.push({ key: "training", title: "Session effort (RPE)", unit: "out of 10", dec: 1, min: 0, max: 10, series: [S("RPE", "#ffa344", rpe)] });
  out.push({ name: "Training", cards: train });
  const chk = [];
  const sl = line(c.checkins, "sleep"); if (sl.length) chk.push({ key: "sleep", title: "Sleep", unit: "hours", dec: 1, min: 0, max: 12, series: [S("Sleep", "#9a6dd7", sl)] });
  const mo = line(c.checkins, "mood"), en = line(c.checkins, "energy");
  if (mo.length) chk.push({ key: "mood", title: "Mood", unit: "out of 5", dec: 1, min: 0, max: 5, series: [S("Mood", "#ffdc49", mo)] });
  if (en.length) chk.push({ key: "energy", title: "Energy", unit: "out of 5", dec: 1, min: 0, max: 5, series: [S("Energy", "#ffa344", en)] });
  const so = line(c.checkins, "sore"); if (so.length) chk.push({ key: "sleep", title: "Soreness", unit: "out of 5", dec: 1, min: 0, max: 5, series: [S("Soreness", "#e255a1", so)] });
  out.push({ name: "Daily check-in", cards: chk });
  const body = [];
  const wt = [...line(c.assess, "weight"), ...line(c.checkins, "weight")].sort((a, b) => (a[0] < b[0] ? -1 : 1));
  if (wt.length) body.push({ key: "bca", title: "Body weight", unit: "kg", dec: 1, series: [S("Weight", "#529cca", wt)] });
  const fat = line(c.assess, "fat"); if (fat.length) body.push({ key: "bca", title: "Body fat", unit: "%", dec: 1, series: [S("Body fat", "#ff7369", fat)] });
  const ln = line(c.assess, "lean"), sm = line(c.assess, "smm");
  if (ln.length || sm.length) body.push({ key: "bca", title: "Lean and muscle mass", unit: "kg", dec: 1, series: [S("Lean mass", "#4dab9a", ln), S("Skeletal muscle", "#9a6dd7", sm)].filter((s) => s.pts.length) });
  const wa = line(c.assess, "waist"); if (wa.length) body.push({ key: "bca", title: "Waist", unit: "cm", dec: 1, series: [S("Waist", "#ffa344", wa)] });
  out.push({ name: "Body (BCA)", cards: body });
  const meas = [["chest", "Chest", "#529cca"], ["hip", "Hip", "#9a6dd7"], ["thigh", "Thigh", "#4dab9a"], ["arm", "Arm", "#ffa344"]].map(([k, l, col]) => ({ k, l, col, pts: line(c.assess, k) })).filter((x) => x.pts.length);
  if (meas.length) body.push({ key: "bca", title: "Body measurements", unit: "cm", dec: 1, series: meas.map((x) => S(x.l, x.col, x.pts)) });
  const mv = new Map();
  for (const a of c.assess) if (isN(a.mscore)) { const k = a.mpat || "Movement"; if (!mv.has(k)) mv.set(k, []); mv.get(k).push([a.d, a.mscore]); }
  const mvc = [...mv].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([k, pts]) => ({ key: "movement", title: k, unit: "score out of 5", dec: 1, min: 0, max: 5, series: [S(k, "#ffa344", pts.sort((a, b) => (a[0] < b[0] ? -1 : 1)))] }));
  if (mvc.length) out.push({ name: "Movement scores", cards: mvc });
  const slug = (cat) => (cat || "other").toLowerCase().replace(/ and .*/, "").replace(/[^a-z]+/g, "");
  const byTest = new Map();
  for (const p of c.perf) { const k = p.test + "|" + p.unit + "|" + p.cat; if (!byTest.has(k)) byTest.set(k, { test: p.test, unit: p.unit, cat: p.cat, pts: [] }); byTest.get(k).pts.push([p.d, p.v]); }
  const perf = [...byTest.values()].sort((a, b) => (a.test < b.test ? -1 : 1)).map((t) => ({ key: "performance", cat: "perf-" + slug(t.cat), title: t.test, unit: t.unit || "", dec: 1, series: [S(t.test, "#4dab9a", t.pts.sort((a, b) => (a[0] < b[0] ? -1 : 1)))] }));
  out.push({ name: "Performance tests", cards: perf });
  return out.filter((s) => s.cards.length);
}
function clientPage(c, missing, updated, only) {
  const secs = clientSections(c).map((x) => ({ ...x, cards: only ? x.cards.filter((k) => only.includes(k.key) || only.includes(k.cat)) : x.cards })).filter((x) => x.cards.length);
  const payload = JSON.stringify(secs).replace(/</g, "\\u003c");
  const warn = missing.length ? `<div class="w">Cannot read: <b>${missing.map(esc).join(", ")}</b>. In Notion, open COACH OS, tap ••• then Connections, and add Athletic Charts.</div>` : "";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta http-equiv="refresh" content="900"><title>Client ATH-${c.n}${only ? " · " + only.join(", ") : ""}</title>
<script src="https://cdn.jsdelivr.net/npm/chart.js@4.4.7/dist/chart.umd.min.js"></script>
<style>
:root{--bg:#191919;--tx:rgba(255,255,255,.81);--mu:rgba(255,255,255,.46);--ln:rgba(255,255,255,.094);--wbg:rgba(255,163,68,.12)}
@media(prefers-color-scheme:light){:root{--bg:#fff;--tx:#37352f;--mu:rgba(55,53,47,.55);--ln:rgba(55,53,47,.09);--wbg:rgba(217,115,13,.1)}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--tx);font-family:ui-sans-serif,-apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,"Apple Color Emoji",Arial,sans-serif;font-size:16px;line-height:1.5;padding:8px 6px;-webkit-font-smoothing:antialiased}
h2{font-size:16px;font-weight:600;margin:18px 0 8px;padding-bottom:6px;border-bottom:1px solid var(--ln)}h2:first-of-type{margin-top:0}
.g{display:grid;grid-template-columns:1fr 1fr;gap:14px 32px}
@media(max-width:620px){.g{grid-template-columns:1fr}}
.h{display:flex;justify-content:space-between;align-items:baseline;gap:8px}.h b{font-size:14px;font-weight:500}.h span{font-size:13px;color:var(--mu);white-space:nowrap}
.box{position:relative;height:170px;margin-top:4px}
.e{color:var(--mu);font-size:14px;padding:20px 2px}
.w{background:var(--wbg);border-radius:6px;padding:10px 12px;margin-bottom:12px;font-size:14px}
.f{color:var(--mu);font-size:12px;margin-top:14px}
</style></head><body>
${warn}<div id="root"></div>
<div class="f">Dates and numbers only. Updated ${updated}.</div>
<script>
const S=${payload};
const cs=getComputedStyle(document.documentElement),mu=cs.getPropertyValue("--mu").trim(),ln=cs.getPropertyValue("--ln").trim();
const fmt=(s)=>{const d=new Date(s+"T00:00:00Z");return d.getUTCDate()+" "+d.toLocaleString("en",{month:"short",timeZone:"UTC"});};
const root=document.getElementById("root");
if(!S.length){root.innerHTML='<div class="e">No numbers yet. Add them in Notion and this graph fills in.</div>';}
S.forEach((sec)=>{
  const h=document.createElement("h2");h.textContent=sec.name;root.appendChild(h);
  const g=document.createElement("div");g.className="g";root.appendChild(g);
  sec.cards.forEach((c)=>{
    const d=document.createElement("div");
    const last=c.series[0].pts[c.series[0].pts.length-1];
    d.innerHTML='<div class="h"><b></b><span></span></div><div class="box"><canvas></canvas></div>';
    d.querySelector("b").textContent=c.title;
    d.querySelector("span").textContent=c.series.length===1&&last?(last[1].toFixed(c.dec)+" "+c.unit):c.unit;
    g.appendChild(d);
    const labels=[...new Set(c.series.flatMap((s)=>s.pts.map((p)=>p[0])))].sort();
    new Chart(d.querySelector("canvas"),{type:c.bar?"bar":"line",data:{labels,datasets:c.series.map((s)=>({label:s.label,data:labels.map((l)=>{const p=s.pts.find((q)=>q[0]===l);return p?p[1]:null;}),borderColor:s.color,backgroundColor:c.bar?s.color+"cc":s.color,pointBackgroundColor:s.color,pointRadius:labels.length>40?0:3,borderWidth:2,tension:.3,spanGaps:true,borderRadius:3}))},
      options:{responsive:true,maintainAspectRatio:false,animation:false,plugins:{legend:{display:c.series.length>1,labels:{color:mu,boxWidth:10,font:{size:11}}},tooltip:{callbacks:{title:(i)=>fmt(labels[i[0].dataIndex]),label:(i)=>i.dataset.label+": "+(i.parsed.y===null?"":i.parsed.y.toFixed(c.dec))+" "+c.unit}}},
        scales:{x:{grid:{display:false},ticks:{maxTicksLimit:5,color:mu,font:{size:11},callback:function(v){return fmt(this.getLabelForValue(v));}}},y:{min:c.min,max:c.max,beginAtZero:!!c.bar,grid:{color:ln},border:{display:false},ticks:{color:mu,font:{size:11},precision:c.bar?0:undefined}}}}});
  });
});
</script></body></html>`;
}

// ---- Client test trackers: each client has their own copy of the Personal Room test tables inside their "BCA & Performance" page ----
const TRK = {
  "Body (BCA)": ["body", (r) => readBody(r)], "Body Measurement": ["meas", (r) => readMeas(r)], "Posture tracker": ["posture", (r) => readPosture(r)],
  "Mobility tracker": ["mobility", (r) => readSided(r, MOBILITY_FIELDS)], "Balance tracker": ["balance", (r) => readSided(r, BALANCE_FIELDS)],
  "Core tracker": ["core", (r) => readSided(r, CORE_FIELDS)], "McGill torso endurance": ["mcgill", (r) => readMcgill(r)],
  "Skill tracker": ["skill", (r) => readSided(r, SKILL_FIELDS)], "Movement screen": ["screen", (r) => readScreen(r)],
  "Heart & Cardio health": ["heart", (r) => readHeart(r)], "Cardio sessions and tests": ["cardio", (r) => readCardio(r)],
  "Conditioning workouts": ["cond", (r) => readCond(r)], "Hyrox": ["hyrox", (r) => readHyrox(r)],
  "Endurance tracker": ["endur", (r) => readEndurance(r)], "Strength tracker": ["strength", (r) => readStrength(r)],
  "SAQ tracker": ["saq", (r) => readSaq(r)], "Power tracker": ["power", (r) => readPower(r)],
};
async function childBlocks(id) {
  let out = [], cursor;
  do { const r = await notion(`/v1/blocks/${id}/children?page_size=100${cursor ? "&start_cursor=" + cursor : ""}`); out = out.concat(r.results); cursor = r.has_more ? r.next_cursor : undefined; } while (cursor);
  return out;
}
// like childBlocks, but also looks inside callouts, columns and toggles (pages and tables are often placed inside them)
const CONTAINERS = new Set(["callout", "column_list", "column", "toggle", "quote", "synced_block"]);
async function deepBlocks(id, depth = 0) {
  let out = [];
  for (const b of await childBlocks(id)) {
    out.push(b);
    if (b.has_children && CONTAINERS.has(b.type) && depth < 4) out = out.concat(await deepBlocks(b.id, depth + 1));
  }
  return out;
}
async function findHub(id, depth = 0) {
  const kids = (await deepBlocks(id)).filter((b) => b.type === "child_page");
  for (const b of kids) if (b.child_page.title === "BCA & Performance") return b.id;
  if (depth < 2) for (const b of kids) { const h = await findHub(b.id, depth + 1); if (h) return h; }
  return null;
}
async function readClientTrackers(athleteRowId) {
  const hub = await findHub(athleteRowId);
  if (!hub) { console.warn("No BCA & Performance page found for client row", athleteRowId); return null; }
  const d = {};
  for (const k of Object.values(TRK)) d[k[0]] = [];
  let found = 0;
  for (const box of (await deepBlocks(hub)).filter((b) => b.type === "child_page")) {
    for (const b of await deepBlocks(box.id)) {
      if (b.type !== "child_database") continue;
      const t = TRK[b.child_database.title];
      if (!t) continue;
      found++;
      try { d[t[0]] = t[1](await fetchAllRows(b.id)); } catch (e) { console.warn("Client table not readable:", b.child_database.title, e.message); }
    }
  }
  console.log("Client", athleteRowId, "- test tables found:", found);
  return d;
}
function clientTrackerCharts(d) {
  const o = {
    "body-composition": bodyCharts(d.body), "body-measurements": measCharts(d.body, d.meas),
    posture: postureCharts(d.posture), "flexibility-mobility": sidedCharts(d.mobility, MOBILITY_TABS), balance: sidedCharts(d.balance, BALANCE_TABS),
    "core-tracker": sidedCharts(d.core, CORE_TABS), "core-mcgill": mcgillCard(d.mcgill),
    core: [...mcgillCard(d.mcgill), ...sidedCharts(d.core, CORE_TABS)],
    "movement-skill": sidedCharts(d.skill, SKILL_TABS), "movement-screen": screenCard(d.screen),
    "movement-skills": [...screenCard(d.screen), ...sidedCharts(d.skill, SKILL_TABS)],
    "cardio-heart": heartCharts(d.heart), "cardio-sessions": cardioCharts(d.cardio), "cardio-conditioning": condCharts(d.cond), "cardio-hyrox": hyroxCard(d.hyrox),
    cardiovascular: [...heartCharts(d.heart), ...cardioCharts(d.cardio), ...condCharts(d.cond), ...hyroxCard(d.hyrox)],
    "muscular-endurance": enduranceCharts(d.endur), "muscular-strength": strengthCharts(d.strength, d.body), saq: saqCharts(d.saq), power: powerCharts(d.power),
  };
  for (const k of Object.keys(o)) if (k !== "body-composition" && k !== "body-measurements") o[k] = o[k].filter((c) => c.tabs || c.points.length || c.keep);
  return o;
}

async function main() {
  let habitRows = [], streaks = { left: [], right: [] }, nutriDays = [], body, meas, perf, heart = [], posture = [], mobility = [], balance = [], core = [], mcgill = [], skill = [], screen = [], cardio = [], cond = [], hyrox = [], endur = [], strength = [], saq = [], power = [];
  if (SAMPLE) ({ body, meas, perf, heart, posture, mobility, balance, core, mcgill, skill, screen, cardio, cond, hyrox, endur, strength, saq, power } = sampleData());
  const todayIso = new Date(Date.now() + UTC_OFFSET_H * 3600000).toISOString().slice(0, 10);
  if (SAMPLE) { const sn = sampleNutrition(); nutriDays = nutritionDays(sn.rows, sn.targets); streaks = sampleStreaks(todayIso); habitRows = sampleHabits(todayIso); }
  else {
    if (!TOKEN || !IDS.bca || !IDS.meas) throw new Error("Missing NOTION_TOKEN or one of the 2 database IDs (see SETUP.md).");
    [body, meas] = [readBody(await fetchAllRows(IDS.bca)), readMeas(await fetchAllRows(IDS.meas))];
    // The old Performance tests table is no longer used. Read it only if its ID is still set, and never fail because of it.
    perf = [];
    if (IDS.perf) { try { perf = readPerf(await fetchAllRows(IDS.perf)); } catch (e) { console.warn("Old Performance tests table not readable, skipping:", e.message); } }
    try { heart = readHeart(await fetchAllRows(HEART_DB)); }
    catch (e) { console.warn("Heart & Cardio health table not readable (is it shared with the integration?):", e.message); }
    try { power = readPower(await fetchAllRows(POWER_DB)); }
    catch (e) { console.warn("Power tracker table not readable (is it shared with the integration?):", e.message); }
    try { saq = readSaq(await fetchAllRows(SAQ_DB)); }
    catch (e) { console.warn("SAQ tracker table not readable (is it shared with the integration?):", e.message); }
    try { strength = readStrength(await fetchAllRows(STRENGTH_DB)); }
    catch (e) { console.warn("Strength tracker table not readable (is it shared with the integration?):", e.message); }
    try { endur = readEndurance(await fetchAllRows(ENDURANCE_DB)); }
    catch (e) { console.warn("Endurance tracker table not readable (is it shared with the integration?):", e.message); }
    try { cardio = readCardio(await fetchAllRows(CARDIO_DB)); }
    catch (e) { console.warn("Cardio sessions table not readable (is it shared with the integration?):", e.message); }
    try { cond = readCond(await fetchAllRows(COND_DB)); }
    catch (e) { console.warn("Conditioning workouts table not readable (is it shared with the integration?):", e.message); }
    try { hyrox = readHyrox(await fetchAllRows(HYROX_DB)); }
    catch (e) { console.warn("Hyrox table not readable (is it shared with the integration?):", e.message); }
    try { skill = readSided(await fetchAllRows(SKILL_DB), SKILL_FIELDS); }
    catch (e) { console.warn("Skill tracker table not readable (is it shared with the integration?):", e.message); }
    try { screen = readScreen(await fetchAllRows(SCREEN_DB)); }
    catch (e) { console.warn("Movement screen table not readable (is it shared with the integration?):", e.message); }
    try { core = readSided(await fetchAllRows(CORE_DB), CORE_FIELDS); }
    catch (e) { console.warn("Core tracker table not readable (is it shared with the integration?):", e.message); }
    try { mcgill = readMcgill(await fetchAllRows(MCGILL_DB)); }
    catch (e) { console.warn("McGill table not readable (is it shared with the integration?):", e.message); }
    try { balance = readSided(await fetchAllRows(BALANCE_DB), BALANCE_FIELDS); }
    catch (e) { console.warn("Balance tracker table not readable (is it shared with the integration?):", e.message); }
    try { mobility = readSided(await fetchAllRows(MOBILITY_DB), MOBILITY_FIELDS); }
    catch (e) { console.warn("Mobility tracker table not readable (is it shared with the integration?):", e.message); }
    try { posture = readPosture(await fetchAllRows(POSTURE_DB)); }
    catch (e) { console.warn("Posture tracker table not readable (is it shared with the integration?):", e.message); }
    let nRows = [], sRows = [], hRows = [];
    const miss = [];
    try { nRows = readNutrition(await fetchAllRows(NUTRITION_DB)); } catch (e) { miss.push("Nutrition Log"); console.warn("Nutrition log not readable (is it shared with the integration?):", e.message); }
    let tRows = [];
    try { tRows = readTargets(await fetchAllRows(TARGETS_DB)); } catch (e) { console.warn("Daily targets table not readable (is it shared with the integration?):", e.message); }
    nutriDays = nutritionDays(nRows, tRows);
    try { sRows = readSessions(await fetchAllRows(SESSIONS_DB)); } catch (e) { miss.push("Daily sessions"); console.warn("Daily sessions table not readable (is it shared with the integration?):", e.message); }
    try { hRows = readHabits(await fetchAllRows(HABITS_DB)); } catch (e) { miss.push("Habits"); console.warn("Habits table not readable (is it shared with the integration?):", e.message); }
    habitRows = hRows;
    streaks = buildStreaks(sRows, nRows, hRows, todayIso);
    streaks.missing = miss;
  }
  let clientData = { list: [], missing: [] };
  if (SAMPLE) clientData = sampleClients(todayIso);
  else { try { clientData = await readClients(); } catch (e) { clientData.missing.push("Athletes"); console.warn("Clients not readable (is COACH OS shared with the integration?):", e.message); } }
  if (SAMPLE) { const sd = sampleData(); for (const c of clientData.list) c.trk = { body: sd.body, meas: sd.meas, posture: sd.posture, mobility: sd.mobility, balance: sd.balance, core: sd.core, mcgill: sd.mcgill, skill: sd.skill, screen: sd.screen, heart: sd.heart, cardio: sd.cardio, cond: sd.cond, hyrox: sd.hyrox, endur: sd.endur, strength: sd.strength, saq: sd.saq, power: sd.power }; }
  else for (const c of clientData.list) { try { c.trk = await readClientTrackers(c.rowId); } catch (e) { console.warn("Client test tables not readable:", e.message); } }
  const ps = perfCharts(perf, body);
  const byId = {
    "body-composition": bodyCharts(body),
    "body-measurements": measCharts(body, meas),
    ...ps,
  };
  byId["movement-skills"] = [...screenCard(screen), ...sidedCharts(skill, SKILL_TABS)];
  byId.power = [...powerCharts(power)];
  byId.saq = [...saqCharts(saq)];
  byId["muscular-strength"] = [...strengthCharts(strength, body)];
  byId["muscular-endurance"] = [...enduranceCharts(endur)];
  byId["core-tracker"] = sidedCharts(core, CORE_TABS);
  byId["core-mcgill"] = mcgillCard(mcgill);
  byId["movement-skill"] = sidedCharts(skill, SKILL_TABS);
  byId["movement-screen"] = screenCard(screen);
  byId["cardio-heart"] = heartCharts(heart);
  byId["cardio-sessions"] = cardioCharts(cardio);
  byId["cardio-conditioning"] = condCharts(cond);
  byId["cardio-hyrox"] = hyroxCard(hyrox);
  byId.core = [...mcgillCard(mcgill), ...sidedCharts(core, CORE_TABS)];
  byId.balance = [...sidedCharts(balance, BALANCE_TABS)];
  byId["flexibility-mobility"] = [...sidedCharts(mobility, MOBILITY_TABS)];
  byId.posture = [...postureCharts(posture)];
  byId.cardiovascular = [...heartCharts(heart), ...cardioCharts(cardio), ...condCharts(cond), ...hyroxCard(hyrox)];

  // remove charts with no data
  // Body sections always show every card (empty ones say "No entries yet"); test sections only show tests you have logged.
  for (const k of Object.keys(byId)) if (k !== "body-composition" && k !== "body-measurements") byId[k] = byId[k].filter((c) => c.tabs || c.points.length || c.keep);

  const secret = process.env.SECRET_FOLDER || config.secretFolder;
  if (!SAMPLE && (!/^[A-Za-z0-9_-]{12,}$/.test(secret) || secret.startsWith("REPLACE"))) {
    throw new Error("Set the SECRET_FOLDER secret (12+ random letters/numbers) - see SETUP.md.");
  }
  const out = join(ROOT, "dist");
  rmSync(out, { recursive: true, force: true });
  const dir = join(out, SAMPLE ? "sample" : secret);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(out, "index.html"), "<!doctype html><meta name=robots content=noindex><title>-</title>");
  writeFileSync(join(out, "robots.txt"), "User-agent: *\nDisallow: /\n");
  const updated = new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC";
  writeFileSync(join(dir, "index.html"), indexPage(updated));
  for (const s of SECTIONS) writeFileSync(join(dir, `${s.id}.html`), s.id === "nutrition" ? nutritionPage(s, nutriDays, updated) : s.id === "streaks" ? streaksPage(s, streaks, todayIso, updated) : s.tracker ? trackerPage(s, trackerDays(habitRows, s.tracker.key), updated) : page(s, byId[s.id], updated));
  for (const c of clientData.list) {
    writeFileSync(join(dir, `client-${c.n}.html`), clientPage(c, clientData.missing, updated));
    if (c.trk) for (const [id, cards] of Object.entries(clientTrackerCharts(c.trk))) writeFileSync(join(dir, `client-${c.n}-${id}.html`), page(SECTIONS.find((x) => x.id === id), cards, updated));
    for (const k of ["training", "sleep", "mood", "energy", "bca", "performance", "movement", "perf-strength", "perf-hypertrophy", "perf-power", "perf-endurance", "perf-speed", "perf-mobility", "perf-posture", "perf-balance", "perf-cardiovascular", "perf-core"]) writeFileSync(join(dir, `client-${c.n}-${k}.html`), clientPage(c, clientData.missing, updated, [k]));
  }
  console.log("Built:", Object.entries(byId).map(([k, v]) => `${k}=${v.length}`).join(", "), `nutrition days=${nutriDays.length}`);
}
main().catch((e) => { console.error("BUILD FAILED:", e.message); process.exit(1); });
