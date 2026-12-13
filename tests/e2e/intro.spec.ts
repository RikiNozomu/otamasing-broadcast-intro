import { expect, test, type BrowserContext, type Page } from "@playwright/test";

/** Dock and overlay open side by side in one browser profile, like OBS. */
async function open(context: BrowserContext): Promise<{ dock: Page; overlay: Page }> {
  const overlay = await context.newPage();
  await overlay.setViewportSize({ width: 1920, height: 1080 });
  await overlay.goto("#/overlay");
  const dock = await context.newPage();
  await dock.setViewportSize({ width: 420, height: 900 });
  await dock.goto("#/dock");
  return { dock, overlay };
}
const live = (overlay: Page) => overlay.locator("[data-layer][data-active]");
const fixture = (name: string) => new URL(`../fixtures/${name}`, import.meta.url).pathname;

test("course scene: the globe turns in, then the course; options switch while it runs, boxes show the facts", async ({ context }) => {
  test.slow(); // WebGL runs on the CPU here (SwiftShader), so frames come slowly when other tests run alongside
  const { dock, overlay } = await open(context);
  await dock.getByRole("button", { name: "ตั้งสนาม 11R Sample Cup เป็น Active" }).click();
  await expect(dock.getByTestId("active-tag")).toHaveText("Active: 11R สนาม");
  const scene = live(overlay).getByTestId("course-scene");
  // the course scene (with three.js) is its own chunk, loaded on first use: slow while other tests run alongside
  await expect(scene.getByTestId("scene-tag")).toHaveText("THE COURSE", { timeout: 20_000 });
  const view = scene.getByTestId("course-3d");
  await expect(view).toHaveAttribute("data-globe", "on");
  await expect(view.getByTestId("course-canvas")).toBeAttached();
  await expect(view).toHaveAttribute("data-phase", "course", { timeout: 60_000 });
  // the boxes along the bottom
  await expect(scene.getByTestId("panel-venue")).toContainText("Kyoto Racecourse", { timeout: 15_000, ignoreCase: true });
  await expect(scene.getByTestId("fact-corners")).toContainText("4");
  await expect(scene.getByTestId("direction")).toHaveText(/right-handed/i);
  await expect(scene.getByTestId("record-course")).toContainText("2:09.8");
  await expect(scene.getByTestId("panel-weather")).toContainText(/sunny/i);
  await expect(scene.getByTestId("weather-logo")).toHaveAttribute("data-weather", "sunny");
  await expect(scene.getByTestId("going")).toContainText(/good/i);
  // options from the dock while the camera turns
  await dock.getByRole("tab", { name: "การแข่งขัน" }).click();
  await dock.locator("#sub-course").click();
  await dock.getByTestId("course-elevation").click();
  // the weather picked here is the race's weather too, shown as the weather logo
  await dock.locator("#w-cond").selectOption("snow");
  await expect(scene.getByTestId("weather-logo")).toHaveAttribute("data-weather", "snow");
  await expect(scene.getByTestId("weather-logo")).toHaveAttribute("src", /snow/);
  await expect(view).toHaveAttribute("data-elevation", "on");
  await dock.locator("#c-focus").selectOption("corners");
  await expect(view).toHaveAttribute("data-focus", "corners");
  await dock.getByTestId("show-panel-records").click();
  await expect(scene.getByTestId("panel-records")).toHaveCount(0);
  // switched back on, the box comes straight in: the wait for the camera is only at the start of the scene
  await dock.getByTestId("show-panel-records").click();
  await expect(scene.getByTestId("panel-records")).toHaveCSS("opacity", "1", { timeout: 4000 });
  // straight to the course without the globe
  await dock.getByTestId("course-globe").click();
  await expect(live(overlay).getByTestId("course-3d")).toHaveAttribute("data-globe", "off");
  await expect(live(overlay).getByTestId("course-3d")).toHaveAttribute("data-phase", "course");
});

test("history: cards in a modal over the course, a picked card's video plays with the sound fading in and folds back when it ends", async ({ context }) => {
  test.slow();
  const { dock, overlay } = await open(context);
  await dock.getByRole("button", { name: "ตั้งสนาม 11R Sample Cup เป็น Active" }).click();
  await dock.getByRole("tab", { name: "การแข่งขัน" }).click();
  await dock.locator("#sub-course").click();
  await dock.getByTestId("course-globe").click();
  await dock.locator("#sub-history").click();
  await dock.getByTestId("history-open").click();
  const modal = live(overlay).getByTestId("history-modal");
  await expect(modal.getByTestId("history-card")).toHaveCount(3);
  await expect(live(overlay).getByTestId("panel-venue")).toHaveCount(0); // the boxes make way for the modal
  await dock.getByRole("button", { name: "เลือก A photo finish" }).click();
  await expect(modal.locator("[data-testid=history-card][data-on]")).toHaveAttribute("data-item", "hist-2");
  // add a video to that moment, then play it
  await dock.getByRole("button", { name: "A photo finish", exact: true }).click();
  await dock.getByTestId("history-video-file").setInputFiles(fixture("clip.webm"));
  await expect(dock.getByTestId("history-video-name")).toHaveText(/^video\/\d{17}\.webm · 0:0[23]$/);
  await dock.getByRole("button", { name: "เล่น A photo finish" }).click();
  await expect(dock.getByTestId("history-playing")).toContainText("A photo finish");
  // the overlay tells the dock how it goes
  await expect(dock.getByTestId("history-screen")).toHaveText(/^จอ: เล่นอยู่ 0:0\d$/);
  const player = modal.getByTestId("history-player");
  await expect(player).toHaveAttribute("data-item", "hist-2");
  await expect(player.getByTestId("history-date")).toHaveText("2011.11.13");
  await expect(player.getByTestId("history-horse")).toHaveText([/photo finish/i, /last corner/i]);
  const video = player.getByTestId("history-video");
  await expect(video).toHaveAttribute("data-volume", /^0\.[3-9]|^1\.00$/, { timeout: 5000 });
  expect(await video.evaluate((v: HTMLVideoElement) => v.muted)).toBe(false);
  // the clip is 2.5 s: it ends, the sound fades out and it folds back into its card
  await expect(player).toHaveCount(0, { timeout: 8000 });
  await expect(modal.locator("[data-testid=history-card][data-item=hist-2]")).toBeVisible();
  await expect(dock.getByTestId("history-playing")).toHaveCount(0, { timeout: 8000 });
  // closing the modal brings the boxes straight back (not after the scene's opening wait again)
  await dock.getByTestId("history-open").click();
  await expect(modal).toHaveCount(0);
  await expect(live(overlay).getByTestId("panel-venue")).toHaveCSS("opacity", "1", { timeout: 2500 });
});

test("course scene: the race's path draws itself from the start to the post, slow-fast-slow; switched off it is wiped away from the start", async ({ context }) => {
  test.slow();
  const { dock, overlay } = await open(context);
  await dock.getByRole("button", { name: "ตั้งสนาม 11R Sample Cup เป็น Active" }).click();
  const view = live(overlay).getByTestId("course-scene").getByTestId("course-3d");
  // the visible part of the path as fractions from the start: "tail-head"
  await expect(view).toHaveAttribute("data-path-shown", "0.00-1.00", { timeout: 60_000 });
  const record = () => view.evaluate((el) => {
    const w = window as unknown as { shown: [number, number, number][] };
    w.shown = [];
    new MutationObserver(() => {
      const [a, b] = el.dataset.pathShown!.split("-").map(Number);
      w.shown.push([performance.now(), a, b]);
    }).observe(el, { attributes: true, attributeFilter: ["data-path-shown"] });
  });
  const recorded = () => overlay.evaluate(() => (window as unknown as { shown: [number, number, number][] }).shown);
  await dock.getByRole("tab", { name: "การแข่งขัน" }).click();
  await dock.locator("#sub-course").click();

  // off: the start end runs up to the post and the line is gone, nothing fades
  await record();
  await dock.getByTestId("course-path").click();
  await expect(view).toHaveAttribute("data-path-shown", "1.00-1.00", { timeout: 10_000 });
  const off = await recorded();
  expect(off.every(([, , head]) => head === 1)).toBe(true);
  expect(off.some(([, tail]) => tail > 0.1 && tail < 0.9)).toBe(true);
  expect(off.every(([, tail], i) => i === 0 || tail >= off[i - 1][1])).toBe(true);

  // on: drawn again from the start to the post
  await record();
  await dock.getByTestId("course-path").click();
  await expect(view).toHaveAttribute("data-path-shown", "0.00-1.00", { timeout: 10_000 });
  const on = await recorded();
  expect(on.every(([, tail]) => tail === 0)).toBe(true);
  expect(on.some(([, , head]) => head > 0.1 && head < 0.9)).toBe(true);
  expect(on.every(([, , head], i) => i === 0 || head >= on[i - 1][2])).toBe(true);
  // slow, fast, slow: the first quarter of the line takes longer than the middle half
  const when = (x: number) => on.find(([, , head]) => head >= x)![0];
  expect(when(0.25) - on[0][0]).toBeGreaterThan(when(0.75) - when(0.25));
});

test("overview: quick buttons under the Active course scene switch the marks, highlights and boxes, and pick and play history cards", async ({ context }) => {
  test.slow();
  const { dock, overlay } = await open(context);
  await dock.getByRole("button", { name: "ตั้งสนาม 11R Sample Cup เป็น Active" }).click();
  // a video for one of the moments, from the history tab
  await dock.getByRole("tab", { name: "การแข่งขัน" }).click();
  await dock.locator("#sub-history").click();
  await dock.getByRole("button", { name: "A photo finish", exact: true }).click();
  await dock.getByTestId("history-video-file").setInputFiles(fixture("clip.webm"));
  await expect(dock.getByTestId("history-video-name")).toBeVisible();
  await dock.getByRole("tab", { name: "ภาพรวม" }).click();
  const quick = dock.getByTestId("quick-course");
  const scene = live(overlay).getByTestId("course-scene");
  const view = scene.getByTestId("course-3d");
  // the race's path, the chevrons and START/FINISH: one button for all three
  await expect(view).toHaveAttribute("data-marks", "path start chevrons", { timeout: 20_000 });
  await quick.getByTestId("quick-marks").click();
  await expect(view).toHaveAttribute("data-marks", "none");
  await expect(quick.getByTestId("quick-marks")).toHaveAttribute("aria-pressed", "false");
  await quick.getByTestId("quick-marks").click();
  await expect(view).toHaveAttribute("data-marks", "path start chevrons");
  // highlights: every straight, every corner, nothing
  const focus = quick.getByTestId("quick-focus");
  await focus.getByRole("button", { name: "ทางตรงทั้งหมด" }).click();
  await expect(view).toHaveAttribute("data-focus", "straights");
  await focus.getByRole("button", { name: "ทางโค้งทั้งหมด" }).click();
  await expect(view).toHaveAttribute("data-focus", "corners");
  await expect(focus.getByRole("button", { name: "ทางโค้งทั้งหมด" })).toHaveAttribute("aria-pressed", "true");
  await focus.getByRole("button", { name: "ไม่ไฮไลต์" }).click();
  await expect(view).toHaveAttribute("data-focus", "none");
  // every box at once, and back (the same ones: the records box stays as it was picked)
  await expect(scene.getByTestId("panel-venue")).toHaveCSS("opacity", "1", { timeout: 20_000 });
  await quick.getByTestId("quick-panels").click();
  await expect(scene.getByTestId("panel-venue")).toHaveCount(0);
  await expect(scene.getByTestId("panel-distance")).toHaveCount(0);
  await quick.getByTestId("quick-panels").click();
  await expect(scene.getByTestId("panel-venue")).toHaveCSS("opacity", "1", { timeout: 4000 });
  await expect(scene.getByTestId("panel-distance")).toBeVisible();
  // history: the cards to pick from show while the modal is open, with play/stop for the ones with a video
  await expect(dock.getByTestId("quick-history")).toHaveCount(0);
  await quick.getByRole("button", { name: "เปิดประวัติ" }).click();
  const picks = dock.getByTestId("quick-history");
  await expect(picks.getByTestId("quick-history-row")).toHaveCount(3);
  const modal = live(overlay).getByTestId("history-modal");
  await picks.getByRole("button", { name: "จิ้มการ์ด A photo finish" }).click();
  await expect(modal.locator("[data-testid=history-card][data-on]")).toHaveAttribute("data-item", "hist-2");
  await expect(picks.getByRole("button", { name: /^เล่นวิดีโอ/ })).toHaveCount(1);
  await picks.getByRole("button", { name: "เล่นวิดีโอ A photo finish" }).click();
  const player = modal.getByTestId("history-player");
  await expect(player).toHaveAttribute("data-item", "hist-2");
  await expect(picks.getByTestId("quick-history-screen")).toContainText("จอ:");
  await picks.getByRole("button", { name: "หยุดวิดีโอ A photo finish" }).click();
  await expect(player).toHaveCount(0, { timeout: 5000 });
  await expect(picks.getByRole("button", { name: "เล่นวิดีโอ A photo finish" })).toBeVisible();
});

test("history: a file the browser can't open gets a warning in the dock, and the dock says the screen can't play it", async ({ context }) => {
  const { dock, overlay } = await open(context);
  await dock.getByRole("button", { name: "ตั้งสนาม 11R Sample Cup เป็น Active" }).click();
  await dock.getByRole("tab", { name: "การแข่งขัน" }).click();
  await dock.locator("#sub-history").click();
  await dock.getByRole("button", { name: "A photo finish", exact: true }).click();
  await dock.getByTestId("history-video-file").setInputFiles(fixture("not-a-video.mp4"));
  await expect(dock.getByTestId("history-video-warn")).toContainText("เปิดไฟล์ \"not-a-video.mp4\" ไม่ได้");
  await dock.getByRole("button", { name: "เล่น A photo finish" }).click();
  await expect(live(overlay).getByTestId("history-player")).toBeVisible({ timeout: 20_000 });
  await expect(dock.getByTestId("history-screen")).toContainText("เปิดไฟล์วิดีโอนี้ไม่ได้", { timeout: 20_000 });
});

test("history: in a browser that refuses sound until the page is clicked, the video still plays (muted), and a click brings the sound", async ({ context }) => {
  test.slow();
  // Chrome's policy, which the test browser doesn't apply by itself: without a click on the page, play() with sound is
  // refused; a video that starts silent (muted, or at volume 0) may play, and is paused if its sound comes on
  await context.addInitScript(() => {
    let clicked = false;
    document.addEventListener("pointerdown", () => { clicked = true; }, true);
    const P = HTMLMediaElement.prototype;
    const muted = Object.getOwnPropertyDescriptor(P, "muted")!, volume = Object.getOwnPropertyDescriptor(P, "volume")!, play = P.play;
    const silent = (v: HTMLMediaElement) => muted.get!.call(v) || volume.get!.call(v) === 0;
    const startedSilent = new WeakSet<HTMLMediaElement>();
    P.play = function (this: HTMLMediaElement) {
      if (clicked) return play.call(this);
      if (!silent(this)) return Promise.reject(new DOMException("play() failed because the user didn't interact with the document first.", "NotAllowedError"));
      startedSilent.add(this);
      return play.call(this);
    };
    const soundOn = (v: HTMLMediaElement) => { if (!clicked && startedSilent.has(v) && !v.paused && !silent(v)) v.pause(); };
    Object.defineProperty(P, "muted", { get() { return muted.get!.call(this); }, set(x) { muted.set!.call(this, x); soundOn(this); } });
    Object.defineProperty(P, "volume", { get() { return volume.get!.call(this); }, set(x) { volume.set!.call(this, x); soundOn(this); } });
  });
  const { dock, overlay } = await open(context);
  await dock.getByRole("button", { name: "ตั้งสนาม 11R Sample Cup เป็น Active" }).click();
  await dock.getByRole("tab", { name: "การแข่งขัน" }).click();
  await dock.locator("#sub-history").click();
  await dock.getByRole("button", { name: "A photo finish", exact: true }).click();
  await dock.getByTestId("history-video-file").setInputFiles(fixture("clip-10s.webm"));
  await expect(dock.getByTestId("history-video-name")).toContainText("0:10");
  await dock.getByRole("button", { name: "เล่น A photo finish" }).click();
  const video = live(overlay).getByTestId("history-video");
  // it plays, muted, and the dock says why there's no sound
  await expect(video).toHaveAttribute("data-muted", "true", { timeout: 20_000 });
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => !v.paused && v.currentTime > 0.5), { timeout: 10_000 }).toBe(true);
  await expect(dock.getByTestId("history-screen")).toContainText("ไม่มีเสียง");
  // one click on the overlay page: the sound fades in and it keeps playing
  await overlay.mouse.click(960, 100);
  await expect(video).not.toHaveAttribute("data-muted", "true");
  await expect(video).toHaveAttribute("data-volume", /^0\.[3-9]|^1\.00$/, { timeout: 5000 });
  expect(await video.evaluate((v: HTMLVideoElement) => ({ muted: v.muted, paused: v.paused }))).toEqual({ muted: false, paused: false });
  await expect(dock.getByTestId("history-screen")).toHaveText(/^จอ: เล่นอยู่ 0:0\d$/);
});

test("runner intro goes through the field in gate order; STARTING GATE lists every runner top to bottom", async ({ context }) => {
  const { dock, overlay } = await open(context);
  await dock.getByRole("button", { name: "ตั้งแนะนำ 11R Sample Cup เป็น Active" }).click();
  const scene = live(overlay).getByTestId("runner-scene");
  const runner = scene.getByTestId("runner").last();
  await expect(runner).toHaveAttribute("data-no", "1");
  await expect(runner.getByTestId("horse-name")).toHaveText("MORNING GALLOP");
  await expect(runner.getByTestId("jockey-name")).toHaveText("A. SAMPLE");
  await expect(runner.getByTestId("jockey-weight")).toContainText("54.0");
  // the jockey's flag sits on the white bar, so it gets a navy edge (a white flag like Japan's would vanish)
  await expect(runner.getByTestId("jockey-flag")).toHaveCSS("box-shadow", "rgb(10, 5, 107) 0px 0px 0px 3px");
  await expect(runner.getByTestId("pedigree")).toContainText(/example sire.*×.*paper princess.*by old champion/i);
  // the change sits right after the weight; the label says what the number is
  await expect(runner.getByTestId("horse-weight")).toContainText(/^440\s*\(-8\)\s*HORSE WEIGHT \(KG\)$/);
  // age + sex chip after the name, coloured by sex; the weight loss in light blue
  await expect(runner.getByTestId("age-sex")).toHaveText("3C");
  await expect(runner.getByTestId("age-sex")).toHaveCSS("background-color", "rgb(156, 200, 242)");
  await expect(runner.getByTestId("horse-weight-change")).toHaveCSS("color", "rgb(124, 196, 255)");
  await overlay.waitForTimeout(1500);
  await overlay.screenshot({ path: "test-results/intro-runner-age-sex.png" });
  await expect(scene.getByTestId("gate-band")).toHaveAttribute("data-stall", "1");
  // the rail post stands beside stall 1 ...
  const postX = async () => Math.round((await scene.getByTestId("gate-post").boundingBox())?.x ?? NaN);
  await expect.poll(postX).toBe(226);
  const quick = dock.getByTestId("quick-runner");
  for (const no of ["2", "3", "4", "5", "7"]) { // 6 is scratched
    await quick.getByRole("button", { name: "ม้าตัวถัดไป" }).click();
    await expect(scene.getByTestId("gate-band")).toHaveAttribute("data-stall", no);
  }
  // ... and slides away with the whole gate: stall 7 now sits where stall 1 was
  await expect.poll(postX, { timeout: 5000 }).toBe(226 - 6 * 118);
  await expect(scene.getByTestId("scene-tag")).toContainText("6 / 17");

  await dock.getByRole("button", { name: "ตั้งGate 11R Sample Cup เป็น Active" }).click();
  const grid = live(overlay).getByTestId("grid-scene");
  await expect(grid.getByTestId("scene-tag")).toHaveText("STARTING GATE");
  const rows = grid.locator("[data-no]");
  await expect(rows).toHaveCount(17);
  await expect(rows.first()).toHaveCSS("opacity", "1", { timeout: 5000 });
  await overlay.waitForTimeout(1500);
  // top to bottom by gate
  const ys = await rows.evaluateAll((els) => els.map((e) => [Number(e.getAttribute("data-stall")), e.getBoundingClientRect().top] as const));
  const byY = [...ys].sort((a, b) => a[1] - b[1]).map((x) => x[0]);
  expect(byY).toEqual([...byY].sort((a, b) => a - b));
  expect(byY).not.toContain(6);
  // every row lines up on the same left edge (no stepped rows)
  await expect.poll(() => rows.evaluateAll((els) => new Set(els.map((e) => Math.round(e.getBoundingClientRect().left))).size)).toBe(1);
  // columns can be hidden, and a page holds fewer rows
  await dock.getByRole("tab", { name: "การแข่งขัน" }).click();
  await dock.locator("#sub-grid").click();
  await dock.getByTestId("gate-show-jockey").click();
  await expect(grid.getByTestId("jockey")).toHaveCount(0);
  await dock.locator("#g-per").fill("6");
  await expect(rows).toHaveCount(6);
  await dock.getByTestId("gate-pages").getByRole("button", { name: "หน้า 3" }).click();
  await expect(live(overlay).getByTestId("grid-scene")).toHaveAttribute("data-page", "3");
  await expect(live(overlay).locator("[data-testid=grid-scene] [data-no]")).toHaveCount(5);
});

test("STARTING GATE: the course in 3D orbits behind the rows; switched off, the race's photos instead", async ({ context }) => {
  test.slow();
  const { dock, overlay } = await open(context);
  await dock.getByRole("button", { name: "ตั้งGate 11R Sample Cup เป็น Active" }).click();
  const scene = live(overlay).getByTestId("grid-scene");
  await expect(scene.locator("[data-no]")).toHaveCount(17);
  const backdrop = scene.getByTestId("gate-backdrop");
  await expect(backdrop.getByTestId("course-canvas")).toBeAttached({ timeout: 20_000 });
  // straight into the orbit: no globe, no START/FINISH labels over the rows
  await expect(backdrop.getByTestId("course-3d")).toHaveAttribute("data-globe", "off");
  await expect(backdrop.getByTestId("course-3d")).toHaveAttribute("data-phase", "course");
  await dock.getByRole("tab", { name: "การแข่งขัน" }).click();
  await dock.locator("#sub-grid").click();
  await dock.getByTestId("gate-backdrop-course").click();
  await expect(scene.getByTestId("gate-backdrop")).toHaveCount(0);
});

test("jockeys tab: add the riders from the race card; a cut-out photo stands on the right of the runner intro", async ({ context }) => {
  const { dock, overlay } = await open(context);
  await dock.getByRole("tab", { name: "จ็อกกี้" }).click();
  await expect(dock.getByTestId("jockey-row")).toHaveCount(0);
  await dock.getByTestId("jockeys-missing").getByRole("button", { name: "เพิ่มทั้งหมด" }).click();
  await expect(dock.getByTestId("jockeys-missing")).toHaveCount(0);
  const n = await dock.getByTestId("jockey-row").count();
  expect(n).toBeGreaterThan(17);
  await dock.getByTestId("jockey-row").filter({ hasText: "A. Sample" }).locator("button[aria-expanded]").click();
  await dock.getByTestId("jockey-photo-file").setInputFiles(fixture("jockey.png"));
  await expect(dock.getByTestId("jockey-edit").getByTestId("jockey-thumb")).toHaveAttribute("data-has", "");
  await dock.getByRole("tab", { name: "ภาพรวม" }).click();
  await dock.getByRole("button", { name: "ตั้งแนะนำ 11R Sample Cup เป็น Active" }).click();
  await expect(live(overlay).getByTestId("jockey-photo")).toBeVisible();
  // a jockey without a photo: the owner's silks stand in
  await dock.getByTestId("quick-runner").getByRole("button", { name: "ม้าตัวถัดไป" }).click();
  await expect(live(overlay).locator("[data-testid=runner][data-no='2'] [data-testid=jockey-silks]")).toBeVisible();
  // the silks picture comes from the shared silks list
  await expect(live(overlay).locator("[data-testid=runner][data-no='2'] [data-testid=jockey-silks] img")).toHaveAttribute("data-silks", /.+/);
});

test("stripes: the old scene plays its exit, then slanted bands sweep the new one in", async ({ context }) => {
  const { dock, overlay } = await open(context);
  await expect(dock.getByLabel("ทรานซิชัน")).toHaveValue("stripes");
  // note what the overlay goes through, however quickly it happens: the old scene alone while it exits, then both under the bands
  await overlay.evaluate(() => {
    const seen: string[] = [];
    (window as unknown as { seen: string[] }).seen = seen;
    const note = () => {
      const s = `${document.querySelectorAll("[data-layer]").length}${document.querySelector("[data-testid=stripes]") ? "+stripes" : ""}`;
      if (seen[seen.length - 1] !== s) seen.push(s);
    };
    new MutationObserver(note).observe(document.body, { childList: true, subtree: true });
  });
  await dock.getByRole("button", { name: "ตั้งGate 11R Sample Cup เป็น Active" }).click();
  await expect(live(overlay).getByTestId("grid-scene")).toBeVisible();
  await expect(overlay.locator("[data-layer]")).toHaveCount(1, { timeout: 4000 });
  await expect(overlay.getByTestId("stripes")).toHaveCount(0);
  const seen = await overlay.evaluate(() => (window as unknown as { seen: string[] }).seen);
  expect(seen).toContain("2+stripes");
  expect(seen.indexOf("2+stripes")).toBeLessThan(seen.lastIndexOf("1"));
});

test("course scene: every Japanese G1 / JpnI course is there, picked from the race's course name or by hand", async ({ context }) => {
  test.slow();
  const { dock, overlay } = await open(context);
  await dock.getByRole("button", { name: "ตั้งสนาม 12R Sample Juvenile เป็น Active" }).click();
  await dock.getByRole("tab", { name: "การแข่งขัน" }).click();
  await dock.locator("[data-e=sample-12]").click();
  await dock.locator("#sub-course").click();
  await dock.getByTestId("course-globe").click();
  // "Tokyo" turf 1600: the mile starts up the chute on the back straight, so only two corners
  await expect(dock.getByTestId("course-found")).toContainText("Tokyo Racecourse");
  await expect(dock.getByTestId("course-found")).toContainText("ผ่าน 2 โค้ง");
  const scene = live(overlay).getByTestId("course-scene");
  await expect(scene.getByTestId("venue-name")).toHaveText(/Tokyo Racecourse/i, { timeout: 20_000 });
  await expect(scene.getByTestId("direction")).toHaveText(/left-handed/i);
  // picked by hand: Ohi, a flat dirt track, right-handed
  await dock.locator("#c-venue").selectOption("ohi");
  await expect(dock.getByTestId("course-found")).toContainText("Ohi Racecourse");
  await expect(scene.getByTestId("venue-name")).toHaveText(/Ohi Racecourse/i);
  await expect(scene.getByTestId("direction")).toHaveText(/right-handed/i);
  await expect(scene.getByTestId("fact-hill")).toContainText("FLAT");
  // every venue is in the list
  for (const name of ["Chukyo", "Funabashi", "Hanshin", "Kanazawa", "Kawasaki", "Kyoto", "Morioka", "Nakayama", "Ohi", "Tokyo", "Urawa"])
    await expect(dock.locator("#c-venue option", { hasText: `${name} Racecourse` })).toHaveCount(1);
});

test("STARTING GATE: age + sex between the horse and its body weight, coloured by sex; body weight change red / blue", async ({ context }) => {
  const { dock, overlay } = await open(context);
  await dock.getByRole("button", { name: "ตั้งGate 11R Sample Cup เป็น Active" }).click();
  const grid = live(overlay).getByTestId("grid-scene");
  const row = grid.locator("[data-no='1']");
  await expect(row.getByTestId("age-sex")).toHaveText("3C");
  await expect(row.locator("[data-testid=age-sex] span")).toHaveCSS("background-color", "rgb(156, 200, 242)");
  // columns in order: horse, age+sex, horse weight
  const order = await row.locator(":scope > span").evaluateAll((els) => els.map((e) => e.getAttribute("data-testid")));
  expect(order.indexOf("age-sex")).toBe(order.indexOf("horse") + 1);
  expect(order.indexOf("horse-weight")).toBe(order.indexOf("age-sex") + 1);
  await expect(grid.locator("[data-no='4'] [data-testid=age-sex] span")).toHaveCSS("background-color", "rgb(244, 169, 182)");
  await expect(grid.locator("[data-no='5'] [data-testid=age-sex] span")).toHaveCSS("background-color", "rgb(185, 192, 207)");
  // sample: horse 1 lost 8 kg (blue), horse 3 gained 2 kg (red)
  await expect(row.locator("[data-testid=horse-weight] span").last()).toHaveCSS("color", "rgb(124, 196, 255)");
  await expect(grid.locator("[data-no='3'] [data-testid=horse-weight] span").last()).toHaveCSS("color", "rgb(255, 107, 107)");
  await expect(grid.locator("[data-no]").first()).toHaveCSS("opacity", "1", { timeout: 5000 });
  await overlay.waitForTimeout(1500);
  await overlay.screenshot({ path: "test-results/intro-gate-age-sex.png" });
  await dock.getByRole("tab", { name: "การแข่งขัน" }).click();
  await dock.locator("#sub-grid").click();
  await dock.getByTestId("gate-show-ageSex").click();
  await expect(grid.getByTestId("age-sex")).toHaveCount(0);
});

test("overview: clear only the horses or only the jockeys, with their pictures, after a red confirm", async ({ context }) => {
  const { dock } = await open(context);
  const stored = () => dock.evaluate(() => new Promise<string[]>((res) => {
    const req = indexedDB.open("otamasing-broadcast-intro", 1);
    req.onsuccess = () => { const all = req.result.transaction("images").objectStore("images").getAllKeys(); all.onsuccess = () => res(all.result as string[]); };
  }));
  const data = () => dock.evaluate(() => JSON.parse(localStorage.getItem("otamasing-broadcast-intro/v1")!));
  await dock.getByRole("tab", { name: "จ็อกกี้" }).click();
  await dock.getByTestId("jockeys-missing").getByRole("button", { name: "เพิ่มทั้งหมด" }).click();
  await dock.getByTestId("jockey-row").filter({ hasText: "A. Sample" }).locator("button[aria-expanded]").click();
  await dock.getByTestId("jockey-photo-file").setInputFiles(fixture("jockey.png"));
  await expect.poll(stored).toHaveLength(1);
  // the first horse uses the same picture, so clearing the jockeys must keep it
  const [pic] = await stored();
  await dock.evaluate((k) => {
    const d = JSON.parse(localStorage.getItem("otamasing-broadcast-intro/v1")!);
    d.horses[0].photos.keys = [k];
    localStorage.setItem("otamasing-broadcast-intro/v1", JSON.stringify(d));
  }, pic);
  const before = await data();
  await dock.getByRole("tab", { name: "ภาพรวม" }).click();

  await dock.getByRole("button", { name: /^ล้างข้อมูลจ็อกกี้ทั้งหมด/ }).click();
  await expect(dock.getByRole("alertdialog", { name: "ยืนยันล้างข้อมูลจ็อกกี้" })).toContainText("กู้คืนไม่ได้");
  await dock.getByRole("button", { name: "ยกเลิก" }).click();
  expect((await data()).jockeys.length).toBe(before.jockeys.length);
  await dock.getByRole("button", { name: /^ล้างข้อมูลจ็อกกี้ทั้งหมด/ }).click();
  await dock.getByRole("button", { name: "ล้างข้อมูลจ็อกกี้เลย" }).click();
  await expect(dock.getByRole("status")).toHaveText("ล้างข้อมูลจ็อกกี้และรูปจ็อกกี้แล้ว");
  let after = await data();
  expect(after.jockeys).toEqual([]);
  expect(after.horses.length).toBe(before.horses.length);
  expect(after.races).toEqual(before.races);
  expect(await stored()).toEqual([pic]); // still used by a horse
  await expect(dock.getByRole("button", { name: /^ล้างข้อมูลจ็อกกี้ทั้งหมด/ })).toBeDisabled();

  await dock.getByRole("button", { name: /^ล้างข้อมูลม้าทั้งหมด/ }).click();
  await dock.getByRole("button", { name: "ล้างข้อมูลม้าเลย" }).click();
  await expect(dock.getByRole("status")).toHaveText("ล้างข้อมูลม้าและรูปม้าแล้ว");
  after = await data();
  expect(after.horses).toEqual([]);
  expect(after.races).toEqual(before.races);
  await expect.poll(stored).toEqual([]);
  expect(Object.keys(after.images)).toEqual([]);
});
