/* Lemoney web app renderer.
 * app.js builds one "model" per screen (the same ones the iPhone app draws natively) and hands it to chromeH().postMessage().
 * Here those models are drawn as HTML. Actions go back through window.__chrome (the same entry points the iPhone app uses).
 * Inside the iPhone app (Capacitor) it draws the pages too ("shell" mode): the app keeps its own native top bar and tab bar,
 * so this page hides its own, tells the app what to show in them, and hands system things (share, files, photos,
 * Google sign-in, widget) to the app. */
(function () {
  'use strict';
  const SHELL = !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
  const nativeH = () => (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.chrome) || null;

  const $c = () => window.__chrome;
  const tr = s => (typeof window.T === 'function' ? window.T(s) : s);
  const isTh = () => typeof window.curLang === 'function' && window.curLang() === 'th';
  // words only the iPhone app's Swift code had (not part of the JS string table)
  const LOC = {
    'Grown-up': 'ผู้ใหญ่', 'Kid': 'เด็ก', 'New face': 'สุ่มหน้าใหม่', 'Back to the first face': 'กลับไปหน้าแรก', 'Change picture': 'เปลี่ยนรูป',
    'Show as list': 'แสดงเป็นลิสต์', 'Show as tiles': 'แสดงเป็นการ์ด',
    'Currency': 'สกุลเงิน', 'Getting today’s rate…': 'กำลังดึงเรตวันนี้…', 'No rate yet. Tap to set it.': 'ยังไม่มีเรต แตะเพื่อตั้งเอง', 'set by you': 'ตั้งเอง',
    'Type the amount in this currency. It is saved in baht at the day’s rate.': 'ใส่ยอดเป็นสกุลนี้ แอปจะบันทึกเป็นเงินบาทตามเรตของวันนั้น', 'Exchange rate': 'อัตราแลกเปลี่ยน',
    'Today’s rate is a mid-market rate. Your card or the exchange shop may charge a little more. Type the rate you really got to use it instead.': 'เรตวันนี้เป็นเรตกลาง บัตรหรือร้านแลกเงินอาจคิดแพงกว่านี้เล็กน้อย ใส่เรตที่ได้จริงเพื่อใช้แทนได้',
    'Type the rate you really got.': 'ใส่เรตที่ได้จริง', 'Use today’s rate': 'ใช้เรตวันนี้', 'Rates by Exchange Rate API': 'เรตจาก Exchange Rate API',
    'Savings goals': 'เป้าหมายการออม', '+ New goal': '+ เป้าหมายใหม่', 'What are you saving for? Add a goal': 'เก็บเงินเพื่ออะไรอยู่? เพิ่มเป้าหมาย', 'Goal reached': 'ถึงเป้าแล้ว',
    'Tools': 'เครื่องมือ', 'Tax estimate': 'ประมาณภาษี', 'Train fare type': 'ประเภทค่าโดยสารรถไฟฟ้า', 'PromptPay number': 'เบอร์พร้อมเพย์', 'Not set': 'ยังไม่ตั้ง',
    'Account & sign out': 'บัญชีและออกจากระบบ', 'Sign in or create account': 'เข้าสู่ระบบหรือสร้างบัญชี', 'entries': 'รายการ', 'day streak': 'วันติดกัน', 'days tracking': 'วันที่บันทึก', 'day tracking': 'วันที่บันทึก',
    'Duplicate entry': 'ทำซ้ำรายการนี้', 'Record again': 'จดซ้ำ', 'Forecast · cycle': 'คาดสิ้นรอบ', 'Forecast · month': 'คาดสิ้นเดือน', 'Same as last week': 'เท่ากับสัปดาห์ก่อน', 'No spending yet this week': 'สัปดาห์นี้ยังไม่ได้ใช้เงิน', 'Average per day': 'เฉลี่ยวันละ', 'Over budget by': 'เกินงบ', 'Under budget by': 'ต่ำกว่างบ', 'Spent so far': 'ใช้ไปแล้ว', 'Possible duplicates': 'อาจจดซ้ำ', 'Recurring': 'ประจำ', 'Looks like a monthly payment': 'ดูเหมือนจ่ายทุกเดือน', 'Not now': 'ไม่ใช่ตอนนี้', 'Add to Bills': 'เพิ่มในบิล', 'Frequent entries': 'รายการที่จดบ่อย', 'Hide amounts': 'ซ่อนยอดเงิน', 'Show amounts': 'แสดงยอดเงิน', 'Friends': 'เพื่อน', 'Notifications': 'แจ้งเตือน', 'Amounts hidden': 'ซ่อนยอดเงินแล้ว', 'Amounts shown': 'แสดงยอดเงินแล้ว', 'Amount hidden': 'ซ่อนยอดนี้แล้ว', 'Amount shown': 'แสดงยอดนี้แล้ว', 'On': 'เปิด', 'Off': 'ปิด', 'Save image': 'บันทึกรูป', 'Any amount': 'ไม่ระบุยอด', 'Fare': 'ค่าโดยสาร',
    'Theme': 'ธีม', 'Language': 'ภาษา', 'Week starts on': 'สัปดาห์เริ่มวัน', 'Sync now': 'ซิงก์ตอนนี้', 'How to use': 'วิธีใช้',
    'Home': 'หน้าแรก', 'Total balance': 'ยอดเงินรวม', 'Budget left this month': 'งบเหลือเดือนนี้', 'Spent this week': 'ใช้ไปสัปดาห์นี้', 'Budget left this week': 'งบเหลือสัปดาห์นี้', 'Tap to see the whole month': 'แตะเพื่อดูทั้งเดือน', 'Previous month': 'เดือนก่อน', 'Next month': 'เดือนถัดไป',
    'none': 'ไม่ใช้', 'No-spend days': 'วันไม่ใช้เงิน', 'Days well over': 'วันใช้เกินมาก', 'Today you can still spend': 'วันนี้ใช้ได้อีก', 'Over today’s share by': 'วันนี้เกินไป',
    'Pick a day to see its entries.': 'แตะวันที่เพื่อดูรายการของวันนั้น', 'This day hasn’t come yet.': 'ยังไม่ถึงวันนี้', 'No spending this day. Nice!': 'วันนี้ไม่ได้ใช้เงินเลย เก่งมาก!', 'Pick a day': 'เลือกวัน', 'Filters': 'ตัวกรอง', 'Clear filters': 'ล้างตัวกรอง', 'Search note, category, amount, #tag': 'ค้นหาโน้ต หมวด ยอดเงิน #แท็ก', 'Calendar': 'ปฏิทิน', 'Spent that day': 'ใช้ไป', 'Fixed costs': 'ค่าใช้จ่ายคงที่', 'Bills & fixed costs': 'บิล/ค่าคงที่', 'Weekday': 'วันธรรมดา', 'Weekend': 'วันหยุด', 'Spent that month': 'ใช้ไปเดือนนั้น', 'Spent this month': 'ใช้ไปเดือนนี้',
    'Nothing due soon': 'ยังไม่มีบิลใกล้ถึง', 'Receive': 'รับเงิน', 'Split bill': 'หารบิล', 'Paid from': 'จ่ายจาก', 'sub-accounts': 'บัญชีย่อย', 'Main': 'บัญชีหลัก', 'Received in': 'เข้าบัญชี', 'Date': 'วันที่',
    'This week': 'สัปดาห์นี้', 'Nothing yet today. Tap Add to start.': 'วันนี้ยังไม่มีรายการ แตะ เพิ่ม เพื่อเริ่ม',
    'Add a note, shop or receipt': 'เพิ่มโน้ต ร้านค้า หรือใบเสร็จ', 'Add a note': 'เพิ่มโน้ต', 'Credit card': 'บัตรเครดิต',
    'Type it': 'พิมพ์จด', 'Sorted by the app': 'แอพจัดหมวดให้', 'Slip or receipt': 'สลิปหรือใบเสร็จ', 'Read on this phone. The photo is attached to the entry.': 'อ่านในเครื่องนี้ รูปจะแนบไว้กับรายการ', 'Fill in': 'กรอกเอง', 'Type what you paid, e.g.': 'พิมพ์สิ่งที่จ่าย เช่น', 'Add an amount after': 'ใส่จำนวนเงินต่อท้าย',
    'The app sorts out expenses, income and travel. Start with + for income. Sums work too, e.g. 30+10.': 'แอปแยกรายจ่าย รายรับ และค่าเดินทางให้เอง · ใส่ + นำหน้าเป็นรายรับ · คิดเลขได้ เช่น 30+10',
    'Tap an entry to change its category, ✕ to drop it.': 'แตะรายการเพื่อเปลี่ยนหมวด · ✕ เพื่อเอาออก', 'Remove': 'เอาออก', 'Choose category': 'เลือกหมวด', 'Switch to typing': 'สลับเป็นพิมพ์จด',
    'Attach receipt': 'แนบใบเสร็จ', 'Attached': 'แนบแล้ว', 'Read slip': 'อ่านสลิป', 'Reading the slip…': 'กำลังอ่านสลิป…',
    'Getting the slip reader ready (first time only)…': 'กำลังเตรียมตัวอ่านสลิป (ครั้งแรกเท่านั้น)…', 'Read on this phone. The picture is not uploaded.': 'อ่านในเครื่องนี้ ไม่มีการอัปโหลดรูป',
    'Couldn’t load the slip reader. Check the internet and try again.': 'โหลดตัวอ่านสลิปไม่ได้ ลองเช็กเน็ตแล้วลองใหม่',
    'Email address': 'อีเมล', "Don't have an account?": 'ยังไม่มีบัญชี?', 'Register now': 'สมัครเลย', 'Already have an account?': 'มีบัญชีแล้ว?',
    'Welcome\nto Lemoney': 'ยินดีต้อนรับ\nสู่ Lemoney', 'At least 6 characters': 'อย่างน้อย 6 ตัวอักษร', "Passwords don't match": 'รหัสผ่านไม่ตรงกัน',
    'Note (optional)': 'โน้ต (ไม่บังคับ)', 'Not connected to Google Sheet yet — tap to set up': 'ยังไม่ได้เชื่อมต่อ — แตะเพื่อตั้งค่า',
    'Delete': 'ลบ', 'Back': 'กลับ', 'Close': 'ปิด', 'Save': 'บันทึก', 'Search note, category, amount': 'ค้นหาโน้ต หมวดหมู่ จำนวนเงิน',
    'Quick search records…': 'ค้นหารายการ…', 'Search': 'ค้นหา', 'Record a transaction': 'บันทึกรายการ', 'Recurring commitments': 'รายการประจำ', 'Ledger / people': 'บัญชีลูกหนี้ / เจ้าหนี้', 'History': 'ประวัติ', 'Preferences': 'การตั้งค่า', 'Overview': 'ภาพรวม',
    'Today': 'วันนี้', 'Entries': 'รายการ', 'Spent': 'จ่าย', 'Net': 'สุทธิ', 'This month': 'เดือนนี้', 'this month': 'เดือนนี้', 'No spending yet this month': 'เดือนนี้ยังไม่มีรายจ่าย', 'Latest entries': 'รายการล่าสุด', 'See all': 'ดูทั้งหมด',
    '30-day trend': 'แนวโน้ม 30 วัน', 'Inflow': 'เงินเข้า', 'Outflow': 'เงินออก', 'Where your money is': 'เงินอยู่ที่ไหนบ้าง', 'Annual projection': 'ประมาณการรายปี', 'Based on your current plans': 'จากรายการประจำที่มี', 'Due in 30 days': 'ครบกำหนดใน 30 วัน', 'Payments': 'รายการ', 'Total': 'รวม', 'By category': 'ตามหมวดหมู่', 'People': 'บุคคล', 'You owe': 'คุณเป็นหนี้', 'Owed to you': 'ค้างรับ', 'All settled': 'เคลียร์หมดแล้ว',
    'New entry': 'เพิ่มรายการ', 'Recent': 'ล่าสุด', 'Add': 'เพิ่ม', 'Subs': 'ประจำ', 'Bills': 'บิล', 'Show more': 'แสดงเพิ่ม', 'Paid via': 'จ่ายด้วย', 'Show less': 'แสดงน้อยลง', 'Debts': 'หนี้', 'Summary': 'สรุป', 'Expense': 'รายจ่าย', 'Income': 'รายรับ', 'Travel': 'เดินทาง',
    'Transfer': 'โอนเงิน', 'Account': 'บัญชี', 'Cash': 'เงินสด', 'Amount': 'จำนวนเงิน', 'From': 'จาก', 'To': 'ถึง', 'Swap': 'สลับ', 'Today': 'วันนี้',
    'Unlock': 'ปลดล็อก', 'OK': 'ตกลง', 'Cancel': 'ยกเลิก', 'Sync data': 'ซิงก์ข้อมูล', 'Recent entries': 'รายการล่าสุด', 'Settings': 'ตั้งค่า',
    'Or sign in with': 'หรือเข้าสู่ระบบด้วย', 'Or sign up with': 'หรือสมัครด้วย', 'Continue with Google': 'ดำเนินการต่อด้วย Google',
    'Receive money (QR)': 'รับเงิน (QR)', 'Expand sidebar': 'ขยายแถบเมนู', 'Collapse sidebar': 'ย่อแถบเมนู', 'Amount (optional)': 'จำนวนเงิน (ไม่ใส่ก็ได้)', 'Share': 'แชร์', 'PromptPay isn’t set up yet': 'ยังไม่ได้ตั้งค่าพร้อมเพย์', 'Open Settings': 'ไปที่ตั้งค่า',
    'Add your PromptPay number in Settings to show a QR for receiving money.': 'ใส่เลขพร้อมเพย์ในตั้งค่า เพื่อแสดง QR สำหรับรับเงิน', 'Received': 'ได้รับเงินแล้ว', 'Shop / app': 'ร้านค้า/แอพ', 'Scan with any banking app': 'สแกนด้วยแอพธนาคารใดก็ได้',
    'Recent stations': 'สถานีล่าสุด', 'All stations': 'ทุกสถานี', 'Calculate train fare': 'คำนวณค่าโดยสารรถไฟฟ้า', 'MRT · BTS fares': 'ค่าโดยสาร MRT · BTS', 'Choose station': 'เลือกสถานี', 'Search station': 'ค้นหาสถานี',
    'Use this fare': 'ใช้ค่าโดยสารนี้', 'Swap stations': 'สลับต้นทาง/ปลายทาง', 'Choose two different stations': 'เลือกสถานีต้นทางและปลายทางที่ต่างกัน', 'Fare type: General': 'ประเภทผู้โดยสาร: บุคคลทั่วไป',
    'Fare type: Student': 'ประเภทผู้โดยสาร: นักเรียน/นักศึกษา', 'Fare type: Senior': 'ประเภทผู้โดยสาร: ผู้สูงอายุ', 'Change the passenger type in Settings.': 'ปรับประเภทผู้โดยสารได้ในตั้งค่า',
    'No discount card today (regular fare)': 'วันนี้ไม่มีบัตรส่วนลด (คิดราคาปกติ)', 'Goes to ': 'เงินเข้าบัญชี ', 'Share this QR': 'แชร์ QR นี้',
    'Sign in': 'เข้าสู่ระบบ', 'Create account': 'สร้างบัญชี', 'Forgot password?': 'ลืมรหัสผ่าน?', 'Password': 'รหัสผ่าน', 'Confirm password': 'ยืนยันรหัสผ่าน',
    'Delete goal': 'ลบเป้าหมาย', 'Goal options': 'ตัวเลือกเป้าหมาย', 'Change photo': 'เปลี่ยนรูป', 'Profile': 'โปรไฟล์', 'Edit goal': 'แก้ไขเป้าหมาย', 'Savings goal': 'เป้าหมายออม', 'Your account': 'บัญชีของคุณ',
    'Welcome back': 'ยินดีต้อนรับกลับมา', 'Sync Complete': 'ซิงก์สำเร็จ', 'Choose photo': 'เลือกรูป', 'Edit name': 'แก้ไขชื่อ', 'Create your account': 'สร้างบัญชีของคุณ', 'Sign in to sync your expenses and accounts.': 'เข้าสู่ระบบเพื่อซิงก์รายการและบัญชีของคุณ'
  };
  const L = s => (isTh() ? (LOC[s] || tr(s)) : s);

  /* ---------- tiny DOM helper ---------- */
  function h(tag, attrs) {
    const el = document.createElement(tag);
    if (attrs) for (const k in attrs) {
      const v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'style') el.style.cssText = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    const add = c => {
      if (c == null || c === false) return;
      if (Array.isArray(c)) { c.forEach(add); return; }
      el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    };
    for (let i = 2; i < arguments.length; i++) add(arguments[i]);
    return el;
  }
  const ICON = {
    cash: '<rect x="2" y="6" width="20" height="12" rx="2.5"/><circle cx="12" cy="12" r="2.6"/><path d="M6 12h.01M18 12h.01"/>',
    ik_user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>',
    ik_bank: '<path d="M3 9.5L12 4l9 5.5"/><path d="M5 10v8M9.7 10v8M14.3 10v8M19 10v8"/><path d="M3 20.5h18"/>',
    ik_card: '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3 10h18M7 15h3"/>',
    ik_wallet: '<path d="M4 7.5A2.5 2.5 0 016.5 5H18v3"/><path d="M4 7.5V17a2 2 0 002 2h13a1 1 0 001-1V9a1 1 0 00-1-1H6.5A2.5 2.5 0 014 7.5z"/><circle cx="16.5" cy="13.5" r="1.1"/>',
    ik_start: '<path d="M12 3v18M16 7.5c0-1.7-1.8-3-4-3s-4 1.3-4 3 1.8 2.6 4 3 4 1.3 4 3-1.8 3-4 3-4-1.3-4-3"/>',
    ik_pay: '<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M11 18h2"/><path d="M9.5 8.5l2.5 2.5 3-3.5"/>',
    ik_down: '<path d="M5 5l6 6 3-3 5 5"/><path d="M19 8v5h-5"/>',
    ik_up: '<path d="M5 19l6-6 3 3 5-5"/><path d="M19 16v-5h-5"/>',
    ik_route: '<circle cx="6" cy="18" r="2.2"/><circle cx="18" cy="6" r="2.2"/><path d="M8.2 18H15a3 3 0 000-6H9a3 3 0 010-6h6.8"/>',
    ik_shop: '<path d="M4 9l1.5-5h13L20 9"/><path d="M4 9a2.7 2.7 0 005.3 0 2.7 2.7 0 005.4 0A2.7 2.7 0 0020 9"/><path d="M5.5 12v8h13v-8"/>',
    ik_tax: '<path d="M6 3.5h12v17l-3-2-3 2-3-2-3 2z"/><path d="M9.5 9.5l5 5M10 14.5v.01M14 9.5v.01"/>',
    ik_train: '<rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 11h14M9 21l2-4M15 21l-2-4"/>',
    ik_save: '<path d="M7 18a4.5 4.5 0 01-.6-8.96A6 6 0 0118 10.5a3.8 3.8 0 01-.5 7.5z"/><path d="M12 11v6M9.5 14.5L12 17l2.5-2.5"/>',
    ik_link: '<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 00-5.7 0l-3 3A4 4 0 0011 18.7l1-1"/>',
    ik_palette: '<path d="M12 3a9 9 0 100 18c1.4 0 2-1 1.6-2.1-.5-1.3.2-2.4 1.6-2.4H17a4 4 0 004-4A9 9 0 0012 3z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10.5" cy="7" r="1"/><circle cx="15.5" cy="7.5" r="1"/>',
    ik_help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.6 2.6 0 015 .8c0 1.7-2.5 2-2.5 3.7M12 17.2v.01"/>',
    ik_sync: '<path d="M20 11a8 8 0 00-14.3-4.5L4 8.5M4 4v4.5h4.5"/><path d="M4 13a8 8 0 0014.3 4.5L20 15.5M20 20v-4.5h-4.5"/>',
    ik_qr: '<rect x="3.5" y="3.5" width="7" height="7" rx="1"/><rect x="13.5" y="3.5" width="7" height="7" rx="1"/><rect x="3.5" y="13.5" width="7" height="7" rx="1"/><path d="M14 14h2.5v2.5M20.5 14v.01M14 20.5h.01M17 20.5h3.5V18"/>',
    ik_people: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.4 2.7-5.5 6-5.5s6 2.1 6 5.5M16 5.2a3.2 3.2 0 010 5.6M18 14.8c1.9.7 3 2.4 3 5.2"/>',
    ik_gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1"/>',
    vgrid: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',
    vlist: '<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.5" cy="6" r="1"/><circle cx="4.5" cy="12" r="1"/><circle cx="4.5" cy="18" r="1"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>', backspace: '<path d="M21 5H9l-6 7 6 7h12a1 1 0 0 0 1-1V6a1 1 0 0 0-1-1z"/><path d="M18 9l-6 6M12 9l6 6"/>', back: '<path d="M15 5l-7 7 7 7"/>', right: '<path d="M9 5l7 7-7 7"/>', up: '<path d="M5 15l7-7 7 7"/>', down: '<path d="M5 9l7 7 7-7"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>', check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    plus: '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>', repeat: '<path d="M4 11V9a3 3 0 013-3h11l-3-3M20 13v2a3 3 0 01-3 3H6l3 3"/>',
    debt: '<path d="M11 15h2a2 2 0 100-4h-3c-.6 0-1.1.2-1.4.6L3 17"/><path d="M7 21l1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a2 2 0 00-2.75-2.91l-4.2 3.9"/><path d="M2 16l6 6"/><circle cx="16" cy="9" r="2.9"/><circle cx="6" cy="5" r="3"/>',   // a hand passing coins (Debts)
    people: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.4 2.7-5.5 6-5.5s6 2.1 6 5.5M16 5.2a3.2 3.2 0 010 5.6M18 14.8c1.9.7 3 2.4 3 5.2"/>',
    chart: '<path d="M5 20V10M12 20V4M19 20v-7"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M18.7 5.3l-2.1 2.1M7.4 16.6l-2.1 2.1"/>',
    star: '<path d="M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z"/>', swap: '<path d="M8 4v16M8 4L4.5 7.5M8 4l3.5 3.5M16 20V4M16 20l-3.5-3.5M16 20l3.5-3.5"/>',
    eye: '<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeoff: '<path d="M3 3l18 18M10.6 6.2A9.5 9.5 0 0112 6c6.4 0 10 6 10 6a17 17 0 01-3.2 3.9M6.4 7.6A16.5 16.5 0 002 12s3.6 6.5 10 6.5c1.5 0 2.8-.3 4-.8"/>',
    grip: '<path d="M8 9h8M8 15h8"/>', grip3: '<path d="M5 7h14M5 12h14M5 17h14"/>', cog: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/>', search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    person: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>',
    more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
    qr: '<rect x="3.5" y="3.5" width="7" height="7" rx="1"/><rect x="13.5" y="3.5" width="7" height="7" rx="1"/><rect x="3.5" y="13.5" width="7" height="7" rx="1"/><path d="M14 14h2.5v2.5M20.5 14v.01M14 20.5h.01M17 20.5h3.5V18"/>',
    train: '<rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 11h14M9 21l2-4M15 21l-2-4"/><circle cx="9" cy="14" r=".6"/><circle cx="15" cy="14" r=".6"/>',
    clip: '<path d="M21 11.5l-8.5 8.5a5.5 5.5 0 01-7.8-7.8l9-9a3.7 3.7 0 015.2 5.2l-9 9a1.8 1.8 0 01-2.6-2.6l8.4-8.4"/>',
    sparkles: '<path d="M9.94 15.5A2 2 0 0 0 8.5 14.06l-6.13-1.58a.5.5 0 0 1 0-.96L8.5 9.94A2 2 0 0 0 9.94 8.5l1.58-6.13a.5.5 0 0 1 .96 0l1.58 6.13a2 2 0 0 0 1.44 1.44l6.13 1.58a.5.5 0 0 1 0 .96l-6.13 1.58a2 2 0 0 0-1.44 1.44l-1.58 6.13a.5.5 0 0 1-.96 0z"/><path d="M20 3v4M22 5h-4M4 17v2M5 18H3"/>',
    pencil: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="3"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    home: '<path d="M4 11l8-6.5 8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z"/>',
    calendar: '<rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/>',
    slip: '<path d="M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3"/><path d="M8 9h8M8 12h8M8 15h5"/>',
    photo: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-8 8"/><path d="M19 2v6M16 5h6"/>'
  };
  const svg = (name, fill, size) => h('span', { class: 'wi', html: '<svg viewBox="0 0 24 24" width="' + (size || 22) + '" height="' + (size || 22) + '" fill="' + (fill ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + ICON[name] + '</svg>' });
  /* category icons: "sf:fork.knife@0" = a line icon from symbols.js (Lucide) in one of the 12 pastel colours (or "@cRRGGBB") */
  const SYM_HEX = ['#F6B58E', '#C9A27E', '#8ED9B0', '#8FC4F5', '#F5D86A', '#F4A6C6', '#F29AA8', '#C3B4FA', '#F2998A', '#8E9BEA', '#B8B2A8', '#7CCFC8'];
  const isSym = t => typeof t === 'string' && t.indexOf('sf:') === 0 && !!window.LMSYM;
  const symHex = t => { const c = String(t).split('@')[1] || '10'; return /^c[0-9a-f]{6}$/i.test(c) ? '#' + c.slice(1) : (SYM_HEX[+c] || SYM_HEX[10]); };
  const symSvg = (t, size) => { const n = String(t).slice(3).split('@')[0], sz = size || 20;
    return '<svg viewBox="0 0 24 24" width="' + sz + '" height="' + sz + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (window.LMSYM[n] || window.LMSYM['tag.fill']) + '</svg>'; };
  // a tile with an icon: a line icon on a light wash of its colour, or the emoji as it was
  const icTile = (t, cls, tint, size) => isSym(t) ? h('span', { class: cls + ' sym', style: '--sym:' + (tint || symHex(t)), html: symSvg(t, size) }) : h('span', { class: cls, style: tint ? '--tile:' + tint : '', text: t });

  /* ---------- shell ---------- */
  document.body.classList.add('webui');
  /* one look only: app.js always sets data-theme="light"; paint the browser / home-screen status bar to match the page */
  const BAR = { dark: '#141416', light: '#F6F3EC' };
  const syncBar = () => {
    const t = document.documentElement.getAttribute('data-theme'), sysLight = !!(window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches);
    document.querySelectorAll('meta[name="theme-color"]').forEach(m => {
      const md = m.getAttribute('media') || '';
      const want = BAR[t] || (/dark/.test(md) ? BAR.dark : /light/.test(md) ? BAR.light : sysLight ? BAR.light : BAR.dark);
      if (m.getAttribute('content') !== want) m.setAttribute('content', want);
    });
  };
  syncBar();
  new MutationObserver(syncBar).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  if (window.matchMedia) { const mq = matchMedia('(prefers-color-scheme: light)'); if (mq.addEventListener) mq.addEventListener('change', syncBar); }
  const root = h('div', { id: 'webui' });
  const topBar = h('header', { class: 'w-top' });
  const main = h('main', { class: 'w-main' });
  const tabBar = h('nav', { class: 'w-tabs' });
  const toastEl = h('div', { class: 'w-toast' });
  const authEl = h('div', { class: 'w-auth', hidden: true });
  const setupEl = h('div', { class: 'w-auth w-setup', hidden: true });   // first-run setup for a new account (accounts, starting balance, PromptPay)
  const sheetEl = h('div', { class: 'w-sheet-wrap', hidden: true });
  const alertEl = h('div', { class: 'w-alert-wrap', hidden: true });
  const pageHead = h('div', { class: 'w-ph' });
  const rail = h('aside', { class: 'w-rail' });
  root.append(topBar, pageHead, main, rail, tabBar, sheetEl, authEl, setupEl, alertEl, toastEl);
  if (SHELL) { root.classList.add('shell'); document.body.classList.add('shell'); }
  document.body.appendChild(root);

  /* no launch cover: the first screen simply appears */
  function dropCover() {}
  /* unsaved profile-name edit: ask before leaving the page */
  let nameEdit = null;
  const rawSend = (fn, kind, v) => { const c = $c(); if (c && c[fn]) c[fn](kind, v); };
  const rawAct = name => { const c = $c(); if (c) c.act(name); };
  function guarded(go) {
    const e = nameEdit;
    if (!e || !e.inp.isConnected) { nameEdit = null; return go(); }
    if (e.inp.value.trim() === e.orig.trim()) { nameEdit = null; return go(); }
    const th = isTh();
    alertEl.textContent = '';
    const close = () => { alertEl.hidden = true; };
    const box = h('div', { class: 'w-alert', role: 'alertdialog' }, h('h3', { text: th ? 'บันทึกชื่อนี้ไหม?' : 'Save this name?' }),
      h('p', { text: th ? 'คุณแก้ไขชื่อแล้วแต่ยังไม่ได้ยืนยัน' : 'You changed your name but haven’t confirmed it.' }),
      h('div', { class: 'w-alert-btns wcol' },
        h('button', { class: 'main', text: th ? 'ยืนยัน' : 'Confirm', onclick: () => { close(); e.commit(); nameEdit = null; go(); } }),
        h('button', { class: 'bad', text: th ? 'ไม่บันทึก' : 'Discard', onclick: () => { close(); nameEdit = null; go(); } }),
        h('button', { class: 'cancel', text: th ? 'แก้ไขต่อ' : 'Keep editing', onclick: () => { close(); e.inp.focus(); } })));
    alertEl.appendChild(box); alertEl.hidden = false;
  }
  const send = (fn, kind, v) => { if (fn === 'screen' && kind === 'row' && v !== 'photo' && v !== 'rmphoto') return guarded(() => rawSend(fn, kind, v)); rawSend(fn, kind, v); };
  const act = name => { if (name === 'sync') return rawAct(name); guarded(() => rawAct(name)); };

  const brand = h('div', { class: 'w-brand' }, h('span', { class: 'lg', text: 'L' }), h('div', null, h('b', { text: 'Lemoney' }), h('small', { text: 'Personal Wealth' })));
  tabBar.appendChild(brand);
  // desktop: the sidebar folds down to a strip of icons (remembered on this device)
  const sideTog = h('button', { class: 'w-side-tog', onclick: () => setMini(!root.classList.contains('side-mini')) }, svg('back', false, 18));
  brand.appendChild(sideTog);
  function setMini(on) {
    root.classList.toggle('side-mini', on);
    try { localStorage.setItem('sideMini', on ? '1' : ''); } catch (err) { /* ignore */ }
    sideTog.setAttribute('aria-label', L(on ? 'Expand sidebar' : 'Collapse sidebar'));
    // the yellow pill follows its button while the column changes width
    const t0 = performance.now(); tabFirst = true;
    const step = () => { tabFirst = true; moveTabInd(); if (performance.now() - t0 < 420) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  try { root.classList.toggle('side-mini', localStorage.getItem('sideMini') === '1'); } catch (err) { /* ignore */ }
  const TABS = [['home', 'home', 'Home'], ['summary', 'chart', 'Summary'], ['entry', 'plus', 'Add'], ['debts', 'debt', 'Debts'], ['subs', 'repeat', 'Bills'], ['recent', 'clock', 'Recent']];
  const tabBtns = {};
  TABS.forEach(([page, icon, label]) => {
    const b = h('button', { class: 'w-tab t-' + page, onclick: () => page === 'home' ? showHome() : goTab(page), 'aria-label': label });
    b.append(svg(icon, false, 24), h('span', { class: 'tl' }), h('i', { class: 'wdot', hidden: true }));
    tabBtns[page] = b; tabBar.appendChild(b);
  });
  const tabInd = h('span', { class: 'w-tab-ind' });
  tabBar.appendChild(tabInd);
  let tabFirst = true;
  const moveTabInd = () => {
    const b = tabBar.querySelector('.w-tab.on'), r = tabBar.getBoundingClientRect();
    // phone: Add sits apart from the bar as its own round button, so the sliding indicator does not go to it
    if (!b || !r.width || !b.offsetWidth || (b.classList.contains('t-entry') && matchMedia('(max-width: 899px)').matches)) { tabInd.style.opacity = 0; return; }
    const q = b.getBoundingClientRect();
    if (!q.width) { tabInd.style.opacity = 0; return; }
    if (tabFirst) tabInd.style.transition = 'none';
    tabInd.style.opacity = 1;
    tabInd.style.width = q.width + 'px'; tabInd.style.height = q.height + 'px';
    tabInd.style.transform = 'translate(' + (q.left - r.left - tabBar.clientLeft) + 'px,' + (q.top - r.top - tabBar.clientTop) + 'px)';
    if (tabFirst) { void tabInd.offsetWidth; tabInd.style.transition = ''; tabFirst = false; }
  };
  addEventListener('resize', () => { tabFirst = true; moveTabInd(); });
  const sideAv = h('span', { class: 'w-av-mini' });
  const sideSet = h('button', { class: 'w-side-set', onclick: () => act('profile') }, sideAv, h('span', { class: 'sl' }));
  const menuEl = h('div', { class: 'w-menu-wrap', hidden: true });
  root.appendChild(menuEl);
  let avatar = '';
  // the profile photo (or a person icon) inside a round button
  function fillAvatar(el) {
    el.textContent = '';
    if (avatar) el.appendChild(h('img', { src: avatar, alt: '' }));
    else el.appendChild(svg('person', false, 18));
    el.classList.toggle('has', !!avatar);
  }
  const avatarBtn = () => { const b = h('button', { class: 'w-ib w-avbtn', 'aria-label': L('Profile'), onclick: () => act('profile') }); fillAvatar(b); return b; };
  // small pop-up menu under a button (the ⋯ on a goal page)
  function openMenu(anchor, items) {
    menuEl.textContent = '';
    const box = h('div', { class: 'w-menu', role: 'menu' });
    items.forEach(it => box.appendChild(h('button', { class: it.bad ? 'bad' : '', role: 'menuitem', onclick: () => { closeMenu(); it.run(); } }, h('span', { text: it.title }), svg(it.icon, false, 18))));
    menuEl.appendChild(box); menuEl.hidden = false;
    const r = anchor.getBoundingClientRect(), rr = root.getBoundingClientRect();
    box.style.top = (r.bottom - rr.top + 6) + 'px';
    box.style.right = Math.max(8, rr.right - r.right) + 'px';
    const f = box.querySelector('button'); if (f) f.focus();
  }
  function closeMenu() { menuEl.hidden = true; menuEl.textContent = ''; }
  menuEl.addEventListener('click', e => { if (e.target === menuEl) closeMenu(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !menuEl.hidden) closeMenu(); });
  // desktop shortcuts: N adds an entry, / searches the history (not while typing, and not with a sheet, dialog or the coach open)
  document.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || !matchMedia('(min-width: 900px)').matches) return;
    const t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (root.querySelector('.w-sheet-wrap:not([hidden]), .w-alert-wrap:not([hidden]), .w-coach, .w-calpage') || !root.querySelector('.w-tabs:not(.off)')) return;
    if (e.key === 'n' || e.key === 'N' || e.key === 'ด') { e.preventDefault(); goTab('entry'); }
    else if (e.key === 't' || e.key === 'T' || e.key === 'ะ') {   // T: type an entry (on the Add page it switches between typing and the form)
      e.preventDefault(); const on = !(main.dataset.page === 'entry' && entryUi.smart);
      if (main.dataset.page !== 'entry') goTab('entry');
      entryUi.qkFocus = on; send('entry', 'smart', on ? 1 : 0);
    }
    else if (e.key === '/') { e.preventDefault(); goTab('recent'); setTimeout(() => { const s = root.querySelector('.w-main .w-search'); if (s) s.focus(); }, 120); }
  });
  root.addEventListener('keydown', e => { const t = e.target; if ((e.key === 'Enter' || e.key === ' ') && t && t.getAttribute && t.getAttribute('role') === 'button' && t.tagName !== 'BUTTON') { e.preventDefault(); t.click(); } });
  const goalMenu = () => h('button', { class: 'w-ib w-more', 'aria-label': L('Goal options'), onclick: ev => openMenu(ev.currentTarget, [
    { title: L('Edit goal'), icon: 'pencil', run: () => act('goal-edit') },
    { title: L('Delete goal'), icon: 'trash', bad: true, run: () => act('goal-delete') }]) }, svg('more', false, 22));
  const sideQr = h('button', { class: 'w-side-set', onclick: () => openQR() }, svg('qr'), h('span', { class: 'sl' }));
  // desktop has no top-bar icons, so Friends and Notifications live in the sidebar too
  const sideFr = h('button', { class: 'w-side-set', onclick: () => act('friends') }, svg('people'), h('span', { class: 'sl' }));
  const sideNt = h('button', { class: 'w-side-set', onclick: () => act('notifs') }, svg('bell'), h('span', { class: 'sl' }), h('i', { class: 'wdot', hidden: true }));
  tabBar.append(h('span', { class: 'w-grow' }), sideNt, sideFr, sideQr, sideSet);

  let last = {}, lastPage = '', lastView = '', queued = null;
  const scrollMem = {}, viewStack = [];   // each page's scroll position, and the pages walked through (to know a step back)

  /* ---------- page transitions: push slides in from the right, pop slides back; tabs just fade ---------- */
  const reduceMotion = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const wide = () => !!(window.matchMedia && matchMedia('(min-width: 900px)').matches);
  const depthOf = p => { p = String(p || ''); if (p === 'settings') return 2; if (p === 'settings:taxinc') return 4; if (p.indexOf('settings') === 0) return 3; return ({ acct: 1, recent: 1, friends: 1, notifs: 1, fadd: 2, friend: 2, fpay: 3, group: 1, person: 1, profile: 1, goal: 1, txn: 2 })[p] || 0; };
  const EASE = 'cubic-bezier(.32,.72,0,1)';
  let skipNext = false;
  // copy what is on screen now, so it can slide away while the new page is drawn underneath
  function snapOld(from, to) {
    if (skipNext) { skipNext = false; return null; }
    if (!from || reduceMotion() || !main.firstChild) return null;
    const dir = Math.sign(depthOf(to) - depthOf(from));
    const r = main.getBoundingClientRect();
    if (!r.width || !r.height) return null;
    const snap = h('div', { class: 'w-snap', style: 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px' });
    const inner = h('div', { class: 'w-snap-in', style: 'padding:' + getComputedStyle(main).padding + ';transform:translateY(' + (-main.scrollTop) + 'px)' });
    Array.from(main.childNodes).forEach(n => inner.appendChild(n.cloneNode(true)));
    snap.appendChild(inner);
    return { snap, dir, from, to };
  }
  function runTrans(t) {
    if (!t || !main.animate) return;
    const { snap, dir, from, to } = t;
    root.appendChild(snap);
    const done = () => { snap.remove(); main.style.position = ''; main.style.zIndex = ''; main.style.background = ''; main.style.boxShadow = ''; };
    const opt = ms => ({ duration: ms, easing: EASE, fill: 'both' });
    let a;
    if (dir === 0 && !wide() && to === 'entry') {          // into Add (phone): the form rises up while the old page sinks back
      snap.style.zIndex = '2'; main.style.position = 'relative'; main.style.zIndex = '3';
      snap.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.95)' }], opt(260));
      a = main.animate([{ opacity: 0, transform: 'translateY(56px) scale(.98)' }, { opacity: 1, transform: 'none' }], opt(420));
    } else if (dir === 0 && !wide() && from === 'entry') {  // out of Add (phone): the form drops away, the new page settles in
      snap.style.zIndex = '4'; snap.style.background = 'var(--bg)'; main.style.position = 'relative'; main.style.zIndex = '2';
      main.animate([{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }], opt(380));
      a = snap.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(64px)' }], opt(300));
    } else if (dir === 0 || wide()) {            // tab change (or desktop): quick cross-fade
      const sx = dir === 0 ? 0 : dir * 28;
      snap.animate([{ opacity: 1 }, { opacity: 0 }], opt(180));
      a = main.animate([{ opacity: 0, transform: 'translateX(' + sx + 'px)' }, { opacity: 1, transform: 'none' }], opt(220));
    } else if (dir > 0) {                 // push: new page covers the old one, which backs off to the left
      main.style.position = 'relative'; main.style.zIndex = '3'; main.style.background = 'var(--bg)'; main.style.boxShadow = '-8px 0 24px rgba(0,0,0,.10)';
      snap.style.zIndex = '2';
      snap.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateX(-28%)', opacity: .85 }], opt(300));
      a = main.animate([{ transform: 'translateX(100%)' }, { transform: 'none' }], opt(300));
    } else {                              // pop: old page slides off to the right, revealing the new one
      main.style.position = 'relative'; main.style.zIndex = '2';
      snap.style.zIndex = '4'; snap.style.background = 'var(--bg)'; snap.style.boxShadow = '-8px 0 24px rgba(0,0,0,.10)';
      main.animate([{ transform: 'translateX(-28%)', opacity: .85 }, { transform: 'none', opacity: 1 }], opt(270));
      a = snap.animate([{ transform: 'none' }, { transform: 'translateX(100%)' }], opt(270));
    }
    a.onfinish = a.oncancel = done;
    setTimeout(done, 520);                // safety net
  }
  // swipe from the left edge to go back (phones)
  (function () {
    let x0 = 0, y0 = 0, on = false, dx = 0, lock = false;
    const canBack = () => !wide() && !!(last.bar && JSON.parse(last.bar)[1]) && sheetEl.hidden && authEl.hidden;
    root.addEventListener('touchstart', e => {
      const t = e.touches[0]; on = false; dx = 0; lock = false;
      if (t.clientX > 24 || !canBack() || reduceMotion()) return;
      x0 = t.clientX; y0 = t.clientY; on = true;
    }, { passive: true });
    root.addEventListener('touchmove', e => {
      if (!on) return;
      const t = e.touches[0]; dx = t.clientX - x0;
      if (!lock) { if (Math.abs(t.clientY - y0) > 12 && Math.abs(t.clientY - y0) > Math.abs(dx)) { on = false; return; } if (dx > 8) lock = true; else return; }
      main.style.transition = 'none'; main.style.transform = 'translateX(' + Math.max(0, dx) + 'px)';
      main.style.position = 'relative'; main.style.zIndex = '3'; main.style.background = 'var(--bg)'; main.style.boxShadow = '-8px 0 24px rgba(0,0,0,.10)';
    }, { passive: true });
    const end = () => {
      if (!on || !lock) { on = false; return; }
      on = false;
      const W = root.clientWidth || 390, go = dx > W * 0.33;
      main.style.transition = 'transform .24s ' + EASE;
      main.style.transform = go ? 'translateX(' + W + 'px)' : 'none';
      setTimeout(() => {
        main.style.transition = ''; main.style.transform = ''; main.style.position = ''; main.style.zIndex = ''; main.style.background = ''; main.style.boxShadow = '';
        if (go) { skipNext = true; act('back'); }
      }, 250);
    };
    root.addEventListener('touchend', end); root.addEventListener('touchcancel', end);
  })();
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

  /* ---------- messages from app.js ---------- */
  function post(m) {
    // iPhone app: system things are done by the app itself
    if (SHELL && (m.share || m.pdf || m.pick || m.shareLink || m.payImage || m.photo || m.google || m.widget || m.recap)) { const n = nativeH(); if (n) n.postMessage(m); return; }
    if (m.widget) return;
    if (m.toast !== undefined) return showToast(m.toast, m.undo, m.mascot, m.kind);
    if (m.alert) return showAlert(m.alert);
    if (m.share) return doShare(m.share);
    if (m.pick) return doPick();
    if (m.viewImage) return viewImage(m.viewImage);
    if (m.recap) return showRecap(m.recap);
    if (m.payImage) return payPicture(m.payImage);
    if (m.shareLink) return shareLinkSheet(m.shareLink);
    if (m.pdf) return printReport(m.pdf);
    if (m.confetti) return confetti();
    if (m.photo) return doPhoto(m.photo);
    if (m.readSlip) return readSlip();
    if (m.stmtPdf) return readStatement(m.stmtPdf);
    if (m.google) return doGoogle(m.google);
    // the profile photo comes only in the message where it changed; keep it even if that message is replaced before drawing
    if (m.avatar !== undefined && (m.avatar || '') !== avatar) { avatar = m.avatar || ''; fillAvatar(sideAv); last.bar = ''; }
    queued = m;
    if (!post.raf) post.raf = requestAnimationFrame(() => { post.raf = 0; const x = queued; queued = null; if (x) apply(x); });
  }

  function accentOf(m) {
    const c = (m.entry && m.entry.accent) || (m.form && m.form.colors && m.form.colors.accent) || (m.screen && m.screen.colors && m.screen.colors.accent);
    return c || '';
  }

  function apply(m) {
    document.documentElement.lang = m.lang || 'en';
    dropCover(250);
    lastOutfit = m.outfit || 'auto'; lastBrand = m.brand || '';
    root.classList.toggle('lm-sync', m.sync === 'busy');   // syncing: the sidebar lemon runs on the spot
    paintBrand();
    try { maybeTour(m); } catch (err) { /* ignore */ }
    const authOn = !!m.auth;
    authEl.hidden = !authOn;
    const setupOn = !SHELL && !authOn && !!m.setup;   // the iPhone app draws its own setup pages
    setupEl.hidden = !setupOn;
    root.classList.toggle('gated', authOn || setupOn);
    if (authOn) renderAuth(m.auth); else authReset();
    if (setupOn) renderSetup(m.setup); else if (lastSetup) { lastSetup = ''; setupEl.textContent = ''; }

    // Home is a web-only page shown while app.js sits on the Add page; leaving to a sub-page and coming back returns to it
    lastModel = m;
    if (!authOn) {
      if (homeOn && m.page !== 'entry') { homeOn = false; backHome = depthOf(m.page) > 0; }
      else if (!homeOn && backHome && m.page === 'entry') { homeOn = true; backHome = false; }
      else if (!homeOn && m.page !== 'entry' && depthOf(m.page) === 0) backHome = false;
    }
    const onHome = homeOn && m.page === 'entry' && !authOn;
    window.LMWEBHOME = onHome;   // app.js: the Add page shows amounts even when they are hidden, Home does not
    curHome = onHome;
    root.classList.toggle('on-home', onHome);
    root.classList.toggle('on-entry', !onHome && m.page === 'entry');

    // top bar
    const sheetOn = !!(m.form && m.sheet);
    if (m.page !== lastPage) closeMenu();
    lastSync = m.sync || '';
    const barKey = JSON.stringify([m.title, m.back, m.page, m.sync, m.syncText, tabsShown(m), m.lang, onHome, !!window.LMHIDE, m.fnote || 0]);
    if (barKey !== last.bar) { last.bar = barKey; renderTop(m); }
    // tab bar
    tabBar.classList.toggle('off', !m.tabs);
    TABS.forEach(([page, , label]) => {
      const b = tabBtns[page];
      b.classList.toggle('on', onHome ? page === 'home' : page !== 'home' && (m.page === page || (page === 'summary' && m.page === 'balance')));
      b.querySelector('.tl').textContent = L(label);
      b.dataset.tip = L(label);
      b.querySelector('.wdot').hidden = !(page === 'subs' && m.due);
    });
    requestAnimationFrame(moveTabInd);

    sideSet.querySelector('.sl').textContent = L('Profile');
    sideQr.querySelector('.sl').textContent = L('Receive money (QR)');
    sideSet.dataset.tip = L('Profile'); sideQr.dataset.tip = L('Receive money (QR)');
    sideFr.querySelector('.sl').textContent = sideFr.dataset.tip = L('Friends');
    sideNt.querySelector('.sl').textContent = sideNt.dataset.tip = L('Notifications');
    sideNt.querySelector('.wdot').hidden = !(Number(m.fnote) > 0);
    sideFr.classList.toggle('on', ['friends', 'fadd', 'friend', 'fpay'].includes(m.page));
    sideNt.classList.toggle('on', m.page === 'notifs');
    sideTog.setAttribute('aria-label', L(root.classList.contains('side-mini') ? 'Expand sidebar' : 'Collapse sidebar'));
    sideSet.classList.toggle('on', m.page === 'profile' || String(m.page || '').indexOf('settings') === 0);
    try { renderDesk(m); } catch (e) { rail.textContent = ''; }
    // body
    const prevScroll = main.scrollTop;   // where the page we are leaving was scrolled to
    main.dataset.page = onHome ? 'home' : (m.page || '');
    const pageChanged = m.page !== lastPage;
    const view = onHome ? 'home' : (m.page === 'settings' && m.screen && /^settings:./.test(m.screen.page || '')) ? m.screen.page : (m.page || ''), viewChanged = view !== lastView;   // Settings' own pages slide too   // Home and Add share app.js's 'entry' page
    const trans = viewChanged ? snapOld(lastView, view) : null;
    if (onHome) {
      // redraw only when what Home shows has changed, so taps are never lost to a re-render
      const D = typeof window.LMDATA === 'function' ? window.LMDATA() : null;
      const hk = JSON.stringify([D, m.lang, new Date().getHours(), !!window.LMHIDE]);
      if (last.kind !== 'home' || hk !== last.homeKey) {
        const st = last.kind === 'home' ? main.scrollTop : 0;
        last.kind = 'home'; last.homeKey = hk; renderHome(); main.scrollTop = st;
      }
    } else if (m.entry) {
      const k = JSON.stringify(m.entry);
      if (k !== last.entry || pageChanged || last.kind !== 'entry') { last.entry = k; last.kind = 'entry'; renderEntry(m.entry); }
    } else if (m.screen) {
      const k = JSON.stringify(m.screen);
      if (k !== last.screen || last.kind !== 'screen') {
        last.screen = k; last.kind = 'screen';
        const prevScreenPage = last.screenPage;
        if (m.screen.page === 'profile' && m.screen.web) keepFocus(main, () => renderProfile(m.screen, pageChanged || last.kindPrev !== 'screen'));
        else keepFocus(main, () => renderListInto(main, m.screen, { page: m.page, reset: pageChanged || last.kindPrev !== 'screen' }));
        if (prevScreenPage && m.screen.page !== prevScreenPage) main.scrollTop = 0;   // a different sub-page (e.g. Settings → Tax) opens at the top
        last.screenPage = m.screen.page;
      }
    } else if (last.kind) { last.kind = ''; main.textContent = ''; }
    last.kindPrev = last.kind;
    if (pageChanged) lastPage = m.page;
    if (viewChanged) {
      // going back to the page we came from: it opens where it was left (Settings → Tax → back keeps Settings' place)
      scrollMem[lastView] = prevScroll;
      const back = viewStack.length > 1 && viewStack[viewStack.length - 2] === view;
      if (back) viewStack.pop(); else { viewStack.push(view); if (viewStack.length > 20) viewStack.shift(); }
      main.scrollTop = back ? (scrollMem[view] || 0) : 0; lastView = view; runTrans(trans);
    }

    // form sheet
    if (sheetOn) {
      const k = JSON.stringify([m.form, m.sheet]);
      const opening = sheetEl.hidden;
      if (opening) { sheetEl.classList.add('enter'); setTimeout(() => sheetEl.classList.remove('enter'), 360); }
      if (k !== last.form) { last.form = k; renderSheet(m); }
      sheetEl.hidden = false;
    } else if (!sheetEl.hidden) { sheetEl.hidden = true; last.form = ''; sheetEl.textContent = ''; }
    const acc = accentOf(m);
    if (acc) root.style.setProperty('--accent', acc);
    document.body.classList.toggle('w-modal', sheetOn || authOn);
    if (SHELL) shellState(m, onHome, sheetOn, authOn);
  }
  /* ---------- iPhone app: what its native top bar and tab bar show ---------- */
  let shellLast = null, shellKey = '';
  const overlayOn = () => !alertEl.hidden || !menuEl.hidden || !!root.querySelector(':scope > .w-viewer, :scope > .w-imp, :scope > .w-tour, :scope > .w-modal, :scope > .w-recap');
  function shellState(m, onHome, sheetOn, authOn) {
    shellLast = { shell: 1, page: m.page || 'entry', tab: onHome ? 'home' : (m.page === 'balance' ? 'summary' : (m.page || 'entry')),
      title: onHome ? 'Lemoney' : m.page === 'entry' ? L('New entry') : (m.title || 'Lemoney'), back: !!m.back, tabs: !!m.tabs,
      due: !!m.due, dueN: m.dueN || 0, lang: m.lang, brand: m.brand, outfit: m.outfit, haptics: m.haptics, sync: m.sync, syncText: m.syncText,
      theme: m.theme, bg: m.bg, protect: !!m.protect, lock: !!m.lock, setup: m.setup || null, sheet: sheetOn, auth: authOn };
    if (m.avatar !== undefined) shellLast.avatar = m.avatar || '';
    shellSend();
  }
  function shellSend() {
    if (!shellLast) return;
    const msg = Object.assign({}, shellLast, { overlay: overlayOn() });
    const k = JSON.stringify(msg);
    if (k === shellKey) return;
    shellKey = k;
    const n = nativeH(); if (n) n.postMessage(msg);
  }
  if (SHELL) {      // an alert, a menu or a full-screen layer opens or closes: hide or show the app's bars
    const mo = new MutationObserver(() => shellSend());
    mo.observe(root, { childList: true });
    [alertEl, menuEl, sheetEl, authEl].forEach(el => mo.observe(el, { attributes: true, attributeFilter: ['hidden'] }));
    let sy = 0;      // the page scrolled: the app's top bar blurs what passes under it
    main.addEventListener('scroll', () => { if (sy) return; sy = requestAnimationFrame(() => { sy = 0; const n = nativeH(); if (n) n.postMessage({ scrollY: Math.round(main.scrollTop) }); }); }, { passive: true });
  }
  const tabsShown = m => !!m.tabs;

  /* keep the focused input (and caret) when a screen redraws while someone is typing */
  function keepFocus(container, fn) {
    const a = document.activeElement;
    let rid = null, s0 = 0, s1 = 0;
    if (a && container.contains(a) && a.dataset && a.dataset.rid) { rid = a.dataset.rid; try { s0 = a.selectionStart; s1 = a.selectionEnd; } catch (e) {} }
    const st = container.scrollTop;
    fn();
    container.scrollTop = st;
    if (rid) {
      const n = container.querySelector('[data-rid="' + (window.CSS && CSS.escape ? CSS.escape(rid) : rid) + '"]');
      if (n) { n.focus(); try { n.setSelectionRange(s0, s1); } catch (e) {} }
    }
  }

  /* ---------- top bar ---------- */
  function renderTop(m) {
    topBar.textContent = '';
    const sub = !!m.back;
    const left = h('div', { class: 'l' });
    if (sub) left.appendChild(h('button', { class: 'w-ib', 'aria-label': L('Back'), onclick: () => act('back') }, svg('back')));
    left.appendChild(h('h1', { class: sub ? 'sub' : '', text: m.title || 'Lemoney' }));
    const right = h('div', { class: 'r' });
    const st = m.sync || '';
    if (st !== 'ok' && st !== 'busy') {
      const pill = h('button', { class: 'w-sync ' + st, 'aria-label': L('Sync data'), onclick: () => act('sync') }, h('i'), h('span', { text: m.syncText || '—' }));
      right.appendChild(pill);
    }
    if (!sub) {
      // friends and notifications (hiding amounts moved to a long press on the balance card, and to Profile)
      right.appendChild(h('button', { class: 'w-ib', 'aria-label': L('Friends'), onclick: () => act('friends') }, svg('people')));
      const nn = Number(m.fnote) || 0;
      right.appendChild(h('button', { class: 'w-ib w-bell', 'aria-label': L('Notifications') + (nn ? ' (' + nn + ')' : ''), onclick: () => act('notifs') }, svg('bell'), nn ? h('i', { class: 'w-bdot' }) : null));
      right.appendChild(h('button', { class: 'w-ib', 'aria-label': L('Recent entries'), onclick: () => act('recent') }, svg('clock')));
      right.appendChild(avatarBtn());
    }
    if (m.page === 'goal') right.appendChild(goalMenu());
    const srch = h('label', { class: 'w-dsearch' }, svg('search', false, 18), h('input', { type: 'search', placeholder: L('Quick search records…'), 'aria-label': L('Search'),
      onkeydown: e => { if (e.key === 'Enter' && e.target.value.trim()) { const q = e.target.value.trim(); e.target.value = ''; e.target.blur(); act('recent'); setTimeout(() => send('screen', 'search', q), 60); } } }));
    topBar.append(left, srch, right);
    pageHead.textContent = '';
    if (sub) pageHead.appendChild(h('button', { class: 'w-ib', 'aria-label': L('Back'), onclick: () => act('back') }, svg('back')));
    pageHead.appendChild(h('div', { class: 'wph-t' }, h('div', { class: 'eb', text: eyebrow(m) }), h('h1', { text: m.page === 'entry' ? L('New entry') : (m.title || 'Lemoney') })));
    if (m.page === 'goal') pageHead.appendChild(goalMenu());
  }
  function eyebrow(m) {
    const p = String(m.page || '');
    const d = new Date().toLocaleDateString(isTh() ? 'th-TH-u-ca-gregory' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    const k = p === 'entry' ? 'Record a transaction' : p === 'subs' ? 'Recurring commitments' : p === 'debts' ? 'Ledger / people' : (p === 'recent' || p === 'txn') ? 'History' : p.indexOf('settings') === 0 ? 'Preferences' : p === 'profile' ? 'Your account' : p === 'goal' ? 'Savings goal' : 'Overview';
    return L(k) + ' · ' + d;
  }


  /* ---------- desktop right rail (real data from app.js) ---------- */
  const D = () => (typeof window.LMDATA === 'function' ? window.LMDATA() : null);
  const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const card = (title, right, ...kids) => h('section', { class: 'w-rc' }, (title || right) ? h('div', { class: 'rh' }, h('b', { text: title || '' }), right || null) : null, ...kids);
  const stat = (l, v, cls, sub, wide) => h('div', { class: 'w-st' + (wide ? ' wide' : '') }, h('span', { class: 'l', text: l }), h('b', { class: cls || '', text: v }), sub ? h('small', { text: sub }) : null);
  function trendSvg(vals, w, hgt) {
    const mn = Math.min(...vals), mx = Math.max(...vals), span = (mx - mn) || 1, pad = 6;
    const pts = vals.map((v, i) => [pad + (w - 2 * pad) * i / (vals.length - 1 || 1), hgt - pad - (hgt - 2 * pad) * (v - mn) / span]);
    const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
    const last = pts[pts.length - 1];
    return h('div', { class: 'w-trend', html: '<svg viewBox="0 0 ' + w + ' ' + hgt + '" preserveAspectRatio="none"><defs><linearGradient id="wtg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--trv)" stop-opacity=".22"/><stop offset="1" stop-color="var(--trv)" stop-opacity="0"/></linearGradient></defs><path d="' + line + 'L' + (w - pad) + ' ' + hgt + 'L' + pad + ' ' + hgt + 'Z" fill="url(#wtg)"/><path d="' + line + '" fill="none" stroke="var(--trv)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg><i style="left:' + (last[0] / w * 100) + '%;top:' + (last[1] / hgt * 100) + '%"></i>' });
  }
  const PAL = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)', 'var(--s6)'];
  function share(items, fmt) {   // [{n, v}] -> stacked bar + legend
    const tot = items.reduce((a, b) => a + b.v, 0) || 1;
    const bar = h('div', { class: 'w-sbar' }); const lg = h('div', { class: 'w-slg' });
    items.forEach((it, i) => {
      bar.appendChild(h('i', { style: 'flex:' + Math.max(it.v / tot, .02) + ';background:' + PAL[i % PAL.length] }));
      lg.appendChild(h('div', null, h('i', { style: 'background:' + PAL[i % PAL.length] }), h('span', { text: it.n }), h('b', { text: fmt(it.v) })));
    });
    return h('div', null, bar, lg);
  }
  function renderDesk(m) {
    const p = String(m.page || '');
    const d = D();
    rail.textContent = '';
    let any = false;
    const add = el => { if (el) { rail.appendChild(el); any = true; } };
    if (d && !m.auth) {
      const B = d.baht, today = ymd(new Date()), mon = today.slice(0, 7);
      const txs = d.tx;
      const sum = (arr, ty) => arr.filter(t => t.type === ty).reduce((a, t) => a + t.amount, 0);
      const monTx = txs.filter(t => String(t.date).slice(0, 7) === mon);
      if (p === 'entry') {
        const td = txs.filter(t => t.date === today);
        add(card(L('Today'), null, h('div', { class: 'w-sts two lead' }, stat(L('Entries'), String(td.length), '', null, true), stat(L('Spent'), B(sum(td, 'expense')), 'exp'), stat(L('Income'), B(sum(td, 'income')), 'inc'))));
        const cats = {}; monTx.filter(t => t.type === 'expense').forEach(t => { cats[t.category] = (cats[t.category] || 0) + t.amount; });
        const top = Object.entries(cats).sort((a, b) => b[1] - a[1]).slice(0, 4);
        const net = sum(monTx, 'income') - sum(monTx, 'expense');
        add(card(L('This month'), null, h('div', { class: 'w-sts two lead' }, stat(L('Net'), B(net), net < 0 ? 'exp' : 'inc', null, true), stat(L('Income'), B(sum(monTx, 'income')), 'inc'), stat(L('Spent'), B(sum(monTx, 'expense')), 'exp')),
          top.length ? share(top.map(([n, v]) => ({ n: tr(n), v })), B) : h('div', { class: 'w-rn', text: L('No spending yet this month') })));
        const rec = txs.slice().sort((a, b) => String(b.date).localeCompare(String(a.date))).slice(0, 5);
        add(card(L('Latest entries'), h('button', { class: 'lk', text: L('See all'), onclick: () => act('recent') }),
          rec.length ? h('div', { class: 'w-rl' }, rec.map(t => h('div', null, h('span', { text: tr(t.category || (t.type === 'transfer' ? 'Transfer' : '')) + (t.note ? ' · ' + t.note : '') }), h('b', { class: t.type === 'income' ? 'inc' : t.type === 'expense' ? 'exp' : '', text: (t.type === 'income' ? '+' : t.type === 'expense' ? '−' : '') + d.money(t.amount) })))) : h('div', { class: 'w-rn', text: L('Nothing here yet') })));
      } else if (p === 'balance' || p === 'summary') {
        const total = d.bal.reduce((a, r) => a + r.bal, 0);
        const days = []; for (let i = 29; i >= 0; i--) { const x = new Date(); x.setDate(x.getDate() - i); days.push(ymd(x)); }
        const flow = {}; txs.forEach(t => { if (t.type === 'transfer') return; flow[t.date] = (flow[t.date] || 0) + (t.type === 'income' ? t.amount : -t.amount); });
        const vals = []; let run = total; for (let i = days.length - 1; i >= 0; i--) { vals[i] = run; run -= (flow[days[i]] || 0); }
        const first = vals[0], chg = total - first;
        const inflow = sum(monTx, 'income'), outflow = sum(monTx, 'expense');
        add(card(L('30-day trend'), h('span', { class: 'w-pill2 ' + (chg < 0 ? 'bad' : 'ok'), text: (chg >= 0 ? '+' : '−') + d.money(Math.abs(chg)) }),
          trendSvg(vals, 300, 120), h('div', { class: 'w-axis' }, h('span', { text: days[0].slice(5) }), h('span', { text: L('Today') + ' · ' + B(total) })),
          h('div', { class: 'w-sts two' }, stat(L('Inflow'), B(inflow), 'inc', L('this month')), stat(L('Outflow'), B(outflow), 'exp', L('this month')))));
        const pos = d.bal.filter(r => r.bal > 0).sort((a, b) => b.bal - a.bal);
        if (pos.length) add(card(L('Where your money is'), null, share(pos.slice(0, 5).map(r => ({ n: tr(r.name), v: r.bal })), B)));
      } else if (p === 'subs') {
        const subs = d.subs, mo = subs.reduce((a, x) => a + x.monthly, 0);
        add(card(L('Annual projection'), null, h('div', { class: 'w-big2', text: B(Math.round(mo * 12)) }), h('div', { class: 'w-rn', text: L('Based on your current plans') })));
        const next = subs.filter(x => !x.card && x.days >= 0 && x.days <= 30);
        add(card(L('Due in 30 days'), null, h('div', { class: 'w-sts two' }, stat(L('Payments'), String(next.length)), stat(L('Total'), B(next.reduce((a, x) => a + x.amt, 0)), 'exp')),
          next.length ? h('div', { class: 'w-rl' }, next.slice(0, 5).map(x => h('div', null, h('span', { text: x.name }), h('b', { text: x.days === 0 ? L('Today') : x.days + 'd' })))) : null));
        const cats = {}; subs.filter(x => !x.stmt).forEach(x => { const k = x.cat || 'Other'; cats[k] = (cats[k] || 0) + x.monthly; });
        const top = Object.entries(cats).sort((a, b) => b[1] - a[1]).slice(0, 5);
        if (top.length) add(card(L('By category'), null, share(top.map(([n, v]) => ({ n: tr(n), v })), v => B(Math.round(v)))));
      } else if (p === 'debts') {
        const pe = d.people.filter(x => x.bal !== 0).sort((a, b) => Math.abs(b.bal) - Math.abs(a.bal));
        const owed = pe.filter(x => x.bal > 0).reduce((a, x) => a + x.bal, 0), owe = -pe.filter(x => x.bal < 0).reduce((a, x) => a + x.bal, 0);
        add(card(L('Overview'), null, h('div', { class: 'w-sts two' }, stat(L('Owed to you'), B(owed), 'inc'), stat(L('You owe'), B(owe), 'exp'))));
        add(card(L('People'), null, pe.length ? h('div', { class: 'w-rl' }, pe.slice(0, 8).map(x => h('div', null, h('span', { text: x.name }), h('b', { class: x.bal > 0 ? 'inc' : 'exp', text: B(x.bal) })))) : h('div', { class: 'w-rn', text: L('All settled') })));
      }
    }
    root.classList.toggle('has-rail', any);
  }

  /* ---------- toast / alert ---------- */
  let toastT;
  /* ---------- the lemon: drawn the same way as the iPhone app's LemonView (124 × 110 units, origin at its centre) ---------- */
  /* ---------- festivals: which one is on today, the lemon's outfit (and what it holds), and the card's pattern layers ----------
     Lunar dates (Chinese New Year, vegetarian festival, Loy Krathong) change every year: add the coming years to the tables below. */
  const FEST = (() => {
    const f = n => Math.round(n * 100) / 100;
    const P = (d, fill, stroke, w, extra) => `<path d="${d}" fill="${fill || 'none'}"${stroke ? ` stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"` : ''}${extra ? ' ' + extra : ''}/>`;
    const O = (cx, cy, rx, ry, fill, stroke, w, extra) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill || 'none'}"${stroke ? ` stroke="${stroke}" stroke-width="${w}"` : ''}${extra ? ' ' + extra : ''}/>`;
    const C = (cx, cy, r, fill, stroke, w, extra) => O(cx, cy, r, r, fill, stroke, w, extra);
    const R = (x, y, w, hh, r, fill, stroke, sw, extra) => `<rect x="${x}" y="${y}" width="${w}" height="${hh}" rx="${r}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="${sw}"` : ''}${extra ? ' ' + extra : ''}/>`;
    const Ln = (pts, stroke, w, extra) => P('M' + pts.map(q => q.join(' ')).join(' L'), null, stroke, w, extra);
    const Tx = (x, y, s, fill, txt) => `<text x="${x}" y="${y}" font-size="${s}" text-anchor="middle" font-weight="700" fill="${fill}" font-family="Georgia,serif">${txt}</text>`;
    const G = (tr, body) => `<g transform="${tr}">${body}</g>`;
    const star4 = (cx, cy, r, fill) => { const k = r * .18; return P(`M${cx} ${f(cy - r)} Q${f(cx + k)} ${f(cy - k)} ${f(cx + r)} ${cy} Q${f(cx + k)} ${f(cy + k)} ${cx} ${f(cy + r)} Q${f(cx - k)} ${f(cy + k)} ${f(cx - r)} ${cy} Q${f(cx - k)} ${f(cy - k)} ${cx} ${f(cy - r)}Z`, fill); };
    const heart = (cx, cy, r, fill, extra) => P(`M${cx} ${f(cy + r)} C${f(cx - r * .3)} ${f(cy + r * .55)} ${f(cx - r)} ${f(cy + r * .3)} ${f(cx - r)} ${f(cy - r * .2)} C${f(cx - r)} ${f(cy - r * .85)} ${f(cx - r * .2)} ${f(cy - r * .85)} ${cx} ${f(cy - r * .35)} C${f(cx + r * .2)} ${f(cy - r * .85)} ${f(cx + r)} ${f(cy - r * .85)} ${f(cx + r)} ${f(cy - r * .2)} C${f(cx + r)} ${f(cy + r * .3)} ${f(cx + r * .3)} ${f(cy + r * .55)} ${cx} ${f(cy + r)}Z`, fill, null, 0, extra);
    const flower = (cx, cy, r, petal, mid, n = 5) => [...Array(n)].map((_, i) => { const a = i * 2 * Math.PI / n - Math.PI / 2; return C(f(cx + Math.cos(a) * r * .62), f(cy + Math.sin(a) * r * .62), f(r * .48), petal); }).join('') + C(cx, cy, f(r * .34), mid);
    const drop = (cx, cy, r, fill, extra) => P(`M${cx} ${f(cy - r * 1.6)} C${f(cx + r * .3)} ${f(cy - r * .9)} ${f(cx + r)} ${f(cy - r * .2)} ${f(cx + r)} ${f(cy + r * .35)} A${r} ${r} 0 0 1 ${f(cx - r)} ${f(cy + r * .35)} C${f(cx - r)} ${f(cy - r * .2)} ${f(cx - r * .3)} ${f(cy - r * .9)} ${cx} ${f(cy - r * 1.6)}Z`, fill, null, 0, extra);
    const burst = (cx, cy, r, col, n = 10) => [...Array(n)].map((_, i) => { const a = i * 2 * Math.PI / n; return Ln([[f(cx + Math.cos(a) * r * .35), f(cy + Math.sin(a) * r * .35)], [f(cx + Math.cos(a) * r), f(cy + Math.sin(a) * r)]], col, 2.2) + C(f(cx + Math.cos(a) * (r + 3)), f(cy + Math.sin(a) * (r + 3)), 1.4, col); }).join('');
    const lantern = (cx, cy, s, begin) => G(`translate(${cx} ${cy}) scale(${s})`, '<g>' + Ln([[0, -20], [0, -14]], '#E9B12E', 1.6) + R(-6, -14, 12, 3, 1, '#E9B12E') + O(0, 0, 13, 11, '#D8332E') + P('M-5 -10 Q-8 0 -5 10 M5 -10 Q8 0 5 10', null, 'rgba(0,0,0,.18)', 1.2) + R(-6, 10, 12, 3, 1, '#E9B12E') + Ln([[0, 13], [0, 22]], '#E9B12E', 1.6) + Ln([[-2, 22], [2, 22]], '#E9B12E', 2) + move('-7 0 -20;7 0 -20;-7 0 -20', 3.2, begin, 'rotate') + '</g>');
    const krathong = (cx, cy, s) => G(`translate(${cx} ${cy}) scale(${s})`, P('M-22 0 Q0 14 22 0 L16 -4 L-16 -4Z', '#5FA35A', '#3E7A3B', 1.4) + [-14, -7, 0, 7, 14].map(x => P(`M${x - 4} -4 L${x} -14 L${x + 4} -4Z`, '#7CC46B', '#3E7A3B', 1.1)).join('') + flower(-6, -14, 5, '#FFB13B', '#E2731B') + flower(6, -14, 5, '#FFFFFF', '#F2C14E') + R(-1.2, -26, 2.4, 10, 1, '#FFF5D6') + P('M0 -33 Q3 -29 0 -26 Q-3 -29 0 -33Z', '#FF9F1C'));
    const canna = (cx, cy, s) => G(`translate(${cx} ${cy}) scale(${s})`, [0, 72, 144, 216, 288].map(a => O(0, -8, 5, 9, '#F7C21E', null, 0, `transform="rotate(${a})" opacity=".85"`)).join('') + C(0, 0, 3, '#E9921E'));
    const tile = (svg, w, hh, fade, mv, dur) => ({ tile: [svg, w, hh], fade: fade !== false, mv, dur });   // mv: 'r' drifts right, 'u' floats up
    const still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const spin = (vals, dur, begin) => still ? '' : `<animateTransform attributeName="transform" type="rotate" values="${vals}" dur="${dur}s" begin="${begin || 0}s" repeatCount="indefinite"/>`;
    const move = (vals, dur, begin, type) => still ? '' : `<animateTransform attributeName="transform" type="${type || 'translate'}" values="${vals}" dur="${dur}s" begin="${begin || 0}s" repeatCount="indefinite" calcMode="spline" keyTimes="${vals.split(';').map((_, i, a) => +(i / (a.length - 1)).toFixed(3)).join(';')}" keySplines="${vals.split(';').slice(1).map(() => '.45 0 .55 1').join(';')}"/>`;
    const blink = (vals, dur, begin) => still ? '' : `<animate attributeName="opacity" values="${vals}" dur="${dur}s" begin="${begin || 0}s" repeatCount="indefinite"/>`;
    // a shape drawn around 0,0, placed at x,y, with its own motion
    const at = (x, y, body, anim, rot) => G(`translate(${x} ${y})${rot ? ' rotate(' + rot + ')' : ''}`, `<g>${body}${anim || ''}</g>`);

    const L = {   // [outfit worn over the head/body, what the hand holds instead of the coin (null keeps the coin), card layers, drawn behind the body]
      ny: [P('M-16 -33 L4 -82 L22 -33Z', '#3C7BE0', '#2556A8', 2) + Ln([[-10, -44], [17, -48]], '#FFD54A', 3) + Ln([[-4, -58], [12, -61]], '#FFD54A', 3) + Ln([[1, -71], [8, -72]], '#FFD54A', 3) + star4(4, -86, 7, '#FFD54A') + R(-20, -37, 46, 7, 3.5, '#FFD54A'), null, [
        // each firework rises on its own beat: fades in low, drifts up, fades out
        tile([[40, 50, 18, '#E2554F', 10, 5.2, 0], [138, 108, 14, '#3C7BE0', 10, 4.6, -2.3], [104, 42, 8, '#F2A81D', 8, 4, -1.2], [36, 124, 9, '#8A5BD6', 8, 4.8, -3.4], [158, 48, 6, '#2FA36B', 8, 3.8, -.6]]
          .map(([x, y, r, col, n, d, b]) => G(`translate(${x} ${y})`, `<g>${at(0, 0, burst(0, 0, r, col, n), move('.8;1.08;.8', 2.4, b, 'scale'))}${move('0 22;0 -22', d, b)}${blink('0;1;1;0', d, b)}</g>`)).join('') +
          C(80, 90, 1.6, '#E2554F') + C(120, 150, 1.8, '#F2A81D'), 180, 160)]],
      kid: [P('M-30 -28 C-30 -60 30 -60 30 -28Z', '#3C7BE0', '#2556A8', 2) + P('M-10 -55 C-6 -40 -6 -34 -8 -28 L8 -28 C6 -34 6 -40 10 -55Z', '#FFD54A') + P('M-30 -28 C-30 -60 30 -60 30 -28Z', 'none', '#2556A8', 2) + R(-34, -32, 68, 7, 3.5, '#E2554F') + Ln([[0, -57], [0, -66]], '#3A3A3A', 2.4) + O(-10, -67, 10, 3.2, '#E2554F', '#A8322C', 1.2) + O(10, -67, 10, 3.2, '#2FA36B', '#1F7048', 1.2) + C(0, -67, 2.4, '#3A3A3A'),
        G('translate(48 20) rotate(50) translate(0 -7)', R(-4.5, -16, 9, 28, 2, '#E2554F', '#A8322C', 1.4) + R(-4.5, -6, 9, 12, 0, 'rgba(255,255,255,.75)') + Ln([[-4.5, -6], [4.5, -6]], '#A8322C', 1) + Ln([[-4.5, 6], [4.5, 6]], '#A8322C', 1) + P('M-4.5 -16 L0 -26 L4.5 -16Z', '#F4C9A8', '#A8322C', 1.2) + P('M-1.6 -22.6 L0 -26 L1.6 -22.6Z', '#A8322C')), [
        tile([
          [28, 34, -14, P('M-18 6 l9 -12 l8 13 l9 -13 l8 13', null, '#E2554F', 3), 2.8, 0],
          [150, 22, 20, P('M-8 -8 l16 16 m0 -16 l-16 16', null, '#8A5BD6', 3), 2.2, -.8],
          [208, 92, -6, P('M-14 4 c6 -16 24 4 14 12 s-22 -2 -8 -18', null, '#3C7BE0', 3), 3.4, -1.6],
          [92, 84, 32, P('M-16 0 h32', null, '#2FA36B', 4), 2.6, -.4],
          [40, 150, 8, star4(0, 0, 9, '#F2A81D'), 3, -1.2],
          [132, 160, -24, C(0, 0, 8, 'none', '#E2554F', 3), 2.4, -2],
          [236, 196, 14, P('M-10 8 L0 -10 L10 8Z', null, '#2FA36B', 3), 3.2, -.6],
          [182, 212, -30, P('M-14 0 q7 -10 14 0 t14 0', null, '#8A5BD6', 3), 2.7, -1.4],
          [70, 216, 40, P('M-8 -8 l16 16 m0 -16 l-16 16', null, '#3C7BE0', 3), 2.5, -.2],
          [250, 30, -40, C(0, 0, 3.5, '#E2554F'), 2, -1]
        ].map(([x, y, r, body, d, b]) => at(x, y, `<g opacity=".5">${body}</g>`, move('-10;10;-10', d, b, 'rotate'), r)).join(''), 270, 240)]],
      cny: [P('M-32 -26 C-32 -60 32 -60 32 -26Z', '#2B2B2B', '#111', 2) + Ln([[0, -58], [0, -27]], 'rgba(255,255,255,.15)', 1.5) + R(-34, -33, 68, 8, 4, '#D8332E', '#A51F1C', 1.2) + C(0, -61, 5, '#D8332E', '#A51F1C', 1.4),
        G('translate(59 27) rotate(-10)', R(-11, -15, 22, 30, 3, '#D8332E', '#A51F1C', 1.6) + P('M-11 -8 L0 -1 L11 -8', null, '#A51F1C', 1.4) + C(0, 5, 6, '#F2C64C') + Tx(0, 8.8, 9, '#D8332E', '福')), [
        tile(lantern(40, 50, 1.1, 0) + lantern(130, 110, .85, -1.6), 170, 170, true, 'r', 18)]],
      val: [O(0, -50, 16, 4, 'none', '#FFD54A', 2.6),
        P('M47 22 C 50 6, 52 -6, 55 -18', null, '#3E7A3B', 2.6) + P('M51 2 q9 -8 15 -3 q-7 8 -15 3z', '#5FA35A') + C(56, -27, 10, '#E0364F', '#A51F36', 1.4) + P('M56 -33 a5 5 0 1 1 -4 9 a3 3 0 1 1 5 -3', null, '#A51F36', 1.8), [
        tile(at(30, 30, heart(0, 0, 9, '#F24566', 'opacity=".55"'), move('1;.6;1', 2.4, 0, 'scale')) + at(120, 70, heart(0, 0, 7, '#fff', 'opacity=".9"'), move('.6;1;.6', 2.4, 0, 'scale')) + at(70, 125, heart(0, 0, 6, '#F24566', 'opacity=".45"'), move('.6;1;.6', 2.4, 0, 'scale')) + at(150, 140, heart(0, 0, 4, '#fff'), move('1;.6;1', 2.4, 0, 'scale')) + C(100, 20, 2, '#F24566'), 170, 160)],
        // wings sit behind the body
        P('M-44 -12 C-70 -30 -86 -20 -82 -4 C-92 0 -88 14 -74 12 C-76 22 -60 22 -46 8Z', '#fff', '#E9A0AE', 1.8) + P('M44 -12 C70 -30 86 -20 82 -4 C92 0 88 14 74 12 C76 22 60 22 46 8Z', '#fff', '#E9A0AE', 1.8)],
      sk: [[...Array(9)].map((_, i) => { const t = i / 8; return flower(f(-40 + 80 * t), f(18 + 64 * t * (1 - t)), 7.5, ['#F28AB2', '#FF9A57', '#fff'][i % 3], '#FFD54A'); }).join(''),
        G('rotate(-18 54 8)', R(40, 0, 30, 11, 5, '#FF9A57', '#C9652B', 1.4) + C(52, -4, 7, '#4BA3E3', '#2A78B5', 1.4) + R(44, 9, 7, 12, 3, '#FF9A57', '#C9652B', 1.4) + R(68, 3, 8, 5, 2, '#FFD54A')) + drop(84, -12, 3.4, '#4BA3E3') + drop(90, -24, 2.6, '#4BA3E3') + C(78, -28, 1.8, '#4BA3E3'), [
        tile(flower(40, 42, 16, '#F28AB2', '#FFD54A') + flower(170, 128, 13, '#4BA3E3', '#fff') + flower(205, 34, 9, '#FF9A57', '#fff') + P('M100 92 q10 -12 22 -4 q-8 14 -22 4z', '#5FA35A', null, 0, 'opacity=".7"') + P('M30 150 q10 -12 22 -4 q-8 14 -22 4z', '#5FA35A', null, 0, 'opacity=".7"'), 250, 180, true, 'r', 26)]],
      mom: [flower(-30, -32, 8, '#fff', '#F2D46A') + flower(-40, -22, 6.5, '#fff', '#F2D46A') + flower(-20, -40, 6, '#fff', '#F2D46A') + P('M-46 -34 q-6 -8 2 -12 q4 6 -2 12z', '#7CC46B'), null, [
        tile(flower(35, 35, 13, '#fff', '#F2D46A') + flower(125, 90, 10, '#fff', '#F2D46A') + flower(60, 130, 8, '#fff', '#F2D46A') + P('M85 30 q10 -10 18 -2 q-8 10 -18 2z', '#7CC46B', null, 0, 'opacity=".6"'), 170, 160, true, 'r', 22)]],
      jay: ['',
        Ln([[48, 30], [55, -50]], '#9B7A3A', 2.6) + P('M54 -48 L83 -44 L81 -12 L52 -16Z', '#F7D21E', '#D8332E', 1.6) + Tx(67, -22, 18, '#D8332E', '齋'), [
        tile(at(30, 40, Tx(0, 0, 22, 'rgba(216,51,46,.3)', '齋'), move('0 -5;0 5;0 -5', 3, 0)) + at(100, 100, Tx(0, 0, 22, 'rgba(216,51,46,.3)', '齋'), move('0 5;0 -5;0 5', 3, 0)) + at(100, 34, Tx(0, 0, 13, 'rgba(216,51,46,.22)', '齋'), move('0 4;0 -4;0 4', 3, 0)) + at(34, 108, Tx(0, 0, 13, 'rgba(216,51,46,.22)', '齋'), move('0 -4;0 4;0 -4', 3, 0)), 140, 130)]],
      loy: ['', krathong(56, 14, .9), [
        { dim: true },
        { big: P('M180 182 q14 -6 28 0 t28 0 t28 0 t28 0 t28 0 t28 0', null, '#fff', 2, 'opacity=".7"') + P('M200 194 q12 -5 24 0 t24 0 t24 0 t24 0 t24 0', null, '#fff', 2, 'opacity=".5"') + C(260, 60, 2, '#fff') + C(340, 50, 2.4, '#fff') },
        tile('<defs><radialGradient id="gw"><stop offset="0" stop-color="#FFE7A0" stop-opacity=".95"/><stop offset=".35" stop-color="#FFC24A" stop-opacity=".6"/><stop offset="1" stop-color="#FFB02E" stop-opacity="0"/></radialGradient>' +
          '<radialGradient id="gs"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".35" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>' +
          [[30, 30, 16, 3.6, 'gw', '#FFF4CC', 0], [120, 80, 13, 3, 'gw', '#FFF4CC', -1.1], [70, 130, 14, 3.2, 'gs', '#fff', -.5], [150, 140, 10, 2.4, 'gw', '#FFF4CC', -1.6], [150, 24, 10, 2.2, 'gs', '#fff', -.8], [96, 22, 7, 1.8, 'gw', '#FFF4CC', -1.9]]
          .map(([x, y, r, c, g, dot, b]) => `<g>${C(x, y, r, `url(#${g})`) + C(x, y, c, dot)}${blink('1;.55;.95;.6;1', 2.2, b)}</g>`).join(''), 170, 160, false)]],
      dad: [P('M-12 20 L0 26 L12 20 L8 30 L-8 30Z', '#fff', '#D9D9D9', 1.2) + P('M-4 26 L4 26 L5 31 L-5 31Z', '#2556A8') + P('M-5 31 L5 31 L7 46 L0 52 L-7 46Z', '#3C7BE0', '#2556A8', 1.2) + Ln([[-4, 37], [5, 34]], 'rgba(255,255,255,.6)', 1.6), null, [
        tile('<defs><radialGradient id="aura"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset=".55" stop-color="#fff" stop-opacity=".45"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>' +
          C(35, 40, 24, 'url(#aura)') + C(120, 110, 18, 'url(#aura)') + canna(35, 40, 1) + canna(120, 110, .75), 170, 160, true, 'r', 22)]]
    };

    // lunar dates: [Chinese New Year], [vegetarian festival first day], [Loy Krathong]
    const CNY = ['2027-02-06', '2028-01-26', '2029-02-13', '2030-02-03', '2031-01-23', '2032-02-11'];
    const JAY = ['2027-09-30'];
    const LOY = ['2027-11-13'];
    const key = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    const near = (list, d, before, after) => list.some(s => { const [y, m, dd] = s.split('-').map(Number); const diff = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(y, m - 1, dd)) / 864e5); return diff >= -before && diff <= after; });
    // a preview site (a pull request's test link) can pretend to be another day: ?lmdate=2027-04-13
    const fake = /--/.test(location.hostname) && (location.search.match(/[?&]lmdate=(\d{4})-(\d{2})-(\d{2})/) || '');
    function today(d) {
      d = d || (fake ? new Date(+fake[1], fake[2] - 1, +fake[3]) : new Date());
      const m = d.getMonth() + 1, day = d.getDate();
      if ((m === 12 && day === 31) || (m === 1 && day <= 3)) return 'ny';
      if (m === 1 && d.getDay() === 6 && day >= 8 && day <= 14) return 'kid';     // second Saturday of January
      if (near(CNY, d, 2, 0)) return 'cny';                                          // วันจ่าย · วันไหว้ · วันเที่ยว
      if (m === 2 && day === 14) return 'val';
      if (m === 4 && day >= 13 && day <= 15) return 'sk';
      if (m === 8 && day === 12) return 'mom';
      if (near(JAY, d, 0, 8)) return 'jay';                                          // nine days
      if (near(LOY, d, 0, 0)) return 'loy';
      if (m === 12 && day === 5) return 'dad';
      if (m === 12) return 'xmas';
      return '';
    }
    const enc = s => 'url("data:image/svg+xml,' + encodeURIComponent(s).replace(/'/g, '%27') + '")';
    return {
      today,
      wear: id => (L[id] || [])[0] || '',
      hold: id => (L[id] || [])[1] || null,
      back: id => (L[id] || [])[3] || '',
      layers: id => (L[id] ? L[id][2] : []).map(x => x.dim ? h('b', { class: 's-dim' }) : x.tile
        ? h('b', { class: 's-tile' + (x.fade ? ' fade' : '') + (x.mv ? ' mv-' + x.mv : ''), style: 'background-image:' + enc(`<svg xmlns="http://www.w3.org/2000/svg" width="${x.tile[1]}" height="${x.tile[2]}">${x.tile[0]}</svg>`) + ';background-size:' + x.tile[1] + 'px ' + x.tile[2] + 'px;--tw:' + x.tile[1] + 'px;--th:' + x.tile[2] + 'px' + (x.dur ? ';--dur:' + x.dur + 's' : '') })
        : h('b', { class: 's-big', html: '<svg viewBox="0 0 360 200" preserveAspectRatio="xMaxYMid slice">' + x.big + '</svg>' }))
    };
  })();
  function rgbOf(c) {
    c = String(c || '').trim();
    let m = c.match(/^#([0-9a-f]{3,8})$/i);
    if (m) { let x = m[1]; if (x.length < 6) x = x.split('').map(q => q + q).join(''); return [parseInt(x.slice(0, 2), 16), parseInt(x.slice(2, 4), 16), parseInt(x.slice(4, 6), 16)]; }
    m = c.match(/rgba?\(([^)]+)\)/i);
    if (m) { const q = m[1].split(/[ ,\/]+/).map(Number); return [q[0] || 0, q[1] || 0, q[2] || 0]; }
    return [89, 158, 242];
  }
  const shadeC = (c, k) => { const r = rgbOf(c); return 'rgb(' + r.map(v => Math.round(v * k)).join(',') + ')'; };
  function lemonSVG(mood, o) {
    o = o || {};
    const skin = '#F7D24A', edge = '#D9A81E', ink = '#3A2A12', mouthC = '#8A4A2B', leafF = '#7CC46B', leafS = '#4E9A45', blush = 'rgba(255,180,168,.85)';
    const pinkRed = '#F24566', tearC = '#8EC9F2', gold = '#FFC93C', cheek = '#FF998F';
    const f = n => Math.round(n * 100) / 100;
    const A = (a, cls) => Object.keys(a).map(k => k + '="' + a[k] + '"').join(' ') + (cls ? ' class="' + cls + '"' : '');
    const path = (d, fill, stroke, w, cls, extra) => '<path d="' + d + '" fill="' + (fill || 'none') + '"' + (stroke ? ' stroke="' + stroke + '" stroke-width="' + w + '" stroke-linecap="round" stroke-linejoin="round"' : '') + (cls ? ' class="' + cls + '"' : '') + (extra ? ' ' + extra : '') + '/>';
    const oval = (cx, cy, rx, ry, fill, stroke, w, cls) => '<ellipse cx="' + cx + '" cy="' + cy + '" rx="' + rx + '" ry="' + ry + '" fill="' + (fill || 'none') + '"' + (stroke ? ' stroke="' + stroke + '" stroke-width="' + w + '"' : '') + (cls ? ' class="' + cls + '"' : '') + '/>';
    const line = (pts, stroke, w, cls) => path('M' + pts.map(q => q.join(' ')).join(' L'), null, stroke, w, cls);
    const rrect = (x, y, w, h2, r, fill, stroke, sw) => '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h2 + '" rx="' + r + '" fill="' + fill + '"' + (stroke ? ' stroke="' + stroke + '" stroke-width="' + sw + '"' : '') + '/>';
    const star = (cx, cy, r, fill, cls, extra) => { const k = r * 0.16; return path('M' + cx + ' ' + f(cy - r) + ' Q' + f(cx + k) + ' ' + f(cy - k) + ' ' + f(cx + r) + ' ' + cy + ' Q' + f(cx + k) + ' ' + f(cy + k) + ' ' + cx + ' ' + f(cy + r) + ' Q' + f(cx - k) + ' ' + f(cy + k) + ' ' + f(cx - r) + ' ' + cy + ' Q' + f(cx - k) + ' ' + f(cy - k) + ' ' + cx + ' ' + f(cy - r) + 'Z', fill, null, 0, cls, extra); };
    const heart = (cx, cy, r, fill, cls, extra) => path('M' + cx + ' ' + f(cy + r) + ' C' + f(cx - r * .3) + ' ' + f(cy + r * .55) + ' ' + f(cx - r) + ' ' + f(cy + r * .3) + ' ' + f(cx - r) + ' ' + f(cy - r * .2) + ' C' + f(cx - r) + ' ' + f(cy - r * .85) + ' ' + f(cx - r * .2) + ' ' + f(cy - r * .85) + ' ' + cx + ' ' + f(cy - r * .35) + ' C' + f(cx + r * .2) + ' ' + f(cy - r * .85) + ' ' + f(cx + r) + ' ' + f(cy - r * .85) + ' ' + f(cx + r) + ' ' + f(cy - r * .2) + ' C' + f(cx + r) + ' ' + f(cy + r * .3) + ' ' + f(cx + r * .3) + ' ' + f(cy + r * .55) + ' ' + cx + ' ' + f(cy + r) + 'Z', fill, null, 0, cls, extra);
    // both eyes blink together, on a rhythm of their own for each lemon on screen
    const blink = 'animation-duration:' + (3.6 + Math.random() * 2.6).toFixed(2) + 's;animation-delay:-' + (Math.random() * 4).toFixed(2) + 's';
    const eye = (cx, cy, r, shine) => '<g class="lm-eye"><g class="lm-look"><g class="lm-bl" style="' + blink + '">' + oval(cx, cy, r, r, ink) + (shine === false ? '' : oval(f(cx - r * .32), f(cy - r * .36), f(r * .34), f(r * .34), '#fff')) + '</g></g></g>';
    const smile = () => path('M-9 11 Q0 22 9 11', null, mouthC, 3.2);
    const tw = i => 'lm-tw" style="animation-delay:' + (i * 0.3) + 's';      // twinkle
    let face = '', extras = '', beside = '';
    switch (mood) {
      case 'trip':
        face = eye(-17, -3, 4.8) + eye(17, -3, 4.8) + smile();
        beside = '<g class="lm-glide">' + line([[22, -18], [30, -24], [35, -22]], '#8C99AD', 1.6).replace('/>', ' stroke-dasharray="3 4"/>') +
          path('M38 -38 L64 -48 L50 -26Z', '#FAFAFC', '#8C99AD', 1.8) + path('M50 -34 L64 -48 L50 -26Z', '#D6E0F0', '#8C99AD', 1.4) + line([[38, -38], [50, -34]], '#8C99AD', 1.6) + '</g>';
        break;
      case 'coins': {
        face = eye(-17, -3, 4.8) + eye(17, -3, 4.8) + smile();
        const coin = (cx, cy, r, d) => '<g class="lm-fl" style="animation-delay:' + d + 's">' + oval(cx, cy, r, r, '#FFCC3D', '#D1940E', 2) + oval(cx, cy, f(r * .62), f(r * .62), null, 'rgba(209,148,14,.75)', 1.3) + line([[f(cx - r * .45), f(cy - r * .55)], [f(cx - r * .1), f(cy - r * .8)]], 'rgba(255,255,255,.7)', 1.6) + '</g>';
        beside = coin(52, -26, 10, 0) + coin(-52, -34, 7, .5) + coin(56, 14, 6, .9);
        break; }
      case 'sad':
        face = eye(-17, 0, 5) + eye(17, 0, 5) + line([[-26, -11], [-11, -15]], ink, 2.6) + line([[26, -11], [11, -15]], ink, 2.6) + path('M-9 22 Q0 12 9 22', null, mouthC, 3.2) +
          path('M-22 6 C-27 12 -27 18 -22 18 C-17 18 -17 12 -22 6Z', tearC, null, 0, 'lm-drip');
        break;
      case 'love':
        face = heart(-17, -3, 7.5, pinkRed) + heart(17, -3, 7.5, pinkRed) + oval(-19.5, -6, 1.6, 1.6, '#fff') + oval(14.5, -6, 1.6, 1.6, '#fff') + path('M-9 11 Q0 24 9 11Z', mouthC);
        extras = heart(-52, -34, 5, pinkRed, tw(0)) + heart(54, -28, 4.2, pinkRed, tw(1)) + heart(50, 38, 3.6, pinkRed, tw(2));
        break;
      case 'cool':
        face = rrect(-30, -12, 25, 17, 6, ink) + rrect(5, -12, 25, 17, 6, ink) + line([[-5, -7], [5, -7]], ink, 3) + line([[-27, -9], [-20, -9]], 'rgba(255,255,255,.6)', 2.4) + line([[8, -9], [15, -9]], 'rgba(255,255,255,.6)', 2.4) + path('M-9 15 Q0 22 10 13', null, mouthC, 3.2);
        break;
      case 'amazed':
        face = eye(-17, -3, 7.2) + eye(17, -3, 7.2) + path('M-26 -17 Q-17 -25 -9 -18', null, ink, 2.6) + path('M9 -18 Q17 -25 26 -17', null, ink, 2.6) + oval(0, 19, 5.5, 7, mouthC) + oval(0, 22, 3, 3, cheek);
        break;
      case 'tears':
        face = path('M-25 0 Q-17 -10 -9 0', null, ink, 3.2) + path('M9 0 Q17 -10 25 0', null, ink, 3.2) + path('M-11 10 Q0 32 11 10Z', mouthC) + oval(0, 21, 5, 2.6, cheek) +
          [-1, 1].map(sx => path('M' + sx * 27 + ' 2 C' + sx * 22 + ' 8 ' + sx * 27 + ' 16 ' + sx * 31 + ' 16 C' + sx * 36 + ' 14 ' + sx * 33 + ' 6 ' + sx * 27 + ' 2Z', tearC)).join('');
        extras = star(-52, -34, 7, gold, tw(0)) + star(54, -30, 6, gold, tw(1));
        break;
      case 'sparkle':
        face = eye(-17, -3, 6.2) + eye(17, -3, 6.2) + oval(-14.6, -5.4, 1.5, 1.5, '#fff') + oval(19.4, -5.4, 1.5, 1.5, '#fff') + path('M-10 10 Q0 30 10 10Z', mouthC) + oval(0, 19.5, 4.6, 2.6, cheek);
        extras = star(-50, -36, 8, gold, tw(0)) + star(54, -30, 7, gold, tw(1)) + star(48, 38, 6, gold, tw(2));
        break;
      case 'wonder':
        face = eye(-17, -3, 4.8) + eye(17, -3, 4.8) + path('M-25 -14 Q-17 -21 -10 -15', null, ink, 2.6) + line([[10, -12], [24, -12]], ink, 2.6) + oval(3, 19, 3.6, 4.6, mouthC);
        beside = '<text x="53" y="-36" text-anchor="middle" font-family="Helvetica Neue,Arial,sans-serif" font-weight="700" font-size="24" fill="' + edge + '">?</text>';
        break;
      case 'worried':
        face = eye(-17, -2, 5.2) + eye(17, -2, 5.2) + line([[-26, -11], [-11, -16]], ink, 2.6) + line([[26, -11], [11, -16]], ink, 2.6) + path('M-9 20 Q-6 15 -3 19 Q0 24 3 20 Q6 16 9 19', null, mouthC, 3) +
          path('M40 -22 C33 -13 33 -6 40 -6 C47 -6 47 -13 40 -22Z', tearC, null, 0, 'lm-drip');
        break;
      case 'sleepy':
        face = path('M-24 -3 Q-17 5 -10 -3', null, ink, 3) + path('M10 -3 Q17 5 24 -3', null, ink, 3) + oval(0, 18, 3.4, 2.8, mouthC);
        beside = '<text x="52" y="-44" text-anchor="middle" font-family="Helvetica Neue,Arial,sans-serif" font-weight="700" font-size="20" fill="' + edge + '" class="lm-tw">z</text>' +
          '<text x="62" y="-52" text-anchor="middle" font-family="Helvetica Neue,Arial,sans-serif" font-weight="700" font-size="14" fill="' + edge + '" class="lm-tw" style="animation-delay:.3s">z</text>';
        break;
      default:      // smile · wave
        face = eye(-17, -3, 4.8) + eye(17, -3, 4.8) + smile();
    }
    // Buddy lemon: pointed lemon body, black stubby arms and legs, holding a ฿ coin
    const limb = '#1B1B1F';
    const arm = mood === 'wave'
      ? '<g class="lm-wave">' + path('M46 6 Q56 -2 58 -14', null, limb, 5) + '</g>'
      : path('M45 6 Q53 13 48 20', null, limb, 5);
    const fest = (o.outfit || 'auto') === 'auto' && !o.celebrate ? FEST.today() : '';
    const heldFest = mood !== 'wave' && !!(fest && FEST.hold(fest));   // a festival item instead of the coin: held in the fist (48,20)
    const coinHeld = mood === 'wave' ? '' : heldFest ? FEST.hold(fest) : '<g class="lm-coinh"><g transform="translate(38 28)">' + oval(0, 0, 12, 12, '#FFCC3D', '#D1940E', 2.4) + '<text y="5" text-anchor="middle" font-family="Fraunces,Georgia,serif" font-weight="700" font-size="13" fill="#9A6A00">฿</text></g></g>';
    const body = 'M-54 0 C-54 -5 -50 -9 -45 -11 C-39 -31 -20 -40 0 -40 C20 -40 39 -31 45 -11 C50 -9 54 -5 54 0 C54 5 50 9 45 11 C39 31 20 40 0 40 C-20 40 -39 31 -45 11 C-50 9 -54 5 -54 0Z';
    const shade = path('M-45 11 C-39 31 -20 40 0 40 C20 40 39 31 45 11 C30 26 -30 26 -45 11Z', '#E9B92C', null, 0, null, 'opacity=".55"');
    const leaf = line([[0, -39], [3, -47]], leafS, 3) + path('M3 -44 C3 -55 15 -58 27 -53 C25 -43 14 -39 3 -44Z', leafF, leafS, 2.2) + line([[6, -44], [21, -51]], leafS, 1.6);
    // outfit: drawn last so it sits over the leaf and the face
    const brand = o.brand || '#5a9ef2', brandD = shadeC(brand, .78);
    let acc = o.outfit || 'auto';
    if (acc === 'auto') acc = o.celebrate ? 'party' : fest === 'xmas' ? 'santa' : 'none';
    let wear = fest && fest !== 'xmas' ? FEST.wear(fest) : '';
    if (acc === 'santa') wear = path('M-30 -27 C-28 -64 16 -80 38 -56 C42 -44 34 -34 31 -27Z', '#E33338', '#A31A24', 2) + rrect(-35, -36, 70, 13, 6.5, '#fff', '#D9D9D9', 1.5) + oval(40, -55, 6.5, 6.5, '#fff', '#D9D9D9', 1.5);
    else if (acc === 'party') wear = path('M-14 -33 L5 -76 L18 -33Z', '#F56B99', '#C7386B', 2) + line([[-9, -43], [13, -48]], 'rgba(255,255,255,.85)', 2.4) + line([[-3, -57], [10, -60]], 'rgba(255,255,255,.85)', 2.4) + star(5, -78, 6, gold);
    else if (acc === 'beanie') wear = path('M-33 -24 C-35 -52 -16 -60 0 -60 C16 -60 35 -52 33 -24Z', brand, brandD, 2) + rrect(-36, -33, 72, 13, 6.5, brandD, shadeC(brand, .62), 1.5) + oval(0, -62, 6.5, 6.5, '#fff', '#D9D9D9', 1.5);
    else if (acc === 'scarf') wear = line([[26, 30], [36, 56]], brandD, 11) + line([[26, 30], [36, 56]], brand, 8) + path('M-42 17 Q0 52 42 17', null, brandD, 12) + path('M-42 17 Q0 52 42 17', null, brand, 9) + path('M-30 27 Q0 45 30 27', null, 'rgba(255,255,255,.55)', 1.8);
    else if (acc === 'headphones') wear = path('M-49 -2 C-52 -64 52 -64 49 -2', null, '#3D4252', 5) + rrect(-58, -13, 13, 24, 5.5, brand, brandD, 2) + rrect(45, -13, 13, 24, 5.5, brand, brandD, 2);
    const legs = path('M-15 36 L-17 49', null, limb, 5, 'lm-legl') + path('M15 36 L17 49', null, limb, 5, 'lm-legr');   // two legs, so they can swing
    const inner = (fest && fest !== 'xmas' ? FEST.back(fest) : '') + legs + '<g class="lm-armL">' + path('M-44 8 Q-53 18 -45 27', null, limb, 5) + '</g>' + path(body, skin) + shade + '<ellipse cx="-26" cy="-25" rx="11" ry="4.6" transform="rotate(-22 -26 -25)" fill="#FFF3B0"/>' + leaf +
      oval(-31, 11, 7.5, 4.8, blush) + oval(31, 11, 7.5, 4.8, blush) + face +
      '<g class="lm-armR">' + (heldFest ? arm + coinHeld + oval(48, 20, 3.8, 3.8, limb) : coinHeld + arm) + '</g>' +
      '<g class="lm-alt lm-alt-shock">' + path('M46 8 Q52 2 40 8', null, limb, 5) + oval(38, 8, 6, 6, limb) + path('M-46 8 Q-52 2 -40 8', null, limb, 5) + oval(-38, 8, 6, 6, limb) + '</g>' +
      '<g class="lm-alt lm-alt-peek"><g class="lm-pkl">' + path('M-45 6 Q-40 -10 -19 -4', null, limb, 5) + oval(-17, -3, 7.5, 7.5, limb) + '</g><g class="lm-pkr">' + path('M45 6 Q40 -10 19 -4', null, limb, 5) + oval(17, -3, 7.5, 7.5, limb) + '</g></g>' +
      extras + wear;
    const zz = mood === 'sleepy' ? '' : '<g class="lm-zz"><text x="52" y="-44" text-anchor="middle" font-family="Helvetica Neue,Arial,sans-serif" font-weight="700" font-size="20" fill="' + edge + '">z</text><text x="62" y="-54" text-anchor="middle" font-family="Helvetica Neue,Arial,sans-serif" font-weight="700" font-size="14" fill="' + edge + '">z</text></g>';
    return '<svg class="lm' + (o.celebrate ? ' cele' : '') + '" viewBox="-62 -58 124 110" overflow="visible" aria-hidden="true">' + zz + '<g class="lm-hopg"><g class="lm-bob"><g class="lm-br"><g' + (mood === 'wonder' ? ' transform="rotate(-5.7)"' : '') + '>' + inner + '</g></g>' + beside + '</g></g></svg>';
  }
  const lemonOpts = extra => Object.assign({ outfit: lastOutfit, brand: lastBrand }, extra || {});
  let lastOutfit = 'auto', lastBrand = '';
  // late at night (22:00–05:00) a plain happy lemon is sleepy instead
  const nightMood = m => { const hr = new Date().getHours(); return (hr >= 22 || hr < 5) && (m === 'smile' || m === 'sparkle' || m === 'wave') ? 'sleepy' : m; };
  // the sidebar logo (desktop) is the lemon in today's outfit; redrawn only when the outfit or the time of day changes
  let brandKey = '';
  function paintBrand() {
    const k = lastOutfit + '|' + lastBrand + '|' + nightMood('smile'); if (k === brandKey) return; brandKey = k;
    const lg = brand.querySelector('.lg'); lg.textContent = ''; lg.classList.add('has-lm'); lg.appendChild(lemon('smile', 40));
    lg.onmouseenter = () => hop(lg.querySelector('svg'), 'lm-hello');   // hover the logo: it waves
  }
  function lemon(mood, w, extra) { return h('span', { class: 'lm-wrap', style: 'width:' + w + 'px', html: lemonSVG(nightMood(mood), lemonOpts(extra)) }); }
  /* tap a lemon: it jumps, spins or wiggles (a different move each time) */
  const HOPS = ['lm-hop', 'lm-spin', 'lm-wig'], ONCE = HOPS.concat(['lm-flinch', 'lm-stretch', 'lm-wake', 'lm-hello', 'lm-cheer', 'lm-rich', 'lm-shock', 'lm-peek', 'lm-shrug']);
  let hopN = 0;
  function hop(svgEl, kind) {
    if (!svgEl || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    const g = svgEl.querySelector('.lm-hopg'); if (!g) return;
    ONCE.forEach(c => g.classList.remove(c)); void g.getBoundingClientRect();
    g.classList.add(kind || HOPS[hopN++ % HOPS.length]);
    g.addEventListener('animationend', ev => { if (ev.target === g) ONCE.forEach(c => g.classList.remove(c)); });
  }
  document.addEventListener('click', e => {
    const w = e.target.closest && e.target.closest('.lm-wrap, .w-add-lm');
    if (!w) return;
    e.preventDefault(); e.stopPropagation();   // tapping the lemon only plays with it (not the card it sits on)
    hop(w.querySelector('svg'));
  }, true);
  const calm = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
  const shown = () => Array.from(document.querySelectorAll('#webui .lm')).filter(x => { const r = x.getBoundingClientRect(); return r.width && r.bottom > 0 && r.top < innerHeight; });
  const hopAll = kind => shown().forEach(x => hop(x, kind));
  window.LMPOSE = k => hopAll('lm-' + k);   // app.js asks for a pose: shock (over budget), …
  /* eyes follow the mouse (computers; a phone has no pointer to follow) */
  let lookRaf = 0, lookX = 0, lookY = 0;
  document.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || calm()) return;
    lookX = e.clientX; lookY = e.clientY;
    if (lookRaf) return;
    lookRaf = requestAnimationFrame(() => {
      lookRaf = 0;
      shown().forEach(x => {
        const r = x.getBoundingClientRect(), dx = lookX - (r.left + r.width / 2), dy = lookY - (r.top + r.height * 0.45), d = Math.hypot(dx, dy) || 1, k = Math.min(1, d / 220) * 2.6;
        x.style.setProperty('--lx', (dx / d * k).toFixed(2) + 'px'); x.style.setProperty('--ly', (dy / d * k * 0.8).toFixed(2) + 'px');
      });
    });
  }, { passive: true });
  /* nothing touched for a while: the lemons doze off; any touch wakes them with a start */
  let idleT = 0, dozing = false;
  const wake = () => {
    clearTimeout(idleT); idleT = setTimeout(() => { if (!calm() && document.visibilityState === 'visible') { dozing = true; root.classList.add('lm-doze'); } }, 45000);
    if (dozing) { dozing = false; root.classList.remove('lm-doze'); hopAll('lm-wake'); }
  };
  ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(ev => document.addEventListener(ev, wake, { passive: true, capture: true }));
  document.addEventListener('pointermove', () => { if (dozing) wake(); else if (!idleT) wake(); }, { passive: true });
  wake();
  /* the first visit of a morning (05:00–11:00): a big stretch */
  setTimeout(() => {
    const d = new Date(), hr = d.getHours(), day = d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
    if (hr >= 5 && hr < 11 && store.get('lm.stretch', '') !== day) { store.set('lm.stretch', day); store.set('lm.wave', day); hopAll('lm-stretch'); }
    else if (store.get('lm.wave', '') !== day) { store.set('lm.wave', day); hopAll('lm-hello'); }   // first visit of the day: a wave hello
  }, 1600);


  /* ---------- full-screen picture (a receipt) ---------- */
  function viewImage(src) {
    const box = h('div', { class: 'w-viewer', onclick: () => box.remove() }, h('img', { src, alt: '' }), h('button', { class: 'w-viewer-x', 'aria-label': L('Close'), onclick: () => box.remove() }, svg('x', false, 20)));
    root.appendChild(box);
  }
  /* ---------- confetti (a goal reached) ---------- */
  function confetti() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const cv = h('canvas', { class: 'w-confetti' }); cv.width = innerWidth; cv.height = innerHeight; root.appendChild(cv);
    const g = cv.getContext('2d'), cols = ['#F7D84A', '#F56B99', '#4FD1A1', '#62AEFC', '#A58BFF', '#FF9A73'];
    const ps = Array.from({ length: 120 }, () => ({ x: cv.width / 2 + (Math.random() - .5) * 120, y: cv.height * .35, vx: (Math.random() - .5) * 11, vy: -Math.random() * 12 - 3, r: Math.random() * 6 + 3, c: cols[Math.floor(Math.random() * cols.length)], a: Math.random() * 6, va: (Math.random() - .5) * .4 }));
    let t = 0;
    (function tick() {
      g.clearRect(0, 0, cv.width, cv.height);
      ps.forEach(p => { p.vy += .32; p.x += p.vx; p.y += p.vy; p.vx *= .99; p.a += p.va; g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = p.c; g.globalAlpha = Math.max(0, 1 - t / 140); g.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); g.restore(); });
      if (++t < 140) requestAnimationFrame(tick); else cv.remove();
    })();
  }
  /* ---------- monthly recap: swipeable cards, like the iPhone app ---------- */
  const RECAP = { amber: ['#FAEEDA', '#412402', '#854F0B'], pink: ['#FBEAF0', '#4B1528', '#993556'], teal: ['#E1F5EE', '#04342C', '#0F6E56'], purple: ['#EEEDFE', '#26215C', '#534AB7'], plain: ['#FFF8E1', '#1D1C19', '#75716A'] };
  function showRecap(r) {
    let i = 0;
    const ov = h('div', { class: 'w-recap' });
    const draw = () => {
      const p = r.pages[i], c = RECAP[p.color] || RECAP.plain;
      ov.textContent = '';
      const card = h('div', { class: 'w-recap-card', style: 'background:' + c[0] + ';color:' + c[1] },
        h('div', { class: 'rs', style: 'color:' + c[2], text: p.small || '' }),
        p.title ? h('div', { class: 'rt', text: p.title }) : null,
        p.big ? h('div', { class: 'rb', text: p.big }) : null,
        p.sub ? h('div', { class: 'rsub', style: 'color:' + c[2], text: p.sub }) : null,
        (p.lines || []).length ? h('div', { class: 'rl', style: 'color:' + c[1] }, ...p.lines.map(x => h('div', { text: x }))) : null,
        h('span', { class: 'rlm' }, lemon(p.mood || 'smile', 132)));
      const dots = h('div', { class: 'w-recap-dots' }, ...r.pages.map((_, k) => h('i', { class: k === i ? 'on' : '' })));
      const nav = h('div', { class: 'w-recap-nav' },
        h('button', { class: 'w-btn', text: r.doneTitle || L('Done'), onclick: () => ov.remove() }),
        i > 0 ? h('button', { class: 'w-btn', text: '‹', 'aria-label': 'prev', onclick: () => { i--; draw(); } }) : null,
        i < r.pages.length - 1 ? h('button', { class: 'w-btn g', text: isTh() ? 'ต่อไป' : 'Next', onclick: () => { i++; draw(); } })
          : (p.share ? h('button', { class: 'w-btn g', text: r.shareTitle || L('Share'), onclick: () => shareRecap(r, p, c) }) : null));
      ov.append(dots, card, nav);
    };
    ov.addEventListener('click', ev => { if (ev.target === ov) ov.remove(); });
    draw(); root.appendChild(ov);
  }
  function wrapText(g, text, x, y, maxW, lh) { const words = String(text).split(/(?<=[\s])|(?<=[฀-๿])(?=[เ-ไ])/); let line = ''; words.forEach(wd => { const t = line + wd; if (g.measureText(t).width > maxW && line) { g.fillText(line.trim(), x, y); y += lh; line = wd; } else line = t; }); g.fillText(line.trim(), x, y); return y + lh; }
  // a lemon drawn into a picture has none of the page's styles: hide the poses and the "zz" the page only shows now and then
  // (without this the peeking arms sat over the eyes and the shocked arms by the cheeks)
  const stillSvg = svg => /class="lm[ "]/.test(svg) ? svg.replace(/(<svg[^>]*>)/, '$1<style>.lm-alt,.lm-zz{display:none}</style>') : svg;
  function svgToImage(svg, w, h2) { svg = stillSvg(svg); return new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="' + w + '" height="' + h2 + '" ')); }); }
  async function shareRecap(r, p, c) {
    const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
    g.fillStyle = c[0]; g.fillRect(0, 0, W, H); g.textAlign = 'left'; g.fillStyle = c[2]; g.font = '600 40px system-ui,sans-serif'; g.fillText(p.small || 'Lemoney', 90, 150);
    g.fillStyle = c[1]; g.font = '700 78px system-ui,sans-serif'; let y = wrapText(g, p.title || '', 90, 280, W - 180, 96);
    g.font = '500 54px system-ui,sans-serif'; y += 30; (p.lines || []).forEach(x => { y = wrapText(g, x, 90, y, W - 180, 76); });
    const im = await svgToImage(lemonSVG(p.mood || 'sparkle', lemonOpts()), 360, 318); if (im) g.drawImage(im, W - 450, H - 440, 360, 318);
    g.fillStyle = c[2]; g.font = '600 36px system-ui,sans-serif'; g.fillText('Lemoney', 90, H - 90);
    cv.toBlob(b => shareBlob(b, 'lemoney-recap-' + r.key + '.png'), 'image/png');
  }
  async function shareBlob(blob, name) {
    if (!blob) return;
    const file = new File([blob], name, { type: blob.type });
    try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); return; } } catch (err) { if (err && err.name === 'AbortError') return; }
    const a = h('a', { href: URL.createObjectURL(blob), download: name }); root.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
  }
  /* ---------- a split bill as a picture ---------- */
  async function payPicture(d) {
    // lay it all out first, so the picture is exactly as tall as what is on it (the QR and the footer used to be cut off)
    const W = 1080, pad = 70, items = d.items || [];
    let q = null; if (d.qr && window.qrcode) { try { q = window.qrcode(0, 'M'); q.addData(d.qr, 'Byte'); q.make(); } catch (err) { q = null; } }
    const n = q ? q.getModuleCount() : 0, cell = n ? Math.floor(440 / n) : 0, size = cell * n;
    const yItems = 360, yAfter = yItems + items.length * 70 + (d.more ? 60 : 0);
    const yQr = yAfter + 30, yPp = yQr + size + 24 + 70, yHint = yPp + 52;
    const H = (q ? yHint : yAfter) + 120;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
    g.fillStyle = '#FFFBEA'; g.fillRect(0, 0, W, H);
    // the lemon, with room around it for a hat and the coins beside it
    const LW = 250, LH = Math.round(LW * 160 / 168);
    const im = await svgToImage(lemonSVG('coins', lemonOpts()).replace(/viewBox="[^"]*"/, 'viewBox="-84 -102 168 160"'), LW, LH);
    if (im) g.drawImage(im, W - pad - LW + 20, 30, LW, LH);
    const maxW = W - pad * 2 - LW;
    g.fillStyle = '#1D1C19'; g.font = '700 60px system-ui,sans-serif'; g.fillText(fit(g, d.title || '', maxW), pad, 140);
    g.fillStyle = '#B7791F'; g.font = '700 110px system-ui,sans-serif'; g.fillText(d.total || '', pad, 280);
    let y = yItems; g.font = '500 40px system-ui,sans-serif';
    items.forEach(x => { g.fillStyle = '#1D1C19'; g.textAlign = 'right'; g.fillText(x.a, W - pad, y); const aw = g.measureText(x.a).width;
      g.fillStyle = '#75716A'; g.textAlign = 'left'; g.fillText(fit(g, (x.d ? x.d + '  ' : '') + x.t, W - pad * 2 - aw - 30), pad, y); y += 70; });
    g.textAlign = 'left'; if (d.more) { g.fillStyle = '#75716A'; g.fillText(d.more, pad, y); }
    if (q) {
      const x0 = (W - size) / 2;
      g.fillStyle = '#fff'; g.fillRect(x0 - 24, yQr, size + 48, size + 48); g.fillStyle = '#000';
      for (let r2 = 0; r2 < n; r2++) for (let c2 = 0; c2 < n; c2++) if (q.isDark(r2, c2)) g.fillRect(x0 + c2 * cell, yQr + 24 + r2 * cell, cell, cell);
      g.fillStyle = '#1D1C19'; g.textAlign = 'center'; g.font = '600 38px system-ui,sans-serif'; g.fillText(d.pp || '', W / 2, yPp);
      g.fillStyle = '#75716A'; g.font = '500 32px system-ui,sans-serif'; g.fillText(fit(g, d.hint || '', W - pad * 2), W / 2, yHint);
    }
    g.fillStyle = '#9A958B'; g.textAlign = 'center'; g.font = '500 30px system-ui,sans-serif'; g.fillText(d.foot || 'Lemoney', W / 2, H - 46);
    cv.toBlob(b => shareBlob(b, 'lemoney-pay.png'), 'image/png');
  }
  function fit(g, t, w) { t = String(t); if (g.measureText(t).width <= w) return t; while (t.length > 1 && g.measureText(t + '…').width > w) t = t.slice(0, -1); return t + '…'; }
  /* ---------- a pay link, ready: the share sheet needs a fresh tap (the link took a moment to make), so offer it on a sheet ---------- */
  function shareLinkSheet(d) {
    const th = isTh(), full = (d.text ? d.text + '\n' : '') + d.url;
    const m = modal(th ? 'ลิงก์พร้อมส่งแล้ว' : 'Your link is ready');
    const box = h('input', { class: 'w-note', type: 'text', readonly: 'readonly', value: d.url, 'aria-label': th ? 'ลิงก์' : 'Link', onclick: e => e.target.select() });
    const copy = h('button', { class: 'w-btn g', onclick: async () => {
      try { await navigator.clipboard.writeText(full); showToast(th ? '✓ คัดลอกแล้ว วางในแชตได้เลย' : '✓ Copied. Paste it in a chat.'); }
      catch (err) { box.select(); document.execCommand && document.execCommand('copy'); showToast(th ? '✓ คัดลอกแล้ว' : '✓ Copied'); }
    } }, svg('copy', false, 18), h('span', { text: th ? 'คัดลอก' : 'Copy' }));
    const btns = [copy];
    if (navigator.share) {
      const share = h('button', { class: 'w-btn y', onclick: () => { navigator.share({ text: d.text || '', url: d.url }).then(() => m.close()).catch(() => {}); } }, svg('right', false, 18), h('span', { text: th ? 'ส่ง' : 'Share' }));
      btns.push(share);
    }
    m.body.append(
      h('p', { class: 'w-qrlink-t', text: d.text || '' }), box,
      h('p', { class: 'w-qrlink-s', text: th ? 'ใช้ได้ 30 วัน และลบเองเมื่อจ่ายครบ' : 'Works for 30 days, and is removed once everything is paid.' }),
      h('div', { class: 'w-qrbtns' }, ...btns));
  }
  /* ---------- the monthly report: a clean page, printed (Save as PDF) ---------- */
  function printReport(d) {
    const esc = s => String(s == null ? '' : s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
    const css = 'body{font:13px/1.5 -apple-system,system-ui,"Helvetica Neue",sans-serif;color:#1a1a1a;margin:0;padding:28px 36px}h1{font-size:30px;margin:0 0 2px;border-left:6px solid #34a98a;padding-left:12px}.sub{color:#777;margin:0 0 20px 18px;font-size:12px}.k{display:flex;gap:10px;margin-bottom:22px}.k div{flex:1;background:#f4f4f4;border-radius:12px;padding:10px 14px}.k small{display:block;color:#777;font-size:11px}.k b{font-size:20px}h2{font-size:15px;margin:22px 0 6px}table{width:100%;border-collapse:collapse}td{padding:4px 0;border-bottom:.5px solid #e2e2e2;vertical-align:top}td.a{text-align:right;white-space:nowrap}td.m{color:#777;font-size:12px}td.n{color:#d14540}tr{break-inside:avoid}.f{margin-top:26px;color:#999;text-align:center;font-size:11px}@page{size:A4;margin:12mm}';
    const html = '<!doctype html><meta charset="utf-8"><title>' + esc(d.name || 'report') + '</title><style>' + css + '</style><h1>' + esc(d.title) + '</h1><p class="sub">' + esc(d.sub) + '</p><div class="k">' +
      (d.kpis || []).map(k => '<div><small>' + esc(k[0]) + '</small><b>' + esc(k[1]) + '</b></div>').join('') + '</div>' +
      (d.blocks || []).filter(b => (b.rows || []).length).map(b => '<h2>' + esc(b.head) + '</h2><table>' + b.rows.map(r => '<tr><td style="width:24%">' + esc(r[0]) + '</td><td class="m">' + esc(r[1]) + '</td><td class="a' + (/^[-−]/.test(r[2]) ? ' n' : '') + '">' + esc(r[2]) + '</td></tr>').join('') + '</table>').join('') +
      '<div class="f">' + esc(d.footer) + '</div>';
    const fr = document.createElement('iframe'); fr.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0'; root.appendChild(fr);
    fr.contentDocument.open(); fr.contentDocument.write(html); fr.contentDocument.close();
    setTimeout(() => { try { fr.contentWindow.focus(); fr.contentWindow.print(); } catch (err) { /* ignore */ } setTimeout(() => fr.remove(), 60000); }, 350);
  }

  const TOAST_IC = {
    ok: '<svg viewBox="0 0 20 20" width="20" height="20"><circle cx="10" cy="10" r="10" fill="currentColor"/><path d="M5.6 10.4l3 3 5.8-6.2" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    err: '<svg viewBox="0 0 20 20" width="20" height="20"><circle cx="10" cy="10" r="10" fill="currentColor"/><path d="M6.8 6.8l6.4 6.4M13.2 6.8l-6.4 6.4" stroke="#fff" stroke-width="2" stroke-linecap="round"/></svg>',
    warn: '<svg viewBox="0 0 20 20" width="20" height="20"><circle cx="10" cy="10" r="10" fill="currentColor"/><path d="M10 5.5v5.5" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/><circle cx="10" cy="14.4" r="1.3" fill="#fff"/></svg>'
  };
  // one message at a time, as a pill at the top of the screen (the old bottom toast and the "Sync Complete" pill are gone)
  function showToast(t, undo, mascot, kind) {
    t = String(t == null ? '' : t);
    kind = kind || (/^✓/.test(t) ? 'ok' : /couldn't|can't|didn't|error|failed|wrong|ไม่ได้|ผิดพลาด/i.test(t) ? 'err' : 'warn');
    if (/^✓\s*/.test(t)) t = t.replace(/^✓\s*/, '');
    if (undo) setTimeout(() => hopAll('lm-peek'), 30);   // something was deleted: the lemons cover their eyes, then peek
    else if (kind === 'ok' && /^(✓\s*)?(Saved|บันทึก)/.test(String(t))) setTimeout(() => hopAll(mascot === 'coins' ? 'lm-rich' : 'lm-cheer'), 60);   // saved: arms up (income: the coin held high)
    toastEl.textContent = '';
    toastEl.className = 'w-toast k-' + kind;
    if (mascot) { toastEl.append(lemon(mascot, 30)); toastEl.classList.add('has-lm'); }
    else toastEl.append(h('i', { class: 'ti', html: TOAST_IC[kind] || TOAST_IC.warn }));
    toastEl.append(h('span', { text: t }));
    toastEl.classList.toggle('has-undo', !!undo);
    if (undo) toastEl.append(h('button', { class: 'w-toast-undo', text: undo, onclick: () => { toastEl.classList.remove('show'); clearTimeout(toastT); const c = $c(); if (c && c.undo) c.undo(); } }));
    toastEl.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove('show'), undo ? 6000 : 2000);
  }
  let lastSync = '', syncT;
  const syncEl = h('div', { class: 'w-synced', role: 'status' }, h('i', { html: '' }), h('span'));
  root.appendChild(syncEl);
  function showSynced() {
    syncEl.querySelector('i').innerHTML = '<svg viewBox="0 0 20 20" width="20" height="20"><circle cx="10" cy="10" r="10" fill="currentColor"/><path d="M5.6 10.4l3 3 5.8-6.2" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    syncEl.querySelector('span').textContent = L('Sync Complete');
    syncEl.classList.add('show');
    clearTimeout(syncT); syncT = setTimeout(() => syncEl.classList.remove('show'), 2200);
  }
  function showAlert(a) {
    alertEl.textContent = '';
    const btns = (a.buttons || []).slice();
    const box = h('div', { class: 'w-alert', role: 'alertdialog' }, h('h3', { text: a.title || '' }), a.message ? h('p', { text: a.message }) : null);
    const row = h('div', { class: 'w-alert-btns' + (btns.length > 2 ? ' wcol' : '') });
    btns.forEach(b => row.appendChild(h('button', {
      class: b.style === 'destructive' ? 'bad' : b.style === 'cancel' ? 'cancel' : 'main',
      text: b.title || L('OK'),
      onclick: () => { alertEl.hidden = true; send('alertResult', a.token, b.id); }
    })));
    box.appendChild(row);
    alertEl.appendChild(box); alertEl.hidden = false;
    const first = row.querySelector('.main') || row.lastChild; if (first) first.focus();
  }
  /* ---------- file export / import ---------- */
  function doShare(s) {
    const a = h('a', { href: URL.createObjectURL(new Blob([s.text || ''], { type: 'text/plain;charset=utf-8' })), download: s.name || 'lemoney.txt' });
    document.body.appendChild(a); a.click(); a.remove();
  }
  /* ---------- a credit card statement (PDF): read here with pdf.js, the text goes to app.js line by line ---------- */
  let pdfJs = null;
  // Thai fonts in many bank PDFs draw shifted vowels and tone marks from the private-use area U+F700–F71A: back to the real letters
  const THPUA = '\u0E10\u0E34\u0E35\u0E36\u0E37\u0E48\u0E49\u0E4A\u0E4B\u0E4C\u0E48\u0E49\u0E4A\u0E4B\u0E4C\u0E0D\u0E31\u0E4D\u0E47\u0E48\u0E49\u0E4A\u0E4B\u0E4C\u0E38\u0E39\u0E3A';
  const loadPdfJs = () => pdfJs || (pdfJs = import('./pdf/pdf.min.js').then(m => { m.GlobalWorkerOptions.workerSrc = './pdf/pdf.worker.min.js'; return m; }).catch(e => { pdfJs = null; throw e; }));
  // the page's text as lines: pieces on the same baseline, left to right, with a space where there is a gap
  async function pdfLines(doc) {
    const out = [];
    for (let n = 1; n <= Math.min(doc.numPages, 30); n++) {
      const page = await doc.getPage(n), tc = await page.getTextContent();
      const its = tc.items.filter(it => it.str && it.str.trim() !== '' || (it.str === ' ')).map(it => ({ s: it.str, x: it.transform[4], y: it.transform[5], w: it.width || 0, hgt: Math.abs(it.transform[3]) || 8 }));
      its.sort((a, b) => b.y - a.y || a.x - b.x);
      const rows = [];
      its.forEach(it => { const r = rows.find(r => Math.abs(r.y - it.y) <= Math.max(2, it.hgt * 0.35)); if (r) r.its.push(it); else rows.push({ y: it.y, its: [it] }); });
      rows.sort((a, b) => b.y - a.y).forEach(r => {
        r.its.sort((a, b) => a.x - b.x);
        let line = '', end = null;
        r.its.forEach(it => { if (end !== null && it.x - end > Math.max(1.5, it.hgt * 0.18)) line += ' '; line += it.s; end = it.x + it.w; });
        // a Thai vowel or tone mark comes as its own zero-width piece (kept in order), and สระอำ as nikhahit + sara aa
        line = line.replace(/[\uF700-\uF71A]/g, c => THPUA[c.charCodeAt(0) - 0xF700] || '').replace(/\u0E4D\u0E32/g, '\u0E33').replace(/\u0E4D([\u0E48-\u0E4B])\u0E32/g, '$1\u0E33');
        if (line.trim()) out.push(line.replace(/\s+/g, ' ').trim());
      });
      page.cleanup();
    }
    return out;
  }
  // a password-protected statement (banks often lock it with your birth date or ID number): ask, here only
  function askPdfPassword(name, wrong) {
    return new Promise(res => {
      const th = isTh(), inp = h('input', { type: 'password', autocomplete: 'off', 'aria-label': th ? 'รหัสผ่าน PDF' : 'PDF password' });
      const done = v => { ov.remove(); res(v); };
      const ov = h('div', { class: 'w-pw', role: 'dialog', 'aria-modal': 'true' }, h('form', { class: 'c', onsubmit: e => { e.preventDefault(); if (inp.value) done(inp.value); } },
        h('b', { text: th ? 'ไฟล์นี้ล็อกรหัสไว้' : 'This file has a password' }),
        h('p', { text: wrong ? (th ? 'รหัสไม่ถูก ลองอีกครั้ง' : 'That password didn’t work. Try again.') : (th ? 'ธนาคารมักใช้วันเกิดหรือเลขบัตรประชาชน รหัสใช้เปิดไฟล์ในเครื่องนี้เท่านั้น ไม่ถูกเก็บหรือส่งไปไหน' : 'Banks often use your birth date or ID number. It only opens the file on this device; it is not kept or sent anywhere.') }),
        inp, h('div', { class: 'b' }, h('button', { type: 'button', class: 'ghost', text: th ? 'ยกเลิก' : 'Cancel', onclick: () => done(null) }), h('button', { type: 'submit', text: th ? 'เปิด' : 'Open' }))));
      if (wrong) ov.classList.add('bad');
      root.appendChild(ov); setTimeout(() => inp.focus(), 50);
    });
  }
  function readStatement(cardId) {
    loadPdfJs().catch(() => {});
    const inp = h('input', { type: 'file', accept: 'application/pdf,.pdf', style: 'position:fixed;left:-999px' });
    inp.addEventListener('change', async () => {
      const f = inp.files && inp.files[0]; inp.remove();
      if (!f) return;
      const th = isTh();
      const ov = h('div', { class: 'w-slipbusy', role: 'status' }, h('div', { class: 'c' }, lemon('wonder', 110), h('div', { class: 't', text: th ? 'กำลังอ่าน statement…' : 'Reading the statement…' }),
        h('div', { class: 's', text: th ? 'อ่านในเครื่องนี้ ไฟล์ไม่ถูกส่งไปไหน' : 'Read on this device. The file goes nowhere.' })));
      let doc = null;
      try {
        const pdf = await loadPdfJs(), data = new Uint8Array(await f.arrayBuffer());
        let pw = '', wrong = false;
        for (;;) {
          try { root.appendChild(ov); doc = await pdf.getDocument({ data: data.slice(), password: pw || undefined, isEvalSupported: false }).promise; break; }
          catch (e) {
            ov.remove();
            if (e && e.name === 'PasswordException') { pw = await askPdfPassword(f.name, wrong); if (pw === null) return; wrong = true; continue; }
            throw e;
          }
        }
        const lines = await pdfLines(doc);
        ov.remove();
        const c = $c(); if (c && c.stmt) c.stmt(cardId, lines, f.name);
      } catch (err) { ov.remove(); showToast(th ? 'เปิดไฟล์นี้ไม่ได้ ต้องเป็น PDF statement จากธนาคาร' : 'Couldn’t open this file. It needs to be the PDF statement from your bank.', null, null, 'err'); }
      finally { if (doc) doc.destroy(); }
    });
    root.appendChild(inp); inp.click();
  }
  /* the statement's items to check before they go onto the card: tick or untick, change a category */
  function stmtReview(d) {
    const th = isTh(), T = (t, e) => th ? t : e;
    const B = v => '฿' + Number(v).toLocaleString('en-US', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 });
    const dS = new Intl.DateTimeFormat(th ? 'th-TH-u-ca-gregory' : 'en-GB', { day: 'numeric', month: 'short' });
    const dF = new Intl.DateTimeFormat(th ? 'th-TH-u-ca-gregory' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    const dOf = k => new Date(k + 'T00:00:00');
    const sel = d.items.map(it => ({ on: it.on, cat: it.cat }));
    let showAll = false;
    const wrap = h('div', { class: 'w-imp', role: 'dialog', 'aria-modal': 'true', 'aria-label': T('ตรวจก่อนนำเข้า', 'Review import') });
    const close = () => { wrap.classList.add('out'); setTimeout(() => wrap.remove(), 220); if (window.LMSTMT) window.LMSTMT.cancel(); };
    const body = h('div', { class: 'w-imp-body' });
    const catIcon = n => { const c = d.cats.find(x => x.name === n); return c && c.icon && !window.LMSYM ? c.icon + ' ' : ''; };
    function draw() {
      const keep = body.scrollTop; body.textContent = '';
      const on = d.items.filter((it, i) => sel[i].on), spend = on.filter(it => it.kind === 'exp').reduce((a, it) => a + it.amount, 0), back = on.filter(it => it.kind === 'credit').reduce((a, it) => a + it.amount, 0);
      const dups = d.items.filter(it => it.dup).length;
      body.appendChild(h('div', { class: 'w-imp-hero' },
        h('span', { class: 'f', text: '💳 ' + d.card + ' · ' + (d.name || 'PDF') }),
        h('b', { class: 'n', text: on.length + T(' รายการ', on.length === 1 ? ' item' : ' items') }),
        h('span', { class: 'dt', text: (d.from ? dF.format(dOf(d.from)) + (d.to !== d.from ? ' – ' + dF.format(dOf(d.to)) : '') : '') + (dups ? T(' · มีในแอปแล้ว ' + dups, ' · ' + dups + ' already here') : '') }),
        h('div', { class: 'kp' }, h('div', null, h('small', { text: T('ใช้จ่าย', 'Spending') }), h('b', { text: B(spend) })),
          h('div', null, h('small', { text: T('คืนเงิน', 'Refunds') }), h('b', { text: B(back) })),
          h('div', null, h('small', { text: T('ชำระบัตร', 'Payments') }), h('b', { text: d.pays ? B(d.paySum) : '—' })))));
      const lc = h('div', { class: 'w-imp-card' });
      const idx = d.items.map((it, i) => i), shown = showAll ? idx : idx.slice(0, 30);
      shown.forEach(i => {
        const it = d.items[i], s = sel[i], credit = it.kind === 'credit';
        const tick = h('button', { class: 'tk' + (s.on ? ' on' : ''), role: 'checkbox', 'aria-checked': String(s.on), 'aria-label': it.desc, onclick: () => { s.on = !s.on; draw(); } }, s.on ? svg('check', false, 14) : null);
        const row = h('div', { class: 'tr st' + (s.on ? '' : ' old') }, tick,
          h('span', { class: 'm' }, h('b', { text: it.desc }), h('small', { text: dS.format(dOf(it.date)) + (it.dup ? T(' · มีในแอปแล้ว', ' · already here') : '') + (credit ? T(' · คืนเงิน', ' · refund') : '') })),
          h('span', { class: 'a' + (credit ? ' inc' : ''), text: (credit ? '+' : '−') + B(it.amount) }));
        lc.appendChild(row);
        if (!credit && s.on) {
          const pick = h('select', { class: 'w-imp-sel sm', 'aria-label': T('หมวด', 'Category') });
          [['', T('ไม่มีหมวด', 'No category')]].concat(d.cats.map(c => [c.name, catIcon(c.name) + c.name])).forEach(([v, t]) => pick.appendChild(h('option', { value: v, text: t })));
          pick.value = s.cat || ''; pick.addEventListener('change', () => { s.cat = pick.value; });
          lc.appendChild(h('div', { class: 'stc' }, pick));
        }
      });
      if (d.items.length > 30) lc.appendChild(h('button', { class: 'imp-more', text: showAll ? T('ย่อ', 'Show less') : T('ดูทั้งหมด ' + d.items.length + ' รายการ', 'See all ' + d.items.length), onclick: () => { showAll = !showAll; draw(); } }));
      const allOn = d.items.every((it, i) => sel[i].on);
      body.append(h('h3', null, h('span', { text: T('รายการ', 'Items') }), h('button', { class: 'w-imp-all', text: allOn ? T('ไม่เลือกทั้งหมด', 'Select none') : T('เลือกทั้งหมด', 'Select all'), onclick: () => { sel.forEach(s => { s.on = !allOn; }); draw(); } })), lc,
        h('p', { class: 'w-imp-note', text: T('รายการที่เลือกจะลงเป็นรายจ่ายบนบัตรนี้ (เงินคืนลงเป็นรายรับ) ส่วนรายการชำระบัตรไม่ถูกนำเข้า ถ้ายังไม่ได้บันทึกการจ่ายบัตร กด "จ่ายบัตรนี้" ทีหลังได้',
          'Ticked items go onto this card as spending (refunds as income). Card payments are left out; record yours with "Pay this card".') }));
      const go = h('button', { class: 'w-imp-go', text: on.length ? T('เพิ่ม ' + on.length + ' รายการลงบัตร', 'Add ' + on.length + (on.length === 1 ? ' item' : ' items') + ' to the card') : T('ยังไม่ได้เลือกรายการ', 'Nothing ticked'), onclick: () => {
        if (!on.length || !window.LMSTMT) return;
        window.LMSTMT.commit(d.items.map((it, i) => ({ i, cat: sel[i].cat })).filter(p => sel[p.i].on)); wrap.classList.add('out'); setTimeout(() => wrap.remove(), 220);
      } });
      if (!on.length) go.disabled = true;
      body.append(go, h('button', { class: 'w-imp-cancel', text: T('ยกเลิก', 'Cancel'), onclick: close }));
      body.scrollTop = keep;
    }
    wrap.append(h('div', { class: 'w-imp-top' }, h('button', { class: 'w-ib', 'aria-label': T('ปิด', 'Close'), onclick: close }, svg('x', false, 20)), h('h2', { text: T('ตรวจก่อนนำเข้า', 'Review import') }), h('span', { class: 'sp' })), body);
    draw();
    root.appendChild(wrap);
    wrap.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    setTimeout(() => { const b = wrap.querySelector('.w-ib'); if (b) b.focus(); }, 50);
  }
  /* ---------- review page for a Meowjot (เหมียวจด) import: nothing is saved until Import is tapped ---------- */
  function meowReview(d) {
    const th = isTh(), T = (t, e) => th ? t : e;
    const B = v => '฿' + Math.round(v).toLocaleString('en-US');
    const dF = new Intl.DateTimeFormat(th ? 'th-TH-u-ca-gregory' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    const dS = new Intl.DateTimeFormat(th ? 'th-TH-u-ca-gregory' : 'en-GB', { day: 'numeric', month: 'short' });
    const dOf = k => new Date(k + 'T00:00:00');
    const findC = (mode, n) => (d.choices[mode] || []).find(c => c.name === n);
    const icOf = (mode, n) => { const c = findC(mode, n); return c && c.icon && !window.LMSYM ? c.icon + ' ' : ''; };
    const opts = { acc: {}, cat: {}, noCat: {}, ptransfer: 'expense', open: {} };
    d.accounts.forEach(a => { opts.acc[a.name] = a.exists ? a.name : ''; });
    d.cats.forEach(c => { opts.cat[c.mode + ':' + c.name] = c.match || ''; });
    ['expense', 'income'].forEach(m => { opts.noCat[m] = findC(m, 'Other') ? 'Other' : ''; });
    let showAll = false;
    const wrap = h('div', { class: 'w-imp', role: 'dialog', 'aria-modal': 'true', 'aria-label': T('ตรวจก่อนนำเข้า', 'Review import') });
    const close = () => { wrap.classList.add('out'); setTimeout(() => wrap.remove(), 220); if (window.LMMEOW) window.LMMEOW.cancel(); };
    const pill = (value, list, onchange, label) => {
      const sel = h('select', { class: 'w-imp-sel', 'aria-label': label || '' });
      list.forEach(([v, t]) => sel.appendChild(h('option', { value: v, text: t })));
      sel.value = value; sel.addEventListener('change', () => { onchange(sel.value); draw(); }); return sel;
    };
    const catLabel = (mode, n) => n ? icOf(mode, n) + n : T('ไม่มีหมวด', 'No category');
    const finalCat = it => {
      if (it.kind === 'ptransfer') return 'Transfers';
      if (it.kind === 'transfer') return T('โอนระหว่างบัญชี', 'Transfer');
      if (!it.cat) return opts.noCat[it.kind] || '';
      return opts.cat[it.kind + ':' + it.cat] || it.cat;
    };
    const body = h('div', { class: 'w-imp-body' });
    function draw() {
      const keep = body.scrollTop; body.textContent = '';
      const counted = d.items.filter(it => !(it.kind === 'ptransfer' && opts.ptransfer === 'skip'));
      const nNew = counted.filter(it => it.isNew).length;
      // summary
      body.appendChild(h('div', { class: 'w-imp-hero' },
        h('span', { class: 'f', text: '🐱 ' + T('ไฟล์จากเหมียวจด', 'From Meowjot') + ' · ' + (d.name || '') }),
        h('b', { class: 'n', text: counted.length + T(' รายการ', counted.length === 1 ? ' entry' : ' entries') }),
        h('span', { class: 'dt', text: (d.from ? dF.format(dOf(d.from)) + (d.to !== d.from ? ' – ' + dF.format(dOf(d.to)) : '') : '') + ' · ' +
          (nNew === counted.length ? T('ใหม่ทั้งหมด', 'all new') : nNew ? T('ใหม่ ' + nNew + ' รายการ', nNew + ' new') : T('นำเข้าครบแล้ว', 'already imported')) }),
        h('div', { class: 'kp' }, h('div', null, h('small', { text: T('รายรับ', 'Income') }), h('b', { text: B(d.inc) })),
          h('div', null, h('small', { text: T('รายจ่าย', 'Spent') }), h('b', { text: B(d.exp) })),
          h('div', null, h('small', { text: T('โอนออก', 'Transfers') }), h('b', { text: B(d.tr) })))));
      // accounts
      const accCard = h('div', { class: 'w-imp-card' });
      d.accounts.forEach(a => {
        const target = opts.acc[a.name], isNew = !target;
        accCard.appendChild(h('div', { class: 'ar' }, isCash(a.name) ? cashAv('lt', 16) : h('span', { class: 'lt', text: initialOf(a.name) }),
          h('span', { class: 'm' }, h('b', null, a.name, isNew ? h('span', { class: 'new', text: T('ใหม่', 'New') }) : null), h('small', { text: a.count + T(' รายการ', ' entries') })),
          pill(target, [['', T('สร้างใหม่', 'Add as new')]].concat(d.existingAccounts.map(n => [n, (n === a.name ? '' : T('รวมกับ ', 'Merge into ')) + n])), v => { opts.acc[a.name] = v; }, a.name)));
        if (isNew) {
          const inp = h('input', { type: 'text', inputmode: 'decimal', placeholder: '0', value: opts.open[a.name] || '', 'aria-label': T('ยอดเงินตั้งต้น ', 'Starting balance ') + a.name });
          inp.addEventListener('input', () => { opts.open[a.name] = String(inp.value).replace(/[^\d.\-]/g, ''); });
          accCard.appendChild(h('label', { class: 'w-imp-in' }, h('span', { text: d.from ? T('ยอดเงินก่อน ', 'Balance before ') + dS.format(dOf(d.from)) : T('ยอดเงินตั้งต้น', 'Starting balance') }), h('i', { text: '฿' }), inp));
        }
      });
      body.append(h('h3', null, h('span', { text: T('บัญชี', 'Accounts') }), h('small', { text: T('ใส่ยอดเงินตั้งต้นได้เลย', 'Add a starting balance') })), accCard,
        h('p', { class: 'w-imp-note', text: T('ยอดคงเหลือ = ยอดตั้งต้น + รายการในไฟล์ เพราะไฟล์เหมียวจดไม่มียอดเงินในบัญชี', 'Balance = starting balance + the entries, since Meowjot files have no account balances.') }));
      // categories
      const rows = d.cats.slice().sort((x, y) => y.count - x.count);
      if (rows.length || d.noCat.expense || d.noCat.income) {
        const cc = h('div', { class: 'w-imp-card' });
        rows.forEach(c => {
          const k = c.mode + ':' + c.name;
          const list = [['', T('+ เพิ่มเป็นหมวดใหม่', '+ Add as new')]].concat(d.choices[c.mode].map(x => [x.name, (x.icon && !window.LMSYM ? x.icon + ' ' : '') + x.name]));
          if (c.match) list.shift();
          cc.appendChild(h('div', { class: 'cm' }, h('span', { class: 'from' }, (c.icon && !window.LMSYM ? c.icon + ' ' : icOf(c.mode, c.match)) + c.name, h('small', { text: (c.mode === 'income' ? T('รายรับ · ', 'Income · ') : '') + c.count })),
            h('span', { class: 'arr', text: '→' }), pill(opts.cat[k], list, v => { opts.cat[k] = v; }, c.name)));
        });
        ['expense', 'income'].forEach(m => { if (!d.noCat[m]) return;
          cc.appendChild(h('div', { class: 'cm' }, h('span', { class: 'from muted' }, T('ไม่มีหมวด', 'No category') + (m === 'income' ? T(' (รายรับ)', ' (income)') : ''), h('small', { text: String(d.noCat[m]) })),
            h('span', { class: 'arr', text: '→' }), pill(opts.noCat[m], [['', T('ไม่ใส่หมวด', 'Leave empty')]].concat(d.choices[m].map(x => [x.name, (x.icon && !window.LMSYM ? x.icon + ' ' : '') + x.name])), v => { opts.noCat[m] = v; }))); });
        body.append(h('h3', null, h('span', { text: T('หมวดหมู่', 'Categories') }), h('small', { text: T('เหมียวจด → Lemoney', 'Meowjot → Lemoney') })), cc);
      }
      // transfers to other people
      if (d.ptr.count) {
        const seg = h('div', { class: 'w-imp-seg', role: 'radiogroup' });
        [['expense', T('นับเป็นรายจ่าย', 'Count as spending')], ['skip', T('ไม่ต้องนำเข้า', "Don't import")]].forEach(([v, t]) =>
          seg.appendChild(h('button', { class: opts.ptransfer === v ? 'on' : '', role: 'radio', 'aria-checked': String(opts.ptransfer === v), text: t, onclick: () => { opts.ptransfer = v; draw(); } })));
        const ex = d.ptr.example;
        body.append(h('h3', null, h('span', { text: T('การโอนให้คนอื่น', 'Transfers to people') }), h('small', { text: d.ptr.count + T(' รายการ · ', ' · ') + B(d.ptr.sum) })),
          h('div', { class: 'w-imp-card pad' }, seg, h('p', { class: 'w-imp-note in', text: (ex ? T('เช่น โอนให้ ' + (ex.receiver || ex.note) + ' ' + B(ex.amount) + ' ', 'e.g. ' + B(ex.amount) + ' to ' + (ex.receiver || ex.note) + '. ') : '') +
            T('ถ้าเป็นการโอนเข้าบัญชีตัวเอง เลือก "ไม่ต้องนำเข้า" แล้วค่อยบันทึกเป็นการโอนทีหลัง', 'If it went to your own account, choose "Don\'t import" and add it later as a transfer.') })));
      }
      // entries
      const lc = h('div', { class: 'w-imp-card' });
      const shown = showAll ? counted : counted.slice(0, 5);
      shown.forEach(it => {
        const cat = finalCat(it), mode = it.kind === 'income' ? 'income' : 'expense';
        lc.appendChild(h('div', { class: 'tr' + (it.isNew ? '' : ' old') }, (v => { const t = window.LMICON ? window.LMICON(v) : v; return isSym(t) ? icTile(t, 'ti', '', 18) : h('span', { class: 'ti', text: v }); })((findC(mode, cat) || {}).icon || (it.kind === 'ptransfer' ? '🔁' : it.kind === 'transfer' ? '⇄' : (MJI[cat] || '🏷️'))),
          h('span', { class: 'm' }, h('b', { text: it.note || cat || T('ไม่มีชื่อ', 'No name') }), h('small', { text: dS.format(dOf(it.date)) + ' · ' + (cat || T('ไม่มีหมวด', 'No category')) + (it.isNew ? '' : T(' · มีแล้ว', ' · already here')) })),
          h('span', { class: 'a' + (it.kind === 'income' ? ' inc' : ''), text: (it.kind === 'income' ? '+' : it.kind === 'transfer' ? '' : '−') + B(it.amount) })));
      });
      if (counted.length > 5) lc.appendChild(h('button', { class: 'imp-more', text: showAll ? T('ย่อ', 'Show less') : T('ดูทั้งหมด ' + counted.length + ' รายการ', 'See all ' + counted.length), onclick: () => { showAll = !showAll; draw(); } }));
      body.append(h('h3', null, h('span', { text: T('รายการ', 'Entries') }), h('small', { text: T('ชื่อร้าน/ผู้รับ อยู่ในโน้ต', 'Shop or receiver goes in the note') })), lc);
      // actions
      const go = h('button', { class: 'w-imp-go', text: nNew ? T('นำเข้า ' + nNew + ' รายการ', 'Import ' + nNew + (nNew === 1 ? ' entry' : ' entries')) : T('ไม่มีรายการใหม่', 'Nothing new to import'), onclick: () => {
        if (!nNew || !window.LMMEOW) return;
        const o = JSON.parse(JSON.stringify(opts)); Object.keys(o.open).forEach(k => { o.open[k] = Number(o.open[k]) || 0; });
        window.LMMEOW.commit(o); wrap.classList.add('out'); setTimeout(() => wrap.remove(), 220);
      } });
      if (!nNew) go.disabled = true;
      body.append(go, h('button', { class: 'w-imp-cancel', text: T('ยกเลิก', 'Cancel'), onclick: close }));
      body.scrollTop = keep;
    }
    const MJI = { 'Transport & car': '🚗', 'Necessities': '🧴', 'Home & utilities': '🏠', 'Transfers': '🔁' };
    wrap.append(h('div', { class: 'w-imp-top' }, h('button', { class: 'w-ib', 'aria-label': T('ปิด', 'Close'), onclick: close }, svg('x', false, 20)), h('h2', { text: T('ตรวจก่อนนำเข้า', 'Review import') }), h('span', { class: 'sp' })), body);
    draw();
    root.appendChild(wrap);
    wrap.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    setTimeout(() => { const b = wrap.querySelector('.w-ib'); if (b) b.focus(); }, 50);
  }
  function doPick() {
    const inp = h('input', { type: 'file', accept: '.json,.csv,application/json,text/csv,text/plain', style: 'position:fixed;left:-999px' });
    inp.addEventListener('change', () => {
      const f = inp.files && inp.files[0]; inp.remove();
      if (!f) return;
      const r = new FileReader();
      r.onload = () => { const c = $c(); if (c && c.imported) c.imported(f.name, String(r.result || '')); };
      r.readAsText(f);
    });
    document.body.appendChild(inp); inp.click();
  }
  /* ---------- pick a photo: square 256 for the profile, 4:3 720×540 for a goal ---------- */
  /* ---------- read a bank slip (on this device: slip.js + ocr/) ---------- */
  let slipJs = null;
  const loadSlipJs = () => slipJs || (slipJs = new Promise((res, rej) => {
    if (window.LMSLIP) return res();
    const s = document.createElement('script'); s.src = 'slip.js'; s.onload = () => res(); s.onerror = () => { slipJs = null; rej(new Error('load')); };
    document.head.appendChild(s);
  }));
  function readSlip() {
    loadSlipJs().then(() => window.LMSLIP.warm()).catch(() => {});      // start loading while the photo is being picked
    const inp = h('input', { type: 'file', accept: 'image/*', style: 'position:fixed;left:-999px' });
    inp.addEventListener('change', async () => {
      const f = inp.files && inp.files[0]; inp.remove();
      if (!f) return;
      let gone = false;
      const msg = h('div', { class: 't', text: L('Reading the slip…') }), bar = h('i');
      const ov = h('div', { class: 'w-slipbusy', role: 'status' }, h('div', { class: 'c' }, lemon('wonder', 110), msg, h('div', { class: 'bar' }, bar),
        h('div', { class: 's', text: L('Read on this phone. The photo is attached to the entry.') }),
        h('button', { class: 'w-btn', text: L('Cancel'), onclick: () => { gone = true; ov.remove(); } })));
      root.appendChild(ov);
      const data = await photoData(f);   // the photo goes with the entry: a slip is read and attached, anything else is attached
      try {
        await loadSlipJs();
        const lines = await window.LMSLIP.read(f, (p, phase) => {
          msg.textContent = L(phase === 'load' ? 'Getting the slip reader ready (first time only)…' : 'Reading the slip…');
          bar.style.width = Math.round(p * 100) + '%';
        });
        if (gone) return;
        ov.remove();
        const c = $c(); if (c && c.slip) c.slip(lines, true, data);
      } catch (err) {
        if (gone) return;
        ov.remove();
        const c = $c(); if (data && err && err.message === 'image' && c && c.slip) { c.slip([], true, data); return; }
        showToast(L(err && err.message === 'image' ? "Couldn't read this image" : 'Couldn’t load the slip reader. Check the internet and try again.'), null, null, 'err');
      }
    });
    root.appendChild(inp); inp.click();
  }
  function shrinkReceipt(img) {   // a receipt or slip photo, kept whole, shrunk to about 100 KB
    let side = 1280, q = 0.7, out = '';
    for (let i = 0; i < 6; i++) {
      const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight)), c2 = document.createElement('canvas');
      c2.width = Math.round(img.naturalWidth * k); c2.height = Math.round(img.naturalHeight * k);
      const g2 = c2.getContext('2d'); g2.imageSmoothingQuality = 'high'; g2.drawImage(img, 0, 0, c2.width, c2.height);
      out = c2.toDataURL('image/jpeg', q);
      if (out.length * 0.75 < 110000) break;
      side = Math.round(side * 0.82); q = Math.max(0.5, q - 0.05);
    }
    return out;
  }
  const photoData = f => new Promise(res => { const u = URL.createObjectURL(f), im = new Image(); im.onload = () => { let d = ''; try { d = shrinkReceipt(im); } catch (e) { d = ''; } URL.revokeObjectURL(u); res(d); }; im.onerror = () => { URL.revokeObjectURL(u); res(''); }; im.src = u; });
  function doPhoto(n) {
    const receipt = Number(n) === 3, logo = Number(n) === 128;
    const wide = Number(n) > 1 && !logo;
    const W = wide ? 720 : 256, H = wide ? 540 : 256;
    const inp = h('input', { type: 'file', accept: 'image/*', style: 'position:fixed;left:-999px' });
    inp.addEventListener('change', () => {
      const f = inp.files && inp.files[0]; inp.remove();
      if (!f) return;
      const url = URL.createObjectURL(f);
      const img = new Image();
      img.onload = () => {
        if (receipt) {      // kept whole, shrunk to about 100 KB
          const out = shrinkReceipt(img);
          URL.revokeObjectURL(url);
          const c = $c(); if (c && c.receipt) c.receipt(out);   // the entry's receipt, never the profile photo
          return;
        }
        if (logo) {      // a square PNG: the logo kept whole, centred, on its own corner colour, so it fills the round tile with no white frame
          const S = 192, k = Math.min(S / img.naturalWidth, S / img.naturalHeight), w = Math.max(1, Math.round(img.naturalWidth * k)), hh = Math.max(1, Math.round(img.naturalHeight * k));
          const c3 = document.createElement('canvas'); c3.width = S; c3.height = S;
          const g3 = c3.getContext('2d'); g3.imageSmoothingQuality = 'high';
          let bg = '#ffffff';
          try {      // the colour in the picture's corner (opaque only); transparent corners stay white
            const pr = document.createElement('canvas'); pr.width = 1; pr.height = 1;
            const pg = pr.getContext('2d'); pg.drawImage(img, 0, 0, 1, 1);
            const d = pg.getImageData(0, 0, 1, 1).data;
            if (d[3] > 240) bg = 'rgb(' + d[0] + ',' + d[1] + ',' + d[2] + ')';
          } catch (e) { /* keep white */ }
          g3.fillStyle = bg; g3.fillRect(0, 0, S, S);
          g3.drawImage(img, Math.round((S - w) / 2), Math.round((S - hh) / 2), w, hh);
          URL.revokeObjectURL(url);
          const c = $c(); if (c && c.photo) c.photo(c3.toDataURL('image/png'));
          return;
        }
        const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
        const s = Math.max(W / img.naturalWidth, H / img.naturalHeight);
        const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
        const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high';
        g.drawImage(img, (W - dw) / 2, (H - dh) / 2, dw, dh);
        URL.revokeObjectURL(url);
        const c = $c(); if (c && c.photo) c.photo(cv.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => { URL.revokeObjectURL(url); showToast(isTh() ? 'เปิดรูปนี้ไม่ได้' : "Couldn't open that image"); };
      img.src = url;
    });
    document.body.appendChild(inp); inp.click();
  }
  async function doGoogle(g) {
    const c = $c(); const fb = g && g.fb;
    try {
      if (!fb || !fb.signInGooglePopup) throw new Error('unavailable');
      await fb.signInGooglePopup();
      c.googleResult('__done__', '');
    } catch (e) {
      const code = String((e && e.code) || (e && e.message) || e);
      c.googleResult(null, /popup-closed|cancelled-popup|cancel/.test(code) ? 'cancel' : code.replace('auth/', ''));
    }
  }

  /* ---------- Add page ---------- */
  const entryEl = { amount: null };
  const entryUi = { catMore: false };

  /* ---------- Home (web only): a dashboard drawn from window.LMDATA (app.js) ---------- */
  let homeOn = true, backHome = false, lastModel = null, curHome = false, spPage = 0;
  window.LMWEBHOME = true;
  let calOpen = false, calYM = '', calSel = '';      // the week strip opened into a month calendar: which month, which day is picked
  // the app's version at the foot of Home: the cache the service worker keeps (money-app-v240) names the version running now
  let appVer = '';
  function verEl() {
    const el = h('div', { class: 'w-ver', text: appVer ? 'Lemoney ' + appVer : '' });
    if (!appVer && window.caches) caches.keys().then(ks => {
      const v = ks.map(k => (/^money-app-(v\d+)$/.exec(k) || [])[1]).filter(Boolean).sort((a, b) => b.slice(1) - a.slice(1))[0];
      if (v) { appVer = v; el.textContent = 'Lemoney ' + v; }
    }).catch(() => {});
    return el;
  }
  function goTab(page) { homeOn = false; backHome = false; window.LMWEBHOME = false; act(page); if (lastModel && lastModel.page === page) apply(lastModel); }
  function showHome() { homeOn = true; backHome = false; window.LMWEBHOME = true; if (lastModel && lastModel.page !== 'entry') act('entry'); else if (lastModel) apply(lastModel); }
  const MOOD = { good: ['#7ED9A6', 'M10 19 Q15 23 20 19'], ok: ['#FF8A4C', 'M11 20 H19'], over: ['#F6A6C8', 'M10 21 Q15 17 20 21'] };
  const ymdOf = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const STAR = '<svg viewBox="0 0 30 30" width="30" height="30" aria-hidden="true"><circle cx="15" cy="15" r="14" fill="#F7D24A"/><path d="M15 7.5l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7z" fill="#fff"/></svg>';
  const faceSVG = mood => mood
    ? '<svg viewBox="0 0 30 30" width="30" height="30" aria-hidden="true"><circle cx="15" cy="15" r="14" fill="' + MOOD[mood][0] + '"/><circle cx="11" cy="13" r="1.8" fill="#1B1B1F"/><circle cx="19" cy="13" r="1.8" fill="#1B1B1F"/><path d="' + MOOD[mood][1] + '" fill="none" stroke="#1B1B1F" stroke-width="1.8" stroke-linecap="round"/></svg>'
    : '<svg viewBox="0 0 30 30" width="30" height="30" aria-hidden="true"><circle cx="15" cy="15" r="14" fill="none" style="stroke:var(--line2)" stroke-width="1.5" stroke-dasharray="3 3"/></svg>';
  function renderHome() {
    main.textContent = '';
    const D = typeof window.LMDATA === 'function' ? window.LMDATA() : null;
    if (!D) return;
    const th = isTh(), B = v => D.baht(Math.round(v)), today = D.today;
    const short = v => v >= 10000 && !window.LMHIDE ? '฿' + Math.round(v / 1000) + 'k' : B(v);
    // byDay = everyday spending only; bills, subscriptions and the Fixed category group go to fixDay, so a bill day doesn't look like a splurge
    const byDay = {}, fixDay = {};
    D.tx.forEach(t => { if (t.type !== 'expense') return; const a = Number(t.amount) || 0, f = Math.min(a, Number(t.fx) || 0);
      if (a - f > 0) byDay[t.date] = (byDay[t.date] || 0) + a - f; if (f > 0) fixDay[t.date] = (fixDay[t.date] || 0) + f; });
    const allDay = k => (byDay[k] || 0) + (fixDay[k] || 0);
    const now = new Date(); now.setHours(0, 0, 0, 0);
    // this month = the current month cycle (from payday, if one is set in the budget)
    const cyc = typeof window.LMCYCLE === 'function' ? window.LMCYCLE() : { s: today.slice(0, 8) + '01', e: ymdOf(new Date(now.getFullYear(), now.getMonth() + 1, 0)) };
    const cycS = new Date(cyc.s + 'T00:00:00'), dim = Math.round((new Date(cyc.e + 'T00:00:00') - cycS) / 864e5) + 1;
    const inCyc = o => Object.keys(o).filter(k => k >= cyc.s && k <= cyc.e).reduce((a, k) => a + o[k], 0);
    const fixPaid = inCyc(fixDay), monthSpent = inCyc(byDay) + fixPaid;
    // the month's fixed costs: what the bills list expects, or what was really paid if that is more
    const fixMonth = Math.max(Number(D.fixedPlan) || 0, fixPaid);
    const dayBudget = D.budget > 0 ? Math.max(0, D.budget - fixMonth) / dim : 0;
    // a normal day: the everyday budget per day, or else the average spending day of the last 30 days
    let ref = dayBudget;
    if (!ref) { let sum = 0, n = 0; for (let i = 1; i <= 30; i++) { const d = new Date(now); d.setDate(d.getDate() - i); const v = byDay[ymdOf(d)]; if (v) { sum += v; n++; } } ref = n ? sum / n : 0; }
    const start = new Date(now); start.setDate(now.getDate() - ((now.getDay() - D.weekStart + 7) % 7));
    const days = []; let weekSpent = 0;
    for (let i = 0; i < 7; i++) {
      const d = new Date(start); d.setDate(start.getDate() + i);
      const k = ymdOf(d), v = byDay[k] || 0;
      if (k <= today) weekSpent += v;
      days.push({ d, k, v, fut: k > today, today: k === today });
    }
    const todaySpent = byDay[today] || 0, weekBudget = D.weekBudget > 0 ? D.weekBudget : dayBudget * 7, left = weekBudget - weekSpent;
    // what is left for today: the rest of the week's budget shared evenly over the days left (today included), minus what today already took
    const daysLeft = days.filter(x => x.k >= today).length;
    const todayLeft = weekBudget > 0 && daysLeft ? (weekBudget - (weekSpent - todaySpent)) / daysLeft - todaySpent : null;

    // greeting with the two numbers that matter
    const hr = new Date().getHours();
    const hi = th ? (hr < 12 ? 'อรุณสวัสดิ์' : hr < 18 ? 'สวัสดีตอนบ่าย' : 'สวัสดีตอนเย็น') : (hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening');
    const first = String(D.name || '').trim().split(/\s+/)[0];
    const hl = (t, c) => h('span', { class: 'hl ' + c, text: t });
    const g = h('h2', { class: 'w-home-hi' }, hi + (first ? ' ' + first : '') + '!');
    // payday (or month end) countdown, and what can still go out each day until then
    const FC = typeof window.LMFORECAST === 'function' ? window.LMFORECAST() : null;
    let cdEl = null;
    // only in the last 7 days of the month (or before payday)
    const cdN = FC ? (FC.payday ? FC.toNext : FC.toNext - 1) : 99;
    if (FC && cdN <= 7) {
      const n = cdN;
      const when = FC.payday ? (n <= 1 ? (th ? 'พรุ่งนี้เงินเดือนออก' : 'Payday tomorrow') : th ? 'อีก ' + n + ' วันเงินเดือนออก' : n + ' days to payday')
        : (n <= 0 ? (th ? 'วันนี้วันสุดท้ายของเดือน' : 'Last day of the month') : th ? 'อีก ' + n + ' วันสิ้นเดือน' : n + (n === 1 ? ' day' : ' days') + ' to month end');
      const pd = FC.perDay;
      // shown inside the balance card, under the account count
      cdEl = h('span', { class: 'w-bal-cd' + (pd !== null && pd < 0 ? ' neg' : '') }, h('span', { text: '💰 ' + when }),
        pd === null ? null : h('span', { class: 'pd', text: pd >= 0 ? (th ? 'ใช้ได้วันละ ' : '') + B(pd) + (th ? '' : ' a day') : (th ? 'เกินงบรอบนี้ ' : 'Over budget by ') + B(-pd) }));
    }

    // this week, one face per day
    const wdF = new Intl.DateTimeFormat(th ? 'th-TH' : 'en-GB', { weekday: 'short' });
    const firstDay = D.tx.reduce((a, t) => !a || t.date < a ? t.date : a, '');
    const moodOf = k => k > today ? '' : !byDay[k] ? (firstDay && k >= firstDay ? 'none' : '') : (!ref || byDay[k] <= ref) ? 'good' : byDay[k] <= ref * 1.5 ? 'ok' : 'over';
    const openCal = () => { calOpen = true; calYM = today.slice(0, 7); calSel = today; try { history.pushState({ lmCal: 1 }, ''); } catch (e) { /* ignore */ } renderHome(); };
    const strip = h('div', { class: 'w-week tap', role: 'button', tabindex: '0', 'aria-label': L('This week') + ' · ' + L('Tap to see the whole month'), onclick: openCal,
      onkeydown: ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); openCal(); } } });
    days.forEach(x => {
      const mood = x.fut ? '' : (!ref || x.v <= ref) ? 'good' : x.v <= ref * 1.5 ? 'ok' : 'over';
      strip.appendChild(h('div', { class: 'wd' + (x.today ? ' today' : '') + (x.fut ? ' fut' : ''), role: 'listitem', 'aria-label': wdF.format(x.d) + ' ' + (x.fut ? '' : B(x.v)) },
        h('span', { class: 'wf', html: faceSVG(mood) }, !x.fut && fixDay[x.k] ? h('i', { class: 'fx', text: '🧾' }) : null), h('b', { text: wdF.format(x.d) }), h('small', { text: x.fut ? '—' : short(x.v) })));
    });
    strip.appendChild(h('span', { class: 'grab', 'aria-hidden': 'true' }, h('i')));

    // the calendar page the strip opens: a face per day, a star for a day with no spending, the picked day's entries below
    function monthCal() {
      const y = Number(calYM.slice(0, 4)), m = Number(calYM.slice(5, 7)) - 1, n = new Date(y, m + 1, 0).getDate();
      const lead = (new Date(y, m, 1).getDay() - D.weekStart + 7) % 7;
      const mf = new Intl.DateTimeFormat(th ? 'th-TH' : 'en-GB', { month: 'long', year: 'numeric' });
      const nf = new Intl.DateTimeFormat(th ? 'th-TH' : 'en-GB', { weekday: 'narrow' });
      const shift = dir => { const d = new Date(y, m + dir, 1); const ym = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); if (ym > today.slice(0, 7)) return;
        calYM = ym; calSel = ym === today.slice(0, 7) ? today : ''; renderHome(); };
      const el = h('div', { class: 'w-week w-cal' });
      el.appendChild(h('div', { class: 'ch' }, h('b', { text: mf.format(new Date(y, m, 1)) }),
        h('span', { class: 'nav' }, h('button', { 'aria-label': L('Previous month'), onclick: () => shift(-1) }, svg('back', false, 16)),
          h('button', { 'aria-label': L('Next month'), disabled: calYM >= today.slice(0, 7) ? '' : null, onclick: () => shift(1) }, svg('right', false, 16)))));
      for (let i = 0; i < 7; i++) el.appendChild(h('span', { class: 'wk', text: nf.format(new Date(2024, 0, 7 + ((D.weekStart + i) % 7))) }));
      for (let i = 0; i < lead; i++) el.appendChild(h('span'));
      let spent = 0, zero = 0, over = 0, fixed = 0;
      const avg = { wd: [0, 0], we: [0, 0] };   // [spent, days] on weekdays (Mon–Fri) and weekends (Sat–Sun)
      for (let d = 1; d <= n; d++) {
        const k = calYM + '-' + String(d).padStart(2, '0'), v = byDay[k] || 0, md = moodOf(k), fx = fixDay[k] || 0;
        spent += v + fx; fixed += fx; if (md === 'none') zero++; if (md === 'over') over++;
        if (md) { const dw = new Date(y, m, d).getDay(), a = dw === 0 || dw === 6 ? avg.we : avg.wd; a[0] += v; a[1]++; }
        el.appendChild(h('button', { class: 'wd' + (k === today ? ' today' : '') + (k === calSel && k !== today ? ' sel' : ''), 'aria-label': d + ' · ' + (k > today ? '' : B(v)), 'aria-pressed': k === calSel ? 'true' : 'false',
          onclick: () => { calSel = k; renderHome(); } },
          h('span', { class: 'wf', html: md === 'none' ? STAR : faceSVG(md === 'none' ? '' : md) }, fx ? h('i', { class: 'fx', title: L('Fixed costs') + ' ' + B(fx), text: '🧾' }) : null), h('b', { text: String(d) }), h('small', { text: k > today ? '—' : v ? short(v) : md === 'none' ? L('none') : '—' })));
      }
      el.appendChild(h('div', { class: 'cs' },
        h('span', null, h('b', { text: B(spent) }), h('small', { text: L(calYM === today.slice(0, 7) ? 'Spent this month' : 'Spent that month') })),
        h('span', null, h('b', { text: '⭐ ' + zero }), h('small', { text: L('No-spend days') })),
        h('span', null, h('b', { text: String(over) }), h('small', { text: L('Days well over') }))));
      const per = a => a[1] ? B(a[0] / a[1]) : '—';
      el.appendChild(h('div', { class: 'cs avg' },
        h('span', null, h('b', { text: per(avg.wd) }), h('small', { text: L('Weekday') })),
        h('span', null, h('b', { text: per(avg.we) }), h('small', { text: L('Weekend') })),
        h('span', null, h('b', { text: B(fixed) }), h('small', { text: L('Fixed costs') }))));
      return el;
    }

    // three cards: balance, budget, next bill
    const total = D.bal.reduce((a, r) => a + (Number(r.bal) || 0), 0);
    // tap: Summary · press and hold: hide or show amounts
    let lpT = 0, lpDone = false;
    const lpEnd = () => clearTimeout(lpT);
    const balCard = h('button', { class: 'w-hc bal', onclick: () => { if (lpDone) { lpDone = false; return; } goTab('summary'); }, oncontextmenu: e => e.preventDefault(),
      onpointerdown: () => { lpDone = false; clearTimeout(lpT); lpT = setTimeout(() => { lpDone = true; window.LMSETHIDE(!window.LMHIDE); if (navigator.vibrate) navigator.vibrate(12); showToast(L(window.LMHIDE ? 'Amounts hidden' : 'Amounts shown'), null, null, 'ok'); }, 550); },
      onpointerup: lpEnd, onpointerleave: lpEnd, onpointercancel: lpEnd }, deco(),
      h('span', { class: 'k', text: L('Total balance') }), h('b', { text: D.hideTot ? '฿****' : B(total) }),
      h('small', { text: th ? D.bal.length + ' บัญชี' : D.bal.length + (D.bal.length === 1 ? ' place' : ' places') }), cdEl, h('span', { class: 'mas' }, lemon('sparkle', 96)));
    // spending widget: swipe between this week (a bar per day) and this month (a bar per day of the month)
    const barsOf = (list, cls) => { const mx = Math.max(1, ...list.map(x => x.v)), el = h('span', { class: 'bars' + (cls ? ' ' + cls : ''), 'aria-hidden': 'true' });
      list.forEach(x => el.appendChild(h('i', { class: x.fut ? 'f' : '', style: 'height:' + Math.max(10, Math.round(x.v / mx * 100)) + '%' }))); return el; };
    const mdays = []; for (let i = 0; i < dim; i++) { const d = new Date(cycS); d.setDate(cycS.getDate() + i); const k = ymdOf(d); mdays.push({ v: allDay(k), fut: k > today }); }
    const page = (k, bars, v, ...extra) => h('button', { class: 'sw-pg', onclick: () => goTab('summary') }, h('span', { class: 'k', text: k }), bars, h('b', { text: B(v) }), ...extra.filter(Boolean));
    const track = h('div', { class: 'sw-track' },
      page(weekBudget ? L('Budget left this week') : L('Spent this week'), barsOf(days), weekBudget ? left : weekSpent,
        todayLeft === null ? (() => {   // no budget: against the same days of last week (the strip above already shows each day)
          let prevW = 0; days.forEach(x => { if (x.k > today) return; const d = new Date(x.d); d.setDate(d.getDate() - 7); prevW += byDay[ymdOf(d)] || 0; });
          const df = weekSpent - prevW;
          return h('span', { class: 'tl' + (df > 0 ? ' neg' : '') }, !prevW && !weekSpent ? L('No spending yet this week') : df === 0 ? L('Same as last week') : (th ? (df < 0 ? 'น้อยกว่าสัปดาห์ก่อน ' : 'มากกว่าสัปดาห์ก่อน ') + B(Math.abs(df)) : (df < 0 ? '↓ ' : '↑ ') + B(Math.abs(df)) + ' vs last week'));
        })() : h('span', { class: 'tl' + (todayLeft < 0 ? ' neg' : '') }, todayLeft >= 0 ? L('Today you can still spend') + ' ' + B(todayLeft) : L('Over today’s share by') + ' ' + B(-todayLeft))),
      page(D.budget > 0 ? L('Budget left this month') : L('Spent this month'), barsOf(mdays, 'm'), D.budget > 0 ? D.budget - monthSpent : monthSpent,
        h('span', { class: 'tl' }, D.budget > 0 ? L('Spent so far') + ' ' + B(monthSpent) : L('Average per day') + ' ' + B(monthSpent / Math.max(1, Math.round((now - cycS) / 864e5) + 1)))),
      // where the month is heading: spent so far (solid), the forecast (light), the budget (the line)
      FC ? page(FC.payday ? L('Forecast · cycle') : L('Forecast · month'), (() => {
        const top = Math.max(FC.forecast, FC.budget, 1), pc = v => Math.min(100, v / top * 100).toFixed(1) + '%';
        return h('span', { class: 'fwrap', 'aria-hidden': 'true' }, h('span', { class: 'fmeter' }, h('i', { class: 'fc', style: 'width:' + pc(FC.forecast) }), h('i', { class: 'sp', style: 'width:' + pc(FC.spent) }),
          FC.budget > 0 ? h('i', { class: 'bl', style: 'left:' + pc(FC.budget) }) : null));
      })(), FC.forecast,
        FC.budget > 0 ? h('span', { class: 'tl' + (FC.budget > 0 && FC.forecast > FC.budget ? ' neg' : '') }, FC.budget > 0 && FC.forecast > FC.budget ? L('Over budget by') + ' ~' + B(FC.forecast - FC.budget) : L('Under budget by') + ' ~' + B(FC.budget - FC.forecast))
          : h('span', { class: 'tl' }, L('Spent so far') + ' ' + B(FC.spent))) : null);
    const dots = h('span', { class: 'sw-dots', 'aria-hidden': 'true' }, h('i'), h('i'), FC ? h('i') : null);
    const setDots = n => [...dots.children].forEach((d, i) => d.classList.toggle('on', i === n));
    setDots(spPage);
    track.addEventListener('scroll', () => { const n = Math.round(track.scrollLeft / Math.max(1, track.clientWidth)); if (n !== spPage) { spPage = n; setDots(n); } }, { passive: true });
    requestAnimationFrame(() => { track.scrollLeft = spPage * track.clientWidth; });
    const budCard = h('div', { class: 'w-hc bud w-sw' }, track, dots);
    const nx = (D.subs || []).filter(x => !x.card)[0];
    const dueTxt = n => n < 0 ? (th ? 'เลยกำหนด' : 'Overdue') : n === 0 ? (th ? 'ครบกำหนดวันนี้' : 'Due today') : n === 1 ? (th ? 'พรุ่งนี้' : 'Due tomorrow') : (th ? 'อีก ' + n + ' วัน' : 'Due in ' + n + ' days');
    const dueCard = h('button', { class: 'w-hc due', onclick: () => goTab('subs') },
      h('span', { class: 'k', text: nx ? dueTxt(nx.days) : L('Bills') }), h('span', { class: 'n', text: nx ? nx.name : L('Nothing due soon') }), h('b', { text: nx ? B(nx.amt) : '—' }));

    // quick actions
    const qa = (ic, label, fn, cls) => h('button', { class: 'w-qa' + (cls ? ' ' + cls : ''), onclick: fn }, h('span', { class: 'qi' }, svg(ic, false, 22)), h('span', { class: 'ql', text: L(label) }));
    const quick = h('div', { class: 'w-qas' },
      qa('plus', 'Add', () => goTab('entry'), 'y'),
      qa('swap', 'Transfer', () => { goTab('entry'); send('entry', 'mode', 'transfer'); }),
      qa('qr', 'Receive', () => openQR()),
      qa('people', 'Split bill', () => goTab('debts')));

    // a day's entries (today on Home, the picked day on the calendar page)
    const dayList = (listDay, max) => {
    const todays = D.tx.concat(D.dm || []).filter(t => t.date === listDay).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    let listEl;
    if (todays.length) {
      listEl = h('div', { class: 'w-hlist' });
      todays.slice(0, max).forEach(t => {
        const col = t.type === 'income' ? 'var(--mint)' : t.type === 'transfer' ? 'var(--lav)' : t.travel ? 'var(--sky)' : pastel(t.title);
        const way = t.type === 'transfer' ? L('Transfer') : t.method === 'cash' ? L('Cash') : (String(t.account || '').replace(/^card:/, '') || L('Account'));
        const sign = t.type === 'income' ? '+' : t.type === 'transfer' ? '' : '−';
        listEl.appendChild(h('button', { class: 'w-hrow', onclick: () => act('txn:' + t.id) },
          t.img ? h('span', { class: 'ti lg' }, h('img', { src: t.img, alt: '' })) : isSym(t.icon) ? icTile(t.icon, 'ti', t.tint, 19) : h('span', { class: 'ti', style: 'background:' + (t.tint || col), text: initialOf(t.title) }),
          h('span', { class: 'm' }, h('b', { text: t.title + (t.note ? ' · ' + t.note : '') }), h('small', { text: way })),
          h('span', { class: 'a ' + t.type, text: sign + B(t.amount) })));
      });
    } else listEl = h('div', { class: 'w-hempty' }, h('span', { text: listDay === today ? L('Nothing yet today. Tap Add to start.') : !calSel ? L('Pick a day to see its entries.') : listDay > today ? L('This day hasn’t come yet.') : L('No spending this day. Nice!') }));
    return listEl;
    };
    const listEl = dayList(today, 6);

    main.appendChild(h('div', { class: 'w-home' }, g, strip,
      h('div', { class: 'w-hgrid' }, balCard, h('div', { class: 'col' }, budCard, dueCard)), quick, misCard(D.missions),
      h('div', { class: 'w-sec-h' }, h('span', { text: L('Today') }), h('button', { class: 'act', text: L('See all'), onclick: () => act('recent') })), listEl, verEl()));
    if (calOpen) calPage();

    // the calendar as its own page over Home (back closes it; the phone's back gesture too)
    function calPage() {
      const old = root.querySelector('.w-calpage'), keep = old ? old.querySelector('.w-calbody').scrollTop : 0;
      const close = () => { if (history.state && history.state.lmCal) history.back(); else shut(); };
      const dayF = new Intl.DateTimeFormat(th ? 'th-TH' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
      const head = !calSel ? L('Pick a day') : calSel === today ? L('Today') : dayF.format(new Date(calSel + 'T00:00:00'));
      const body = h('div', { class: 'w-calbody' }, monthCal(), h('div', { class: 'w-sec-h' }, h('span', { text: head }), calSel && allDay(calSel) ? h('span', { class: 'sum', text: L('Spent that day') + ' ' + B(allDay(calSel)) }) : null),
        calSel ? dayList(calSel, 50) : h('div', { class: 'w-hempty' }, h('span', { text: L('Pick a day to see its entries.') })));
      const wrap = h('div', { class: 'w-imp w-calpage' + (old ? ' still' : ''), role: 'dialog', 'aria-label': L('Calendar') },
        h('div', { class: 'w-imp-top' }, h('button', { class: 'w-ib', 'aria-label': L('Back'), onclick: close }, svg('back', false, 20)), h('h2', { text: L('Calendar') }), h('span', { class: 'sp' })), body);
      wrap.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
      wrap.addEventListener('click', e => { if (e.target.closest('.w-hrow')) close(); }, true);      // opening an entry leaves the calendar
      if (old) old.replaceWith(wrap); else { root.appendChild(wrap); setTimeout(() => { const b = wrap.querySelector('.w-ib'); if (b) b.focus(); }, 50); }
      body.scrollTop = keep;
    }
  }
  function shut() { calOpen = false; const el = root.querySelector('.w-calpage'); if (el) el.remove(); }
  addEventListener('popstate', () => { if (calOpen) shut(); });

  /* "Paid from" picker on the Add page: cash, every account and (for spending) every credit card in one list */
  function openPayPicker(e) {
    const opts = [{ n: L('Cash'), on: e.method === 'cash', go: () => send('entry', 'method', 'cash') }];
    const accs = e.allAccounts || [], cur = e.account || accs[0], subs = e.subAccts || {};
    // an account with sub-accounts opens in the same box (its size stays): a row back, its main part, then each sub-account
    const isSub = a => Object.keys(subs).some(p => subs[p].includes(a)), grpOf = a => Object.keys(subs).find(p => p === a || subs[p].includes(a)) || '';
    let open = e.method === 'account' ? grpOf(cur) : '';
    const pick = a => () => { send('entry', 'method', 'account'); send('entry', 'account', a); };
    accs.filter(a => !isSub(a)).forEach(a => {
      if (!subs[a]) { opts.push({ n: a, logo: (e.accLogos || {})[a], on: e.method === 'account' && cur === a, go: pick(a) }); return; }
      opts.push({ n: a, logo: (e.accLogos || {})[a], grp: a, sub: subs[a].length + ' ' + L('sub-accounts'), more: true, go: () => { open = a; draw(); } });
      [a].concat(subs[a]).forEach(x => opts.push({ n: x === a ? L('Main') : x.slice(a.length + 3), logo: (e.accLogos || {})[x], in: a, on: e.method === 'account' && cur === x, go: pick(x) }));
    });
    if (e.cardOn) (e.cards || []).forEach(c => opts.push({ n: c, sub: L('Credit card'), on: e.method === 'card' && e.card === c, go: () => { send('entry', 'method', 'card'); send('entry', 'card', c); } }));
    const close = () => { alertEl.hidden = true; alertEl.textContent = ''; alertEl.onclick = null; };
    alertEl.textContent = '';
    const box = h('div', { class: 'w-alert w-picker', role: 'dialog', 'aria-label': L(e.mode === 'income' ? 'Received in' : 'Paid from') },
      h('h3', { text: L(e.mode === 'income' ? 'Received in' : 'Paid from') }),
      h('div', { class: 'opts' }),
      h('button', { class: 'cancel', text: L('Cancel'), onclick: close }));
    const draw = () => { const list = box.querySelector('.opts'); list.textContent = ''; list.scrollTop = 0;
      if (open) list.appendChild(h('button', { class: 'opt back', onclick: () => { open = ''; draw(); } }, h('span', { class: 'chev', html: '&#8249;' }), h('span', { class: 'pm' }, h('b', { text: open }))));
      opts.filter(o => open ? o.in === open : !o.in).forEach(o => list.appendChild(h('button', { class: 'opt' + (o.on ? ' on' : ''), onclick: () => { if (o.more) { o.go(); return; } close(); o.go(); } },
        bankAv('pi', o.n, o.logo, pastel(o.n)), h('span', { class: 'pm' }, h('b', { text: o.n }), o.sub ? h('small', { text: o.sub }) : null),
        o.on ? svg('check', false, 18) : o.more ? h('span', { class: 'chev', html: '&#8250;' }) : null))); };
    const start = open; open = ''; draw();
    alertEl.onclick = ev => { if (ev.target === alertEl) close(); };
    alertEl.appendChild(box); alertEl.hidden = false;
    { const l = box.querySelector('.opts'); l.style.height = l.offsetHeight + 'px'; }   // the box keeps the size of the account list
    if (start) { open = start; draw(); }
    const f = box.querySelector('.opt.on') || box.querySelector('.opt'); if (f) f.focus();
  }
  const CUR_N = { THB: ['Thai baht', 'บาท'], JPY: ['Japanese yen', 'เยน ญี่ปุ่น'], USD: ['US dollar', 'ดอลลาร์สหรัฐ'], EUR: ['Euro', 'ยูโร'], GBP: ['British pound', 'ปอนด์ อังกฤษ'],
    KRW: ['Korean won', 'วอน เกาหลี'], CNY: ['Chinese yuan', 'หยวน จีน'], TWD: ['Taiwan dollar', 'ดอลลาร์ไต้หวัน'], HKD: ['Hong Kong dollar', 'ดอลลาร์ฮ่องกง'], SGD: ['Singapore dollar', 'ดอลลาร์สิงคโปร์'],
    MYR: ['Malaysian ringgit', 'ริงกิต มาเลเซีย'], VND: ['Vietnamese dong', 'ดอง เวียดนาม'], LAK: ['Lao kip', 'กีบ ลาว'], IDR: ['Indonesian rupiah', 'รูเปียห์ อินโดนีเซีย'], PHP: ['Philippine peso', 'เปโซ ฟิลิปปินส์'],
    INR: ['Indian rupee', 'รูปี อินเดีย'], AUD: ['Australian dollar', 'ดอลลาร์ออสเตรเลีย'], CHF: ['Swiss franc', 'ฟรังก์ สวิส'] };
  const curName = c => (CUR_N[c] || [c, c])[isTh() ? 1 : 0];
  const fxNum = r => { const v = Number(r) || 0; return v >= 1 ? v.toLocaleString('en-US', { maximumFractionDigits: 4 }) : String(Number(v.toPrecision(4))); };
  const shortDate = d => { const p = String(d).split('-').map(Number); return p.length === 3 ? new Date(p[0], p[1] - 1, p[2]).toLocaleDateString(isTh() ? 'th-TH-u-ca-gregory' : 'en-GB', { day: 'numeric', month: 'short' }) : d; };
  function openCurPicker(e) {
    const close = () => { alertEl.hidden = true; alertEl.textContent = ''; alertEl.onclick = null; };
    alertEl.textContent = '';
    const sel = e.cur || 'THB';
    const box = h('div', { class: 'w-alert w-picker', role: 'dialog', 'aria-label': L('Currency') },
      h('h3', { text: L('Currency') }),
      h('p', { class: 'w-pick-note', text: L('Type the amount in this currency. It is saved in baht at the day’s rate.') }),
      h('div', { class: 'opts' }, ...(e.curs || []).map(o => h('button', { class: 'opt' + (o.v === sel ? ' on' : ''), onclick: () => { close(); send('entry', 'cur', o.v); } },
        h('span', { class: 'pi cur', text: o.sym }), h('span', { class: 'pm' }, h('b', { text: curName(o.v) }), h('small', { text: o.v })), o.v === sel ? svg('check', false, 18) : null))),
      h('button', { class: 'cancel', text: L('Cancel'), onclick: close }));
    alertEl.onclick = ev => { if (ev.target === alertEl) close(); };
    alertEl.appendChild(box); alertEl.hidden = false;
    const f = box.querySelector('.opt.on') || box.querySelector('.opt'); if (f) f.focus();
  }
  function openFxRate(e) {
    const close = () => { alertEl.hidden = true; alertEl.textContent = ''; alertEl.onclick = null; };
    alertEl.textContent = '';
    const inp = h('input', { class: 'w-fx-in', type: 'text', inputmode: 'decimal', autocomplete: 'off', placeholder: e.fx ? fxNum(e.fx.rate) : '0.00', value: e.fx && e.fx.manual ? fxNum(e.fx.rate) : '' });
    const save = () => { close(); send('entry', 'fxrate', inp.value.trim()); };
    inp.addEventListener('keydown', ev => { if (ev.key === 'Enter') save(); });
    const box = h('div', { class: 'w-alert w-fxbox', role: 'dialog', 'aria-label': L('Exchange rate') },
      h('h3', { text: L('Exchange rate') }),
      h('p', { text: e.fx && !e.fx.manual ? L('Today’s rate is a mid-market rate. Your card or the exchange shop may charge a little more. Type the rate you really got to use it instead.') : L('Type the rate you really got.') }),
      h('label', { class: 'w-fx-row' }, h('span', { text: '1 ' + e.cur + ' =' }), inp, h('span', { text: '฿' })),
      h('div', { class: 'w-alert-btns' },
        e.fx && e.fx.manual ? h('button', { text: L('Use today’s rate'), onclick: () => { close(); send('entry', 'fxrate', ''); } }) : h('button', { text: L('Cancel'), onclick: close }),
        h('button', { class: 'main', text: L('Save'), onclick: save })),
      h('a', { class: 'w-fx-src', href: 'https://www.exchangerate-api.com', target: '_blank', rel: 'noopener', text: L('Rates by Exchange Rate API') }));
    alertEl.onclick = ev => { if (ev.target === alertEl) close(); };
    alertEl.appendChild(box); alertEl.hidden = false;
    setTimeout(() => inp.focus(), 50);
  }
  function pickFilter(fl) {
    const close = () => { alertEl.hidden = true; alertEl.textContent = ''; alertEl.onclick = null; };
    alertEl.textContent = '';
    const box = h('div', { class: 'w-alert w-picker', role: 'dialog', 'aria-label': L(fl.title) },
      h('h3', { text: L(fl.title) }),
      h('div', { class: 'opts' }, ...fl.items.map(o => h('button', { class: 'opt' + (o.v === fl.sel ? ' on' : ''), onclick: () => { close(); send('screen', 'filter', { id: fl.id, v: o.v }); } },
        h('span', { class: 'pm' }, h('b', { text: fl.id === 'tag' && o.v ? o.n : L(o.n) })), o.v === fl.sel ? svg('check', false, 18) : null))),
      h('button', { class: 'cancel', text: L('Cancel'), onclick: close }));
    alertEl.onclick = ev => { if (ev.target === alertEl) close(); };
    alertEl.appendChild(box); alertEl.hidden = false;
    const f = box.querySelector('.opt.on') || box.querySelector('.opt'); if (f) f.focus();
  }
  let entryClear = 0, entryFocus = 0;
  const segPos = {};
  function seg(items, sel, onpick, cls) {
    const el = h('div', { class: 'w-seg js ' + (cls || '') });
    const ind = h('span', { class: 'w-seg-ind' });
    el.appendChild(ind);
    items.forEach(it => {
      el.appendChild(h('button', { class: it.v === sel ? 'on' : '', text: it.n, onclick: () => onpick(it.v) }));
    });
    const key = (cls || '') + '|' + items.map(it => it.v).join(',');
    const place = tries => {
      const b = el.querySelector('button.on');
      if (!b || !el.isConnected || !b.offsetWidth) { if (tries < 8) requestAnimationFrame(() => place(tries + 1)); return; }
      const to = { l: b.offsetLeft, w: b.offsetWidth }, from = segPos[key];
      segPos[key] = to;
      ind.style.opacity = 1;
      if (from && (from.l !== to.l || from.w !== to.w)) {
        ind.style.transition = 'none'; ind.style.left = from.l + 'px'; ind.style.width = from.w + 'px';
        void ind.offsetWidth;
        ind.style.transition = '';
      } else ind.style.transition = 'none';
      ind.style.left = to.l + 'px'; ind.style.width = to.w + 'px';
      if (!ind.style.transition) void 0; else { void ind.offsetWidth; ind.style.transition = ''; }
    };
    requestAnimationFrame(() => place(0));
    return el;
  }
  function chipFlow(items, sel, onpick, sels) {
    const el = h('div', { class: 'w-chips' });
    const moreIt = items.find(it => it.v === '__more__' || it.v === '__less__');
    items.forEach(it => {
      if (it === moreIt) return;
      const on = sels ? sels.indexOf(it.v) >= 0 : it.v === sel;
      el.appendChild(it.logo ? h('button', { class: 'w-chip wlg' + (on ? ' on' : ''), onclick: () => onpick(it.v) }, h('img', { src: it.logo, alt: '' }), h('span', { text: it.n })) : h('button', { class: 'w-chip' + (on ? ' on' : ''), text: it.n, onclick: () => onpick(it.v) }));
    });
    if (moreIt) {   // round chevron pinned to the right of the first row; it flips in place instead of moving below
      el.classList.add('hasmore');
      const b = h('button', { class: 'w-chip more', 'aria-label': moreIt.v === '__more__' ? L('Show more') : L('Show less'), onclick: () => onpick(moreIt.v) });
      b.appendChild(svg(moreIt.v === '__more__' ? 'down' : 'up', false, 16));
      el.appendChild(b);
    }
    return el;
  }
  function dueDismissed(set) {
    try { if (set !== undefined) localStorage.setItem('dueDismissed', set); return localStorage.getItem('dueDismissed') || ''; } catch (err) { return ''; }
  }
  function dateBtn(e) {
    const label = v => { if (!v || v === ymdOf(new Date())) return L('Today'); const [y, mo, d] = v.split('-').map(Number); return new Date(y, mo - 1, d).toLocaleDateString(isTh() ? 'th-TH-u-ca-gregory' : 'en-GB', { day: 'numeric', month: 'short' }); };
    const shown = h('b', { text: label(e.date) });
    // the real date input covers the whole card, so a tap lands on it and the phone opens its own date picker
    const inp = h('input', { class: 'w-dpick', type: 'date', value: e.date, 'aria-label': L('Date') });
    inp.addEventListener('change', () => { send('entry', 'date', inp.value || ''); shown.textContent = label(inp.value); });
    inp.addEventListener('click', () => { try { inp.showPicker(); } catch (x) { /* the browser opens it itself */ } });
    return h('label', { class: 'w-pick' }, svg('calendar', false, 20), h('span', { class: 'pm' }, h('small', { text: L('Date') }), shown), inp);
  }
  /* "Type it": one box, the app splits it into entries (expense, income or travel each) and shows them before saving */
  function renderTyped(e, wrap, card, hadFocus, st) {
    if (e.clear !== entryClear) entryUi.qkText = '';
    card.classList.add('wqk');
    const qkTop = h('div', { class: 'w-qk-top' }, h('b', { class: 'w-qk-h', text: L('Type it') }),
      h('span', { class: 'w-qk-tr' }, h('button', { type: 'button', class: 'w-clip w-qk-slip', 'aria-label': L('Read slip'), title: L('Slip or receipt'), onclick: () => readSlip() }, svg('slip', false, 20)),
      h('span', { class: 'w-qk-sw', role: 'group' },
        h('button', { type: 'button', class: 'on', 'aria-pressed': 'true', title: L('Type it'), 'aria-label': L('Type it') }, svg('sparkles', false, 18)),
        h('button', { type: 'button', 'aria-pressed': 'false', title: L('Fill in'), 'aria-label': L('Fill in'), onclick: () => send('entry', 'smart', 0) }, svg('pencil', false, 16)))));
    const box = h('textarea', { class: 'w-qk-in', rows: 3, 'data-rid': 'qk', enterkeyhint: 'done', autocomplete: 'off', spellcheck: 'false', 'aria-label': L('Type it'),
      placeholder: L('Type what you paid, e.g.') + '\n' + (isTh() ? 'ข้าวมันไก่ 30 ชาเย็น 25' : 'lunch 60 coffee 45') });
    box.value = entryUi.qkText || '';
    const out = h('div', { class: 'w-qk-out' });
    const saveBtn = h('button', { class: 'w-save', onclick: () => { if (!box.value.trim()) { box.focus(); return; } send('entry', 'qkSave', box.value); } });
    const setText = v => { box.value = v; entryUi.qkText = v; draw(); };
    window.LMQKADD = line => { const v = box.value.replace(/\s+$/, ''); setText((v ? v + '\n' : '') + line); };   // a slip read in this mode becomes a line
    const ex = isTh() ? ['กาแฟ 65', 'เมื่อวาน แท็กซี่ 120', '+เงินเดือน 35000'] : ['coffee 65', 'yesterday taxi 120', '+salary 35000'];
    const draw = () => {
      const m = window.LMQK ? window.LMQK(box.value) : { items: [] };
      out.textContent = '';
      saveBtn.textContent = m.save || L('Save');
      saveBtn.classList.toggle('dim', !m.n);
      if (!m.n && !m.pend) {
        out.append(h('div', { class: 'w-qk-ex' }, ...ex.map(x => h('button', { type: 'button', text: x, onclick: () => { setText((box.value.trim() ? box.value.trim() + ' ' : '') + x); box.focus(); } }))));
        return;
      }
      const meta = h('button', { type: 'button', class: 'w-qk-meta', onclick: () => openPayPicker(e) }, h('span', { text: [m.meta, m.day, m.pay].filter(Boolean).join(' · ') }), svg('down', false, 14));
      out.appendChild(meta);
      if (m.n) out.appendChild(h('div', { class: 'w-qk-list' }, ...m.items.map(it => h('div', { class: 'w-qk-row', role: 'button', tabindex: 0, onclick: () => openQkPick(it, draw) },
        it.img ? h('span', { class: 'qi' }, h('img', { src: it.img, alt: '' })) : isSym(it.icon) ? icTile(it.icon, 'qi', it.tint, 18) : h('span', { class: 'qi', text: it.icon || '🏷️' }),
        h('span', { class: 'qn' }, h('b', { text: it.name }), h('small', null, it.rc ? h('span', { class: 'qai', title: L('Attached') }, svg('clip', false, 12)) : null, it.ai ? h('span', { class: 'qai', title: L('Sorted by the app') }, svg('sparkles', false, 12)) : null, h('span', { text: it.sub }))),
        h('b', { class: 'qa ' + it.vk, text: it.amt }),
        h('button', { type: 'button', class: 'qx', 'aria-label': L('Remove'), onclick: ev => { ev.stopPropagation(); const v = box.value; setText((v.slice(0, it.at[0]) + ' ' + v.slice(it.at[1])).replace(/\s+/g, ' ').trim()); } }, svg('x', false, 14))))));
      if (m.pend) out.appendChild(h('p', { class: 'w-qk-pend', text: '“' + m.pend + '” · ' + L('Add an amount after') }));
      if (m.n) out.appendChild(h('p', { class: 'w-qk-tip', text: L('Tap an entry to change its category, ✕ to drop it.') }));
    };
    box.addEventListener('input', () => { entryUi.qkText = box.value; draw(); });
    box.addEventListener('keydown', ev => { if (ev.key === 'Enter' && (ev.metaKey || ev.ctrlKey)) { ev.preventDefault(); saveBtn.click(); } });
    card.append(qkTop, box, out);
    wrap.appendChild(card);
    wrap.appendChild(h('div', { class: 'w-save-row' }, saveBtn));
    main.appendChild(wrap);
    draw();
    main.scrollTop = st;
    if (e.clear !== entryClear) entryClear = e.clear;
    if (entryUi.qkFocus || hadFocus === 'qk') { entryUi.qkFocus = false; box.focus(); const n = box.value.length; try { box.setSelectionRange(n, n); } catch (x) { /* not a text field */ } }
  }
  function openQkPick(it, redraw) {
    const close = () => { alertEl.hidden = true; alertEl.textContent = ''; alertEl.onclick = null; };
    alertEl.textContent = '';
    const groups = window.LMQKOPTS ? window.LMQKOPTS() : [];
    const pick = (mode, v) => { close(); send('entry', 'qkSet', JSON.stringify({ key: it.key, mode, cat: v })); redraw(); };
    const box = h('div', { class: 'w-alert w-picker w-qk-pick', role: 'dialog', 'aria-label': L('Choose category') },
      h('h3', { text: it.name + ' · ' + it.amt.replace(/^[−+]/, '') }),
      ...groups.map(g => h('div', { class: 'w-qk-g' }, h('div', { class: 'w-label', text: g.head }),
        h('div', { class: 'w-chips' }, ...g.opts.map(o => h('button', { class: 'w-chip' + (g.mode === it.mode && o.v === it.cat ? ' on' : ''), onclick: () => pick(g.mode, o.v) }, h('span', { text: o.n })))))),
      h('button', { class: 'cancel', text: L('Cancel'), onclick: close }));
    alertEl.onclick = ev => { if (ev.target === alertEl) close(); };
    alertEl.appendChild(box); alertEl.hidden = false;
  }
  function renderEntry(e) {
    const prevAmount = entryEl.amount ? entryEl.amount.value : '', prevNote = entryEl.note ? entryEl.note.value : '';
    const hadFocus = document.activeElement && main.contains(document.activeElement) ? document.activeElement.dataset.rid : '';
    const st = main.scrollTop;
    main.textContent = '';
    const acc = e.accent || 'var(--trv)';
    const wrap = h('div', { class: 'w-entry', style: '--accent:' + acc });
    const dueGone = e.due && dueDismissed() === e.due;      // closed with ✕; comes back when the text changes (a new day or another subscription)
    if (e.setup || (e.due && !dueGone)) {
      const bn = h('div', { class: 'w-banner-row' }, h('button', { class: 'w-banner', onclick: () => send('entry', e.setup ? 'setup' : 'due', 0), text: e.setup ? L('Not connected to Google Sheet yet — tap to set up') : e.due }));
      if (!e.setup) bn.appendChild(h('button', { class: 'w-banner-x', 'aria-label': L('Close'), onclick: () => { dueDismissed(e.due); bn.remove(); } }, svg('x', false, 14)));
      wrap.appendChild(bn);
    }
    if ((e.today || []).length) {
      const tc = h('div', { class: 'w-today-card' }, h('div', { class: 'w-today-h', text: e.todayHead || L('Today') }));
      e.today.forEach(x => tc.appendChild(h('div', { class: 'w-today-row' },
        h('div', { class: 'tt' }, h('div', { class: 'tn', text: x.title }), h('div', { class: 'ts', text: x.sub })),
        h('div', { class: 'ta' + (x.inc ? ' inc' : ''), text: x.amt }),
        h('div', { class: 'tb' },
          h('button', { class: 'w-tbtn go', text: x.ok, onclick: () => send('entry', 'todayApprove', x.id) }),
          h('button', { class: 'w-tbtn', text: x.snz, onclick: () => send('entry', 'todaySnooze', x.id) })))));
      if (e.todayMore) tc.appendChild(h('div', { class: 'w-today-m', text: e.todayMore }));
      wrap.appendChild(tc);
    }
    const card = h('div', { class: 'w-card wentry', 'data-mode': e.mode || 'expense' });
    const modes = [['expense', 'Expense'], ['income', 'Income'], ['travel', 'Travel'], ['transfer', 'Transfer']];
    // the mode switch sits on the page; amount and details are on the card; Save goes under it
    // switching between Fill in and Type it: animate the change; a redraw right after it carries on from where the animation is
    if (entryUi.smart !== undefined && entryUi.smart !== !!e.smart) entryUi.flip = { to: !!e.smart, at: performance.now() };
    entryUi.smart = !!e.smart;
    const fl = entryUi.flip, fage = fl && fl.to === !!e.smart ? performance.now() - fl.at : 1e9, flip = fage < 900;
    if (flip) { wrap.classList.add(e.smart ? 'w-flip-ai' : 'w-flip-form'); wrap.style.setProperty('--fa', -Math.round(fage) + 'ms'); }
    if (e.smart) { renderTyped(e, wrap, card, hadFocus, st); if (flip) card.appendChild(h('span', { class: 'w-qk-shine', 'aria-hidden': 'true' })); return; }
    wrap.appendChild(h('div', { class: 'w-emode wqk', 'data-mode': e.mode || 'expense' }, seg(modes.map(([v, n]) => ({ v, n: L(n) })), e.mode, v => send('entry', 'mode', v), 'accent'),
      h('button', { type: 'button', class: 'w-qk-tg', title: L('Switch to typing') + ' (T)', 'aria-label': L('Switch to typing'), onclick: () => { entryUi.qkFocus = true; send('entry', 'smart', 1); } }, svg('sparkles', false, 20))));
    // amount
    const amt = h('input', { class: 'w-amount', type: 'text', inputmode: 'decimal', placeholder: '0.00', autocomplete: 'off', 'data-rid': 'amount', 'aria-label': L('Amount') });
    amt.value = prevAmount;
    const size = () => { amt.style.width = Math.max(4, (amt.value || amt.placeholder).length + 0.6) + 'ch'; };
    amt.addEventListener('input', () => { amt.value = amt.value.replace(/[^\d.,]/g, ''); size(); send('entry', 'amount', amt.value); });
    size();
    const amtN = Number(String(e.fill !== undefined && !prevAmount ? '' : prevAmount).replace(/,/g, '')) || 0;
    const addMood = !prevAmount ? 'sleepy' : amtN >= 10000 ? 'amazed' : e.mode === 'income' ? 'sparkle' : e.mode === 'travel' ? 'trip' : e.mode === 'transfer' ? 'coins' : 'sad';
    const addLm = h('span', { class: 'w-add-lm', html: lemonSVG(addMood, lemonOpts()) });
    // the currency sign is a button: another currency for a trip abroad; the amount is saved in baht at the day's rate
    const curEl = e.curOn ? h('button', { type: 'button', class: 'wbaht wcur' + (e.cur ? ' fx' : ''), text: e.curSym || '฿', title: L('Currency'), 'aria-label': L('Currency'), onclick: () => openCurPicker(e) })
      : h('span', { class: 'wbaht', text: '฿' });
    // quick chips: the entries typed most often lately; one tap fills the whole form
    if ((e.quick || []).length) card.appendChild(h('div', { class: 'w-quick', role: 'group', 'aria-label': L('Frequent entries') }, e.quick.map(q =>
      h('button', { type: 'button', class: 'w-qchip', onclick: () => send('entry', 'quick', q.id) },
        q.img ? h('span', { class: 'qi' }, h('img', { src: q.img, alt: '' })) : isSym(q.icon) ? icTile(q.icon, 'qi', q.tint, 13) : h('span', { class: 'qi', style: 'background:' + (q.tint || pastel(q.title)), text: initialOf(q.title) }),
        h('span', { class: 'qt', text: q.title }), h('b', { text: q.amt })))));
    card.appendChild(h('div', { class: 'w-amount-row', 'data-l': L('Amount') }, curEl, amt, addLm));
    if (e.cur) {
      const fxLine = h('button', { type: 'button', class: 'w-fx', onclick: () => openFxRate(e) });
      const drawFx = () => {
        const n = Number(String(amt.value).replace(/,/g, '')) || 0;
        fxLine.textContent = '';
        if (!e.fx) { fxLine.appendChild(h('span', { text: L(e.fxBusy ? 'Getting today’s rate…' : 'No rate yet. Tap to set it.') })); return; }
        fxLine.append(h('b', { text: '≈ ฿' + (Math.round(n * e.fx.rate * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 }) }),
          h('span', { text: '1 ' + e.cur + ' = ' + fxNum(e.fx.rate) + ' ฿' + (e.fx.manual ? ' · ' + L('set by you') : e.fx.date ? ' · ' + shortDate(e.fx.date) : '') }), svg('edit', false, 14));
      };
      drawFx(); amt.addEventListener('input', drawFx);
      card.appendChild(fxLine);
    }
    const moodNow = () => { const v = amt.value, n = Number(String(v).replace(/,/g, '')) || 0, m = !v ? 'sleepy' : n >= 10000 ? 'amazed' : e.mode === 'income' ? 'sparkle' : e.mode === 'travel' ? 'trip' : e.mode === 'transfer' ? 'coins' : 'sad'; if (addLm.dataset.m !== m) { addLm.dataset.m = m; addLm.innerHTML = lemonSVG(m, lemonOpts()); } addLm.classList.toggle('off', amt.value.length > 8); };
    addLm.dataset.m = addMood; amt.addEventListener('input', moodNow);
    const eyeSize = () => { const n = Number(String(amt.value).replace(/,/g, '')) || 0; addLm.style.setProperty('--eye', n > 0 ? (1 + Math.min(0.55, Math.log10(n + 1) / 8)).toFixed(3) : '1'); };
    eyeSize(); amt.addEventListener('input', eyeSize);
    entryEl.amount = amt;
    if (e.mode === 'transfer') {
      const ends = e.ends || [];
      const swap = h('button', { class: 'w-swap', 'aria-label': L('Swap'), title: L('Swap'), onclick: () => send('entry', 'swap', 0) }, svg('swap', false, 18));
      card.appendChild(h('div', { class: 'w-pair' },
        h('div', { class: 'w-eg' }, h('div', { class: 'w-label', text: L('From') }), chipFlow(ends, e.from, v => send('entry', 'from', v))),
        swap,
        h('div', { class: 'w-eg' }, h('div', { class: 'w-label', text: L('To') }), chipFlow(e.toEnds || ends, e.to, v => send('entry', 'to', v)))));
    } else {
      // "Paid from" and "Date" as two cards; cash, accounts and cards open in one picker
      const nm = e.method === 'cash' ? L('Cash') : e.method === 'card' ? (e.card || L('Credit card')) : (e.account || (e.allAccounts || [])[0] || L('Account'));
      const payBtn = h('button', { class: 'w-pick', onclick: () => openPayPicker(e) },
        bankAv('pi', nm, e.method === 'account' || !e.method ? (e.accLogos || {})[nm] : '', pastel(nm)),
        h('span', { class: 'pm' }, h('small', { text: L(e.mode === 'income' ? 'Received in' : 'Paid from') }), h('b', { text: nm })), svg('down', false, 16));
      card.appendChild(h('div', { class: 'w-picks' }, payBtn, dateBtn(e)));
      // categories: the first few, the rest behind "more" (starred favourites, set in Settings, still work as before)
      let cats = (e.cats || []).map(n => ({ v: n, n }));
      const fav = cats.some(c => c.v === '__more__' || c.v === '__less__');
      if (!fav && cats.length > 8) {
        if (!entryUi.catMore) { const keep = cats.slice(0, 7), sel = cats.find(c => c.v === e.category); if (sel && keep.indexOf(sel) < 0) keep.push(sel); cats = keep.concat({ v: '__more__', n: '' }); }
        else cats = cats.concat({ v: '__less__', n: '' });
      }
      card.appendChild(h('div', { class: 'w-eg wide' }, h('div', { class: 'w-label', text: e.catLabel }),
        chipFlow(cats, e.category, v => { if (!fav && (v === '__more__' || v === '__less__')) { entryUi.catMore = v === '__more__'; renderEntry(e); } else send('entry', 'category', v); })));
      if ((e.subs || []).length) card.appendChild(h('div', { class: 'w-eg wide' }, h('div', { class: 'w-label', text: L('Subcategory') }), chipFlow(e.subs.map(n => ({ v: n, n })), e.sub, v => send('entry', 'sub', v))));
      if (e.fareOn) card.appendChild(h('button', { class: 'w-farebtn', onclick: () => openFare() }, svg('train', false, 18), h('span', { text: L('Calculate train fare') })));
    }
    if (e.mode === 'transfer') card.appendChild(h('div', { class: 'w-picks one' }, dateBtn(e)));
    const note = h('input', { class: 'w-note', type: 'text', placeholder: L('Note (optional)'), enterkeyhint: 'done', 'data-rid': 'note', autocomplete: 'off' });
    note.value = prevNote;
    note.addEventListener('input', () => { send('entry', 'note', note.value); drawTags(); });
    entryEl.note = note;
    // typing # in the note offers the tags used before; a tap finishes the word
    const tagBox = h('div', { class: 'w-tagsugg', hidden: true });
    const drawTags = () => {
      const m = note.value.slice(0, note.selectionStart == null ? note.value.length : note.selectionStart).match(/#([^\s#]*)$/);
      tagBox.textContent = '';
      if (!m) { tagBox.hidden = true; return; }
      const part = m[1].toLowerCase(), used = (note.value.toLowerCase().match(/#[^\s#]+/g) || []);
      const hits = (e.tags || []).filter(t => t.slice(1).startsWith(part) && !(used.includes(t) && t !== '#' + part)).slice(0, 8);
      if (!hits.length) { tagBox.hidden = true; return; }
      hits.forEach(t => tagBox.appendChild(h('button', { type: 'button', class: 'w-tagchip', onmousedown: ev => ev.preventDefault(), onclick: () => {
        const at = note.selectionStart == null ? note.value.length : note.selectionStart, before = note.value.slice(0, at).replace(/#[^\s#]*$/, t + ' ');
        note.value = before + note.value.slice(at).replace(/^\S*/, '').replace(/^\s+/, '');
        note.setSelectionRange(before.length, before.length); note.focus();
        send('entry', 'note', note.value); drawTags();
      } }, t)));
      tagBox.hidden = false;
    };
    note.addEventListener('focus', drawTags); note.addEventListener('click', drawTags);

    // shop / app, then the note with the receipt button: always shown
    if ((e.mode === 'expense' || e.mode === 'travel') && (e.mers || []).length) card.appendChild(h('div', { class: 'w-eg wide' }, h('div', { class: 'w-label', text: L('Shop / app') }), chipFlow(e.mers.map(n => ({ v: n, n })), e.merchant, v => send('entry', 'merchant', v))));
    const slipBtn = h('button', { class: 'w-clip' + (e.receipt ? ' on' : ''), 'aria-label': L('Read slip'), title: L(e.receipt ? 'Attached' : 'Slip or receipt'), onclick: () => e.receipt ? send('entry', 'receipt', 0) : readSlip() }, svg(e.receipt ? 'clip' : 'slip', false, 22));
    card.appendChild(h('div', { class: 'w-note-row' }, note, slipBtn));
    card.appendChild(tagBox);
    wrap.appendChild(card);
    wrap.appendChild(h('div', { class: 'w-save-row' }, h('button', { class: 'w-save', text: e.saveTitle || L('Save'), onclick: () => send('entry', 'save', 0) })));
    main.appendChild(wrap);
    main.scrollTop = st;
    if (e.clear !== entryClear) { entryClear = e.clear; amt.value = e.fill || ''; note.value = e.noteFill || ''; size(); }
    if (e.focus !== entryFocus) { entryFocus = e.focus; amt.focus(); }
    else if (hadFocus) { const n = main.querySelector('[data-rid="' + hadFocus + '"]'); if (n) { n.focus(); } }
  }

  /* ---------- list screens ---------- */
  const PASTEL = ['#EFDC9A', '#E4DED2', '#E9DCC4', '#DDD8CC', '#E6E0C8'];
  const pastel = t => { let k = 0; for (const ch of String(t || '')) k = (k * 31 + ch.charCodeAt(0)) % PASTEL.length; return PASTEL[k]; };
  const initialOf = t => { t = String(t || '?').trim(); let g = t.slice(0, 1); try { const sg = [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(t)].map(x => x.segment); g = sg.length > 1 && /^[เแโใไ]$/.test(sg[0]) ? sg[1] : sg[0]; } catch (e) { /* older browsers: first character */ } if (g && g.length > 1 && /^[\u0E01-\u0E2E]/.test(g)) g = g[0];   // Thai: the consonant without its vowel or tone mark
    return (g || '?').toUpperCase(); };
  const SET_ICONS = [[/appearance|หน้าตา|ธีม|การแสดงผล/i, '🎨'], [/starting|ตั้งต้น|เริ่มต้น/i, '💰'], [/credit|บัตร/i, '💳'], [/account|บัญชี/i, '🏦'], [/expense|รายจ่าย/i, '🧾'], [/income|รายรับ/i, '💵'], [/travel|ทริป|เดินทาง/i, '✈️'], [/shop|ร้านค้า/i, '🛍️'], [/people|เพื่อน|คน/i, '👥'], [/fare|ค่าโดยสาร|ผู้โดยสาร/i, '🚇'], [/promptpay|พร้อมเพย์/i, '📱'], [/tax|ภาษี/i, '🧮'], [/help|วิธีใช้|แนะนำ/i, '💡'], [/language|ภาษา/i, '🌐'], [/notif|แจ้งเตือน/i, '🔔'], [/export|ส่งออก/i, '📤'], [/lock|face|ล็อก/i, '🔒']];
  const setIcon = t => { for (const [re, ic] of SET_ICONS) if (re.test(t)) return ic; return '⚙️'; };
  const fmtVk = vk => ({ neg: 'exp', expense: 'exp', income: 'inc', transfer: 'trf', muted: 'muted' }[vk] || '');

  /* ---------- page-specific layouts (web only): built from the same screen model the iPhone app draws ---------- */
  const heroOf = sec => (sec.rows || []).length === 1 && sec.rows[0].type === 'hero' ? sec.rows[0] : null;
  /* Decoration behind every yellow card: soft blobs + a dot grid, and the festival's pattern on top (snow in December). */
  function deco() {
    const id = FEST.today();
    return h('span', { class: 'w-deco', 'aria-hidden': 'true' }, h('i'), id === 'xmas' ? h('b', { class: 's-snow' }) : FEST.layers(id));
  }
  function lemonCard(r, extra) {
    const c = h('div', { class: 'w-lcard' + (extra && extra.cls ? ' ' + extra.cls : '') }, deco(),
      h('div', { class: 'lc-m' }, h('div', { class: 'lc-s', text: r.small || '' }), r.name ? h('div', { class: 'lc-n', text: r.name }) : null, h('div', { class: 'lc-b' + (r.neg ? ' neg' : ''), text: r.big || '' }),
        r.sub ? h('span', { class: 'lc-chip', text: r.sub }) : null, extra && extra.btn ? extra.btn : null),
      extra && extra.side ? extra.side : (r.mas ? h('span', { class: 'lc-lm' }, lemon(r.mas, 64)) : null));
    return h('section', { class: 'w-sec' }, c);
  }
  function buildSpecial(model, sec, si) {
    const pg = String(model.page || ''), hero = heroOf(sec), secs = model.sections || [], rows = sec.rows || [];
    if (hero && pg.indexOf('person-') === 0) {
      const name = (document.querySelector('.w-top h1') || {}).textContent || pg.slice(7);
      return h('section', { class: 'w-sec w-pcenter' }, personAv('button', 'pav', name, { 'aria-label': L('Change picture'), onclick: () => openAvPicker(name) }),
        h('div', { class: 'ps', text: hero.small || '' }), h('div', { class: 'pb' + (hero.neg ? ' neg' : ''), text: hero.big || '' }), hero.sub ? h('div', { class: 'pu', text: hero.sub }) : null);
    }
    if (hero && pg === 'txn') {
      const W = model.web || {};
      return h('section', { class: 'w-sec w-txhero t-' + (W.type || 'expense') }, hero.img ? h('span', { class: 'pic lg' }, h('img', { src: hero.img, alt: '' })) : (isSym(hero.icon) ? icTile(hero.icon, 'pic', hero.tint, 30) : h('span', { class: 'pic', style: hero.tint ? 'background:' + hero.tint : '', text: hero.icon || initialOf(hero.small) })),
        h('div', { class: 'pb', text: hero.big || '' }), h('div', { class: 'ps', text: (hero.small || '') + (W.note ? ' · ' + W.note : '') }), hero.sub ? h('div', { class: 'pu', text: hero.sub }) : null);
    }
    if (pg === 'txn' && sec.split && model.web && model.web.splits) {
      const sp = model.web.splits, tot = sp.reduce((a, x) => a + x.a, 0) || 1;
      return h('section', { class: 'w-sec' }, h('div', { class: 'w-sec-h' }, h('span', { text: sec.header ? sec.header.title : '' })),
        h('div', { class: 'w-splitc' }, h('div', { class: 'bar' }, sp.map(x => h('i', { style: 'flex:' + Math.max(x.a, tot * 0.02) + ';background:' + dcol(x.n) }))),
          h('div', { class: 'lg' }, sp.map(x => h('span', {}, h('i', { style: 'background:' + dcol(x.n) }), x.n + ' ' + x.v)))));
    }
    if (pg === 'txn' && rows.some(r => r.id === 'txdel')) {
      const del = rows.find(r => r.id === 'txdel'), ed = rows.find(r => r.id === 'txedit'), dup = rows.find(r => r.id === 'txdup');
      return h('section', { class: 'w-sec' }, dup ? h('button', { class: 'w-redo', onclick: () => { homeOn = false; backHome = false; send('screen', 'button', 'txdup'); } }, svg('copy', false, 18), h('span', { text: dup.title })) : null, h('div', { class: 'w-twin txb' },
        h('button', { class: 'tw del', text: del.title, onclick: () => send('screen', 'button', 'txdel') }),
        ed ? h('button', { class: 'tw y', onclick: () => send('screen', 'button', 'txedit') }, svg('pencil', false, 18), h('span', { text: ed.title })) : null));
    }
    if (pg === 'settings:tax' && si === 0 && model.web) {
      const W = model.web, th = isTh();
      const BR = [[0, 150000], [150000, 300000], [300000, 500000], [500000, 1000000]];
      const bar = h('div', { class: 'br' }, BR.map(([lo, hi]) => h('span', {}, h('i', { style: 'width:' + Math.round(Math.min(1, Math.max(0, (W.net0 - lo) / (hi - lo))) * 100) + '%' }))));
      return h('section', { class: 'w-sec' },
        h('div', { class: 'w-taxhero' },
          h('span', { class: 'k', text: th ? 'ภาษีเงินได้โดยประมาณ ' + W.year : 'Estimated income tax ' + W.year }),
          h('b', { text: W.tax }),
          h('span', { class: 's', text: (th ? 'อัตราจริง ' : 'Effective rate ') + W.rate + (th ? ' · ขั้นสูงสุด ' : ' · top bracket ') + W.top }),
          bar, h('div', { class: 'bl' }, ['0%', '5%', '10%', '15%+'].map(t => h('span', { text: t }))),
          h('span', { class: 'f' + (W.must ? ' must' : ''), text: W.must ? (th ? 'ต้องยื่นภาษีปีนี้' : 'You need to file this year') : (th ? 'ยังไม่ถึงเกณฑ์ยื่น (' + W.line + ')' : 'Not required to file yet (line ' + W.line + ')') })),
        h('div', { class: 'w-taxtiles' },
          h('div', {}, h('small', { text: th ? 'รายได้ปีนี้' : 'Income this year' }), h('b', { text: W.gross })),
          h('div', {}, h('small', { text: th ? 'เงินได้สุทธิ' : 'Taxable income' }), h('b', { text: W.net }))),
        sec.footer ? h('div', { class: 'w-sec-f', text: sec.footer }) : null);
    }
    if (hero && pg === 'subs') {
      const up = secs.flatMap(x => x.rows || []).find(r => r.type !== 'hero' && r.button && r.button.title);
      if (!up) return lemonCard(hero);
      const btn = h('button', { class: 'lc-btn', text: up.button.title, onclick: () => send('screen', 'button', up.button.id) });
      return lemonCard({ small: up.payCap || up.caption || hero.small, name: up.title, big: up.pay || up.value || '', sub: hero.small + ' ' + hero.big, mas: hero.mas }, { btn, cls: 'bill' });
    }
    if (hero && pg === 'debts') {
      const owed = secs.flatMap(x => x.rows || []).filter(r => String(r.id || '').indexOf('p:') === 0 && r.vk === 'income');
      const btn = h('button', { class: 'lc-btn', text: L('Split bill'), onclick: () => send('screen', 'action', 'add') });
      const side = h('div', { class: 'lc-col' }, owed.slice(0, 3).map(r => personAv('button', 'cav', r.title, { 'aria-label': r.title, onclick: () => send('screen', 'row', r.id) })),
        h('button', { class: 'cav add', 'aria-label': L('Add'), onclick: () => send('screen', 'action', 'add') }, svg('plus', false, 20)));
      return lemonCard(hero, { btn, side });
    }
    if (hero && pg === 'summary-balance') {
      const s = lemonCard(hero);
      s.firstChild.classList.add('wq');
      s.firstChild.appendChild(h('div', { class: 'w-quick' }, [['entry', 'plus', 'Add'], ['subs', 'repeat', 'Bills'], ['debts', 'debt', 'Debts'], ['recent', 'clock', 'Recent']].map(([pgn, ic, lb]) =>
        h('button', { class: 'q', onclick: () => act(pgn) }, h('span', { class: 'qi' }, svg(ic, false, 22)), h('span', { class: 'ql', text: L(lb) })))));
      return s;
    }
    if (hero) return lemonCard(hero);
    if (pg.indexOf('person-') === 0 && rows.length === 2 && rows.every(r => r.type === 'button')) {
      const ask = rows.find(r => r.id === 'paylink'), paid = rows.find(r => r.id === 'paidall');
      if (ask && paid) return h('section', { class: 'w-sec' }, h('div', { class: 'w-twin' },
        h('button', { class: 'tw y', onclick: () => send('screen', 'button', ask.id) }, svg('bell', false, 18), h('span', { text: ask.title })),
        h('button', { class: 'tw', onclick: () => send('screen', 'button', paid.id), text: paid.title })), sec.footer ? h('div', { class: 'w-sec-f', text: sec.footer }) : null);
    }
    if (pg === 'goal' && rows.length === 1 && rows[0].type === 'bar' && rows[0].mas === 'goal') {
      const r = rows[0], w = Math.min(1, Math.max(0, r.w || 0)), C = 2 * Math.PI * 80;
      const mood = r.k === 'ok' ? 'love' : w < 0.1 ? 'sleepy' : w >= 0.5 ? 'wave' : 'smile';
      return h('section', { class: 'w-sec w-gbig' }, h('div', { class: 'ring', html: '<svg viewBox="0 0 200 200" width="200" height="200"><circle cx="100" cy="100" r="80" fill="none" stroke="var(--chip)" stroke-width="22"/><circle cx="100" cy="100" r="80" fill="none" stroke="var(--lem)" stroke-width="22" stroke-linecap="round" stroke-dasharray="' + (C * w).toFixed(1) + ' ' + C.toFixed(1) + '" transform="rotate(-90 100 100)"/></svg>' },
        h('div', { class: 'in' }, lemon(mood, 54, r.k === 'ok' ? { celebrate: true } : null), h('b', { text: r.hp ? '**%' : Math.round(w * 100) + '%' }))),
        h('div', { class: 'gv', text: r.value || '' }), r.note ? h('div', { class: 'gn', text: r.note }) : null);
    }
    return null;
  }

  /* account and asset tiles: a blob of the bank's own colour in the top-left corner holds the round logo,
     the name sits beside it and the balance in the middle. The colour is read from the logo itself (cached),
     else cash green, else a steady colour picked from the name. */
  const BLOB_COLS = ['#14a04a', '#ff6a13', '#1aa9b8', '#1b9ad6', '#1d4fd8', '#6b3fb5', '#f08a12', '#c2185b', '#c9971c', '#2563c9'];
  const blobTint = {};
  const nameCol = t => { let k = 0; for (const ch of String(t || '')) k = (k * 31 + ch.charCodeAt(0)) % BLOB_COLS.length; return BLOB_COLS[k]; };
  const logoCol = (src, done) => {
    if (blobTint[src] !== undefined) { if (blobTint[src]) done(blobTint[src]); return; }
    const img = new Image();
    img.onload = () => {
      let col = '';
      try {
        const N = 24, cv = document.createElement('canvas'); cv.width = cv.height = N;
        const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0, N, N);
        const d = cx.getImageData(0, 0, N, N).data, bins = {};
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], g = d[i + 1], b = d[i + 2], mx = Math.max(r, g, b), mn = Math.min(r, g, b);
          if (d[i + 3] < 200 || mx < 60 || mx - mn < 60) continue;        // skip clear, dark and grey pixels
          const k = (r >> 5) + ',' + (g >> 5) + ',' + (b >> 5), o = bins[k] || (bins[k] = { n: 0, r: 0, g: 0, b: 0 });
          o.n++; o.r += r; o.g += g; o.b += b;
        }
        const best = Object.values(bins).sort((a, b) => b.n - a.n)[0];
        if (best && best.n >= 6) col = '#' + [best.r, best.g, best.b].map(v => Math.round(v / best.n).toString(16).padStart(2, '0')).join('');
      } catch (e) { /* a picture from another site cannot be read: keep the name's colour */ }
      blobTint[src] = col; if (col) done(col);
    };
    img.onerror = () => { blobTint[src] = ''; };
    img.src = src;
  };
  const BLOB_PATH = 'M0 0H78C62 0 58 12 58 26C58 46 44 58 24 60C10 61 2 70 0 88Z';
  // the banks' own colours for the logos the app ships (a logo's most common colour is not always the brand's, e.g. KBank's red ring)
  const BANK_COL = { kbank: '#14a04a', ktb: '#1ba5e1', scb: '#4e2a84', bbl: '#1e4598', krungsri: '#f2b705', ttb: '#0050f0', gsb: '#e2187d', baac: '#00a651', ghb: '#f58220',
    uob: '#0b3979', cimb: '#7e2f36', kkp: '#5b4b9a', lhb: '#6d6e71', icbc: '#c4161c', dime: '#1fb86b', make: '#1aa9b8', truemoney: '#ff6a13', kept: '#2d3192', ibank: '#00694b' };
  const shipCol = logo => { const m = /bank-([a-z]+)\.png/.exec(String(logo || '')); return m ? BANK_COL[m[1]] || '' : ''; };
  // tap: open · press and hold: hide or show this account / pocket / asset (like the Home balance card)
  function holdable(id, tap) {
    let t = 0, done = false; const end = () => clearTimeout(t);
    return { onclick: () => { if (done) { done = false; return; } tap(); }, oncontextmenu: e => e.preventDefault(),
      onpointerdown: () => { done = false; clearTimeout(t); t = setTimeout(() => { const on = window.LMHOLD ? window.LMHOLD(id) : null; if (on === null) return; done = true;
        if (navigator.vibrate) navigator.vibrate(12); showToast(L(on ? 'Amount hidden' : 'Amount shown'), null, null, 'ok'); }, 550); },
      onpointerup: end, onpointerleave: end, onpointercancel: end };
  }
  function blobTile(r, logo) {
    const col = shipCol(logo) || (logo && blobTint[logo]) || (isCash(r.title) ? '#2f9e64' : nameCol(r.title));
    const el = h('button', Object.assign({ class: 'w-tile w-btile', style: '--bc:' + col }, holdable(r.id, () => send('screen', 'row', r.id))),
      h('span', { class: 'bb', 'aria-hidden': 'true', html: '<svg width="96" height="92" viewBox="0 0 96 92"><path d="' + BLOB_PATH + '"/></svg>' }),
      bankAv('tav', r.title, logo, '#fff'),
      h('span', { class: 'bt' }, h('span', { class: 'tn', text: r.title }), r.sub ? h('span', { class: 'ts', text: r.sub }) : null),
      h('span', { class: 'tv ' + fmtVk(r.vk), text: r.value }));
    if (logo && !shipCol(logo) && blobTint[logo] === undefined) logoCol(logo, c => el.style.setProperty('--bc', c));
    return el;
  }
  /* a bank logo (user supplied) when there is one, else the first letter of the name */
  // cash has no bank logo: a banknote on mint instead of a letter
  const isCash = n => { const t = String(n || '').trim(); return t === 'Cash' || t === 'เงินสด' || t === L('Cash'); };
  const cashAv = (cls, px) => h('span', { class: cls + ' w-cashav', style: 'background:#D7F2E3;--tav-bg:#D7F2E3' }, svg('cash', false, px));
  const bankAv = (cls, name, logo, bg) => logo
    ? h('span', { class: cls + ' lg', style: 'background:#fff' }, h('img', { src: logo, alt: '' }))
    : isCash(name) ? cashAv(cls, 18)
    : h('span', { class: cls, style: 'background:' + bg + ';--tav-bg:' + bg, text: initialOf(name) });
  // a person's picture: a DiceBear face (Jonna, or Jonna Kids) drawn on this device from the name, or the person's own pick; initials until avatars.js has loaded
  const avCfg = name => (window.LMPAV ? window.LMPAV(name) : null) || { seed: String(name || '').trim().toLowerCase(), kids: false };
  const fillAv = el => {
    const name = el.getAttribute('data-avn'), c = avCfg(name);
    if (window.LMAvatar) { el.innerHTML = window.LMAvatar.svg(c.seed, c.kids); el.classList.add('has-av'); }
    else el.textContent = initialOf(name);
  };
  const personAv = (tag, cls, name, extra) => { const el = h(tag, Object.assign({ class: cls + ' p-av', style: 'background:' + pastel(name), 'data-avn': name }, extra || {})); fillAv(el); return el; };
  window.addEventListener('lmavatar', () => document.querySelectorAll('[data-avn]').forEach(fillAv));
  // tap the picture on a person's page: grown-up or kid, or another face
  function openAvPicker(name) {
    const c = avCfg(name), pick = v => { close(); send('screen', 'pav', Object.assign({ name }, v)); setTimeout(() => document.querySelectorAll('[data-avn]').forEach(fillAv), 30); };   // the page model does not change, so redraw the faces here
    const ov = h('div', { class: 'w-avpick-ov', onclick: e => { if (e.target === ov) close(); } });
    const close = () => ov.remove();
    const face = (kids, seed) => h('span', { class: 'fc', html: window.LMAvatar ? window.LMAvatar.svg(seed, kids) : '' });
    const nextSeed = c.seed + '·' + Math.random().toString(36).slice(2, 7);
    ov.appendChild(h('div', { class: 'w-avpick', role: 'dialog' },
      h('div', { class: 'hd', text: name }),
      h('div', { class: 'opts' },
        h('button', { class: 'op' + (!c.kids ? ' on' : ''), onclick: () => pick({ kids: false }) }, face(false, c.seed), h('span', { text: L('Grown-up') })),
        h('button', { class: 'op' + (c.kids ? ' on' : ''), onclick: () => pick({ kids: true }) }, face(true, c.seed), h('span', { text: L('Kid') }))),
      h('button', { class: 'w-btn', onclick: () => pick({ seed: nextSeed }) }, L('New face')),
      h('button', { class: 'lk', onclick: () => pick({ reset: true }) }, L('Back to the first face'))));
    (document.getElementById('webui') || document.body).appendChild(ov);
  }
  const SET_IC = { 'sub:account': 'ik_user', 'sub:accounts': 'ik_bank', 'sub:cards': 'ik_card', 'sub:open': 'ik_start', 'sub:pay': 'ik_pay', 'sub:expense': 'ik_down', 'sub:income': 'ik_up',
    'sub:travel': 'ik_route', 'sub:merchants': 'ik_shop', 'sub:people': 'ik_people', 'sub:fare': 'ik_train', 'sub:tax': 'ik_tax', 'sub:backup': 'ik_save', 'sub:connect': 'ik_link', 'sub:appearance': 'ik_palette' };
  const DCOL = ['#93C9A9', '#E2A587', '#BEB4DF', '#9BB0E0', '#E6CF7A', '#DDB0C4'];
  const dcol = t => { let k = 0; for (const ch of String(t || '')) k = (k * 31 + ch.charCodeAt(0)) % DCOL.length; return DCOL[k]; };

  /* Profile (web): photo and name, three numbers, tools */
  function renderProfile(sc, reset) {
    const st = main.scrollTop, W = sc.web, th = isTh();
    main.textContent = '';
    const av = (((sc.sections || [])[0] || {}).rows || [])[0];
    const wrap = h('div', { class: 'w-prof' });
    if (av && av.type === 'avatar') {
      const a = renderRow(Object.assign({}, av, { sub: [W.email, W.sync ? (th ? 'ซิงก์: ' : 'Sync: ') + W.sync : ''].filter(Boolean).join(' · ') }), { edit: false, i: 0, lastMove: -1, rows: [av], model: sc });
      const pic = a.querySelector('.w-av-big');
      if (pic && !av.photo && W.name) { pic.textContent = initialOf(W.name); pic.classList.add('ini'); }
      wrap.appendChild(a);
    }
    wrap.appendChild(h('div', { class: 'w-pstats' }, (W.stats || []).map((x, i) => h('div', { class: 'c' + i }, h('b', { text: x.v }), h('span', { text: L(x.l) })))));
    // tools and settings
    const tool = (label, color, fn, value, icon, nav) => h('button', { class: 'w-trow', onclick: fn },
      h('span', { class: 'ic tile dl', style: '--tile:' + color }, svg(icon, false, 17)), h('span', { class: 'n', text: L(label) }),
      value ? h('span', { class: 'v', text: value }) : null, nav === false ? null : h('span', { class: 'wchev' }, svg('right', false, 16)));
    wrap.append(h('div', { class: 'w-sec-h' }, h('span', { text: L('Tools') })), h('div', { class: 'w-tcard' },
      tool('Receive money (QR)', '#7ED9A6', () => openQR(), '', 'ik_qr'),
      tool('Tax estimate', '#FF8A4C', () => send('screen', 'row', 'tax'), '', 'ik_tax'),
      tool('Train fare type', '#5E8BFF', () => send('screen', 'row', 'fare'), L(W.fare || ''), 'ik_train'),
      tool('PromptPay number', '#F7D24A', () => send('screen', 'row', 'pay'), W.pp ? '' : L('Not set'), 'ik_pay'),
      tool('How to use', '#C3B4FA', () => send('screen', 'row', 'help'), '', 'ik_help')));
    wrap.append(h('div', { class: 'w-sec-h' }, h('span', { text: L('Account') })), h('div', { class: 'w-tcard' },
      tool('Settings', '#F6A6C8', () => send('screen', 'row', 'settings'), '', 'ik_gear'),
      tool('Hide amounts', '#B8B2A8', () => { window.LMSETHIDE(!window.LMHIDE); if (lastModel) apply(lastModel); showToast(L(window.LMHIDE ? 'Amounts hidden' : 'Amounts shown'), null, null, 'ok'); }, L(W.hide ? 'On' : 'Off'), 'eye', false),
      tool('Sync now', W.syncBad ? '#FF8F8F' : '#7ED9A6', () => send('screen', 'row', 'psync'), W.sync, 'ik_sync', false)));
    wrap.appendChild(h('button', { class: 'w-pout', text: L(W.signedIn ? 'Account & sign out' : 'Sign in or create account'), onclick: () => send('screen', 'row', 'account') }));
    main.appendChild(wrap);
    main.scrollTop = reset ? 0 : st;
  }

  function renderListInto(container, model, opts) {
    const st = container.scrollTop;
    container.textContent = '';
    const edit = !!model.edit;
    const list = h('div', { class: 'w-list' });
    if (model.search !== undefined) {
      const s = h('input', { class: 'w-search', type: 'search', placeholder: L('Search note, category, amount, #tag'), 'data-rid': '__search', autocomplete: 'off' });
      s.value = model.search || '';
      s.addEventListener('input', () => send('screen', 'search', s.value));
      list.appendChild(s);
      // filters: one chip each (date, type, category, account, amount, #tag); a chip opens a list to pick from
      if (model.filters) {
        const row = h('div', { class: 'w-filters', role: 'toolbar', 'aria-label': L('Filters') });
        if (model.filterOn) row.appendChild(h('button', { class: 'w-fchip clr', 'aria-label': L('Clear filters'), onclick: () => send('screen', 'filter', { id: '__clear' }) }, svg('x', false, 14)));
        // one-tap chips: big amounts, possible double entries, recurring payments (tap again to turn off)
        if (model.quick) model.quick.items.forEach(q => row.appendChild(h('button', { class: 'w-fchip q' + (model.quick.sel === q.v ? ' on' : ''), 'aria-pressed': model.quick.sel === q.v ? 'true' : 'false',
          onclick: () => send('screen', 'filter', { id: 'quick', v: model.quick.sel === q.v ? '' : q.v }) }, h('span', { text: { big: '💸 ', dup: '👯 ', rec: '🔁 ' }[q.v] + L(q.n) }))));
        model.filters.forEach(fl => {
          const cur = fl.items.find(x => x.v === fl.sel), on = !!cur && cur.v !== fl.items[0].v;
          row.appendChild(h('button', { class: 'w-fchip' + (on ? ' on' : ''), 'aria-haspopup': 'dialog', onclick: () => pickFilter(fl) },
            h('span', { text: on ? (fl.id === 'tag' ? cur.n : L(cur.n)) : L(fl.title) }), svg('down', false, 14)));
        });
        list.appendChild(row);
      }
    }
    const isBal = model.page === 'summary-balance', heroIdx = (model.sections || []).findIndex(sc => (sc.rows || []).some(r => r.type === 'hero')), sparkOn = isBal && (model.sections || []).some(sc => (sc.rows || []).some(r => r.type === 'spark')) ? 1 : 0;
    (model.sections || []).forEach((sec, si) => {
      const special = edit ? null : buildSpecial(model, sec, si);
      if (special === false) return;
      if (special) { list.appendChild(special); return; }
      const wrap = h('section', { 'data-si': si, class: 'w-sec' + (isBal ? ' bal' : '') + (model.page === 'recent' || sec.mini ? ' mini' : '') + (/^(txn|goal)$/.test(model.page) ? ' dash' : '') });
      const rows = sec.rows || [];
      // Balance: accounts and other assets can be shown as tiles or as a list (kept on this device)
      const tileSec = isBal && !edit && rows.length && (rows.every(r => String(r.id || '').indexOf('as:') === 0) || si === heroIdx + 1 + sparkOn);
      const viewKey = tileSec && rows.every(r => String(r.id || '').indexOf('as:') === 0) ? 'balViewAssets' : 'balView';   // each section keeps its own choice
      const asList = tileSec && localStorage.getItem(viewKey) === 'list';
      if (sec.header) {
        const hd = h('div', { class: 'w-sec-h' }, h('span', { text: sec.header.title || '' }));
        const tools = tileSec ? h('div', { class: 'w-sec-tools' }) : hd;
        if (tileSec) tools.appendChild(h('button', { class: 'w-vt', 'aria-label': L(asList ? 'Show as tiles' : 'Show as list'), title: L(asList ? 'Show as tiles' : 'Show as list'),
          onclick: e => {   // redraw just this section, so the cards around it (and their animations) stay as they are
            localStorage.setItem(viewKey, asList ? 'tiles' : 'list');
            const live = e.currentTarget.closest('.w-sec'), tmp = h('div');
            renderListInto(tmp, model, Object.assign({}, opts, { reset: false }));
            const fresh = tmp.querySelector('.w-sec[data-si="' + si + '"]');
            if (live && fresh) live.replaceWith(fresh); else renderListInto(container, model, Object.assign({}, opts, { reset: false }));
          } }, svg(asList ? 'vgrid' : 'vlist', false, 18)));
        if (sec.header.action) tools.appendChild(h('button', { class: 'act', text: sec.header.action.title, onclick: () => send('screen', 'action', sec.header.action.id) }));
        else if (sec.header.trailing) tools.appendChild(h('span', { class: 'tr', text: sec.header.trailing }));
        if (tileSec) hd.appendChild(tools);
        wrap.appendChild(hd);
      }
      const bare = sec.bare || (rows.length > 0 && rows.every(r => r.type === 'nav' || (r.type === 'seg' && r.plain) || r.type === 'button'));
      const pg = model.page;
      const isAcc = ((isBal && si === heroIdx + 1 + sparkOn) || sec.tiles) && rows.length && !edit && !asList;
      const isPeople = pg === 'debts' && !edit && rows.length && rows.every(r => String(r.id || '').indexOf('p:') === 0 && r.vk !== 'expense');
      const isNw = isBal && sec.kind === 'nw' && rows.some(r => r.type === 'row') && !edit;
      const isAssets = isBal && sec.kind === 'assets' && rows.length && rows.every(r => String(r.id || '').indexOf('as:') === 0) && !edit && !asList;
      const ctxr = { edit, i: 0, lastMove: -1, rows, model };
      let card;
      if (isAcc) {
        card = h('div', { class: 'w-tiles' }, rows.map(r => blobTile(r, r.logo || '')));
      } else if (isAssets) {   // other assets: tiles like the accounts above, with the type and last update under the value
        card = h('div', { class: 'w-tiles' }, rows.map(r => blobTile(r, '')));
      } else if (asList) {   // the same accounts / assets as a compact list, logo on the left
        card = h('div', { class: 'w-group w-blist' }, rows.map(r => h('button', Object.assign({ class: 'w-row tap' }, holdable(r.id, () => send('screen', 'row', r.id))),
          bankAv('tav', r.title, r.logo || '', pastel(r.title)),
          h('div', { class: 'wmid' }, h('div', { class: 'ti', text: r.title || '' }), r.sub ? h('div', { class: 'su', text: r.sub }) : null),
          h('span', { class: 'va ' + fmtVk(r.vk), text: r.value || '' }))));
      } else if (isPeople) {
        card = h('div', { class: 'w-pills' }, rows.map(r => h('button', { class: 'w-fpill' + (r.vk === 'muted' ? ' done' : ''), onclick: () => send('screen', 'row', r.id) },
          personAv('span', 'fav', r.title),
          h('span', { class: 'fn', text: r.title }), h('span', { class: 'fv ' + fmtVk(r.vk), text: r.value }), r.vk === 'income' ? h('span', { class: 'fb' }, svg('bell', false, 14)) : null)));
      } else if (isNw) {
        const plain = rows.filter(r => r.type === 'row'), nw = plain[plain.length - 1], parts = plain.slice(0, -1), chart = rows.find(r => r.type === 'chart');
        card = h('div', { class: 'w-nw' },
          h('div', { class: 'w-nwcard' }, h('div', { class: 'k', text: nw.title }), h('div', { class: 'v' + (nw.vk === 'neg' ? ' neg' : ''), text: nw.value }), nw.sub ? h('span', { class: 'chip', text: nw.sub }) : null),
          parts.length ? h('div', { class: 'w-nwparts' }, parts.map(r => h('div', { class: 'w-nwpart' }, h('div', { class: 'k', text: r.title }), h('div', { class: 'v ' + fmtVk(r.vk), text: r.value })))) : null,
          chart ? h('div', { class: 'w-group' }, renderRow(chart, ctxr)) : null);
      } else {
        card = h('div', { class: 'w-group' + (bare ? ' bare' : '') });
        let lastMove = -1; rows.forEach((r, i) => { if (r.move != null) lastMove = i; });
        rows.forEach((r, i) => { const el = renderRow(r, { edit, i, lastMove, rows, model }); if (el) card.appendChild(el); });
      }
      if (isBal && si === heroIdx && !edit) {
        const hero = card.querySelector('.w-hero');
        if (hero) hero.appendChild(h('div', { class: 'w-quick' }, [['entry', 'plus', 'Add'], ['subs', 'repeat', 'Bills'], ['debts', 'debt', 'Debts'], ['recent', 'clock', 'Recent']].map(([pgn, ic, lb]) =>
          h('button', { class: 'q', onclick: () => act(pgn) }, h('span', { class: 'qi' }, svg(ic, false, 22)), h('span', { class: 'ql', text: L(lb) })))));
      }
      wrap.appendChild(card);
      if (sec.footer && !isBal && (String(model.page || '').indexOf('settings') !== 0 || sec.keepFoot)) wrap.appendChild(h('div', { class: 'w-sec-f', text: sec.footer }));   // Settings: only the notes that must stay
      list.appendChild(wrap);
    });
    container.appendChild(list);
    container.scrollTop = opts && opts.reset ? 0 : st;
  }

  function renderRow(r, ctx) {
    const t = r.type || 'row';
    const id = r.id || '';
    switch (t) {
      case 'hero': return h('div', { class: 'w-hero' + (r.mas ? ' has-lm' : '') },
        r.mas ? h('span', { class: 'w-hero-lm' }, h('i', { class: 'hill' }), lemon(r.mas, 46)) : null,
        h('div', { class: 'small', text: r.small || '' }),
        h('div', { class: 'wbig' + (r.neg ? ' neg' : '') }, r.big || '', r.unit ? h('small', { text: r.unit }) : null),
        r.sub ? h('div', { class: 'sub', text: r.sub }) : null);
      case 'empty': return h('div', { class: 'w-empty' + (r.mascot ? ' has-lm' : '') }, r.mascot ? lemon(r.mascot, 84) : null, h('div', { text: r.text || '' }));
      case 'note': return h('div', { class: 'w-note-t ' + (r.nk || ''), text: r.text || '' });
      case 'button': return h('div', { class: 'w-btnrow' + (r.glass ? ' glass' : '') },
        h('button', { class: 'w-btn' + (r.glass ? ' g' : '') + (r.style === 'danger' ? ' danger' : ''), text: r.title || '', onclick: () => send('screen', 'button', id) }));
      case 'seg': {
        const el = seg((r.items || []).map(i => ({ v: i.v, n: i.n })), r.sel, v => send('screen', 'seg', { id, v }), r.plain ? 'plain' : '');
        if (r.title) return h('div', { class: 'w-segrow labeled' + (isTh() ? '' : ' stack') }, h('span', { class: 'sl', text: L(r.title) }), el);   // English words are longer: the label goes above, the choices take the full width
        return h('div', { class: 'w-segrow' + (r.plain ? ' plain' : '') }, el);
      }
      case 'nav': return h('div', { class: 'w-nav' },
        h('button', { class: 'w-round', 'aria-label': 'prev', onclick: () => send('screen', 'nav', 'prev') }, svg('back', false, 20)),
        h('div', { class: 'ttl', text: r.title || '', onclick: () => send('screen', 'nav', 'today') }),
        r.today ? h('button', { class: 'w-today', text: L('Today'), onclick: () => send('screen', 'nav', 'today') }) : null,
        h('button', { class: 'w-round', disabled: r.next === false, 'aria-label': 'next', onclick: () => send('screen', 'nav', 'next') }, svg('right', false, 20)));
      case 'totals': return h('div', { class: 'w-totals' }, (r.items || []).map(it =>
        h('div', { class: 'wcol' }, h('div', { class: 'l', text: it.l || '' }), h('div', { class: 'v ' + (it.k || ''), text: it.v || '' }))));
      case 'avatar': {
        const pic = !r.photo && r.av ? personAv('span', 'w-av-big has', r.av)   // someone with no photo: the same face as on their Debts page
          : h('span', { class: 'w-av-big' + (r.photo ? ' has' : '') }, r.photo ? h('img', { src: r.photo, alt: '' }) : svg('person', false, 56));
        const badge = r.tap ? h('button', { class: 'w-av-badge', 'aria-label': L('Change photo'), onclick: ev => {
          ev.stopPropagation();
          const items = [{ title: L('Choose photo'), icon: 'photo', run: () => send('screen', 'row', id) }];
          if (r.rm) items.push({ title: L('Remove photo'), icon: 'trash', bad: true, run: () => send('screen', 'row', 'rmphoto') });
          openMenu(ev.currentTarget, items);
        } }, svg('camera', false, 17)) : null;
        const nm = h('div', { class: 'nm' }, h('span', { text: r.name || '' }));
        if (r.editId) {
          const show = () => { nm.textContent = ''; nm.append(h('span', { text: r.name || '' }), pen); nameEdit = null; };
          const pen = h('button', { class: 'w-pen', 'aria-label': L('Edit name'), onclick: () => {
            const inp = h('input', { class: 'w-nameinp', type: 'text', value: r.raw || '', placeholder: L('Your name'), maxlength: '40', enterkeyhint: 'done' });
            const commit = () => { const v = inp.value.trim(); r.raw = v; if (v) r.name = v; send('screen', 'field', { id: r.editId, v: inp.value }); show(); };
            const ok = h('button', { class: 'w-nameok', 'aria-label': L('Save'), onclick: commit }, svg('check', false, 18));
            const no = h('button', { class: 'w-nameno', 'aria-label': L('Cancel'), onclick: show }, svg('x', false, 18));
            inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); commit(); } else if (e.key === 'Escape') show(); });
            nm.textContent = ''; nm.classList.add('editing');
            nm.append(inp, ok, no);
            nameEdit = { inp, orig: r.raw || '', commit };
            inp.focus(); inp.select();
          } }, svg('pencil', false, 16));
          nm.appendChild(pen);
        }
        return h('div', { class: 'w-avatar' }, h('span', { class: 'w-av-hold' }, pic, badge), nm, r.sub ? h('div', { class: 'sb', text: r.sub }) : null);
      }
      case 'pavrow': {   // a person's DiceBear face (Settings → People); tap to change it
        const open = () => openAvPicker(r.name);
        return h('div', { class: 'w-pavrow', role: 'button', tabindex: '0', onclick: open }, personAv('span', 'fc', r.name), h('span', { class: 'w-btn', text: L('Change picture') }));
      }
      case 'photo': {
        const box = h('div', { class: 'w-photo' + (r.photo ? ' has' : '') + (r.logo ? ' logo' : '') + (r.fit ? ' fit' : '') }, r.photo ? h('img', { src: r.photo, alt: '' }) : h('div', { class: 'hint' }, svg('photo', false, 36), h('span', { text: r.title || '' })));
        const el = h('div', { class: 'w-photorow' + (r.tap ? ' tap' : '') }, box);
        if (r.tap) { el.setAttribute('role', 'button'); el.tabIndex = 0; el.addEventListener('click', () => send('screen', 'row', id)); }
        return el;
      }
      case 'bar': {
        const k = r.k || '';
        const tapBar = r.tap ? { class: 'w-bar tap', role: 'button', tabindex: '0', onclick: () => send('screen', 'row', id) } : { class: 'w-bar' };
        const bm = r.mas === 'goal' ? (k === 'ok' ? 'love' : (r.w || 0) < 0.1 ? 'sleepy' : (r.w || 0) >= 0.5 ? 'wave' : 'smile') : r.mas === 'budget' ? (k === 'over' ? 'tears' : k === 'warn' ? 'worried' : 'smile') : '';
        if (bm) tapBar.class += ' has-lm';
        if (r.mas === 'goal') {
          const w = Math.min(1, Math.max(0, r.w || 0)), C = 2 * Math.PI * 27;
          const ring = h('span', { class: 'w-ring', html: '<svg viewBox="0 0 64 64" width="64" height="64"><circle cx="32" cy="32" r="27" fill="none" stroke="var(--chip)" stroke-width="8"/><circle cx="32" cy="32" r="27" fill="none" stroke="var(--lem)" stroke-width="8" stroke-linecap="round" stroke-dasharray="' + (C * w).toFixed(1) + ' ' + C.toFixed(1) + '" transform="rotate(-90 32 32)"/></svg>' }, h('b', { text: (r.hp ? '**%' : Math.round(w * 100) + '%') }));
          const g = h('div', { class: 'w-goal' + (r.tap ? ' tap' : '') }, ring, h('div', { class: 'gm' }, h('div', { class: 'gt', text: r.title || '' }), h('div', { class: 'gv', text: r.value || '' }), r.note ? h('div', { class: 'gn k-' + k, text: r.note }) : null), bm ? h('span', { class: 'gl' }, lemon(bm, 40, k === 'ok' ? { celebrate: true } : null)) : null);
          if (r.tap) { g.setAttribute('role', 'button'); g.tabIndex = 0; g.addEventListener('click', () => send('screen', 'row', id)); }
          return g;
        }
        return h('div', tapBar,
          bm ? h('span', { class: 'w-bar-lm' }, h('i', { class: 'hill' }), lemon(bm, 46, r.mas === 'goal' && k === 'ok' ? { celebrate: true } : null)) : null,
          h('div', { class: 'wtop' }, h('span', { class: 'n', text: r.title || '' }), h('span', { class: 'v', text: r.value || '' })),
          h('div', { class: 'wtrack' }, h('i', { class: 'k-' + k, style: 'width:' + Math.round(Math.min(1, Math.max(0, r.w || 0)) * 1000) / 10 + '%' })),
          r.note ? h('div', { class: 'note k-' + k, text: r.note }) : null);
      }
      case 'spark': {
        const mx = Math.max(1, ...(r.bars || [0]));
        return h('div', { class: 'w-spark' }, h('div', { class: 'sh' }, h('span', { text: r.title || '' }), h('b', { text: r.value || '' })),
          h('div', { class: 'sb' }, (r.bars || []).map((v, i) => h('span', { class: 'sc' + (i === r.hi && v > 0 ? ' hi' : '') }, h('i', { style: 'height:' + Math.max(6, Math.round(v / mx * 100)) + '%' }), h('em', { text: (r.labels || [])[i] || '' })))));
      }
      case 'stack': return renderStack(r);
      case 'donut': return renderDonut(r);
      case 'table': return h('div', { class: 'w-table', role: 'table' },
        h('div', { class: 'tr th', role: 'row' }, (r.cols || []).map(c => h('span', { role: 'columnheader', text: c }))),
        (r.rows || []).map(x => h(x.id ? 'button' : 'div', { class: 'tr' + (x.k ? ' ' + x.k : ''), role: 'row', onclick: x.id ? () => send('screen', 'row', x.id) : null },
          (x.cells || []).map(c => h('span', { role: 'cell', text: c })))));
      case 'chart': return renderChart(r);
      case 'field': return String(r.id || '').indexOf('ds:') === 0 ? renderShare(r, ctx) : renderField(r);
      case 'switch': {
        const cb = h('input', { type: 'checkbox', class: 'w-switch', 'data-rid': id });
        cb.checked = !!r.on;
        cb.addEventListener('change', () => send('screen', 'toggle', { id, on: cb.checked }));
        return h('label', { class: 'w-row' }, h('div', { class: 'wmid' }, h('div', { class: 'ti', text: r.title || '' })), cb);
      }
      case 'date': {
        const inp = h('input', { type: 'date', class: 'w-date inline', 'data-rid': id });
        inp.value = r.value || '';
        inp.addEventListener('change', () => send('screen', 'field', { id, v: inp.value }));
        return h('label', { class: 'w-row' }, h('div', { class: 'wmid' }, h('div', { class: 'ti', text: r.title || '' })), inp);
      }
      case 'skins': {
        const sw = (r.items || []).map(k => h('button', { class: 'w-skin' + (k === r.sel ? ' on' : ''), 'aria-label': k, title: k, style: 'background:' + ((r.hex || {})[k] || '#f5c518'), onclick: () => send('screen', 'chip', { id, v: k }) }));
        if (r.custom) {   // last circle: pick any colour
          const inp = h('input', { type: 'color', class: 'w-skin-in', value: /^#[0-9a-f]{6}$/i.test(r.sel || '') ? r.sel : '#f5c518', 'aria-label': L('Choose a colour') });
          inp.addEventListener('change', () => send('screen', 'chip', { id, v: inp.value, pick: true }));
          sw.push(h('label', { class: 'w-skin add', title: L('Choose a colour') }, h('span', { html: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>' }), inp));
        }
        const row = h('div', { class: 'w-skins' + (r.custom ? ' scroll' : '') }, ...sw);
        if (r.custom) {   // one row that scrolls sideways (finger, trackpad, or the mouse wheel)
          row.addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && row.scrollWidth > row.clientWidth) { row.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
          requestAnimationFrame(() => { const on = row.querySelector('.w-skin.on'); if (on && on.offsetLeft + on.offsetWidth > row.clientWidth) row.scrollLeft = on.offsetLeft - row.clientWidth / 2 + on.offsetWidth / 2; });
        }
        return row;
      }
      case 'iconprev': return h('div', { class: 'w-icprev' }, icTile(r.icon, 'pv', '', 34));   // the icon being picked, big
      case 'swatches': return h('div', { class: 'w-swatch' }, SYM_HEX.map((c, i) => h('button', { type: 'button', class: String(i) === String(r.sel) ? 'on' : '', style: '--sym:' + c, 'aria-label': String(i + 1), onclick: () => send('screen', 'chip', { id, v: String(i) }) })));
      case 'symgrid': return h('div', { class: 'w-symgrid', style: '--sym:' + (/^c[0-9a-f]{6}$/i.test(String(r.col)) ? '#' + String(r.col).slice(1) : (SYM_HEX[+r.col] || SYM_HEX[10])) },
        (r.items || []).map(n => h('button', { type: 'button', class: n === r.sel ? 'on' : '', 'aria-label': n, html: symSvg('sf:' + n, 21), onclick: () => send('screen', 'chip', { id, v: n }) })));
      case 'chips': return h('div', { class: 'w-chiprow' }, chipFlow((r.items || []).map(i => ({ v: i.v, n: i.n, logo: i.logo })), r.sel, v => send('screen', 'chip', { id, v }), r.sels));
      default: return renderMoneyRow(r, ctx);
    }
  }

  function renderMoneyRow(r, ctx) {
    const id = r.id || '';
    const row = h('div', { class: 'w-row' + (r.tap ? ' tap' : '') });
    const inner = [];
    if (ctx.edit && r.del) inner.push(h('button', { class: 'w-minus', 'aria-label': L('Delete'), onclick: ev => { ev.stopPropagation(); send('screen', 'delete', r.del); } }, svg('x', false, 14)));
    if (ctx.model && ctx.model.page === 'settings:people' && r.type === 'row' && r.title) inner.push(personAv('span', 'ic tile owe', r.title));
    else if (r.logo && typeof r.logo === 'string') inner.push(h('span', { class: 'ic tile lg' }, h('img', { src: r.logo, alt: '' })));
    else if (!r.icon && !r.av && isCash(r.title) && ctx.model && (ctx.model.page === 'settings:accounts' || (!ctx.edit && r.value != null && !r.light))) inner.push(cashAv('ic tile', 20));
    else if (r.av) inner.push(personAv('span', 'ic tile owe', r.av));
    else if (r.icon) inner.push(isSym(r.icon) ? icTile(r.icon, 'ic tile', r.tint, 20) : h('span', { class: 'ic tile', style: '--tile:' + (r.tint || pastel(r.title)), text: r.icon }));
    else if (ctx.model && ctx.model.page === 'debts' && r.vk === 'expense' && String(id).indexOf('p:') === 0) inner.push(personAv('span', 'ic tile owe', r.title));
    else if (!ctx.edit && ctx.model && ctx.model.page === 'settings' && r.chevron && r.title) inner.push(SET_IC[id] ? h('span', { class: 'ic tile dl', style: '--tile:' + dcol(r.title) }, svg(SET_IC[id], false, 17)) : h('span', { class: 'ic tile dl', style: '--tile:' + dcol(r.title), text: initialOf(r.title) }));
    else if (ctx.model && r.type === 'row' && ctx.model.page === 'settings:accounts') inner.push(h('span', { class: 'ic tile dl', style: '--tile:' + pastel(r.title), text: initialOf(r.title) }));
    else if (!ctx.edit && r.value != null && !r.chevron && r.title && !r.light) {
      let hs = 0; for (const ch of String(r.title)) hs = (hs * 31 + ch.charCodeAt(0)) % 6;
      inner.push(h('span', { class: 'ic auto', style: '--av:var(--s' + (hs + 1) + ')', text: initialOf(r.title) }));
    }
    inner.push(h('div', { class: 'wmid' }, h('div', { class: 'ti' + (r.light ? ' light' : ''), text: r.title || '' }), r.sub ? h('div', { class: 'su', text: r.sub }) : null));
    if (r.value != null || r.caption) {
      inner.push(h('div', { class: 'rt' }, r.value != null ? h('div', { class: 'va ' + fmtVk(r.vk), text: r.value }) : null,
        r.caption ? h('div', { class: 'ca ' + (r.ck || ''), text: r.caption }) : null));
    }
    if (r.button) {
      const b = r.button;
      if (b.symbol) inner.push(h('button', { class: 'w-star' + (b.on ? ' on' : ''), 'aria-label': 'favorite', onclick: ev => { ev.stopPropagation(); send('screen', 'button', b.id); } }, svg(b.symbol === 'star.fill' || b.on ? 'star' : 'star', !!b.on, 20)));
      else inner.push(h('button', { class: 'w-pill', text: b.title || '', onclick: ev => { ev.stopPropagation(); send('screen', 'button', b.id); } }));
    }

    if (ctx.edit && r.move != null) inner.push(h('span', { class: 'w-grip', 'aria-hidden': 'true' }, svg('grip3', false, 20)));
    if (r.chevron) inner.push(h('span', { class: 'wchev' }, svg(r.chevron === 'up' ? 'up' : r.chevron === 'right' ? 'right' : 'down', false, 16)));
    inner.forEach(x => row.appendChild(x));
    if (ctx.edit && r.move != null) dragRow(row, r, ctx);
    if (r.tap) row.addEventListener('click', () => send('screen', 'row', id));
    if (!ctx.edit && r.del) return swipeRow(row, r.del);
    return row;
  }

  /* press and hold a row, then drag it up or down to change the order */
  function dragRow(row, r, ctx) {
    row.dataset.mv = '1';
    row.classList.add('w-dragrow');
    let timer = 0, on = false, x0 = 0, y0 = 0, st0 = 0, pid = null, sibs = [], from = 0, to = 0, hgt = 0, y = 0, raf = 0, sawDrag = false;
    const group = () => row.parentElement;
    const clear = () => { clearTimeout(timer); timer = 0; };
    const place = () => {
      const dy = y - y0 + (main.scrollTop - st0);
      row.style.transform = 'translateY(' + dy + 'px)';
      const cur = sibs[from].mid + dy;
      let t = from;
      sibs.forEach((s, k) => { if (k < from && cur < s.mid) t = Math.min(t, k); if (k > from && cur > s.mid) t = Math.max(t, k); });
      to = t;
      sibs.forEach((s, k) => {
        if (k === from) return;
        const shift = (from < to && k > from && k <= to) ? -hgt : (from > to && k < from && k >= to) ? hgt : 0;
        s.el.style.transform = shift ? 'translateY(' + shift + 'px)' : '';
      });
    };
    const scrollLoop = () => {
      if (!on) return;
      const mr = main.getBoundingClientRect(), edge = 70;
      let d = 0;
      if (y < mr.top + edge) d = -Math.ceil((mr.top + edge - y) / 6); else if (y > mr.bottom - edge) d = Math.ceil((y - (mr.bottom - edge)) / 6);
      if (d) { main.scrollTop += d; place(); }
      raf = requestAnimationFrame(scrollLoop);
    };
    const start = () => {
      const g = group(); if (!g) return;
      sibs = Array.from(g.children).filter(e => e.dataset && e.dataset.mv).map(e => { const b = e.getBoundingClientRect(); return { el: e, mid: b.top + b.height / 2 }; });
      from = sibs.findIndex(s => s.el === row); if (from < 0) return;
      to = from; hgt = row.getBoundingClientRect().height; st0 = main.scrollTop;
      on = true; sawDrag = true; row.classList.add('lifting'); g.classList.add('dragging');
      try { row.setPointerCapture(pid); } catch (e) { /* ignore */ }
      if (navigator.vibrate) { try { navigator.vibrate(8); } catch (e) { /* ignore */ } }
      raf = requestAnimationFrame(scrollLoop);
    };
    const finish = (commit) => {
      clear(); cancelAnimationFrame(raf);
      if (!on) return;
      on = false;
      const g = group();
      row.classList.remove('lifting'); if (g) g.classList.remove('dragging');
      sibs.forEach(s => { s.el.style.transform = ''; });
      row.style.transform = '';
      // the list is redrawn from the model: send the move (indexes inside the draft list)
      const base = ctx.i - from;
      if (commit && to !== from) send('screen', 'move', { key: r.move, from: base + from, to: base + to });
      setTimeout(() => { sawDrag = false; }, 0);
    };
    row.addEventListener('pointerdown', e => {
      if (e.button > 0 || e.target.closest('.w-star, input, textarea')) return;
      x0 = e.clientX; y0 = y = e.clientY; pid = e.pointerId; clear();
      timer = setTimeout(start, e.target.closest('.w-grip') ? 90 : 280);   // holding the ≡ handle lifts the row almost at once
    });
    row.addEventListener('pointermove', e => {
      if (on) { y = e.clientY; place(); return; }
      if (timer && (Math.abs(e.clientX - x0) > 9 || Math.abs(e.clientY - y0) > 9)) clear();   // a scroll or a swipe, not a long press
    });
    row.addEventListener('pointerup', () => { clear(); finish(true); });
    row.addEventListener('pointercancel', () => { clear(); finish(false); });
    row.addEventListener('touchmove', e => { if (on) e.preventDefault(); }, { passive: false });
    row.addEventListener('contextmenu', e => { if (timer || on) e.preventDefault(); });
    row.addEventListener('click', e => { if (sawDrag) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  }

  /* swipe a row left to reveal Delete (touch or mouse drag) */
  function swipeRow(row, delId) {
    const wrap = h('div', { class: 'w-swipe' });
    const del = h('button', { class: 'w-del', text: L('Delete'), onclick: () => send('screen', 'delete', delId) });
    wrap.append(del, row);
    let x0 = 0, dx = 0, drag = false, open = false, moved = false;
    const W = 88;
    del.style.visibility = 'hidden';   // only there while the row is pulled aside: otherwise its red shows as a hairline round the card's corners
    const set = (v, anim) => {
      row.style.transition = anim ? 'transform .3s cubic-bezier(.32,.72,0,1)' : 'none'; row.style.transform = 'translateX(' + v + 'px)';
      if (v < 0) del.style.visibility = 'visible';
      else if (!anim) del.style.visibility = 'hidden';
      else row.addEventListener('transitionend', () => { if (!open && !drag) del.style.visibility = 'hidden'; }, { once: true });
    };
    row.addEventListener('pointerdown', e => { if (e.button > 0) return; drag = true; moved = false; x0 = e.clientX - (open ? -W : 0); dx = open ? -W : 0; });
    row.addEventListener('pointermove', e => {
      if (!drag) return;
      dx = Math.max(-W - 20, Math.min(0, e.clientX - x0));
      if (Math.abs(dx) > 6) { moved = true; try { row.setPointerCapture(e.pointerId); } catch (_) {} }
      if (moved) set(dx, false);
    });
    const end = () => { if (!drag) return; drag = false; open = dx < -W / 2; set(open ? -W : 0, true); };
    row.addEventListener('pointerup', end); row.addEventListener('pointercancel', end);
    row.addEventListener('click', e => { if (moved) { e.stopImmediatePropagation(); e.preventDefault(); moved = false; } else if (open) { e.stopImmediatePropagation(); open = false; set(0, true); } }, true);
    return wrap;
  }

  /* split bill: one slider per friend (0 → the whole bill), with the exact amount still typed in the box */
  function renderShare(r, ctx) {
    const id = r.id, name = r.title || '';
    let total = 0;
    ((ctx.model && ctx.model.sections) || []).forEach(sc => (sc.rows || []).forEach(x => { if (x.id === 'damt') total = Number(String(x.value || '').replace(/,/g, '')) || 0; }));
    const inp = h('input', { class: 'sv', type: 'text', inputmode: 'decimal', placeholder: r.placeholder || '0.00', 'data-rid': id, value: r.value || '' });
    const rng = h('input', { type: 'range', class: 'w-range', min: '0', max: String(Math.max(1, Math.round(total))), step: '1', value: String(Math.round(Number(r.value) || 0)), 'aria-label': name, style: '--c:' + pastel(name) });
    const paint = () => { const mx = Number(rng.max) || 1; rng.style.setProperty('--p', Math.min(100, (Number(rng.value) || 0) / mx * 100) + '%'); };
    inp.addEventListener('input', () => { inp.value = inp.value.replace(/[^\d.,]/g, ''); rng.value = String(Math.round(Number(inp.value) || 0)); paint(); send('screen', 'field', { id, v: inp.value }); });
    rng.addEventListener('input', () => { inp.value = rng.value === '0' ? '' : rng.value; paint(); send('screen', 'field', { id, v: inp.value }); });
    paint();
    return h('div', { class: 'w-share' }, h('div', { class: 'shh' }, personAv('span', 'av', name), h('span', { class: 'nm', text: name }), h('span', { class: 'bt', text: '฿' }), inp), rng);
  }
  function renderField(r) {
    const id = r.id || '';
    const kb = r.kbd || 'text';
    const inp = h('input', {
      class: 'w-field' + (r.big ? ' wbig' : '') + (r.left ? ' left' : ''), 'data-rid': id, placeholder: r.placeholder || '', autocomplete: 'off', autocapitalize: kb === 'text' ? 'sentences' : 'none',
      type: kb === 'secure' ? 'password' : kb === 'url' ? 'url' : kb === 'email' ? 'email' : 'text',
      inputmode: kb === 'decimal' ? 'decimal' : kb === 'number' ? 'numeric' : null
    });
    inp.value = r.value || '';
    inp.addEventListener('input', () => {
      if (kb === 'decimal') inp.value = inp.value.replace(/[^\d.,]/g, '');
      if (kb === 'number') inp.value = inp.value.replace(/[^\d]/g, '');
      if (!r.lazy && !r.commit) send('screen', 'field', { id, v: inp.value });
    });
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') inp.blur(); });
    inp.addEventListener('blur', () => {
      if (r.commit) { const v = inp.value; if (v) { inp.value = ''; send('screen', 'commit', { id, v }); } }
      else if (r.lazy) send('screen', 'field', { id, v: inp.value });
    });
    const title = r.title && !r.big ? h('span', { class: 'ti' + (r.stack ? ' stack' : ''), text: r.title }) : null;
    return h('label', { class: 'w-row field' + (r.stack ? ' stacked' : '') + (r.big ? ' bigrow' : '') }, title, inp);
  }

  function renderStack(r) {
    const parts = r.parts || [];
    const total = parts.reduce((a, p) => a + (p.f || 0), 0) || 1;
    const colorOf = p => (p.c >= 0 && p.c < 6) ? 'var(--s' + (p.c + 1) + ')' : 'var(--s-other, var(--muted))';
    const bar = h('div', { class: 'w-stackbar' });
    parts.forEach(p => bar.appendChild(h('i', { style: 'flex:' + ((p.f || 0) / total) + ';background:' + colorOf(p) })));
    const leg = h('div', { class: 'w-legend' });
    parts.forEach(p => leg.appendChild(h('div', { class: 'wlg' }, h('i', { style: 'background:' + colorOf(p) }), h('span', { class: 'n', text: p.n || '' }), h('span', { class: 'wpc', text: (p.pct || 0) + '%' }), h('span', { class: 'v', text: p.v || '' }))));
    return h('div', { class: 'w-stack' }, bar, leg);
  }

  /* ---------- ring with pointers: each slice points out to its category icon ---------- */
  let donutSel = -1;
  function renderDonut(r) {
    const parts = (r.parts || []).filter(p => (p.f || 0) > 0);
    const total = parts.reduce((a, p) => a + p.f, 0) || 1;
    const colorOf = p => (p.c >= 0 && p.c < 6) ? 'var(--s' + (p.c + 1) + ')' : 'var(--s-other, var(--muted))';
    const X = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const W = 340, H = 282, cx = W / 2, cy = H / 2, R = 64, SW = 22, RO = R + SW / 2;
    const pt = (a, rr) => [cx + rr * Math.sin(a), cy - rr * Math.cos(a)];
    const f1 = n => Math.round(n * 10) / 10;
    if (donutSel >= parts.length) donutSel = -1;
    // slices
    let a0 = 0; const sl = parts.map((p, i) => { const a1 = a0 + p.f / total * Math.PI * 2; const o = { p, i, a0, a1, m: parts.length === 1 ? Math.PI / 2 : (a0 + a1) / 2 }; a0 = a1; return o; });
    const gap = parts.length > 1 ? 1.6 / R : 0;
    const arc = o => {
      if (parts.length === 1) return '<circle cx="' + cx + '" cy="' + cy + '" r="' + R + '"/>';
      const s0 = o.a0 + gap, s1 = Math.max(s0 + 0.001, o.a1 - gap);
      const [x0, y0] = pt(s0, R), [x1, y1] = pt(s1, R);
      return '<path d="M' + f1(x0) + ' ' + f1(y0) + 'A' + R + ' ' + R + ' 0 ' + (s1 - s0 > Math.PI ? 1 : 0) + ' 1 ' + f1(x1) + ' ' + f1(y1) + '"/>';
    };
    // pointer labels sit just outside their slice, on a straight line; slices too close together get their labels nudged apart a little
    const RI = RO + 28, MG = 40 / RI;
    sl.forEach(o => { o.la = o.m; });
    const ord = sl.slice().sort((a, b) => a.la - b.la), n = ord.length;
    if (n > 1) for (let it = 0; it < 200; it++) {
      let moved = false;
      for (let i = 0; i < n; i++) {
        const A = ord[i], B = ord[(i + 1) % n];
        let d = B.la - A.la; if (i === n - 1) d += Math.PI * 2;
        if (d < MG - 1e-4) { const k = (MG - d) / 2; A.la -= k; B.la += k; moved = true; }
      }
      if (!moved) break;
    }
    let g = '';
    sl.forEach(o => {
      const c = colorOf(o.p);
      const on = donutSel < 0 || donutSel === o.i;
      g += '<g class="dsl' + (donutSel === o.i ? ' sel' : '') + (on ? '' : ' dim') + '" data-i="' + o.i + '" style="--dc:' + c + '">';
      g += '<g class="arc" fill="none" stroke="' + c + '" stroke-width="' + (donutSel === o.i ? SW + 6 : SW) + '">' + arc(o) + '</g>';
      const [x1, y1] = pt(o.m, RO + 3), [ix, iy] = pt(o.la, RI);
      const tw = String(o.p.pct || 0).length * 8 + 9, td = 19 + tw / 2 * Math.abs(Math.sin(o.la)) + 8 * Math.abs(Math.cos(o.la));
      const tx = ix + td * Math.sin(o.la), ty = iy - td * Math.cos(o.la);
      const dx = ix - x1, dy = iy - y1, dl = Math.hypot(dx, dy) || 1, cut = Math.max(0, dl - 17);
      g += '<line class="ld" stroke="' + c + '" x1="' + f1(x1) + '" y1="' + f1(y1) + '" x2="' + f1(x1 + dx / dl * cut) + '" y2="' + f1(y1 + dy / dl * cut) + '"/>';
      g += '<circle class="dot" cx="' + f1(x1) + '" cy="' + f1(y1) + '" r="2.5" fill="' + c + '"/>';
      g += '<circle class="ib" cx="' + f1(ix) + '" cy="' + f1(iy) + '" r="16" fill="' + c + '" stroke="' + c + '"/>';
      g += isSym(o.p.ic) ? '<g class="ies" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" transform="translate(' + f1(ix - 8) + ' ' + f1(iy - 8) + ') scale(.6667)">' + symSvg(o.p.ic, 24).replace(/^<svg[^>]*>|<\/svg>$/g, '') + '</g>'
        : '<text class="ie" x="' + f1(ix) + '" y="' + f1(iy + 1) + '">' + X(o.p.ic || '•') + '</text>';
      g += '<text class="pc" x="' + f1(tx) + '" y="' + f1(ty + 1) + '">' + (o.p.pct || 0) + '%</text>';
      g += '</g>';
    });
    // the middle: the biggest slice, or the one tapped
    const cur = donutSel >= 0 ? parts[donutSel] : parts[0];
    const nm = String(cur ? cur.n || '' : ''); const nmS = nm.length > 11 ? nm.slice(0, 10) + '…' : nm;
    g += '<text class="ct" x="' + cx + '" y="' + (cy - 20) + '">' + X(donutSel >= 0 ? (cur.v || '') : L(r.top || 'Biggest expense')) + '</text>';
    g += '<text class="cn" x="' + cx + '" y="' + (cy + 2) + '">' + X(nmS) + '</text>';
    g += '<text class="cp" x="' + cx + '" y="' + (cy + 26) + '">' + (cur ? cur.pct || 0 : 0) + '%</text>';
    const box = h('div', { class: 'w-donut' });
    const draw = () => { const n = renderDonut(r); box.replaceWith(n); };
    const pick = i => { donutSel = donutSel === i ? -1 : i; draw(); };
    const fig = h('div', { class: 'dfig', html: '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + X(parts.map(p => p.n + ' ' + p.pct + '%').join(', ')) + '">' + g + '</svg>' });
    fig.addEventListener('click', e => { const t = e.target.closest && e.target.closest('.dsl'); pick(t ? +t.getAttribute('data-i') : -1); });
    // list under the ring: icon, name, share bar, amount
    const max = Math.max(...parts.map(p => p.f), 1);
    const list = h('div', { class: 'dlist' }, parts.map((p, i) => h('button', { class: 'dli' + (donutSel === i ? ' sel' : ''), type: 'button', style: '--dc:' + colorOf(p), onclick: () => pick(i) },
      isSym(p.ic) ? h('span', { class: 'di sy', html: symSvg(p.ic, 17) }) : h('span', { class: 'di', text: p.ic || '•' }),
      h('span', { class: 'dm' }, h('span', { class: 'dt' }, h('span', { class: 'n', text: p.n || '' }), h('span', { class: 'v', text: p.v || '' })),
        h('span', { class: 'db' }, h('i', { style: 'width:' + Math.max(2, Math.round(p.f / max * 100)) + '%' }), h('em', { text: (p.pct || 0) + '%' }))))));
    box.appendChild(fig); box.appendChild(list);
    return box;
  }

  let chartSel = -1;
  function renderChart(r) {
    const b = r.buckets || [];
    const stk = !!r.stack;   // one bar per month: the rest, with other assets stacked on top
    let max = 1; b.forEach(x => { max = Math.max(max, x.e || 0, stk ? Math.max(0, x.i || 0) + (x.a || 0) : x.i || 0); });
    // signed: anything below zero hangs under a zero line, and a tick marks the net worth
    let lo = 0; if (r.signed) b.forEach(x => { lo = Math.max(lo, -Math.min(0, x.i || 0), -Math.min(0, x.v || 0)); });
    const span = max + lo, Z = lo / span * 100, pc = v => (Math.abs(v || 0) / span * 100) + '%';
    const tip = h('div', { class: 'wtip', text: chartSel >= 0 && b[chartSel] ? b[chartSel].tip : L('Tap a bar for details') });
    const plot = h('div', { class: 'w-plot' });
    b.forEach((x, k) => {
      const col = h('button', { class: 'bk' + (x.cur ? ' cur' : '') + (k === chartSel ? ' sel' : ''), onclick: () => { chartSel = chartSel === k ? -1 : k; tip.textContent = chartSel >= 0 ? b[k].tip : L('Tap a bar for details'); plot.querySelectorAll('.bk').forEach((el, j) => el.classList.toggle('sel', j === chartSel)); } },
        r.signed ? (() => { const ip = Math.max(0, x.i || 0), ineg = Math.min(0, x.i || 0), v = x.v != null ? x.v : ip + (x.a || 0);
            return h('div', { class: 'wbars sgn' },
              h('i', { class: 'z0', style: 'bottom:' + Z + '%' }),
              ip > 0 ? h('i', { class: 'wii', style: 'bottom:' + Z + '%;height:' + pc(ip) + (x.a > 0 ? '' : ';border-radius:3px 3px 0 0') }) : null,
              x.a > 0 ? h('i', { class: 'wa', style: 'bottom:calc(' + Z + '% + ' + pc(ip) + ');height:' + pc(x.a) }) : null,
              ineg < 0 ? h('i', { class: 'wng', style: 'top:' + (100 - Z) + '%;height:' + pc(ineg) }) : null,
              ineg < 0 && x.a > 0 ? h('i', { class: 'wnet', style: 'bottom:calc(' + (Z + v / span * 100) + '% - 1px)' }) : null); })()
        : stk ? h('div', { class: 'wbars stk' + (x.a > 0 ? ' has-a' : '') }, h('i', { class: 'wa', style: 'height:' + ((x.a || 0) / max * 100) + '%' }), h('i', { class: 'wii', style: 'height:' + ((x.i || 0) / max * 100) + '%' }))
          : h('div', { class: 'wbars' }, h('i', { class: 'we', style: 'height:' + ((x.e || 0) / max * 100) + '%' }), h('i', { class: 'wii', style: 'height:' + ((x.i || 0) / max * 100) + '%' })),
        h('span', { class: 'wlb', text: x.l || '' }));
      plot.appendChild(col);
    });
    const leg = h('div', { class: 'w-cleg' }, ...(r.legend ? [h('span', {}, h('i', { class: 'wii' }), r.legend)].concat(r.legend2 ? [h('span', {}, h('i', { class: 'wa' }), r.legend2)] : [])
      .concat(r.legendNeg ? [h('span', {}, h('i', { class: 'wng' }), r.legendNeg)] : []).concat(r.legendNet ? [h('span', {}, h('i', { class: 'wnet' }), r.legendNet)] : []) : [h('span', {}, h('i', { class: 'we' }), L('Expenses')), h('span', {}, h('i', { class: 'wii' }), L('Income'))]));
    return h('div', { class: 'w-chart' + (b.length > 14 ? ' dense' : '') }, plot, tip, leg);
  }

  /* ---------- form sheet ---------- */
  function renderSheet(m) {
    keepFocus(sheetEl, () => {
      const prev = sheetEl.querySelector('.w-sheet-body'); const st = prev ? prev.scrollTop : 0;
      sheetEl.textContent = '';
      const confirm = m.sheet.action === 'confirm';
      const body = h('div', { class: 'w-sheet-body' });
      renderListInto(body, m.form, { reset: false });
      const panel = h('div', { class: 'w-sheet', role: 'dialog' },
        h('div', { class: 'w-sheet-top' }, h('h2', { text: m.sheet.title || '' }),
          h('button', { class: 'w-ib' + (confirm ? ' ok' : ''), 'aria-label': confirm ? L('Save') : L('Close'), onclick: () => act('sheet') }, svg(confirm ? 'check' : 'x'))),
        body);
      sheetEl.appendChild(h('div', { class: 'w-backdrop' }));
      sheetEl.appendChild(panel);
      body.scrollTop = st;
    });
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !sheetEl.hidden && alertEl.hidden) act('sheet'); });

  /* ---------- first-run setup (new account) ---------- */
  let lastSetup = '', setupStep = -1;
  function renderSetup(st) {
    const k = JSON.stringify(st);
    if (k === lastSetup) return;
    lastSetup = k;
    const fresh = st.i !== setupStep;
    setupStep = st.i;
    keepFocus(setupEl, () => {
      setupEl.textContent = '';
      const box = h('div', { class: 'w-auth-box w-setup-box' });
      const dots = h('div', { class: 'w-setup-dots' });
      for (let j = 0; j < (st.n || 1); j++) dots.appendChild(h('i', { class: j < st.i ? 'done' : j === st.i ? 'on' : '' }));
      box.appendChild(h('div', { class: 'w-setup-top' }, dots,
        st.skip ? h('button', { class: 'w-link w-setup-skip', text: st.skip, onclick: () => send('screen', 'button', 'setup:skip') }) : null));
      box.appendChild(h('div', { class: 'w-setup-head' }, lemon(st.mood || 'smile', 96), h('h1', { text: st.title || '' }), st.sub ? h('p', { text: st.sub }) : null));
      const body = h('div', { class: 'w-setup-body' });
      box.appendChild(body);
      renderListInto(body, st.screen || { sections: [] }, { page: 'setup', reset: fresh });
      box.appendChild(h('div', { class: 'w-setup-foot' },
        h('button', { class: 'w-big primary', text: st.next || L('Continue'), onclick: () => {
          const a = document.activeElement;
          if (a && setupEl.contains(a) && a.blur) a.blur();   // commit a typed amount before moving on
          setTimeout(() => send('screen', 'button', st.nextId || 'setup:next'), 0);
        } })));
      setupEl.appendChild(box);
    });
    if (fresh) setupEl.scrollTop = 0;
  }

  /* ---------- sign in / create account ---------- */
  let authStep = '', authForm = null, showPass = false;
  function authReset() { authStep = ''; authForm = null; authEl.textContent = ''; }
  function renderAuth(a) {
    const step = a.step || 'welcome';
    if (step !== authStep || !authForm) { authStep = step; build(step); }
    // update dynamic bits without rebuilding (keeps typing/focus)
    if (authForm.msg) { authForm.msg.textContent = a.msg ? L(a.msg) : ''; authForm.msg.className = 'w-auth-msg' + (a.bad ? ' bad' : ''); }
    if (authForm.email && a.email && !authForm.email.value) authForm.email.value = a.email;
    authEl.classList.toggle('busy', !!a.busy);
    if (authForm.primary) authForm.primary.disabled = !!a.busy;
    if (authForm.google) authForm.google.disabled = !!a.busy;

    function build(s) {
      authEl.textContent = '';
      authForm = {};
      const box = h('div', { class: 'w-auth-box' });
      if (s === 'welcome') {
        box.classList.add('welcome');
        const t = L('Welcome\nto Lemoney');
        box.appendChild(h('div', { class: 'wc' }, lemon('wave', 150), h('h1', { text: t }), h('p', { text: 'Simple, native, mindful expense tracking designed to keep you in control.' })));
        box.appendChild(h('div', { class: 'wb' },
          h('button', { class: 'w-big primary', text: L('Create account'), onclick: () => send('auth', 'step', 'up') }),
          h('button', { class: 'w-big soft', text: L('Sign in'), onclick: () => send('auth', 'step', 'in') }),
          h('div', { class: 'ver', text: 'Version 1.0 • Local-first & Private' })));
      } else {
        const isIn = s === 'in';
        box.appendChild(h('button', { class: 'w-ib back', 'aria-label': L('Back'), onclick: () => send('auth', 'step', 'welcome') }, svg('back')));
        box.appendChild(h('h1', { class: 'ft', text: L(isIn ? 'Welcome back' : 'Create your account') }));
        box.appendChild(h('p', { class: 'fs', text: isIn ? L('Sign in to sync your expenses and accounts.') : 'Start mindful expense tracking today.' }));
        const lab = t => h('label', { class: 'fl', text: isIn ? L(t).toUpperCase() : L(t) });
        const email = h('input', { class: 'w-in', type: 'email', placeholder: 'name@example.com', autocomplete: 'email', autocapitalize: 'none', inputmode: 'email' });
        const pass = h('input', { class: 'w-in', type: 'password', placeholder: '••••••••', autocomplete: isIn ? 'current-password' : 'new-password' });
        const eye = h('button', { class: 'w-eye', type: 'button', 'aria-label': 'show password', onclick: () => { showPass = !showPass; pass.type = showPass ? 'text' : 'password'; eye.replaceChildren(svg(showPass ? 'eyeoff' : 'eye', false, 20)); } }, svg(showPass ? 'eyeoff' : 'eye', false, 20));
        pass.type = showPass ? 'text' : 'password';
        const conf = h('input', { class: 'w-in', type: 'password', placeholder: '••••••••', autocomplete: 'new-password' });
        box.appendChild(lab('Email address')); box.appendChild(h('div', { class: 'w-inwrap' }, email));
        box.appendChild(lab('Password')); box.appendChild(h('div', { class: 'w-inwrap' }, pass, eye));
        if (!isIn) { box.appendChild(lab('Confirm password')); box.appendChild(h('div', { class: 'w-inwrap' }, conf)); box.appendChild(h('div', { class: 'whint', text: 'ⓘ ' + L('At least 6 characters') })); }
        else box.appendChild(h('button', { class: 'w-link forgot', text: L('Forgot password?'), onclick: () => send('auth', 'forgot', { email: email.value }) }));
        const msg = h('div', { class: 'w-auth-msg' });
        box.appendChild(msg);
        const submit = () => {
          if (!isIn && pass.value !== conf.value) { msg.textContent = L("Passwords don't match"); msg.className = 'w-auth-msg bad'; return; }
          send('auth', 'submit', { email: email.value, pass: pass.value });
        };
        const primary = h('button', { class: 'w-big primary', text: L(isIn ? 'Sign in' : 'Create account'), onclick: submit });
        [email, pass, conf].forEach(i => i.addEventListener('keydown', ev => { if (ev.key === 'Enter') submit(); }));
        box.appendChild(primary);
        box.appendChild(h('div', { class: 'or', text: L(isIn ? 'Or sign in with' : 'Or sign up with') }));
        const google = h('button', { class: 'w-big gbtn', onclick: () => send('auth', 'google', '') },
          h('span', { class: 'g', html: '<svg viewBox="0 0 48 48" width="20" height="20"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.5l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.8 6.1C12.3 13.5 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z"/><path fill="#FBBC05" d="M10.4 28.7A14.5 14.5 0 019.5 24c0-1.6.3-3.2.8-4.7l-7.8-6.1A24 24 0 000 24c0 3.9.9 7.5 2.6 10.8l7.8-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.7-4-13.6-9.8l-7.8 6.1C6.5 42.6 14.6 48 24 48z"/></svg>' }),
          h('span', { text: L('Continue with Google') }));
        box.appendChild(google);
        box.appendChild(h('button', { class: 'w-link wsw', onclick: () => send('auth', 'step', isIn ? 'up' : 'in') },
          isIn ? L("Don't have an account?") + ' ' : L('Already have an account?') + ' ', h('b', { text: isIn ? L('Register now') : L('Sign in') })));
        Object.assign(authForm, { email, pass, conf, msg, primary, google });
      }
      authEl.appendChild(box);
      authEl.scrollTop = 0;
    }
  }


  /* ---------- what the iPhone app draws natively: PromptPay QR and MRT · BTS fares (the Shop / app chips are in renderEntry) ---------- */
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch (err) { return d; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (err) { /* ignore */ } } };
  const modals = [];
  function modal(title) {
    const layer = h('div', { class: 'w-sheet-wrap w-modal enter' });
    const body = h('div', { class: 'w-sheet-body' });
    const h2 = h('h2', { text: title || '' });
    const close = () => { const k = modals.indexOf(api); if (k >= 0) modals.splice(k, 1); layer.remove(); };
    const api = { body, close, title: t => { h2.textContent = t; }, top: null };
    layer.append(h('div', { class: 'w-backdrop', onclick: close }),
      h('div', { class: 'w-sheet', role: 'dialog' }, h('div', { class: 'w-sheet-top' }, h2, h('button', { class: 'w-ib', 'aria-label': L('Close'), onclick: close }, svg('x'))), body));
    root.appendChild(layer);
    modals.push(api);
    return api;
  }
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && modals.length && alertEl.hidden) modals[modals.length - 1].close(); });

  function maskedId(id) {
    id = String(id || '');
    if (id.length === 10) return id.slice(0, 3) + '-' + id.slice(3, 6) + '-' + id.slice(6);
    if (id.length === 13) return id[0] + '-' + id.slice(1, 5) + '-•••••-••-' + id.slice(12);
    return id;
  }
  function qrSvg(p) {
    if (typeof window.qrcode !== 'function') return '';
    const q = window.qrcode(0, 'M'); q.addData(p, 'Byte'); q.make();
    return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  }
  function qrBlob(svgText, done) {
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svgText.replace(/<svg[^>]*>/, m => m.replace(/\s(width|height)="[^"]*"/g, '').replace('<svg', '<svg width="600" height="600"' + (/xmlns=/.test(m) ? '' : ' xmlns="http://www.w3.org/2000/svg"')))], { type: 'image/svg+xml' }));
    img.onload = () => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 680;
      const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 680, 680); x.imageSmoothingEnabled = false; x.drawImage(img, 40, 40, 600, 600);
      URL.revokeObjectURL(url); cv.toBlob(done, 'image/png');
    };
    img.onerror = () => { URL.revokeObjectURL(url); done(null); };
    img.src = url;
  }
  function openQR() {
    if (window.LMSTAT) window.LMSTAT.use('qr');
    const c = $c(); if (!c || !c.qr) { showToast('Please reload the page to get the latest version'); return; }
    const m = modal(L('Receive money (QR)'));
    const amt = h('input', { class: 'w-note', type: 'text', inputmode: 'decimal', placeholder: L('Amount (optional)'), autocomplete: 'off', 'aria-label': L('Amount (optional)') });
    const note = h('input', { class: 'w-note', type: 'text', placeholder: L('Note (optional)'), autocomplete: 'off', maxlength: 120 });
    const qrBox = h('div', { class: 'w-qrbox' });
    const nameEl = h('div', { class: 'w-qrname' }), idEl = h('div', { class: 'w-qrid' }), accEl = h('div', { class: 'w-qracc' });
    const recv = h('button', { class: 'w-save w-qrrecv', onclick: () => { if (c.qrReceive(amt.value, note.value)) m.close(); } }, svg('check', false, 18), h('span', { text: L('Received') }));
    const shareBtn = h('button', { class: 'w-btn g', text: L('Share'), onclick: () => qrBlob(qrBox.firstChild ? qrBox.innerHTML : '', blob => {
      if (!blob) return;
      const f = new File([blob], 'promptpay-qr.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [f] })) navigator.share({ files: [f] }).catch(() => {});
      else { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'promptpay-qr.png'; document.body.appendChild(a); a.click(); a.remove(); }
    }) });
    const big = h('div', { class: 'w-qrbig' });
    const QUICK = ['100', '200', '500', '1000'];
    const quick = h('div', { class: 'w-qrquick' }, QUICK.map(v => h('button', { 'data-v': v, text: '฿' + Number(v).toLocaleString('en-US'), onclick: () => { amt.value = amt.value === v ? '' : v; refresh(); } })));
    const saveImg = h('button', { class: 'w-btn g', onclick: () => qrBlob(qrBox.firstChild ? qrBox.innerHTML : '', blob => {
      if (!blob) return; const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'promptpay-qr.png'; document.body.appendChild(a); a.click(); a.remove();
    }) }, svg('photo', false, 18), h('span', { text: L('Save image') }));
    shareBtn.textContent = ''; shareBtn.className = 'w-btn y'; shareBtn.append(svg('right', false, 18), h('span', { text: L('Share') }));
    const full = h('div', { class: 'w-qrfull v2' },
      h('div', { class: 'w-qrcard' }, h('span', { class: 'pp', text: 'PromptPay' }), h('div', { class: 'qw' }, qrBox), big, nameEl, idEl, accEl),
      h('div', { class: 'w-label', text: L('Amount (optional)') }), quick, amt, note, recv, h('div', { class: 'w-qrbtns' }, saveImg, shareBtn));
    const empty = h('div', { class: 'w-qrempty' }, h('h3', { text: L('PromptPay isn’t set up yet') }), h('p', { text: L('Add your PromptPay number in Settings to show a QR for receiving money.') }),
      h('button', { class: 'w-save', text: L('Open Settings'), onclick: () => { m.close(); c.openPay(); } }));
    m.body.append(full, empty);
    const refresh = () => {
      const r = c.qr(amt.value) || {};
      if (!r.p) { full.hidden = true; empty.hidden = false; return; }
      full.hidden = false; empty.hidden = true;
      qrBox.innerHTML = qrSvg(r.p);
      nameEl.textContent = r.name || ''; nameEl.hidden = !r.name;
      idEl.textContent = maskedId(r.id);
      accEl.textContent = r.acc ? L('Goes to ') + r.acc : ''; accEl.hidden = !r.acc;
      const has = (parseFloat(String(amt.value).replace(/[^\d.]/g, '')) || 0) > 0;
      big.textContent = has ? '฿' + (parseFloat(String(amt.value).replace(/[^\d.]/g, '')) || 0).toLocaleString('en-US') : L('Any amount');
      quick.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === String(amt.value).replace(/,/g, '')));
      note.hidden = !has; recv.hidden = !has;
    };
    amt.addEventListener('input', () => { amt.value = amt.value.replace(/[^\d.,]/g, ''); refresh(); });
    refresh();
  }

  const FARE_LINES = {
    mrt: [['', 'All', '#8e8e93'], ['b', 'Blue', '#1a4dcc'], ['p', 'Purple', '#8c40bf'], ['y', 'Yellow', '#e69e00'], ['k', 'Pink', '#ed5494']],
    bts: [['', 'All', '#8e8e93'], ['u', 'Sukhumvit', '#73b838'], ['l', 'Silom', '#007352'], ['g', 'Gold', '#c7991a']],
    arl: [['', 'All', '#8e8e93']]
  };
  function openFare() {
    const c = $c(); if (!c || !c.fareInfo || !c.fare) { showToast('Please reload the page to get the latest version'); return; }
    const d = c.fareInfo(), th = isTh();
    const m = modal(d.title || L('MRT · BTS fares'));
    const sts = (d.st || []).map(s => ({ i: s.i, name: th ? s.th : s.en, code: s.code, ln: s.ln || '', search: (s.th + ' ' + s.en + ' ' + s.code).toLowerCase() }));
    const byId = {}; sts.forEach(s => { byId[s.i] = s; });
    const arl = d.sys === 'arl';
    let a = d.from, b = d.to, regular = false;
    const known = a >= 0 ? a : b;
    let bts = d.sys === 'bts' ? true : (d.sys === 'mrt' || arl) ? false : known >= 0 ? (known >= 106 && known < 169) : store.get('lm.fareSys', '0') === '1';
    const inSys = i => arl ? i >= 169 : bts ? (i >= 106 && i < 169) : i < 106;
    if (a >= 0 && !inSys(a)) a = -1;
    if (b >= 0 && !inSys(b)) b = -1;
    const types = d.types || {};
    const userType = () => types[arl ? 'arl' : bts ? 'bts' : 'mrt'] || d.type || 'general';
    let tok = 0;

    function main() {
      const body = m.body; body.textContent = ''; m.title(d.title || L('MRT · BTS fares'));
      if (userType() === 'general') regular = false;
      const stBtn = (isFrom) => {
        const i = isFrom ? a : b, s = byId[i];
        return h('button', { class: 'w-fst2' + (isFrom ? ' from' : ' to'), onclick: () => pick(isFrom) }, h('i', { class: 'dot' }),
          h('span', { class: 'm' }, h('small', { text: L(isFrom ? 'From' : 'To') + (s ? ' · ' + s.code : '') }), h('b', { text: s ? s.name : L('Choose station') })));
      };
      const swap = h('button', { class: 'w-fswap', 'aria-label': L('Swap stations'), title: L('Swap stations'), onclick: () => { const t = a; a = b; b = t; main(); } }, svg('swap', false, 20));
      const fareEl = h('b', { class: 'w-fare', text: '฿ –' }), detailEl = h('div', { class: 'w-faredetail' }), noteEl = h('div', { class: 'w-farenote' });
      const useLbl = h('span', { text: L('Use this fare') });
      const useBtn = h('button', { class: 'w-save w-fareuse', onclick: () => { if (c.fareUse(a, b, regular)) m.close(); } }, svg('check', false, 18), useLbl);
      const sysName = arl ? 'Airport Rail Link' : bts ? 'BTS' : 'MRT';
      if (d.asof) body.appendChild(h('div', { class: 'w-fareasof', text: d.asof }));
      if (d.sys === 'both') body.appendChild(seg([{ v: 'mrt', n: 'MRT' }, { v: 'bts', n: 'BTS' }], bts ? 'bts' : 'mrt', v => {
        bts = v === 'bts'; store.set('lm.fareSys', bts ? '1' : '0');
        if (a >= 0 && !inSys(a)) a = -1;
        if (b >= 0 && !inSys(b)) b = -1;
        main();
      }, 'accent'));
      body.appendChild(h('div', { class: 'w-fstops2' }, stBtn(true), stBtn(false), swap));
      body.appendChild(h('div', { class: 'w-farecard' }, h('div', { class: 't' }, h('span', { class: 'k' }, h('small', { text: L('Fare') }), fareEl), h('span', { class: 'sys', text: sysName })), detailEl));
      body.appendChild(noteEl);
      const rec = (d.recent || []).filter(i => inSys(i) && byId[i] && i !== a && i !== b).slice(0, 6);
      if (rec.length) body.appendChild(h('div', { class: 'w-frecent' }, h('div', { class: 'w-label', text: L('Recent stations') }),
        h('div', { class: 'ch' }, rec.map(i => h('button', { text: byId[i].name, onclick: () => { if (a < 0) a = i; else b = i; main(); } })))));
      if (userType() !== 'general') {
        body.appendChild(h('button', { class: 'w-fareregular' + (regular ? ' on' : ''), onclick: () => { regular = !regular; main(); } },
          h('span', { class: 'bx', html: regular ? '<svg viewBox="0 0 24 24" width="22" height="22"><rect x="3" y="3" width="18" height="18" rx="5" fill="currentColor"/><path d="M7.5 12.5l3 3 6-6.5" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>' : '<svg viewBox="0 0 24 24" width="22" height="22"><rect x="3.5" y="3.5" width="17" height="17" rx="5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>' }),
          h('span', { text: L('No discount card today (regular fare)') })));
      }
      body.appendChild(useBtn);
      tok++;
      if (!(a >= 0 && b >= 0 && a !== b)) { detailEl.textContent = L('Choose two different stations'); useBtn.disabled = true; return; }
      const r = c.fare(a, b, regular) || {};
      const fare = r.fare || 0, hops = r.hops || 0, ty = r.type || 'general';
      fareEl.textContent = fare <= 0 ? '฿ –' : (r.approx ? '≈ ฿' : '฿') + fare;
      useLbl.textContent = fare > 0 ? L('Use this fare') + ' · ฿' + fare : L('Use this fare');
      const tl = ty === 'student' ? L('Fare type: Student') : ty === 'senior' ? L('Fare type: Senior') : L('Fare type: General');
      detailEl.textContent = r.detail || ((th ? hops + ' สถานี' : hops + (hops === 1 ? ' station' : ' stations')) + ' · ' + tl);
      noteEl.textContent = r.note || L('Change the passenger type in Settings.');
      useBtn.disabled = fare <= 0;
    }

    function pick(isFrom) {
      const body = m.body; body.textContent = ''; m.title(L('Choose station'));
      const lines = arl ? FARE_LINES.arl : bts ? FARE_LINES.bts : FARE_LINES.mrt;
      const lkey = bts ? 'lm.fareLineBts' : 'lm.fareLine';
      let li = Math.min(Math.max(parseInt(store.get(lkey, '0'), 10) || 0, 0), lines.length - 1), q = '';
      const search = h('input', { class: 'w-note w-fsearch', type: 'search', placeholder: L('Search station'), autocomplete: 'off', 'aria-label': L('Search station') });
      const tabs = h('div', { class: 'w-flines' });
      const list = h('div', { class: 'w-flist' });
      const choose = i => { if (isFrom) { a = i; if (b === i) b = -1; } else { b = i; if (a === i) a = -1; } main(); };
      const row = s => h('button', { class: 'w-frow', onclick: () => choose(s.i) }, h('span', { text: s.name }), h('small', { text: s.code }));
      const draw = () => {
        const k = lines[li][0], ql = q.trim().toLowerCase();
        tabs.textContent = '';
        if (!arl) lines.forEach((ln, n) => tabs.appendChild(h('button', { class: n === li ? 'on' : '', style: n === li ? 'background:' + ln[2] : '', text: ln[1], onclick: () => { li = n; store.set(lkey, String(n)); draw(); } })));
        const all = sts.filter(s => inSys(s.i) && (!k || s.ln.indexOf(k) >= 0));
        const shown = ql ? all.filter(s => s.search.indexOf(ql) >= 0) : all;
        const rec = ql ? [] : (d.recent || []).filter(i => inSys(i) && byId[i] && (!k || byId[i].ln.indexOf(k) >= 0)).map(i => byId[i]);
        list.textContent = '';
        if (rec.length) { list.appendChild(h('div', { class: 'w-fhead', text: L('Recent stations') })); rec.forEach(s => list.appendChild(row(s))); list.appendChild(h('div', { class: 'w-fhead', text: L('All stations') })); }
        shown.forEach(s => list.appendChild(row(s)));
      };
      search.addEventListener('input', () => { q = search.value; draw(); });
      body.append(h('button', { class: 'w-fback', onclick: () => main() }, svg('back', false, 16), h('span', { text: L('Back') })), search, tabs, list);
      draw();
    }
    main();
  }


  /* ---------- first-run tour (new accounts) ---------- */
  /* ---------- the coach: dims the page except one thing, and the lemon says what to do with it ----------
     A step: { el: () => Element (or nothing: the bubble sits in the middle), say: [en, th], before: () => {} (go to a page first),
     click: the step is done when that thing is tapped · until: () => bool (auto: go on by itself; otherwise Next lights up) ·
     next: show a Next button · mood · done: [en, th] for the last button }. Esc or Skip ends it. */
  let coachEl = null, tourChecked = false;
  const visEl = e => !!e && e.isConnected && (r => r.width > 0 && r.height > 0)(e.getBoundingClientRect()) && getComputedStyle(e).visibility !== 'hidden';
  const pickSel = sel => () => [...root.querySelectorAll(sel)].find(visEl);
  const pickTxt = (sel, ...ls) => () => [...root.querySelectorAll(sel)].find(e => visEl(e) && ls.some(l => { const t = (e.getAttribute('aria-label') || e.textContent || '').trim(); return t === L(l) || t === l; }));
  const pickRe = (sel, re) => () => { const leaf = [...root.querySelectorAll(sel)].find(e => visEl(e) && re.test((e.getAttribute('aria-label') || e.textContent || '').trim()) && ![...e.children].some(c => re.test(c.textContent || ''))); return leaf ? (leaf.closest('button, [role=button], label, .w-row, .w-srow') || leaf) : null; };
  function coach(steps, onEnd) {
    if (coachEl) coachEl.end(false);
    const th = isTh(), ix = th ? 1 : 0;
    let i = -1, target = null, raf = 0, poll = 0, ok = false, ended = false;
    const lay = h('div', { class: 'w-coach' });
    const blk = [0, 1, 2, 3].map(() => h('div', { class: 'w-coach-blk' }));
    const hole = h('div', { class: 'w-coach-hole' });
    const bub = h('div', { class: 'w-coach-bub', role: 'dialog', 'aria-live': 'polite' });
    lay.append(...blk, hole, bub);
    const end = fin => {
      if (ended) return; ended = true;
      cancelAnimationFrame(raf); clearInterval(poll); document.removeEventListener('click', onClick, true); document.removeEventListener('keydown', onKey, true);
      lay.remove(); if (coachEl === lay) coachEl = null; if (onEnd) onEnd(fin);
    };
    lay.end = end; coachEl = lay;
    const onClick = ev => { const st = steps[i]; if (st && st.click && target && target.contains(ev.target)) { const n = i; setTimeout(() => { if (i === n) go(n + 1); }, st.delay || 450); } };
    const onKey = ev => { if (ev.key === 'Escape' && alertEl.hidden) { ev.stopPropagation(); end(false); } };
    document.addEventListener('click', onClick, true); document.addEventListener('keydown', onKey, true);
    const box = (el, css) => { el.style.cssText = css; };
    const place = () => {
      const W = innerWidth, H = innerHeight, bw = Math.min(340, W - 24);
      if (target && visEl(target)) {
        const r = target.getBoundingClientRect(), pd = 6;
        const x = Math.max(4, r.left - pd), y = Math.max(4, r.top - pd), w = Math.min(W - 8, r.right + pd) - x, hh = Math.min(H - 4, r.bottom + pd) - y;
        hole.hidden = false; box(hole, `left:${x}px;top:${y}px;width:${w}px;height:${hh}px`);
        box(blk[0], `left:0;top:0;width:100%;height:${y}px`); box(blk[1], `left:${x + w}px;top:${y}px;right:0;height:${hh}px`);
        box(blk[2], `left:0;top:${y + hh}px;width:100%;bottom:0`); box(blk[3], `left:0;top:${y}px;width:${x}px;height:${hh}px`);
        const bh = bub.offsetHeight; let by = y + hh + 14;
        if (by + bh > H - 10) by = y - bh - 14;
        if (by < 10) by = Math.max(10, Math.min(H - bh - 10, (H - bh) / 2));   // a tall target: over it, in the middle
        const bx = Math.min(Math.max(12, r.left + r.width / 2 - bw / 2), W - bw - 12);
        box(bub, `left:${bx}px;top:${by}px;width:${bw}px`);
      } else {
        hole.hidden = true; box(blk[0], 'left:0;top:0;width:100%;height:100%'); [1, 2, 3].forEach(k => box(blk[k], 'display:none'));
        box(bub, `left:${(W - bw) / 2}px;top:${Math.max(12, (H - bub.offsetHeight) / 2)}px;width:${bw}px`);
      }
      raf = requestAnimationFrame(place);
    };
    const draw = () => {
      const st = steps[i], last = i === steps.length - 1;
      const say = Array.isArray(st.say) ? st.say[ix] : String(st.say || '');
      const nextBtn = (st.next || last && !st.click && !st.until) ? h('button', { class: 'w-coach-go', disabled: st.until && !ok ? '' : null,
        text: last ? (st.done ? st.done[ix] : (th ? 'เข้าใจแล้ว' : 'Got it')) : (th ? 'ถัดไป' : 'Next'), onclick: () => go(i + 1) }) : null;
      bub.textContent = '';
      bub.append(h('div', { class: 'w-coach-in' }, h('span', { class: 'lmw' }, lemon(st.mood || 'smile', 52)), h('p', { text: say })),
        h('div', { class: 'w-coach-btns' }, steps.length > 1 ? h('span', { class: 'n', text: (i + 1) + ' / ' + steps.length }) : h('span'),
          h('button', { class: 'w-coach-skip', text: last && !nextBtn ? (th ? 'ปิด' : 'Close') : (th ? 'ข้าม' : 'Skip'), onclick: () => end(false) }), nextBtn));
    };
    const go = n => {
      clearInterval(poll); ok = false; target = null; i = n;
      if (i >= steps.length) { end(true); return; }
      const st = steps[i];
      try { if (st.before) st.before(); } catch (e) { /* ignore */ }
      draw();
      const t0 = Date.now();
      poll = setInterval(() => {
        if (ended || i !== n) return;
        if (!target && st.el) {
          const el = st.el();
          if (el) { target = el; const r = el.getBoundingClientRect(); if (r.top < 60 || r.bottom > innerHeight - 70) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); if (st.focus && el.focus) setTimeout(() => el.focus(), 300); }
          else if (Date.now() - t0 > 2500 && !st.next) { st.next = true; draw(); }   // not on screen: say it in the middle, with Next
        }
        if (st.until && !ok && st.until()) { ok = true; if (st.auto) { setTimeout(() => { if (i === n) go(n + 1); }, 450); return; } draw(); }
      }, 150);
    };
    root.appendChild(lay); go(0); place();
  }
  const coreAdd = full => [
    full && { before: () => goTab('entry'), mood: 'sparkle', next: true,
      say: ['Hi! I am your lemon 🍋 Let us write down your first entry together. It takes a minute.', 'สวัสดี! เราคือน้องเลมอน 🍋\nมาลองจดรายการแรกด้วยกันนะ ใช้แค่ 1 นาที'] },
    { before: full ? null : () => goTab('entry'), el: pickSel('.w-main .w-amount'), focus: true, next: true,
      until: () => { const a = root.querySelector('.w-main .w-amount'); return !!a && parseFloat(String(a.value).replace(/[^\d.]/g, '')) > 0; },
      say: ['Type an amount here, like 45 for a coffee. Then tap Next.', 'ใส่จำนวนเงินตรงนี้ เช่น ค่ากาแฟ 45 บาท แล้วกด ถัดไป'] },
    { el: pickSel('.w-main .w-entry .w-eg.wide .w-chips'), auto: true, until: () => !!root.querySelector('.w-main .w-entry .w-eg.wide .w-chips .w-chip.on'),
      say: ['What was it for? Pick a category.', 'ใช้กับอะไร? เลือกหมวดได้เลย'] },
    { el: pickSel('.w-main .w-save'), click: true, say: ['Now tap Save!', 'กดบันทึกได้เลย!'] },
    full && { el: pickSel('.w-tab.t-summary'), click: true, mood: 'love', say: ['Saved! 🎉 Let us see where your money goes.', 'จดแล้ว! 🎉 ไปดูกันว่าเงินไปไหน'] },
    full && { mood: 'sparkle', next: true, done: ['See my missions', 'ไปดูภารกิจ'],
      say: ['Summary shows your day, week, month, quarter or year.\nThere is lots more to find: your missions on Home show it to you, one at a time.', 'หน้านี้สรุปรายรับรายจ่าย ตามวัน สัปดาห์ เดือน ไตรมาส หรือปี\nยังมีอีกหลายอย่าง น้องเลมอนจัดภารกิจไว้ให้ที่หน้าแรก ลองทำทีละข้อนะ'] }
  ].filter(Boolean);
  /* ---------- Lemon's missions (app.js keeps which are done; settings.mis) ---------- */
  const MIS_G = { start: ['Getting started', 'เริ่มต้น'], fast: ['Write faster', 'จดให้ไวขึ้น'], plan: ['Plan ahead', 'วางแผน'], friends: ['With friends', 'กับเพื่อน'], look: ['The big picture', 'ดูภาพรวม'] };
  const MIS = [
    ['start', 'first', '✏️', ['Write down your first entry', 'จดรายการแรก']],
    ['start', 'budget', '🎯', ['Set a monthly budget', 'ตั้งงบรายเดือน']],
    ['start', 'pin', '⭐', ['Pin the categories you use most', 'ปักหมุด ★ หมวดที่ใช้บ่อย']],
    ['fast', 'slip', '🧾', ['Read a slip', 'สแกนสลิป']],
    ['fast', 'fare', '🚇', ['Work out a train fare', 'คำนวณค่ารถไฟฟ้า']],
    ['fast', 'transfer', '🔁', ['Move money between accounts', 'โอนเงินระหว่างบัญชี']],
    ['fast', 'again', '📋', ['Record an entry again', 'จดซ้ำรายการเดิม']],
    ['plan', 'goal', '🐷', ['Set a savings goal', 'ตั้งเป้าหมายออม']],
    ['plan', 'bill', '📅', ['Add a bill or subscription', 'เพิ่มบิลหรือค่าสมาชิก']],
    ['plan', 'card', '💳', ['Add a credit card', 'เพิ่มบัตรเครดิต']],
    ['friends', 'friend', '👋', ['Add a friend', 'แอดเพื่อน']],
    ['friends', 'split', '🍕', ['Split a bill', 'หารบิล']],
    ['friends', 'debt', '🤝', ['Write down a debt', 'บันทึกหนี้']],
    ['friends', 'qr', '📱', ['Show your PromptPay QR', 'เปิด QR พร้อมเพย์รับเงิน']],
    ['look', 'quarter', '📊', ['See a quarter in Summary', 'ดูสรุปแบบไตรมาส']],
    ['look', 'balance', '💰', ['Check Balance and net worth', 'ดูยอดคงเหลือและความมั่งคั่งสุทธิ']],
    ['look', 'daily', '🔔', ['Turn on the daily reminder', 'เปิดเตือนให้จดทุกวัน']],
    ['look', 'csv', '📤', ['Export a table for Excel', 'ส่งออกตาราง Excel']]
  ];
  const sumView = v => { goTab('summary'); setTimeout(() => send('screen', 'seg', { id: 'sumview', v }), 150); };
  const setSub = k => { act('settings'); setTimeout(() => send('screen', 'row', 'sub:' + k), 300); };
  const MIS_GO = {
    first: () => coreAdd(false),
    budget: () => [{ before: () => { sumView('summary'); setTimeout(() => send('screen', 'seg', { id: 'range', v: 'month' }), 350); }, el: pickTxt('.w-main button', 'Set budget'), click: true,
      say: ['Tap Set budget and type what you plan to spend in a month. Home then shows what is left each day.', 'กด "ตั้งงบ" แล้วใส่งบที่ตั้งใจใช้ต่อเดือน หน้าแรกจะบอกว่าวันนี้ยังใช้ได้อีกเท่าไร'] }],
    pin: () => [{ before: () => setSub('expense'), next: true,
      say: ['Tap ★ next to the categories you use most. They come first on the Add page, so it stays short.', 'กด ★ หน้าหมวดที่ใช้บ่อย หมวดนั้นจะขึ้นก่อนในหน้าจด หน้าจดจะได้สั้นและหาง่าย'] }],
    slip: () => [{ before: () => goTab('entry'), el: pickTxt('.w-main .w-clip', 'Read slip'), click: true,
      say: ['Tap here and pick a slip picture: the amount, date and shop fill in by themselves. It is read on this device only.', 'กดปุ่มนี้แล้วเลือกรูปสลิป ยอดเงิน วันที่ และร้านจะถูกกรอกให้เอง แอปอ่านสลิปในเครื่อง ไม่ส่งรูปไปไหน'] }],
    fare: () => [{ before: () => goTab('entry'), el: pickTxt('.w-main .w-emode button', 'Travel'), click: true, say: ['First choose Travel.', 'เลือก "เดินทาง" ก่อน'] },
      { el: pickSel('.w-main .w-entry .w-eg.wide .w-chips'), auto: true, until: () => !!pickSel('.w-main .w-farebtn')(), say: ['Pick MRT, BTS or Airport Link.', 'เลือก MRT, BTS หรือแอร์พอร์ตลิงก์'] },
      { el: pickSel('.w-main .w-farebtn'), click: true, say: ['Tap here and choose two stations: the fare fills in for you.', 'กดตรงนี้ แล้วเลือกสถานีต้นทางกับปลายทาง ค่าโดยสารจะใส่ให้เอง'] }],
    transfer: () => [{ before: () => goTab('entry'), el: pickTxt('.w-main .w-emode button', 'Transfer'), click: true, say: ['Tap Transfer.', 'แตะ "โอนเงิน"'] },
      { next: true, say: ['Pick where the money comes from and where it goes, type the amount and save. It moves between your accounts and is not counted as spending.', 'เลือกบัญชีต้นทางกับปลายทาง ใส่ยอด แล้วกดบันทึก เงินจะย้ายบัญชีโดยไม่นับเป็นรายจ่าย'] }],
    again: () => [{ before: () => act('recent'), el: pickSel('.w-main .w-hrow, .w-main .w-row.tap, .w-main .w-trow'), click: true,
      say: ['Open any entry…', 'แตะรายการไหนก็ได้…'] },
      { el: pickTxt('#webui button', 'Record again'), click: true, say: ['…and tap Record again. It is filled in for you: change what you need and save.', '…แล้วกด "จดซ้ำ" ข้อมูลจะถูกกรอกให้ แก้นิดหน่อยแล้วบันทึกได้เลย'] }],
    goal: () => [{ before: () => sumView('goals'), el: pickTxt('.w-main button', 'Add a goal', 'New goal'), click: true,
      say: ['Tap here, name what you are saving for and how much it needs. Pick the account you keep it in, and the bar fills as it grows.', 'กดตรงนี้ ตั้งชื่อสิ่งที่อยากเก็บเงินซื้อ ใส่ยอดที่ต้องการ แล้วเลือกบัญชีที่เก็บ หลอดจะเต็มขึ้นเรื่อยๆ ตามยอดในบัญชี'] }],
    bill: () => [{ before: () => goTab('subs'), el: pickSel('.w-main .act'), click: true,
      say: ['Tap + Add for a bill or a subscription. You will see it before it is due, and pay it in one tap.', 'กด "+ เพิ่ม" ใส่บิลหรือค่าสมาชิก แอปจะเตือนก่อนครบกำหนด และกดจ่ายได้ในแตะเดียว'] }],
    card: () => [{ before: () => setSub('cards'), next: true,
      say: ['Add a card with its limit, statement day and due day. Spending on it shows on the card\'s bill.', 'เพิ่มบัตร ใส่วงเงิน วันตัดรอบ และวันครบกำหนดจ่าย รายการที่จ่ายด้วยบัตรจะไปรวมในบิลบัตรให้เอง'] }],
    friend: () => [{ before: () => act('friends'), el: pickSel('.w-main .act'), click: true,
      say: ['Tap Add friend: scan their QR or type their friend code.', 'กด "แอดเพื่อน" แล้วสแกน QR หรือใส่โค้ดเพื่อน'] }],
    split: () => [{ before: () => goTab('debts'), el: pickTxt('.w-main .lc-btn', 'Split bill'), click: true,
      say: ['Tap Split bill, type the total and pick who shares it. Each person\'s part is written down for you.', 'กด "หารบิล" ใส่ยอดรวม แล้วเลือกคนที่หารด้วย แอปจะบันทึกส่วนของแต่ละคนให้'] }],
    debt: () => [{ before: () => goTab('debts'), el: pickSel('.w-main .act'), click: true,
      say: ['Tap + Add and write down who borrowed from you, or whom you borrowed from.', 'กด "+ เพิ่ม" แล้วบันทึกว่าใครยืมเงินเรา หรือเรายืมใคร'] }],
    qr: () => [{ before: () => showHome(), el: pickTxt('.w-qa, .w-side-set', 'Receive', 'Receive money (QR)'), click: true,
      say: ['Tap here for your PromptPay QR. Type an amount and your friend scans it to pay you.', 'กดตรงนี้เพื่อเปิด QR พร้อมเพย์ ใส่ยอดแล้วให้เพื่อนสแกนจ่ายได้เลย'] }],
    quarter: () => [{ before: () => sumView('summary'), el: pickTxt('.w-main button', 'Quarter'), click: true, say: ['Tap Quarter to see three months together.', 'แตะ "ไตรมาส" เพื่อดูรวม 3 เดือน'] }],
    balance: () => [{ before: () => goTab('summary'), el: pickTxt('.w-main button', 'Balance'), click: true, say: ['Tap Balance: every account, what you own and your net worth.', 'แตะ "ยอดคงเหลือ" ดูเงินทุกบัญชี ทรัพย์สิน และความมั่งคั่งสุทธิ'] }],
    daily: () => [{ before: () => act('settings'), el: () => pickRe('.w-main *', /^(เตือนให้จดทุกวัน|Remind me to write things down)$/)(), click: true,
      say: ['Turn this on and pick a time. It only reminds you on days with nothing written down.', 'เปิดสวิตช์นี้แล้วเลือกเวลา จะเตือนเฉพาะวันที่ยังไม่ได้จดเท่านั้น'] }],
    csv: () => [{ before: () => sumView('summary'), el: () => pickRe('.w-main *', /^(ส่งออกช่วงนี้เป็นตาราง \(Excel\)|Export this period \(Excel\))$/)(), click: true,
      say: ['At the bottom of Summary: tap Export this period to get a table for Excel or Google Sheets.', 'ล่างสุดของหน้า Summary กด "ส่งออกช่วงนี้เป็นตาราง" จะได้ไฟล์เปิดใน Excel หรือ Google Sheets'] }]
  };
  function misGo(id) { const f = MIS_GO[id]; if (f) coach(f()); }
  if (/--/.test(location.hostname) || location.hostname === 'app.test') window.__misGo = misGo;   // previews and tests
  let misOpen = false;
  function misCard(M) {
    if (!M) return null;
    const th = isTh(), i = th ? 1 : 0, n = MIS.filter(x => M.done[x[1]]).length, tot = MIS.length, all = n === tot;
    const hide = () => { if (window.LMMISSION) window.LMMISSION.hide(); showToast(th ? 'ซ่อนแล้ว เปิดอีกได้ที่ โปรไฟล์ → วิธีใช้' : 'Hidden. Bring it back in Profile → How to use.'); };
    const row = x => h('button', { class: 'w-mis-row' + (M.done[x[1]] ? ' done' : ''), onclick: () => misGo(x[1]) },
      h('span', { class: 'ic', text: M.done[x[1]] ? '✓' : x[2] }), h('span', { class: 't', text: x[3][i] }), M.done[x[1]] ? null : svg('right', false, 14));
    const list = misOpen ? Object.keys(MIS_G).flatMap(g => { const it = MIS.filter(x => x[0] === g); return [h('div', { class: 'w-mis-g', text: MIS_G[g][i] + ' · ' + it.filter(x => M.done[x[1]]).length + '/' + it.length })].concat(it.map(row)); })
      : MIS.filter(x => !M.done[x[1]]).slice(0, 3).map(row);
    return h('section', { class: 'w-mis' + (all ? ' all' : '') },
      h('div', { class: 'w-mis-h' }, h('span', { class: 'lmw' }, lemon(all ? 'sparkle' : 'smile', 44)),
        h('div', { class: 'tx' }, h('b', { text: th ? 'ภารกิจน้องเลมอน' : "Lemon's missions" }),
          h('small', { text: all ? (th ? 'ครบทุกภารกิจแล้ว เก่งมาก! 🏆' : 'All done. Brilliant! 🏆') : (th ? 'ทำแล้ว ' + n + ' จาก ' + tot + ' · ลองทำทีละข้อนะ' : n + ' of ' + tot + ' done · one at a time') })),
        h('button', { class: 'w-ib x', 'aria-label': th ? 'ซ่อนภารกิจ' : 'Hide missions', onclick: hide }, svg('x', false, 16))),
      h('div', { class: 'w-mis-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(tot), 'aria-valuenow': String(n) }, h('i', { style: 'width:' + (n / tot * 100).toFixed(1) + '%' })),
      all ? null : h('div', { class: 'w-mis-list' + (misOpen ? ' open' : '') }, ...list),
      all ? h('button', { class: 'w-mis-more', text: th ? 'ซ่อนการ์ดนี้' : 'Hide this card', onclick: hide })
        : h('button', { class: 'w-mis-more', text: misOpen ? (th ? 'ย่อ' : 'Show less') : (th ? 'ดูภารกิจทั้งหมด' : 'See all missions'), onclick: () => { misOpen = !misOpen; renderHome(); } }));
  }
  window.LMMIS = {
    done(id, d, all) {
      const m = MIS.find(x => x[1] === id); if (!m) return;
      const th = isTh(), gDone = MIS.filter(x => x[0] === m[0]).every(x => d[x[1]]);
      setTimeout(() => {
        showToast((th ? 'ภารกิจสำเร็จ: ' : 'Mission done: ') + m[3][th ? 1 : 0] + ' 🎉', null, 'sparkle', 'ok');
        hopAll('lm-cheer');
        if (all || gDone) confetti();
        if (all) setTimeout(() => showToast(th ? 'ครบทุกภารกิจแล้ว! น้องเลมอนภูมิใจมาก 🏆' : 'Every mission done! Your lemon is so proud 🏆', null, 'love', 'ok'), 2600);
        else if (gDone) setTimeout(() => showToast((th ? 'ครบหมวด "' : 'All of "') + MIS_G[m[0]][th ? 1 : 0] + (th ? '" แล้ว! 🌟' : '" done! 🌟'), null, 'love', 'ok'), 2600);
      }, id === 'first' ? 1800 : 400);
    }
  };
  // the first-run walk-through (new accounts), and Profile → How to use → Show the intro tour again
  function tour(force) {
    if (coachEl) return;
    coach(coreAdd(true), fin => { tourMark(); const d = D(); if (!force && window.LMMISSION && !(d && d.missions)) window.LMMISSION.start(); if (!force || fin) showHome(); });
  }
  const tourMark = () => { store.set('lm.tour', '1'); try { if (window.LMTOUR) window.LMTOUR.done(); } catch (e) { /* ignore */ } };
  function maybeTour(m) {
    if (tourChecked || coachEl) return;
    if (m.auth || m.setup || m.lock || m.page !== 'entry' || coachEl) return;
    const d0 = D();
    if (d0 && d0.tourDone) { tourChecked = true; store.set('lm.tour', '1'); return; }
    if (store.get('lm.tour', '')) { tourChecked = true; tourMark(); return; }   // seen on this device before the account kept it: save it there too
    // wait for the account's data to arrive, so someone signing in on a new device is not shown the tour again
    if (m.sync !== 'ok' && !(m.sync && m.sync.state === 'ok')) { if (!maybeTour.t0) maybeTour.t0 = Date.now(); if (Date.now() - maybeTour.t0 < 8000) return; }
    tourChecked = true;
    setTimeout(() => {
      if (coachEl || store.get('lm.tour', '')) return;
      const d = D(), lm = lastModel || {};
      if (d && (d.tourDone || (d.tx && d.tx.length))) { tourMark(); return; }   // already using the app: no tour (it is still in Profile → How to use)
      if (!authEl.hidden || !setupEl.hidden || lm.auth || lm.setup) { tourChecked = false; return; }
      tour();
    }, 1200);
  }
  // the iPhone app's native tab bar and top bar call these
  window.WEBUI = { post, version: 1, tour, meowReview, stmtReview, shell: SHELL, home: () => showHome(), add: () => { homeOn = false; backHome = false; window.LMWEBHOME = false; }, coach,
    tab: page => page === 'home' ? showHome() : goTab(page), act: name => act(name), qr: () => openQR() };
  // a preview site (each pull request gets one): a small tag, so it is never mistaken for the real app
  if (/--/.test(location.hostname)) {
    const tag = () => { if (document.getElementById('w-preview')) return; const t = document.createElement('div'); t.id = 'w-preview';
      t.textContent = '🧪 ' + (/^th/.test(document.documentElement.lang || navigator.language || '') ? 'เวอร์ชันทดสอบ · ไม่นับสถิติ' : 'Preview · not counted');
      t.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(env(safe-area-inset-bottom) + 4px);z-index:2147483000;pointer-events:none;font:600 11px/1 system-ui,sans-serif;color:#3a2a00;background:#ffd84d;border-radius:99px;padding:5px 10px;box-shadow:0 1px 4px rgba(0,0,0,.18);opacity:.92';
      document.body.appendChild(t); };
    if (document.body) tag(); else document.addEventListener('DOMContentLoaded', tag);
  }
  window.__chrome_ready = () => { const c = $c(); if (c && c.ready) c.ready(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(window.__chrome_ready, 0)); else setTimeout(window.__chrome_ready, 0);
})();
