/**
 * Starting gate (1920x1080): every runner top to bottom in gate order, one a row, all rows lined up straight.
 * Gate and number boxes, silks, horse, horse weight, jockey, weight;
 * each can be hidden. Rows come in one after another from the top; more than `perPage` runners make pages.
 * Behind them the course in 3D slowly orbiting (or the race's photos).
 */
import { AnimatePresence, motion } from "motion/react";
import { lazy, Suspense, type CSSProperties } from "react";
import type { Race, Runner } from "../../lib/model";
import { changeColor, SEX_BG } from "../../lib/labels";
import { boxColors, drawOf, boxExtra, numberFont } from "@otamasing/broadcast-shared/lib/colors";
import { gridPage, horseFor, stallOf } from "../../lib/intro";
import { courseOf } from "../../lib/venues";
import { useData } from "../../lib/store";
import { cx } from "@otamasing/broadcast-shared/lib/cx";
import { Flag } from "@otamasing/broadcast-shared/components/Flag";
import { FitText } from "@otamasing/broadcast-shared/components/FitText";
import { HorseSilks, hasSilks } from "../../components/HorseSilks";
import { useSilks } from "@otamasing/broadcast-shared/lib/silks";
import { PageCount, RacePhoto } from "../RaceBackdrop";
import { useLeaving } from "../leaving";
import { EASE, IntroHeader } from "./IntroHeader";

const TOP = 262, BOTTOM = 1040, LEFT = 60;
const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

// the 3D course behind the rows comes with three.js, in the course scene's chunk
const CourseBackdrop = lazy(() => import("./CourseScene").then((m) => ({ default: m.CourseBackdrop })));

export function GridScene({ race }: { race: Race }) {
  useSilks(); // hasSilks below: draw again once the shared silks list has loaded
  const d = useData();
  const leaving = useLeaving();
  const g = race.intro.grid, show = g.show, S = race.style, n = race.runners.length;
  const { rows, page, pageCount } = gridPage(race);
  const pitch = Math.min(84, (BOTTOM - TOP) / g.perPage);
  const rowH = Math.round(pitch * 0.86);
  const font = Math.round(rowH * 0.66);
  const box = Math.round(rowH * 1.45);
  const width = 1920 - 2 * LEFT;
  // over the 3D course the bands turn to glass so the course shows through
  const glass = g.backdrop === "course" && !!courseOf(race);
  const anyHorseWeight = show.horseWeight && race.runners.some((h) => h.horseWeight != null);
  const anyAgeSex = show.ageSex && race.runners.some((h) => h.age != null || h.sex != null);
  const anyWeight = show.weight && race.runners.some((h) => h.weight != null);
  const cols = [show.draw ? `${box}px` : null, show.number ? `${box}px` : null, show.silks ? `${Math.round(rowH * 1.5)}px` : null, "minmax(0,1.25fr)", anyAgeSex ? `${Math.round(font * 2.4)}px` : null,
    anyHorseWeight ? `${Math.round(font * 5.6)}px` : null, show.jockey ? "minmax(0,.9fr)" : null, anyWeight ? `${Math.round(font * 3.4)}px` : null].filter(Boolean).join(" ");

  const row = (h: Runner, i: number) => {
    const horse = horseFor(d, h.name);
    const dw = drawOf(S, h.number, h.draw, n);
    const gate = boxColors(S.drawScheme, dw, h.number, n, S, false);
    const num = boxColors(S.numberScheme, h.number, h.number, n, S, true);
    const boxCls = (c: readonly [string, string] | null) => cx("flex h-full items-center justify-center font-display font-bold", !c && "bg-scene text-white shadow-[inset_0_0_0_3px_#fff]");
    const band = "flex h-full min-w-0 items-center gap-3 overflow-hidden whitespace-nowrap px-4 font-display bg-[linear-gradient(90deg,var(--color-band)_80%,rgb(44_48_96/.35))]";
    return (
      <motion.div key={h.number} data-no={h.number} data-stall={stallOf(race, h)}
        className="relative grid items-center gap-2" style={{ height: rowH, width, gridTemplateColumns: cols, fontSize: font }}
        initial={{ opacity: 0, x: -140, clipPath: "inset(0 100% 0 0)" }}
        animate={leaving
          ? { opacity: 0, x: 120, transition: { duration: 0.25, ease: EASE, delay: i * 0.015 } }
          : { opacity: 1, x: 0, clipPath: "inset(0 0% 0 0)", transition: { duration: 0.42, ease: EASE, delay: 0.35 + i * 0.06 } }}
        exit={{ opacity: 0, x: 120, transition: { duration: 0.25, ease: EASE, delay: i * 0.03 } }}>
        {show.draw && <span data-testid="gate" className={boxCls(gate)} style={{ ...numberFont, ...(gate && { background: gate[0], color: gate[1], ...boxExtra(gate) }) }}>{dw}</span>}
        {show.number && <span data-testid="number" className={boxCls(num)} style={{ ...numberFont, ...(num && { background: num[0], color: num[1], ...boxExtra(num) }) }}>{h.number}</span>}
        {show.silks && (hasSilks(horse)
          ? <span data-testid="silks" className="flex h-full min-h-0 items-center justify-center overflow-hidden"><HorseSilks horse={horse} className="h-full w-full" /></span>
          // no silks set for this horse yet: an empty slot
          : <span data-testid="silks-empty" className="h-full" />)}
        <span data-testid="horse" className={cx(band, "font-bold")}>
          {S.show.horseFlag && <Flag code={h.horseCountry} className="h-[.7em] w-[1.05em]" />}
          <FitText>{h.name.toUpperCase()}</FitText>
        </span>
        {anyAgeSex && (
          <span data-testid="age-sex" className="flex h-full items-center justify-center bg-band">
            {(h.age != null || h.sex != null) && (
              <span className="inline-flex h-[78%] min-w-[1.8em] items-center justify-center rounded-full px-[.3em] font-display font-bold leading-none text-scene" style={{ background: h.sex ? SEX_BG[h.sex] : "#FFFFFF", fontSize: "0.9em" }}>{h.age ?? ""}{h.sex ?? ""}</span>
            )}
          </span>
        )}
        {anyHorseWeight && (
          <span data-testid="horse-weight" className="flex h-full items-center justify-center gap-1.5 bg-band font-display font-bold whitespace-nowrap">
            {h.horseWeight != null && <>{h.horseWeight}<span className="text-[.62em] font-medium text-white/80">KG</span></>}
            {h.horseWeight != null && h.horseWeightChange != null && <span className="text-[.7em] font-medium" style={{ color: changeColor(h.horseWeightChange) }}>({signed(h.horseWeightChange)})</span>}
          </span>
        )}
        {show.jockey && (
          <span data-testid="jockey" className={cx(band, "font-medium")}>
            {S.show.jockeyFlag && <Flag code={h.jockeyCountry} className="h-[.7em] w-[1.05em]" />}
            <FitText>{h.jockey.toUpperCase()}</FitText>
          </span>
        )}
        {anyWeight && (
          <span data-testid="weight" className="flex h-full items-center justify-center gap-1 bg-yellow font-display font-bold whitespace-nowrap text-navy">
            {h.weight != null && <>{h.weight.toFixed(1)}<span className="text-[.62em]">KG</span></>}
          </span>
        )}
      </motion.div>
    );
  };
  return (
    <div className="absolute inset-0 bg-scene" data-testid="grid-scene" data-race={race.id} data-page={page + 1}>
      {glass
        ? <Suspense fallback={null}><CourseBackdrop race={race} /></Suspense>
        : <RacePhoto photos={race.photos.card} logo={false} />}
      {/* the left edge stripes of the grid, like the painted grid boxes */}
      <div className="absolute inset-y-0 left-0 w-[14px] bg-yellow" />
      <IntroHeader race={race} tag="STARTING GATE" />
      <div className="absolute grid content-start" data-testid="grid-rows" style={{ left: LEFT, top: TOP, rowGap: pitch - rowH, ...(glass ? { "--color-band": "rgb(44 48 96 / .58)" } : {}) } as CSSProperties}>
        <AnimatePresence initial={false} mode="popLayout">
          {rows.map(row)}
        </AnimatePresence>
      </div>
      <PageCount page={page} count={pageCount} />
    </div>
  );
}
