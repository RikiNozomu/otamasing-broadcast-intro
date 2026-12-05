/** Text shown on pills: the grade label. */
import type { Race, Sex, Style } from "./model";

export function gradeLabel(r: Pick<Race, "grade" | "jump">, s: Pick<Style, "gradeStyle">): string {
  if (!r.grade) return "";
  const roman = { G1: "GI", G2: "GII", G3: "GIII", L: "LR", OP: "OP" }, intl = { G1: "G1", G2: "G2", G3: "G3", L: "L", OP: "OP" };
  return (r.jump ? "J-" : "") + (s.gradeStyle === "jra" ? roman : intl)[r.grade];
}

/** Age+sex chip colour: pink = filly/mare, light blue = colt/horse, grey = gelding (same as broadcast compact). */
export const SEX_BG: Record<Sex, string> = { F: "#F4A9B6", M: "#F4A9B6", C: "#9CC8F2", H: "#9CC8F2", G: "#B9C0CF" };
/** Body weight change colour: gain red, loss light blue (Nopphorn's ask; the only red besides the G1 badge). */
export const changeColor = (n: number) => (n === 0 ? undefined : n > 0 ? "#FF6B6B" : "#7CC4FF");
