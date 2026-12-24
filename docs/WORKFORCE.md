# เชื่อม Power Booster GP กับ MCR AI Workforce

เหตุการณ์ในเกมจะกลายเป็นงานคอนเทนต์ใน MCR AI Workforce คือโปสเตอร์ 9:16 กับแคปชัน Facebook ภาษาไทย
ทุกชิ้นจะ **รออนุมัติ** ในแดชบอร์ด Workforce และไม่มีอะไรถูกโพสต์ออกไปเองโดยอัตโนมัติ

| เหตุการณ์ | คำสั่ง | Workforce ทำให้ |
|---|---|---|
| เปิดซีซันใหม่ | `season-start` | โปสเตอร์ธีม neon + แคปชัน 5 แบบ |
| ออกสกินใหม่ | `skin-release` | โปสเตอร์สกิน + แคปชัน 5 แบบ |
| Top 10 Ranked ประจำสัปดาห์ | `ranked-weekly` | แคปชัน 3 แบบ (คะแนนจริงจากตารางอันดับ ชื่อเฉพาะคนที่ยินยอม) |
| จบซีซัน Ranked | `ranked-season-end` | โปสเตอร์แชมป์ธีม gold + แคปชัน 3 แบบ (ชื่อเฉพาะคนที่ยินยอม) |

**ชื่อผู้เล่นในโพสต์:** ใช้ชื่อในตารางอันดับเฉพาะผู้เล่นที่ติ๊ก "ยอมให้เกมใช้ชื่อ…ในโพสต์" บนหน้า Ranked (ค่าเริ่มต้นไม่ยอม)
คนอื่นแสดงเป็น "ผู้เล่นอันดับ N" และโปสเตอร์แชมป์ที่ไม่ยินยอมใช้หัวข้อ "SEASON CHAMPION" แทนชื่อ ข้อมูลที่ไม่มีค่ายินยอม
(เช่น เซิร์ฟเวอร์รุ่นเก่า) ถือว่าไม่ยอม ตรวจด้วย `--dry-run` ก่อนส่งทุกครั้ง และอนุมัติในแดชบอร์ดก่อนโพสต์

ส่งเหตุการณ์เดิมซ้ำได้โดยไม่เกิดงานซ้ำ เพราะแต่ละเหตุการณ์มี Idempotency-Key คงที่ เช่น ซีซัน 2 หรือสัปดาห์ 2026-W48 ถ้าส่งซ้ำ Workforce จะคืนงานเดิมให้แทนการสร้างใหม่

ไฟล์ที่เกี่ยวข้อง: `workforce.js` (สร้างงาน + endpoint), `scripts/workforce-event.js` (สคริปต์รันบนเครื่อง), `server.js` (route `/api/workforce/`)

## 1. สร้าง API key ใน Workforce (ครั้งเดียว)

```powershell
cd C:\MCRAIWorkforce\apps\api
uv run python -m app.cli create-api-key pbgp
```

key จะแสดงแค่ครั้งเดียว และได้สิทธิ์แค่ `jobs` (สร้างและดูงาน) ซึ่งพอสำหรับงานนี้

แล้วสร้าง project "Power Booster GP" ที่เก็บข้อมูลแบรนด์และข้อเท็จจริงของเกม (ถ้าไม่มี แคปชันจะใช้ข้อมูลสินค้าของ organization แทน) สคริปต์จะพิมพ์ id ของ project ออกมา รันซ้ำได้เพื่ออัปเดตข้อมูล

```powershell
uv --directory C:\MCRAIWorkforce\apps\api run python -X utf8 C:\PowerBooster\scripts\workforce-create-project.py
```

## 2. ใส่ค่าใน `C:\PowerBooster\.env`

```
WORKFORCE_URL=http://localhost:8000
WORKFORCE_API_KEY=<key จากข้อ 1>
WORKFORCE_PROJECT_ID=<id ที่ได้จาก workforce-create-project.py>
```

ตัวเลือกเพิ่มเติม: `WORKFORCE_BUDGET_USD` (งบต่องาน ค่าเริ่มต้น 2 ดอลลาร์) และ `WORKFORCE_WEB_URL` (ที่อยู่แดชบอร์ด ค่าเริ่มต้น `http://localhost:3000`)

## 3. ส่งเหตุการณ์จากเครื่องของคุณ (ใช้ได้ทันที)

เปิด Workforce (API + worker + ComfyUI) ให้ทำงานก่อน แล้วรันในโฟลเดอร์ `C:\PowerBooster`

```powershell
node scripts/workforce-event.js season-start --season 2 --name "OCEAN STORM" --dates "1 ม.ค. – 31 มี.ค. 2570"
node scripts/workforce-event.js skin-release --char blaze --skin "Inferno Rider" --how "ใน Season Pass พรีเมียม"
node scripts/workforce-event.js ranked-weekly
node scripts/workforce-event.js ranked-season-end --season 1
```

- เติม `--dry-run` ต่อท้ายเพื่อดูงานที่จะส่งโดยยังไม่ส่งจริง
- `--art "..."` ใช้กำหนดคำบรรยายภาพเอง ถ้าไม่ใส่จะใช้ภาพนักแข่งเจ็ตเซิร์ฟแบบกลางๆ ส่วนภาพลักษณะเฉพาะของตัวละครแต่ละตัว ควรเขียน `--art` ให้ตรงกับดีไซน์จริง
- `ranked-weekly` และ `ranked-season-end` อ่านตารางอันดับจากเว็บจริง (`/api/ranked/leaderboard`) ถ้าเซิร์ฟเวอร์บน Render หลับอยู่อาจรอราว 1 นาที ใช้ `--site` ถ้าจะอ่านจากที่อื่น
- `--char` ใช้ได้: nova, blaze, frost, leaf, ruby, dusk, sky, sunny

สคริปต์จะแสดงลิงก์ของแต่ละงาน ให้เข้าไปตรวจและกดอนุมัติในแดชบอร์ดก่อนนำไปโพสต์

## 4. ให้เซิร์ฟเวอร์เกมส่งเอง (ภายหลัง)

`server.js` มี `POST /api/workforce/event` สำหรับให้ระบบอื่น เช่น n8n หรือ cron สั่งได้ แต่ **ใช้ได้ก็ต่อเมื่อเซิร์ฟเวอร์เกมเข้าถึง Workforce ได้**
ตอนนี้เกมอยู่บน Render ส่วน Workforce อยู่บน localhost เส้นทางนี้จึงต้องรอ Workforce ขึ้นเซิร์ฟเวอร์จริงก่อน หรือใช้ tunnel ที่มี HTTPS

ตั้งค่าบน Render เพิ่ม: `WORKFORCE_URL` (ที่อยู่สาธารณะของ API), `WORKFORCE_API_KEY` และ `WORKFORCE_EVENT_SECRET` (สุ่มยาว 16 ตัวขึ้นไป เช่น `node -e "console.log(require('crypto').randomBytes(24).toString('hex'))"`)

```bash
curl -X POST https://power-booster-gp.onrender.com/api/workforce/event \
  -H "Authorization: Bearer <WORKFORCE_EVENT_SECRET>" -H "Content-Type: application/json" \
  -d '{"event":"season_start","data":{"season":2,"name":"OCEAN STORM"}}'
```

| คำตอบ | ความหมาย |
|---|---|
| `200 {"jobs":[...]}` | สร้างแล้ว หรือมีอยู่แล้ว (`created: false`) |
| `400` | ข้อมูลเหตุการณ์ไม่ถูกต้อง (ข้อความบอกว่าขาดอะไร) |
| `401` | secret ผิด หรือยังไม่ได้ตั้ง `WORKFORCE_EVENT_SECRET` |
| `503` | ยังไม่ได้ตั้ง `WORKFORCE_URL` / `WORKFORCE_API_KEY` |
| `502` | ติดต่อ Workforce ไม่ได้ หรือ Workforce ปฏิเสธ (ดูสาเหตุใน log ของเซิร์ฟเวอร์) |

## ข้อควรรู้

- งานตั้ง `data_classification: public` เพราะเป็นข้อมูลโปรโมตเกม Workforce จึงอาจใช้ผู้ให้บริการภาพบนคลาวด์ได้ถ้า ComfyUI ปิดอยู่
- คำสั่งแคปชันห้าม AI แต่งราคา ส่วนลด ชื่อ หรือคะแนนที่ไม่ได้ระบุไว้ แต่ยังต้องตรวจก่อนอนุมัติทุกครั้ง
- `WORKFORCE_API_KEY` และ `WORKFORCE_EVENT_SECRET` ห้าม commit (`.env` อยู่ใน `.gitignore` แล้ว)
