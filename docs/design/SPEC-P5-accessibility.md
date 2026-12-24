# SPEC P5 — Accessibility + ภาษาไทยอ่านง่าย

- เอกสารออกแบบย้อนหลัง รุ่นปัจจุบันสรุปใน [DESIGN-TH.md](../DESIGN-TH.md)
- **ทำเป็นรอบสุดท้ายหลัง P1–P4** (ตรวจและแก้ทั้งหน้า รวมของใหม่จาก P1–P4)
- Board: `mockup-p5-a11y-board.html` (มีปุ่มสลับธีมสว่าง/มืด + ปุ่มแสดงพื้นที่แตะ)
- เป้า: WCAG 2.2 AA — เกณฑ์ที่มหาวิทยาลัย/หน่วยงานรัฐใช้ตรวจ

## 1. ปัญหาที่วัดจากเว็บ live (มือถือ 375px, การ์ด N9, 2026-12-13)
| จุด | วัดได้ | ต้องเป็น |
|---|---|---|
| ข้อความไทย `.brand-subtitle`, `.detail-label`, คำอธิบายรูป | 9px | ≥ 12px (ป้าย) / ≥ 14px (เนื้อหา) |
| ปุ่มในการ์ด, `dt/dd` | 11px | ปุ่ม 15px / ข้อมูล 14px |
| ลิงก์ในข้อความ | สูง 22px | พื้นที่แตะ ≥ 44px |
| checkbox `#route-accessible` | 20×20 | ทั้ง label แตะได้ ≥ 44px |
| `.sheet-resize` | สูง 36px | ≥ 44px |
| `body line-height` | normal | 1.6 |
| web font | ไม่โหลด (ใช้ฟอนต์เครื่อง) | self-host Noto Sans Thai |
| มีแล้ว ✓ | focus ring, `prefers-reduced-motion`, `lang="th"`, skip link | คงไว้ |

## 2. Tokens (`src/styles.css`)
**ธีมสว่าง — เพิ่ม/แก้**
```css
--line-strong:#8f8676;   /* ขอบ input/ปุ่มรอง/ชิป: 3.56:1 (เดิม --line 1.41:1 ไม่ผ่าน 1.4.11) */
--pin-line:#7a7163;      /* แก้จาก P3 #8f8676 (2.83:1 บนพื้นแผนที่ ไม่ผ่าน) → 3.79:1 */
```
**ธีมมืด — ค่าที่ P1–P3 ยังไม่ได้กำหนด**
```css
--line-strong:#7f979e;   /* 4.46:1 */
--q-surveyed:#9fd8b8; --q-surveyed-bg:#1f4234;  /* 6.88 */
--q-osm:#9cc9e3;      --q-osm-bg:#1f3d4c;       /* 6.49 */
--q-approx:#ffd58a;   --q-approx-bg:#4a3b22;    /* 7.80 */
--q-none:#d0d4d0;     --q-none-bg:#33434a;      /* 6.86 */
--pin-line:#9fb0b2;   /* 6.33 บนพื้นแผนที่มืด */
--poi:#d8e2df; --poi-ink:#1c3039;               /* 10.77 / 10.36 */
```
- `--line` เดิมใช้ได้เฉพาะเส้นแบ่ง (ไม่ใช่ขอบของ control)
- ค่าทั้งหมดคำนวณแล้วผ่าน (ตาราง contrast อยู่ใน board) — ต้องเพิ่มเทสต์ที่คำนวณ contrast จาก token จริงใน CSS (`tests/contrast.test.mjs`) และ fail ถ้าข้อความ < 4.5 หรือ UI < 3

## 3. ตัวอักษร
- **Self-host** `Noto Sans Thai` 400/600/700 (woff2, subset ไทย+ละติน) ใน `vendor/fonts/` + `@font-face { font-display: swap }` — ห้ามโหลดจาก Google Fonts (CSP/privacy); ใส่ license OFL ใน `DATA-LICENSES.md` หรือไฟล์ license ของ vendor
- font stack: `"Noto Sans Thai", Inter, ui-sans-serif, system-ui, sans-serif` (Inter ใช้ได้ถ้า self-host ด้วย ไม่งั้นตัดออก)
- `body { line-height: 1.6 }`; หัวข้อ 1.35–1.4; ปุ่ม 1.3
- Type scale (ขั้นต่ำ — ห้ามเล็กกว่านี้ที่ breakpoint ไหน):

| ระดับ | ขนาด/บรรทัด/น้ำหนัก |
|---|---|
| title | 18 / 1.4 / 700 |
| section | 17 / 1.4 / 700 |
| body | 15 / 1.6 / 400 |
| button | 15 / 1.3 / 600 |
| secondary | 14 / 1.5 / 400 |
| label | 13 / 1.5 / 600 |
| badge (ขั้นต่ำ) | 12 / 1.4 / 600 |

- ช่อง input ทุกช่อง `font-size: 16px` (กัน iOS ซูมเอง)
- ลบ `.detail-label` "BUILDING · BANGMOD" และ eyebrow ภาษาอังกฤษตัวใหญ่ทั้งหมด (P2/P4 ลบแล้ว — ตรวจว่าไม่เหลือ)
- ใส่ `lang="en"` ให้ element ชื่ออังกฤษ (`#detail-en`, `small` ในรายการ)
- ใช้ `rem` แทน px สำหรับ font-size เพื่อให้ขยายตามการตั้งค่าเบราว์เซอร์ได้; หน้าใช้งานได้ที่ zoom 200% (1.4.4) และ reflow ที่ 320px (1.4.10)

## 4. พื้นที่แตะ
- ปุ่มหลัก/รอง 48px · ปุ่มไอคอน 44×44 · ชิป 40px + gap 8px · แถวรายการ ≥ 60px · handle 44px
- ลิงก์ในประโยค: `a::before` ขยายพื้นที่แตะสูง 44px (ไม่เปลี่ยน layout)
- checkbox/radio: ทั้งแถว `<label>` สูง ≥ 44px, ตัวกล่อง ≥ 20px
- ตรวจด้วยสคริปต์ Playwright: ทุก control ที่มองเห็นต้อง ≥ 44×44 **หรือ** ≥ 24×24 และไม่มี control อื่นในรัศมี 24px (WCAG 2.5.8)

## 5. Focus
- `:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px }` ทุก control (มีแล้ว — ตรวจว่า P1–P4 ไม่ไปทับ)
- ช่องค้นหาใช้ `:focus-within`
- ห้าม `outline: 0` กับ control; อนุญาตเฉพาะ heading ที่รับ focus ด้วยโปรแกรม (`#detail-name`, `#poi-name`)
- Focus ต้องไม่ถูก sheet/แผงลอยบัง (2.4.11): เมื่อ focus element ที่อยู่ใต้ sheet → `scrollIntoView({block:'nearest'})` ภายใน sheet
- ปุ่ม MapLibre: แทนเงาฟ้า `rgb(0,150,255)` ด้วย focus ring เดียวกับทั้งเว็บ

## 6. คีย์บอร์ด
| ปุ่ม | ที่ไหน | ผล |
|---|---|---|
| `/` | ทั้งหน้า (ยกเว้นตอนพิมพ์) | โฟกัสค้นหา |
| `↓` `↑` `Enter` | ค้นหา → รายการ | เลื่อนผล / เปิดการ์ด |
| `Enter` `Space` `↑` `↓` `Home` `End` | handle sheet | เปลี่ยนระดับ |
| `Esc` | การ์ด / legend / เกี่ยวกับ | ปิดชั้นบนสุด + คืน focus |
| `Tab` | dialog | วนใน dialog |
| `+` `−` ลูกศร | แผนที่ | ซูม/เลื่อน (MapLibre เดิม) |

## 7. Screen reader
- live region เดียว `#announcer` (`role="status"`, `aria-live="polite"`) — ลบ live region ซ้ำซ้อน
- ข้อความประกาศ: "พบ n อาคาร" (debounce 400ms) · "แสดงร้านและบริการบนแผนที่" / "ซ่อนร้านและบริการ" · "อาคารนี้ยังไม่มีหมุดบนแผนที่"
- เปิดการ์ด → focus `h2` ชื่ออาคาร; ชื่อที่อ่านได้ = "N9 อาคารสถาบันวิทยาการหุ่นยนต์ภาคสนาม, ตำแหน่งโดยประมาณ"
- ไอคอน tier: `role="img"` + `aria-label`; ไอคอนตกแต่งอื่น `aria-hidden="true"`
- canvas แผนที่ `aria-label="แผนที่ 3D วิทยาเขตบางมด"`; ทุกอย่างบนแผนที่ต้องเข้าถึงได้จากรายการด้วย
- ปุ่มที่มีแต่ไอคอนต้องมี `aria-label` ภาษาไทย

## 8. Motion
- `prefers-reduced-motion: reduce` → transition ของ sheet/การ์ด/legend = 0, `flyTo` → `jumpTo` (มีบางส่วนแล้วใน `reducedMotion()` — ขยายให้ครอบ P1–P4)

## 9. Acceptance criteria
- [ ] ไม่มีข้อความไทย < 12px และเนื้อหา < 14px ที่ 360, 390, 768, 1440px (ตรวจด้วยสคริปต์)
- [ ] เทสต์ contrast จาก token ผ่านทั้งสองธีม
- [ ] เทสต์พื้นที่แตะ (ข้อ 4) ผ่านที่ 390×844 และ 1440×900
- [ ] Noto Sans Thai โหลดจาก `vendor/fonts/` (`document.fonts` สถานะ loaded) ไม่มี request ไป fonts.googleapis.com
- [ ] ใช้งานครบด้วยคีย์บอร์ดอย่างเดียว: ค้นหา → เปิด N9 → นำทาง → ปิด → เปิด legend → ปิด → เปิดเกี่ยวกับ → เปลี่ยนธีม → ปิด
- [ ] axe-core (เพิ่ม `@axe-core/playwright` เป็น devDependency) ไม่มี violation ระดับ serious/critical ทุกหน้าจอหลัก ทั้งสองธีม
- [ ] Zoom 200% ที่ 1280px และ reflow 320px ไม่มีเนื้อหาหาย/ซ้อน
- [ ] Lighthouse a11y ≥ 95 มือถือและเดสก์ท็อป
- [ ] ทดสอบ VoiceOver (iOS) หรือ TalkBack (Android) บนเครื่องจริงอย่างน้อย 1 เครื่อง — ถ้าทำไม่ได้ให้รายงานเป็น **Unverified**
- [ ] `npm run verify` + Playwright ผ่าน
