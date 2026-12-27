/**
 * Data model and the JSON file format (docs/race-json.md, schema/race.schema.json).
 * Everything the dock edits lives in one AppData object in localStorage; pictures live in IndexedDB.
 * The import schema fills defaults, so a hand-written file only needs the race facts and runners.
 */
import { z } from "zod";
import { HorseSchema, HorseSettingsSchema, type Horse, type HorseSettings } from "./horseSchema.ts";
import { IntroSchema, JockeySchema, WEATHER_KEYS, type Intro, type Jockey } from "./introSchema.ts";

export const MAX_RUNNERS = 30;
export const MIN_RUNNERS = 2;

import { SCHEMES, type Scheme } from "@talkmazing/broadcast-shared/data";
export { SCHEMES, type Scheme };
/** "stripes" = the F1-style sweep of slanted bands (the default here); the others come from the compact site. */
export const TRANSITIONS = ["stripes", "wipe", "slide", "fade", "none"] as const;
export type Transition = (typeof TRANSITIONS)[number];
export const GRADES = ["G1", "G2", "G3", "Jpn1", "Jpn2", "Jpn3", "L", "OP"] as const;
export type Grade = (typeof GRADES)[number];
/** Race class pills: label and colour (blue for age, pink for fillies/mares). */
export const CLASSES = {
  "2YO": { label: "2YO", color: "#3F5AB0" },
  "2YO_F": { label: "2YO", color: "#DF6FA3" },
  "3YO": { label: "3YO", color: "#3F5AB0" },
  FM: { label: "F&M", color: "#DF6FA3" },
} as const;
export type RaceClass = keyof typeof CLASSES;
export const SURFACES = ["Turf", "Dirt", "Jump"] as const;
export const OUTCOMES = ["dnf", "dq"] as const;
export type Outcome = (typeof OUTCOMES)[number];
/** Sex letter of a runner, as in "3G": colt, filly, horse (entire), mare, gelding. */
export const SEXES = ["C", "F", "H", "M", "G"] as const;
export type Sex = (typeof SEXES)[number];
export const SEX_TH: Record<Sex, string> = { C: "ผู้ (≤4 ปี)", F: "เมีย (≤4 ปี)", H: "ผู้", M: "เมีย", G: "ตอน" };

const hex = z.string().regex(/^#[0-9A-Fa-f]{6}$/, "สีต้องเป็น #RRGGBB");
/** ISO 3166 alpha-2 code ("JP", "GB"...) or "" for no flag. */
const country = z.union([z.string().regex(/^[A-Z]{2}$/, "รหัสประเทศต้องเป็นตัวพิมพ์ใหญ่ 2 ตัว เช่น JP"), z.literal("")]);

export const RunnerSchema = z.object({
  number: z.number().int().min(1).max(MAX_RUNNERS),
  draw: z.number().int().min(1).max(MAX_RUNNERS).nullable().default(null),
  name: z.string().default(""),
  jockey: z.string().default(""),
  horseCountry: z.union([country, z.literal("MIHO"), z.literal("RITTO")]).default(""),
  jockeyCountry: country.default(""),
  fav: z.number().int().min(1).max(MAX_RUNNERS).nullable().default(null),
  /** Age in years and sex letter, shown together as "3G" (same fields as broadcast compact). */
  age: z.number().int().min(1).max(30).nullable().default(null),
  sex: z.enum(SEXES).nullable().default(null),
  /** The horse's body weight in kg (e.g. 486) and its change since the last race (e.g. +4), shown on the racecard. */
  horseWeight: z.number().int().min(200).max(800).nullable().default(null),
  horseWeightChange: z.number().int().min(-99).max(99).nullable().default(null),
  /** Weight carried (the jockey's weight) in kg, e.g. 57 or 57.5. */
  weight: z.number().min(30).max(80).multipleOf(0.5).nullable().default(null),
  scratched: z.boolean().default(false),
  /** Result: finishing position (null = no result yet), time and margin as written, e.g. "1:56.7", "1¼", "nk". */
  finish: z.number().int().min(1).max(MAX_RUNNERS).nullable().default(null),
  /** Result for a horse with no position: did not finish or disqualified. (A scratched horse shows as SCR on its own.) */
  outcome: z.enum(OUTCOMES).nullable().default(null),
  time: z.string().default(""),
  margin: z.string().default(""),
});
export type Runner = z.infer<typeof RunnerSchema>;

export const ShowSchema = z.object({
  draw: z.boolean().default(true),
  grade: z.boolean().default(true),
  class: z.boolean().default(true),
  fav: z.boolean().default(true),
  horseFlag: z.boolean().default(true),
  jockeyFlag: z.boolean().default(true),
  horseWeight: z.boolean().default(true),
  weight: z.boolean().default(true),
  jpName: z.boolean().default(true),
});

export const StyleSchema = z.object({
  drawScheme: z.enum(SCHEMES).default("jra"),
  numberScheme: z.enum(SCHEMES).default("plain"),
  autoDraw: z.boolean().default(true),
  gradeStyle: z.enum(["jra", "intl"]).default("jra"),
  show: ShowSchema.default({}),
  /** Custom scheme colours by number: [background, text]. Missing numbers fall back to the US colours. */
  customColors: z.record(z.string().regex(/^\d+$/), z.tuple([hex, hex])).default({}),
});
export type Style = z.infer<typeof StyleSchema>;

/** broadcast compact's result page (not shown here, kept for compact): which page of finishers, and the horses (by number) locked at the top of every page. */
/**
 * How the result page is shown: `page` is the page on screen at time `since`; with `auto` the pages
 * take turns every `seconds` from there (like the picture slideshow). Locked horses stay on every page.
 */
export const ResultViewSchema = z.object({
  page: z.number().int().min(0).default(0),
  locked: z.array(z.number().int().min(1).max(MAX_RUNNERS)).default([]),
  auto: z.boolean().default(false),
  seconds: z.number().min(1).max(600).default(5),
  since: z.number().default(0),
});
export type ResultView = z.infer<typeof ResultViewSchema>;
export const newResult = (): ResultView => ResultViewSchema.parse({});

/**
 * How broadcast compact's racecard pages (kept for compact): at most 10 horses a page, `page` on screen at time `since`; with `auto`
 * the pages take turns every `seconds` (like the result page).
 */
export const CardViewSchema = z.object({
  page: z.number().int().min(0).default(0),
  auto: z.boolean().default(false),
  seconds: z.number().min(1).max(600).default(5),
  since: z.number().default(0),
});
export type CardView = z.infer<typeof CardViewSchema>;
export const newCard = (): CardView => CardViewSchema.parse({});

/**
 * The left-hand pictures of one scene (racecard or result): keys of pictures in IndexedDB, in order.
 * `index` is the picture shown at time `since`; with `auto` it moves on every `seconds` from there
 * (every page works out the same picture from the clock, so nothing has to write while it runs).
 */
export const PhotoSetSchema = z.object({
  keys: z.array(z.string()).default([]),
  index: z.number().int().min(0).default(0),
  auto: z.boolean().default(false),
  seconds: z.number().min(1).max(600).default(5),
  since: z.number().default(0),
});
export type PhotoSet = z.infer<typeof PhotoSetSchema>;
export type PhotoView = "card" | "result";

export const RaceSchema = z
  .object({
    id: z.string().min(1).optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "วันที่ต้องเป็น YYYY-MM-DD"),
    course: z.string().default(""),
    round: z.string().default(""),
    postTime: z.string().default(""),
    name: z.string().min(1, "ต้องมีชื่อรายการ"),
    jpName: z.string().default(""),
    subtitle: z.string().default(""),
    grade: z.enum(GRADES).nullable().default(null),
    jump: z.boolean().default(false),
    class: z.enum(Object.keys(CLASSES) as [RaceClass, ...RaceClass[]]).nullable().default(null),
    surface: z.enum(SURFACES).default("Turf"),
    distanceM: z.number().int().positive().nullable().default(null),
    /** Weather of the race (shared by compact and intro), shown as the weather logo; null = none. */
    weather: z.enum(WEATHER_KEYS).nullable().default(null),
    highlight: z.number().int().nullable().default(null),
    style: StyleSchema.default({}),
    result: ResultViewSchema.default({}),
    /** broadcast compact's racecard paging (10 horses a page), kept for compact. */
    card: CardViewSchema.default({}),
    /** Pictures live in the browser; the file holds their names (image/<date-time>.<ext>), order and slideshow settings. */
    photos: z.object({ card: PhotoSetSchema.default({}), result: PhotoSetSchema.default({}) }).default({}),
    /** The race intro: course scene, history, runner intro and starting grid. */
    intro: IntroSchema.default({}),
    runners: z.array(RunnerSchema).min(MIN_RUNNERS, `ม้าต้องมีอย่างน้อย ${MIN_RUNNERS} ตัว`).max(MAX_RUNNERS, `ม้าได้ไม่เกิน ${MAX_RUNNERS} ตัว`),
  })
  .superRefine((r, ctx) => {
    const seen = new Set<number>();
    for (const h of r.runners) {
      if (seen.has(h.number)) ctx.addIssue({ code: "custom", message: `เบอร์ ${h.number} ซ้ำ`, path: ["runners"] });
      seen.add(h.number);
    }
  });
export type RaceInput = z.input<typeof RaceSchema>;
export type Race = Omit<z.output<typeof RaceSchema>, "id" | "intro"> & { id: string; intro: Intro };

export const HomeSchema = z.object({
  title: z.string().default("Today's Races"),
  subtitle: z.string().default(""),
  highlight: z.string().nullable().default(null),
  /** Page of broadcast compact's race list on screen (0-based), 8 races a page. */
  page: z.number().int().min(0).default(0),
  /** Name of the background picture stored in the browser (image/<date-time>.<ext>), or none. */
  background: z.string().nullable().default(null),
  /** Show each race's course (racecourse) in its own column. */
  showCourse: z.boolean().default(true),
  /** Show each race's date (YYYY.MM.DD) in its own column. */
  showDate: z.boolean().default(true),
});
export type Home = z.infer<typeof HomeSchema>;

/** A whole export, or a file written by hand / by Claude: `races` or `horses` (or both). */
export const FileSchema = z.object({
  version: z.literal(1).default(1),
  races: z.array(RaceSchema).default([]),
  horses: z.array(HorseSchema).default([]),
  horseSettings: HorseSettingsSchema.optional(),
  /** Jockeys (the จ็อกกี้ tab): photos for the runner intro, matched to the runners by name. */
  jockeys: z.array(JockeySchema).default([]),
  home: HomeSchema.optional(),
  active: z.string().optional(),
  transition: z.enum(TRANSITIONS).optional(),
}).refine((f) => f.races.length + f.horses.length + f.jockeys.length > 0, { message: "ต้องมีอย่างน้อย 1 รายการ ม้า 1 ตัว หรือจ็อกกี้ 1 คน", path: ["races"] });
export type FileInput = z.input<typeof FileSchema>;
export type FileOutput = z.output<typeof FileSchema>;

export interface AppData {
  version: 1;
  races: Race[];
  /** Horse profiles (the ม้า tab) and their settings. */
  horses: Horse[];
  horseSettings: HorseSettings;
  jockeys: Jockey[];
  /** "blank" (nothing on screen) or a race's intro scene: `course:<race id>`, `runner:<race id>`, `grid:<race id>`. */
  active: string;
  transition: Transition;
  /** The race list page of broadcast-compact: not shown here, kept so a file goes back to compact unchanged. */
  home: Home;
  /** Bumped when a picture changes in IndexedDB, so other pages reload it. Key: "race:<id>" or "home". */
  images: Record<string, number>;
}

/** Active value for an empty (transparent) screen. */
export const BLANK = "blank";
/** The race intro scenes: the course (globe, 3D track, history), one runner at a time, the starting gate. */
export const INTRO_VIEWS = ["course", "runner", "grid"] as const;
export type IntroView = (typeof INTRO_VIEWS)[number];
/** The Active value that shows one of a race's intro scenes. */
export const introOf = (view: IntroView, raceId: string) => `${view}:${raceId}`;
/**
 * What an Active value points at. Anything else (the racecard, result, home and horse pages of broadcast-compact,
 * whose values can come in with a file) is the blank screen.
 */
export function parseActive(active: string): { view: "blank"; raceId?: undefined } | { view: IntroView; raceId: string } {
  for (const v of INTRO_VIEWS) if (active.startsWith(v + ":")) return { view: v, raceId: active.slice(v.length + 1) };
  return { view: "blank" };
}
/** An Active value is valid when it is blank or points at a race in the list. */
export function activeExists(active: string, races: Pick<Race, "id">[]): boolean {
  const a = parseActive(active);
  return a.view === "blank" || races.some((r) => r.id === a.raceId);
}

export const newStyle = (): Style => StyleSchema.parse({});
export const newPhotos = (): Race["photos"] => ({ card: PhotoSetSchema.parse({}), result: PhotoSetSchema.parse({}) });

let counter = 0;
export const newId = () => `r${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/** Same race = same date + course + round (case-insensitive); importing it again replaces it. */
export const raceKey = (r: Pick<Race, "date" | "course" | "round">) => `${r.date}|${r.course.trim().toLowerCase()}|${r.round.trim().toLowerCase()}`;

/** A race from a file gets an id, and so does each of its history moments. */
const withIds = (r: z.output<typeof RaceSchema>): Race => ({
  ...r, id: r.id ?? newId(),
  intro: { ...r.intro, history: { ...r.intro.history, items: r.intro.history.items.map((h) => ({ ...h, id: h.id ?? newId() })) } },
});

/** Jockeys are matched by name: case, spaces and dots don't count ("C.Lemaire" = "C. Lemaire"). */
export const jockeyKey = (name: string) => name.toLowerCase().replace(/[\s.]/g, "");

export type ParseResult = { ok: true; data: z.output<typeof FileSchema> } | { ok: false; error: string };

/** Validate a JSON text; errors are short Thai messages with the path, for the dock toast. */
export function parseFile(text: string): ParseResult {
  if (!text.trim()) return { ok: false, error: "ไฟล์ว่างเปล่า (ไม่มีข้อมูล) ถ้าส่งออกจาก dock ใน OBS ให้ใช้ \"คัดลอก JSON\" แทนการบันทึกไฟล์" };
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, error: "ไฟล์ไม่ใช่ JSON ที่ถูกต้อง" };
  }
  // A bare array of races is accepted too.
  if (Array.isArray(json)) json = { races: json };
  const res = FileSchema.safeParse(json);
  if (res.success) return { ok: true, data: res.data };
  const issue = res.error.issues[0];
  return { ok: false, error: `${issue.path.join(".") || "ไฟล์"}: ${issue.message}` };
}

/**
 * Merge imported races into the current data.
 * "append": add, replacing races with the same date+course+round (keeping their id, so Active stays);
 * a jockey already in the dock keeps its photo.
 * "replace": what the file holds becomes the whole list (its races replace all races, its horses all horses;
 * a file without races keeps the races, one without horses keeps the horses).
 * Either way the screen goes blank afterwards.
 */
export function mergeImport(cur: AppData, file: z.output<typeof FileSchema>, mode: "append" | "replace"): AppData {
  const active = BLANK;
  const incoming: Race[] = file.races.map(withIds);
  const incomingHorses: Horse[] = file.horses.map((h) => ({ ...h, id: h.id ?? newId() }));
  const incomingJockeys: Jockey[] = file.jockeys.map((j) => ({ ...j, id: j.id ?? newId() }));
  if (mode === "replace") {
    // only what the file holds is replaced: a file of races keeps the horses, a file of horses keeps the races
    const hasRaces = incoming.length > 0, hasHorses = incomingHorses.length > 0;
    const races = hasRaces ? incoming : cur.races;
    const horses = hasHorses ? incomingHorses : cur.horses;
    const jockeys = incomingJockeys.length ? incomingJockeys : cur.jockeys;
    return {
      ...cur,
      races,
      horses,
      jockeys,
      horseSettings: hasHorses ? file.horseSettings ?? cur.horseSettings : cur.horseSettings,
      active,
      transition: file.transition ?? cur.transition,
      home: hasRaces ? file.home ?? cur.home : cur.home,
    };
  }
  const races = [...cur.races];
  for (const r of incoming) {
    const i = races.findIndex((x) => raceKey(x) === raceKey(r) || x.id === r.id);
    if (i >= 0) races[i] = { ...r, id: races[i].id };
    else races.push(r);
  }
  // same horse = same name (case-insensitive) or same id; importing it again replaces it
  const horses = [...cur.horses];
  const hk = (h: Pick<Horse, "name">) => h.name.trim().toLowerCase();
  for (const h of incomingHorses) {
    const i = horses.findIndex((x) => hk(x) === hk(h) || x.id === h.id);
    if (i >= 0) horses[i] = { ...h, id: horses[i].id };
    else horses.push(h);
  }
  // same jockey = same name (see jockeyKey) or same id; a photo already set in the dock stays (the file's only fills an empty one)
  const jockeys = [...cur.jockeys];
  for (const j of incomingJockeys) {
    const i = jockeys.findIndex((x) => jockeyKey(x.name) === jockeyKey(j.name) || x.id === j.id);
    if (i >= 0) jockeys[i] = { ...j, id: jockeys[i].id, photo: jockeys[i].photo ?? j.photo };
    else jockeys.push(j);
  }
  return { ...cur, races, horses, jockeys, active };
}

export function exportFile(data: AppData, only?: string): FileInput {
  const races = only ? data.races.filter((r) => r.id === only) : data.races;
  return only
    ? { version: 1, races }
    : { version: 1, races, horses: data.horses, horseSettings: data.horseSettings, jockeys: data.jockeys, home: data.home, active: data.active, transition: data.transition };
}

/** A file with just one horse (from the ม้า tab). */
export const exportHorse = (data: AppData, id: string): FileInput => ({ version: 1, horses: data.horses.filter((h) => h.id === id) });
