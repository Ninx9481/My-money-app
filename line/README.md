# Lemoney บน LINE

บอทในแชต LINE: จดรายการ ("กาแฟ 60") และถามยอด ("ยอด", "วันนี้", "เดือนนี้", "ล่าสุด", "ยกเลิก")
ทำงานบน Cloudflare Workers (`worker.mjs`) ส่วนตัวอ่านข้อความกับคำตอบอยู่ใน `bot.mjs` และทดสอบได้ด้วย `node line/test.mjs`

## ตั้งค่าครั้งแรก

1. **LINE Developers** (developers.line.biz) › Provider › channel ของ LINE OA (Messaging API)
   - แท็บ Basic settings: คัดลอก **Channel secret**
   - แท็บ Messaging API: กด Issue **Channel access token (long-lived)**
2. **Cloudflare** (dash.cloudflare.com)
   - My Profile › API Tokens › Create Token › ใช้เทมเพลต **Edit Cloudflare Workers**
   - คัดลอก **Account ID** จากหน้า Workers & Pages
3. **GitHub** › repo › Settings › Secrets and variables › Actions › New repository secret ใส่ 4 ตัวนี้
   - `CLOUDFLARE_API_TOKEN`
   - `CLOUDFLARE_ACCOUNT_ID`
   - `LINE_CHANNEL_SECRET`
   - `LINE_CHANNEL_TOKEN`
   - (`PRICE_BOT_SA` มีอยู่แล้ว)
4. GitHub › Actions › **LINE bot** › Run workflow
   - เสร็จแล้วจะได้ที่อยู่แบบ `https://lemoney-line.<ชื่อของคุณ>.workers.dev` (ดูได้ใน log หรือในหน้า Workers ของ Cloudflare)
5. กลับไปที่ LINE Developers › แท็บ Messaging API
   - Webhook URL: ใส่ที่อยู่จากข้อ 4 แล้วกด Verify
   - เปิด **Use webhook**
   - ปิด **Auto-reply messages** และ Greeting messages ในหน้า LINE OA Manager
6. Firebase Console › Firestore › Rules: วาง `firestore.rules` ทั้งไฟล์ แล้ว Publish (มีกฎ `lnk/` ใหม่)
7. ในแอป: ตั้งค่า › LINE › ขอรหัสเชื่อม แล้วพิมพ์รหัสในแชต LINE

ห้ามวางค่า secret ใดๆ ในแชตหรือใน repo
