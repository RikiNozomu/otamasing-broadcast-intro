/** Tab "ภาพรวม": pick Active (blank or a race's intro scene), import/export, order, delete, transition, URL. */
import { AnimatePresence, motion } from "motion/react";
import { useRef, useState, type ReactNode } from "react";
import { BLANK, exportFile, introOf, mergeImport, newPhotos, newCard, newResult, parseActive, newId, newStyle, parseFile, TRANSITIONS, type AppData, type IntroView, type ParseResult, type Transition } from "../lib/model";
import { newIntro } from "../lib/introSchema";
import { QuickIntro, INTRO_LABEL } from "./intro/QuickIntro";
import { getData, setData, update, useData } from "../lib/store";
import { checkImportImages, clearAllImages, dropUnused } from "../lib/imageStore";
import { isZip, readBundle } from "../lib/bundle";
import { imageRefs } from "../lib/imageRefs";
import { putImage } from "../lib/images";
import { sampleRunner } from "../lib/sample";
import { ExportPanel } from "./ExportPanel";
import { cx } from "@talkmazing/broadcast-shared/lib/cx";
import { Button } from "@talkmazing/broadcast-shared/components/Button";
import { inputClass } from "../components/Field";
import { Section, hintClass } from "@talkmazing/broadcast-shared/components/Section";
import type { Toast } from "./Dock";

const TRANSITION_LABEL: Record<Transition, string> = { stripes: "Stripes (แถบเฉียงแบบ F1 ฉากเก่าออกก่อน)", wipe: "Wipe (แถบเหลืองกวาดจากซ้าย)", slide: "Slide (เลื่อนเข้าจากขวา)", fade: "Fade (จางเข้า)", none: "ไม่มี (ตัดทันที)" };
const stamp = () => new Date().toISOString().slice(0, 10).replaceAll("-", "");
const rowGrid = "grid grid-cols-[22px_minmax(0,1fr)_30px] gap-1";
const sideBtn = "border border-line bg-studio";
/** The replace button says what it replaces: only what the file holds. */
const replaceLabel = (f: { races: unknown[]; horses: unknown[] }) =>
  f.races.length && f.horses.length ? "แทนที่ทั้งหมด" : f.horses.length ? "แทนที่ม้าทั้งหมด" : "แทนที่รายการแข่งทั้งหมด";
/** "3 รายการ", "1 ม้า" or "3 รายการ · 1 ม้า": what a file holds. */
const importCount = (f: { races: unknown[]; horses: unknown[] }) =>
  [f.races.length ? `${f.races.length} รายการ` : "", f.horses.length ? `ม้า ${f.horses.length} ตัว` : ""].filter(Boolean).join(" · ");

/** One clickable row: a round tag, title + facts, and on the right the ACTIVE badge (+ extra buttons). */
function ActiveRow({ id, on, round, title, facts, label, onPick, side, home, badge = "ACTIVE" }: {
  id: string; on: boolean; round: string; title: string; facts: string; label: string; onPick: () => void; side?: ReactNode; home?: boolean; badge?: string;
}) {
  return (
    <div data-id={id} className={cx("relative grid w-full grid-cols-[minmax(44px,auto)_minmax(0,1fr)_auto] items-center gap-2.5 border bg-studio px-2.5 py-2 text-left", on ? "border-yellow" : "border-line")}>
      <button type="button" className="absolute inset-0" aria-pressed={on} aria-label={label} onClick={onPick} />
      <span className={cx("max-w-[110px] truncate bg-navy px-1.5 py-0.5 text-center font-display font-bold", home ? "text-[15px] tracking-[.04em]" : "text-xl")}>{round}</span>
      <span className="pointer-events-none min-w-0">
        <b className="block truncate font-display text-lg font-bold uppercase">{title}</b>
        <small className="text-xs text-ink-muted">{facts}</small>
      </span>
      <span className="relative grid justify-items-end gap-1.5">
        <span className={cx("bg-yellow px-2 py-0.5 text-[11px] font-semibold text-navy", !on && "invisible")}>{badge}</span>
        {side}
      </span>
    </div>
  );
}

export function RacesTab({ onEdit, toast }: { onEdit: (id: string) => void; toast: Toast }) {
  const d = useData();
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [pending, setPending] = useState<{ name: string; data: Extract<ParseResult, { ok: true }>["data"]; images?: Record<string, Blob> } | null>(null);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const [exportName, setExportName] = useState<string | null>(null);
  const [paste, setPaste] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const overlayUrl = `${location.origin}${location.pathname}#/overlay`;

  const setActive = (id: string) => update((x) => ({ ...x, active: id }));
  const pickFile = async (f: File | undefined) => {
    if (!f) return;
    const bytes = new Uint8Array(await f.arrayBuffer());
    // a .zip from "บันทึก .zip พร้อมรูป": the JSON plus its pictures
    if (isZip(bytes)) {
      const z = readBundle(bytes);
      if (!z.ok) return toast(`นำเข้าไม่ได้: ${z.error}`, true);
      const res = parseFile(z.text);
      if (!res.ok) return toast(`นำเข้าไม่ได้: ${res.error}`, true);
      return setPending({ name: f.name, data: res.data, images: z.images });
    }
    const res = parseFile(new TextDecoder().decode(bytes));
    if (!res.ok) return toast(`นำเข้าไม่ได้: ${res.error}`, true);
    setPending({ name: f.name, data: res.data });
  };
  const pickText = () => {
    const res = parseFile(paste ?? "");
    if (!res.ok) return toast(`นำเข้าไม่ได้: ${res.error}`, true);
    setPending({ name: "ข้อความที่วาง", data: res.data });
    setPaste(null);
  };
  const doImport = async (mode: "append" | "replace") => {
    if (!pending) return;
    setPending(null);
    // pictures that came in the .zip are stored first (only those the data names)
    const wanted = new Set(imageRefs(pending.data));
    for (const [k, b] of Object.entries(pending.images ?? {})) if (wanted.has(k)) await putImage(k, b);
    // pictures the file names but this browser doesn't have (or can't open) are taken out of it
    const { file, found, missing } = await checkImportImages(pending.data);
    const next = mergeImport(getData(), file, mode);
    const now = Date.now();
    setData({ ...next, images: { ...next.images, ...Object.fromEntries(found.filter((k) => !next.images[k]).map((k) => [k, now])) } });
    if (missing.length) toast(`นำเข้า ${importCount(file)}แล้ว แต่ไม่พบรูปในเครื่องนี้หรือไฟล์รูปเสีย ${missing.length} รูป จึงเอาออกจากข้อมูล: ${missing.join(", ")}`, true);
    else toast(`นำเข้า ${importCount(file)}แล้ว`);
  };
  const addRace = () => {
    const id = newId();
    update((x) => ({
      ...x,
      races: [...x.races, { id, date: new Date().toISOString().slice(0, 10), course: "", round: "", postTime: "", name: "New Race", jpName: "", subtitle: "", grade: null, jump: false, class: null, surface: "Turf", distanceM: null, weather: null, highlight: null, style: newStyle(), result: newResult(), card: newCard(), photos: newPhotos(), intro: newIntro(), runners: Array.from({ length: 8 }, (_, i) => ({ ...sampleRunner(i), name: `Horse ${i + 1}`, jockey: "", fav: null, age: null, sex: null, horseWeight: null, horseWeightChange: null, weight: null })) }],
    }));
    onEdit(id);
  };
  const remove = (id: string) => {
    const race = d.races.find((r) => r.id === id);
    const keys = race ? [...race.photos.card.keys, ...race.photos.result.keys] : [];
    update((x): AppData => ({
      ...x,
      races: x.races.filter((r) => r.id !== id),
      active: parseActive(x.active).raceId === id ? BLANK : x.active,
      home: { ...x.home, highlight: x.home.highlight === id ? null : x.home.highlight },
    }));
    dropUnused(keys);
    setConfirmDel(null);
  };
  const move = (from: number, to: number) => {
    if (from === to) return;
    update((x) => {
      const races = [...x.races];
      const [m] = races.splice(from, 1);
      races.splice(to, 0, m);
      return { ...x, races };
    });
  };
  const clearPictures = async () => {
    setConfirmClear(false);
    try { await clearAllImages(); toast("ลบรูปทั้งหมดในเครื่องนี้แล้ว"); }
    catch { toast("ลบรูปไม่สำเร็จ", true); }
  };
  /** Empty the horses or the jockeys list, and delete the pictures only they used (races and the rest stay). */
  const wipe = async (what: "horses" | "jockeys") => {
    const cur = getData();
    const keys = what === "horses" ? cur.horses.flatMap((h) => h.photos.keys) : cur.jockeys.map((j) => j.photo);
    update((x) => ({ ...x, [what]: [] }));
    try { await dropUnused(keys); toast(what === "horses" ? "ล้างข้อมูลม้าและรูปม้าแล้ว" : "ล้างข้อมูลจ็อกกี้และรูปจ็อกกี้แล้ว"); }
    catch { toast("ลบรูปไม่สำเร็จ", true); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(overlayUrl); toast("คัดลอก URL แล้ว"); }
    catch { toast("คัดลอกไม่ได้ ให้เลือกข้อความ URL แล้วคัดลอกเอง", true); }
  };

  return (
    <div className="grid content-start gap-3 p-3" role="tabpanel" id="p-races" aria-labelledby="tab-races">
      <div className="flex flex-wrap gap-1.5">
        <Button variant="primary" onClick={() => fileRef.current?.click()}>นำเข้า JSON / .zip</Button>
        <input ref={fileRef} type="file" accept="application/json,.json,application/zip,.zip" hidden data-testid="import-file" onChange={(e) => { pickFile(e.target.files?.[0]); e.target.value = ""; }} />
        <Button onClick={() => { setPending(null); setPaste((p) => (p == null ? "" : null)); }} aria-expanded={paste != null}>วาง JSON</Button>
        <Button onClick={() => setExportName((x) => (x ? null : `talkmazing-broadcast-intro-${stamp()}.json`))} aria-expanded={!!exportName}>ส่งออก</Button>
        <Button onClick={addRace}>+ เพิ่มเอง</Button>
      </div>
      <AnimatePresence>
        {exportName && <ExportPanel key="export" job={{ name: exportName, text: JSON.stringify(exportFile(d), null, 2), count: d.races.length }} onClose={() => setExportName(null)} />}
      </AnimatePresence>
      <AnimatePresence>
        {paste != null && (
          <motion.div key="paste" role="dialog" aria-label="วาง JSON" className="grid gap-1.5 overflow-hidden border border-line px-2.5 py-2 text-[13px]"
            initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
            <textarea aria-label="ข้อความ JSON ที่จะนำเข้า" data-testid="paste-text" rows={5} value={paste} placeholder='{ "races": [ ... ] }' autoFocus
              className="w-full min-w-0 resize-y border border-line bg-panel px-1.5 py-[5px] font-mono text-[11px] leading-snug text-ink" onChange={(e) => setPaste(e.target.value)} />
            <span className="flex flex-wrap gap-1.5">
              <Button variant="primary" disabled={!paste.trim()} onClick={pickText}>นำเข้าข้อความนี้</Button>
              <Button onClick={() => setPaste(null)}>ยกเลิก</Button>
            </span>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {pending && (
          <motion.div role="alertdialog" aria-label="ยืนยันการนำเข้า" className="flex flex-wrap items-center justify-between gap-1.5 overflow-hidden border border-yellow px-2.5 py-2 text-[13px]"
            initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
            <span>{pending.name}: {importCount(pending.data)}{pending.images ? ` · รูป ${Object.keys(pending.images).length} รูป` : ""}</span>
            <span className="flex flex-wrap gap-1.5">
              <Button variant="primary" onClick={() => doImport("append")}>เพิ่มต่อ</Button>
              <Button onClick={() => doImport("replace")}>{replaceLabel(pending.data)}</Button>
              <Button onClick={() => setPending(null)}>ยกเลิก</Button>
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid gap-1.5" data-testid="race-list">
        <div className={rowGrid}>
          <span />
          <ActiveRow id={BLANK} home on={d.active === BLANK} round="BLANK" title="หน้าเปล่า" label="ตั้งหน้าเปล่าเป็น Active" onPick={() => setActive(BLANK)}
            facts="ไม่แสดงอะไรบนจอ (โปร่งใส)" />
          <span />
        </div>
        {d.races.map((x, i) => {
          const name = `${x.round} ${x.name}`.trim();
          const a = parseActive(d.active);
          const introOn = a.raceId === x.id ? a.view as IntroView : null;
          return confirmDel === x.id ? (
            <motion.div layout key={x.id} className="flex items-center justify-between gap-1.5 border border-danger-ink px-2.5 py-2 text-[13px]">
              <span>ลบ {name}? ลบแล้วกู้คืนไม่ได้</span>
              <span className="flex flex-wrap gap-1.5">
                <Button variant="danger" onClick={() => remove(x.id)}>ลบ</Button>
                <Button onClick={() => setConfirmDel(null)}>ยกเลิก</Button>
              </span>
            </motion.div>
          ) : (
            // motion only animates the reorder; the drag and drop itself is native HTML5 on the inner div
            <motion.div layout="position" transition={{ duration: 0.2 }} key={x.id}>
            <div data-testid="race-row"
              className={cx(rowGrid, "items-stretch", dragFrom === i && "opacity-40", over === i && dragFrom !== null && dragFrom !== i && "shadow-[0_-3px_0_var(--color-yellow)]")}
              draggable
              onDragStart={(e) => { setDragFrom(i); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(i)); }}
              onDragOver={(e) => { if (dragFrom === null) return; e.preventDefault(); setOver(i); }}
              onDrop={(e) => { e.preventDefault(); if (dragFrom !== null) move(dragFrom, i); setDragFrom(null); setOver(null); }}
              onDragEnd={() => { setDragFrom(null); setOver(null); }}>
              <span className="grid cursor-grab place-items-center text-base text-ink-muted select-none" aria-hidden="true">⠿</span>
              <ActiveRow id={x.id} on={!!introOn} badge={introOn ? `ACTIVE · ${INTRO_LABEL[introOn]}` : "ACTIVE"} round={x.round || "–"} title={x.name} label={`ตั้ง ${name} เป็น Active`} onPick={() => setActive(introOf("course", x.id))}
                facts={[x.date.replaceAll("-", "."), x.course, `${x.surface}${x.distanceM ? ` ${x.distanceM}m` : ""}`, `${x.runners.length} ตัว`].filter(Boolean).join(" · ")}
                side={
                  <span className="grid justify-items-end gap-1">
                    <Button className="px-3 py-[3px] text-xs" aria-label={`แก้ไข ${name}`} onClick={() => onEdit(x.id)}>แก้ไข</Button>
                    <span className="flex gap-1" data-testid="intro-buttons">
                      {(["course", "runner", "grid"] as IntroView[]).map((v) => (
                        <Button key={v} variant={introOn === v ? "primary" : "default"} className="px-2 py-[3px] text-xs" aria-pressed={introOn === v}
                          aria-label={`ตั้ง${INTRO_LABEL[v]} ${name} เป็น Active`} onClick={() => setActive(introOf(v, x.id))}>{INTRO_LABEL[v]}</Button>
                      ))}
                    </span>
                  </span>
                } />
              <span className="grid grid-rows-[auto_1fr] gap-1">
                <button type="button" className={cx(sideBtn, "py-0.5 text-[11px] text-ink-muted disabled:opacity-30")} aria-label={`เลื่อน ${x.round} ขึ้น`} disabled={i === 0} onClick={() => move(i, i - 1)}>▲</button>
                <button type="button" className={cx(sideBtn, "text-danger-ink")} aria-label={`ลบ ${name}`} onClick={() => setConfirmDel(x.id)}>✕</button>
              </span>
            </div>
            {introOn && <QuickIntro race={x} view={introOn} />}
            </motion.div>
          );
        })}
      </div>
      <p className={hintClass}>ปุ่ม "สนาม" / "แนะนำ" / "Gate" ตั้งฉากนั้นเป็น Active จอจะเปลี่ยนพร้อมทรานซิชัน (กดที่แถว = ฉากสนาม) · "หน้าเปล่า" = เอากราฟิกออกจากจอ · ลาก ⠿ (หรือกด ▲) เพื่อเรียงลำดับ · การ์ดรายชื่อม้า ผล และหน้าแรก อยู่ใน broadcast compact · ข้อมูลเก็บในเครื่องนี้ ย้ายเครื่องใช้ส่งออก/นำเข้า JSON (ไฟล์เดียวกับ compact)</p>

      <Section title={<label htmlFor="trans">ทรานซิชันตอนเปลี่ยน Active</label>}>
        <select id="trans" className={inputClass} value={d.transition} onChange={(e) => update((x) => ({ ...x, transition: e.target.value as Transition }))}>
          {TRANSITIONS.map((t) => <option key={t} value={t}>{TRANSITION_LABEL[t]}</option>)}
        </select>
      </Section>

      <Section title="URL สำหรับ Browser Source ใน OBS">
        <div className="flex items-center gap-1.5">
          <code title={overlayUrl} className="min-w-0 flex-1 truncate border border-line bg-panel px-1.5 py-[5px] text-xs text-ink-muted">{overlayUrl}</code>
          <Button onClick={copy}>คัดลอก</Button>
        </div>
        <span className={hintClass}>ใส่ Browser Source ตัวเดียว ขนาด 1920×1080</span>
      </Section>

      <Section title="ล้างข้อมูล">
        <WipeButton label="ม้า" count={d.horses.length} unit="ตัว" onConfirm={() => wipe("horses")}
          detail="ม้าทุกตัว (Pedigree ลายเสื้อ รูปม้า และผลงาน) จะถูกลบ พร้อมรูปที่ใช้เฉพาะม้า รายการแข่งขันและจ็อกกี้ยังอยู่" />
        <WipeButton label="จ็อกกี้" count={d.jockeys.length} unit="คน" onConfirm={() => wipe("jockeys")}
          detail="จ็อกกี้ทุกคน (ชื่อ ประเทศ รูปตัดพื้นหลัง) จะถูกลบ พร้อมรูปจ็อกกี้ รายการแข่งขันและม้ายังอยู่ ชื่อจ็อกกี้ในตารางม้าไม่หาย" />
        <span className={hintClass}>ใช้ก่อนนำเข้าม้าหรือจ็อกกี้ชุดใหม่ ส่งออกเก็บไว้ก่อนถ้ายังอยากได้ข้อมูลเดิม</span>
      </Section>

      <Section title="รูปที่เก็บในเครื่องนี้">
        <span className="text-[13px]" data-testid="stored-count">{Object.keys(d.images).length} รูป</span>
        {confirmClear ? (
          <div className="grid gap-1.5 border border-danger-ink p-2.5 text-[13px]" role="alertdialog" aria-label="ยืนยันลบรูปทั้งหมด">
            <span className="font-semibold text-danger-ink">⚠ ปุ่มอันตราย: รูปทุกรูปที่เก็บไว้ในเครื่องนี้จะหายไปหมด กู้คืนไม่ได้</span>
            <span>รูปฉากหลัง Starting Gate รูปสีเสื้อที่อัป รูปจ็อกกี้ และวิดีโอประวัติของทุกรายการจะถูกลบ ข้อมูลอื่นยังอยู่ ไฟล์ JSON ที่ส่งออกไว้ก่อนหน้าจะหารูปไม่เจอ</span>
            <span className="flex flex-wrap gap-1.5">
              <Button variant="danger" onClick={clearPictures}>ลบรูปทั้งหมดเลย</Button>
              <Button onClick={() => setConfirmClear(false)}>ยกเลิก</Button>
            </span>
          </div>
        ) : (
          <Button variant="danger" className="justify-self-start" onClick={() => setConfirmClear(true)}>ลบรูปทั้งหมดในเครื่อง…</Button>
        )}
        <span className={hintClass}>ปุ่มอันตราย ใช้เมื่ออยากคืนพื้นที่ รูปทุกรูปที่เก็บไว้จะหายไปหมด</span>
      </Section>
    </div>
  );
}

/** A danger button that asks first (red box) before emptying one list. */
function WipeButton({ label, count, unit, detail, onConfirm }: { label: string; count: number; unit: string; detail: string; onConfirm: () => void }) {
  const [asking, setAsking] = useState(false);
  if (!asking) return (
    <Button variant="danger" className="justify-self-start" disabled={!count} onClick={() => setAsking(true)}>ล้างข้อมูล{label}ทั้งหมด ({count} {unit})…</Button>
  );
  return (
    <div className="grid gap-1.5 border border-danger-ink p-2.5 text-[13px]" role="alertdialog" aria-label={`ยืนยันล้างข้อมูล${label}`}>
      <span className="font-semibold text-danger-ink">⚠ ล้างข้อมูล{label} {count} {unit}? กู้คืนไม่ได้</span>
      <span>{detail}</span>
      <span className="flex flex-wrap gap-1.5">
        <Button variant="danger" onClick={() => { setAsking(false); onConfirm(); }}>ล้างข้อมูล{label}เลย</Button>
        <Button onClick={() => setAsking(false)}>ยกเลิก</Button>
      </span>
    </div>
  );
}
