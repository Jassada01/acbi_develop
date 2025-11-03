# แอป สั่งผลิตโดยช่างในโรงงาน - คู่มือการพัฒนา

## ข้อมูลแอป

- **ชื่อแอป**: สั่งผลิตโดยช่างในโรงงาน

## วัตถุประสงค์

แอปนี้ใช้สำหรับจัดการและติดตามคำสั่งผลิตที่มอบหมายให้ช่างในโรงงาน เป็นส่วนหนึ่งของระบบ Production Management ที่เชื่อมโยงกับ:
- **PDD - ใบวิเคราะห์ผลิต**
- **ฐานข้อมูลช่าง**
- **Bill of Material (BOM)**

## เครื่องมือที่ต้องใช้

- Node.js (แนะนำเวอร์ชัน 18 ขึ้นไป)
- npm หรือ yarn
- OpenSSL (สำหรับสร้าง SSL certificate สำหรับพัฒนาบนเครื่อง)
- Git

## การตั้งค่าเริ่มต้น

### 1. ติดตั้ง Dependencies

```sh
npm install
```

คำสั่งนี้จะติดตั้งแพ็คเกจที่จำเป็นทั้งหมด รวมถึง:
- `@kintone/rest-api-client` - ไคลเอนต์สำหรับเรียกใช้ REST API ของ Kintone
- `kintone-ui-component` - คอมโพเนนต์ UI สำเร็จรูป
- `sweetalert2` - ไลบรารีสำหรับแสดงกล่องข้อความและการแจ้งเตือน
- `axios` - HTTP client สำหรับเรียก API
- `dayjs` - ไลบรารีสำหรับจัดการวันที่และเวลา
- `esbuild` - Build tool สำหรับ bundle JavaScript

### 2. สร้าง SSL Certificate

สร้าง SSL certificate แบบ self-signed สำหรับการพัฒนาบนเครื่องผ่าน HTTPS:

```sh
mkdir -p .cert && openssl req -x509 -newkey rsa:4096 -keyout .cert/private.key -out .cert/private.cert -days 9999 -nodes -subj /CN=127.0.0.1
```

คำสั่งนี้จะสร้างไฟล์:
- `.cert/private.key` - Private key
- `.cert/private.cert` - Certificate

### 3. สร้างไฟล์ Type Definitions (TypeScript)

สร้างไฟล์ type definitions สำหรับฟิลด์ต่างๆ ในแอป:

```sh
npx kintone-dts-gen --base-url https://your-domain.kintone.com -u <username> -p <password> --app-id <app-id> --type-name WorkerProductionOrder -o "./src/js/types.d.ts"
```

**หมายเหตุ**: แทนที่ `<username>`, `<password>`, `<app-id>`, และ URL domain ด้วยข้อมูลจริงของคุณ

## การพัฒนา

### เริ่มต้น Development Server

```sh
npm run build:dev
```

หรือ

```sh
node scripts/esbuild/build.mjs --mode=development
```

คำสั่งนี้จะ:
- เริ่ม HTTPS server ที่ `https://localhost:9000`
- เปิดโหมด watch เพื่อตรวจจับการเปลี่ยนแปลงไฟล์และ rebuild อัตโนมัติ
- ตรวจสอบ TypeScript types

### การตั้งค่าใน Kintone

1. เปิดแอป **สั่งผลิตโดยช่างในโรงงาน**
2. ไปที่ **การตั้งค่า** > **JavaScript และ CSS สำหรับการปรับแต่ง**
3. เพิ่มไฟล์ JavaScript: `https://localhost:9000/index.js`
4. บันทึกและอัพเดตแอป

**หมายเหตุ**: เบราว์เซอร์อาจแสดงคำเตือนเรื่อง certificate ให้คลิก "Proceed" หรือ "ยอมรับความเสี่ยง" เพื่อดำเนินการต่อ

### โครงสร้างไฟล์

```text
src/
  js/
    index.ts          # ไฟล์หลักสำหรับเขียนโค้ด JavaScript/TypeScript
    types.d.ts        # Type definitions ของฟิลด์ในแอป
  style/
    style.css         # ไฟล์ CSS สำหรับแต่งหน้าตา
dist/                 # ไฟล์ที่ build เสร็จแล้ว (production)
scripts/
  esbuild/
    build.mjs         # การตั้งค่า build configuration
.cert/                # SSL certificates สำหรับ development
```

### ไฟล์สำคัญที่ใช้แก้ไข

- **src/js/index.ts** - เขียนโค้ดปรับแต่งแอปที่นี่
- **src/style/style.css** - เพิ่ม custom styles ที่นี่
- **src/js/types.d.ts** - Type definitions (สร้างโดย kintone-dts-gen)

### ตัวอย่างโค้ดพื้นฐาน

```typescript
(() => {
  'use strict';

  // Event เมื่อเปิดหน้าสร้างเรคคอร์ดใหม่
  kintone.events.on('app.record.create.show', (event) => {
    console.log('เปิดหน้าสร้างเรคคอร์ดใหม่');
    return event;
  });

  // Event เมื่อเปิดหน้าแก้ไขเรคคอร์ด
  kintone.events.on('app.record.edit.show', (event) => {
    console.log('เปิดหน้าแก้ไขเรคคอร์ด:', event.record);
    return event;
  });

  // Event เมื่อเปิดหน้ารายละเอียดเรคคอร์ด
  kintone.events.on('app.record.detail.show', (event) => {
    console.log('เปิดหน้ารายละเอียดเรคคอร์ด:', event.record);
    return event;
  });
})();
```

## การ Build สำหรับ Production

### Build ไฟล์

```sh
npm run build:prod
```

หรือ

```sh
node scripts/esbuild/build.mjs --mode=production
```

ไฟล์ที่ build เสร็จจะถูกสร้างในโฟลเดอร์ `dist/`

### Upload ไปยัง Kintone

1. Build ไฟล์ด้วยคำสั่ง `npm run build:prod`
2. ไปที่ **การตั้งค่า** > **JavaScript และ CSS สำหรับการปรับแต่ง** ในแอป
3. อัพโหลดไฟล์จาก `dist/index.js` และ `dist/style.css`
4. บันทึกและอัพเดตแอป

## เทคนิคการพัฒนา

### การใช้ kintone REST API Client

```typescript
import { KintoneRestAPIClient } from '@kintone/rest-api-client';

const client = new KintoneRestAPIClient();

// ดึง App ID ปัจจุบัน
const appId = kintone.app.getId();

// อ่านเรคคอร์ด
const record = await client.record.getRecord({
  app: appId,
  id: '1'
});

// เพิ่มเรคคอร์ด
const result = await client.record.addRecord({
  app: appId,
  record: {
    'ชื่อช่าง': { value: 'นายสมชาย' },
    'วันที่เริ่มงาน': { value: '2025-10-01' }
  }
});
```

### การใช้ kintone UI Component

```typescript
import { Button, Notification } from 'kintone-ui-component';

// สร้างปุ่ม
const button = new Button({
  text: 'บันทึก',
  type: 'submit'
});

button.addEventListener('click', () => {
  // แสดง notification
  const notification = new Notification({
    text: 'บันทึกสำเร็จ',
    type: 'success'
  });
  notification.open();
});
```

### การใช้ SweetAlert2

```typescript
import Swal from 'sweetalert2';

// แสดงกล่องข้อความยืนยัน
Swal.fire({
  title: 'ยืนยันการลบ?',
  text: 'คุณต้องการลบเรคคอร์ดนี้หรือไม่?',
  icon: 'warning',
  showCancelButton: true,
  confirmButtonText: 'ใช่, ลบเลย',
  cancelButtonText: 'ยกเลิก'
}).then((result) => {
  if (result.isConfirmed) {
    // ทำการลบ
    Swal.fire('ลบแล้ว!', 'เรคคอร์ดถูกลบเรียบร้อย', 'success');
  }
});
```

## การแก้ไขปัญหา

### TLS Handshake Errors

ข้อผิดพลาดเหล่านี้เป็นเรื่องปกติสำหรับ self-signed certificate
- เบราว์เซอร์จะแสดงคำเตือนความปลอดภัย
- คลิก "ดำเนินการต่อ" หรือ "Proceed" สำหรับ localhost

### Build Errors

- ตรวจสอบว่าติดตั้ง dependencies ครบ: `npm install`
- ตรวจสอบเวอร์ชัน Node.js: `node --version` (ควรเป็น 18.x, 20.x, หรือ 22.x)

### ไฟล์ไม่อัพเดต

- ตรวจสอบว่า dev server กำลังทำงานอยู่
- Hard refresh เบราว์เซอร์ (Cmd+Shift+R บน Mac, Ctrl+Shift+R บน Windows)
- ล้าง cache ของเบราว์เซอร์

### หยุด Development Server

กด Ctrl+C ในหน้าต่าง terminal หรือใช้คำสั่ง kill process

## แอปที่เกี่ยวข้อง

แอปนี้เชื่อมโยงกับ:
- **ฐานข้อมูลช่าง** - ข้อมูลช่างและทักษะ
- **PDD - ใบวิเคราะห์ผลิต** - วิเคราะห์และวางแผนการผลิต
- **Bill of Material (BOM)** - รายการวัสดุที่ใช้ในการผลิต

## ทรัพยากรเพิ่มเติม

- [Kintone Developer Network](https://developer.kintone.io/hc/en-us)
- [kintone REST API Documentation](https://developer.kintone.io/hc/en-us/articles/360019245194)
- [kintone UI Component Documentation](https://kintone-ui-component.netlify.app/)
- [esbuild Documentation](https://esbuild.github.io/)
