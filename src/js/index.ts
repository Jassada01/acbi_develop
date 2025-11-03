/**
 * ============================================================================
 * ระบบ Gantt Chart สำหรับการจัดการคำสั่งผลิตโดยช่างในโรงงาน
 * ============================================================================
 *
 * ไฟล์นี้ใช้สำหรับสร้างและจัดการแผนภูมิ Gantt Chart แบบ interactive
 * ที่แสดงตารางงานของช่างในโรงงานแต่ละคน
 *
 * ฟีเจอร์หลัก:
 * - แสดง Gantt Chart ในหน้ารายการทั้งหมด (index page)
 * - แสดง Gantt Chart ที่กรองตามช่างในหน้ารายละเอียด (detail page)
 * - สามารถลาก (drag) แถบงานเพื่อเปลี่ยนวันที่ได้
 * - จัดลำดับงานอัตโนมัติตามความสำคัญ (ด่วนมาก > ด่วน > ปกติ)
 * - อัพเดตวันที่งานอื่นๆ ของช่างคนเดียวกันอัตโนมัติ
 *
 * ============================================================================
 */

import Gantt from 'frappe-gantt';
import '../style/style.css';

// ============================================================================
// Type Definitions - กำหนดโครงสร้างข้อมูลของเรคคอร์ด
// ============================================================================

/**
 * Interface สำหรับข้อมูลเรคคอร์ดคำสั่งผลิตของช่าง
 * กำหนดโครงสร้างข้อมูลที่จะดึงมาจาก Kintone
 */
interface WorkerProductionOrderRecord {
  worker_order_no: { value: string };  // เลขที่คำสั่งผลิต
  pdd_no: { value: string };           // เลขที่ PDD (ใบวิเคราะห์ผลิต)
  job_name: { value: string };         // ชื่องาน
  worker_code: { value: string };      // รหัสช่าง
  worker_name: { value: string };      // ชื่อช่าง
  start_date: { value: string };       // วันที่เริ่มงาน (YYYY-MM-DD)
  end_date: { value: string };         // วันที่สิ้นสุดงาน (YYYY-MM-DD)
  priority: { value: string };         // ความสำคัญ (ด่วนมาก, ด่วน, ปกติ)
  status?: { value: string };          // สถานะ (optional)
  $id: { value: string };              // Record ID ของ Kintone
  [key: string]: any;                  // อนุญาตให้มีฟิลด์อื่นๆ เพิ่มเติมได้
}

// ============================================================================
// Color Configuration - การตั้งค่าสีสำหรับแต่ละช่าง
// ============================================================================

/**
 * ชุดสีสำหรับแสดงแถบงานของช่างแต่ละคน (30 สี)
 * ใช้สีจาก Tailwind CSS palette เพื่อให้มีความสอดคล้องกัน
 * แต่ละช่างจะถูกกำหนดสีเฉพาะตัวอัตโนมัติ
 */
const WORKER_COLORS = [
  '#3B82F6', // Blue - น้ำเงิน
  '#10B981', // Green - เขียว
  '#F59E0B', // Amber - เหลืองอำพัน
  '#EF4444', // Red - แดง
  '#8B5CF6', // Purple - ม่วง
  '#EC4899', // Pink - ชมพู
  '#14B8A6', // Teal - เขียวน้ำทะเล
  '#F97316', // Orange - ส้ม
  '#6366F1', // Indigo - คราม
  '#84CC16', // Lime - เขียวมะนาว
  '#06B6D4', // Cyan - ฟ้าอมเขียว
  '#F43F5E', // Rose - กุหลาบ
  '#A855F7', // Violet - ม่วงอ่อน
  '#22D3EE', // Sky - ฟ้า
  '#FB923C', // Orange-light - ส้มอ่อน
  '#4ADE80', // Green-light - เขียวอ่อน
  '#FBBF24', // Yellow - เหลือง
  '#818CF8', // Indigo-light - ครามอ่อน
  '#C084FC', // Purple-light - ม่วงอ่อน
  '#FB7185', // Pink-light - ชมพูอ่อน
  '#2DD4BF', // Teal-light - เขียวน้ำทะเลอ่อน
  '#FCD34D', // Amber-light - เหลืองอำพันอ่อน
  '#60A5FA', // Blue-light - น้ำเงินอ่อน
  '#34D399', // Emerald - มรกต
  '#F472B6', // Fuchsia - ชมพูบานเย็น
  '#A78BFA', // Violet-light - ม่วงอ่อน
  '#FACC15', // Yellow-light - เหลืองอ่อน
  '#38BDF8', // Sky-light - ฟ้าอ่อน
  '#FCA5A5', // Red-light - แดงอ่อน
  '#86EFAC', // Green-lighter - เขียวอ่อนมาก
];

/**
 * Map สำหรับเก็บสีของช่างแต่ละคน
 * Key: รหัสช่าง (worker_code)
 * Value: สีที่กำหนดให้ช่าง (hex color code)
 */
const workerColorMap = new Map<string, string>();

/**
 * ตัวนับสีปัจจุบัน
 * ใช้สำหรับเลือกสีถัดไปจาก WORKER_COLORS array
 */
let colorIndex = 0;

/**
 * ฟังก์ชันสำหรับดึงสีของช่าง
 * ถ้าช่างยังไม่มีสี จะกำหนดสีใหม่ให้อัตโนมัติ
 * ถ้าช่างมีสีแล้ว จะคืนสีเดิม
 *
 * @param workerCode รหัสช่าง
 * @returns สี hex code สำหรับช่าง
 */
function getWorkerColor(workerCode: string): string {
  // ตรวจสอบว่าช่างคนนี้มีสีแล้วหรือยัง
  if (!workerColorMap.has(workerCode)) {
    // ยังไม่มี: กำหนดสีใหม่จาก array (ใช้ modulo เพื่อวนกลับไปเริ่มต้นถ้าสีหมด)
    workerColorMap.set(workerCode, WORKER_COLORS[colorIndex % WORKER_COLORS.length]);
    colorIndex++;
  }
  // คืนค่าสีของช่าง
  return workerColorMap.get(workerCode)!;
}

// ============================================================================
// Date Utility Functions - ฟังก์ชันช่วยเหลือเกี่ยวกับวันที่
// ============================================================================

/**
 * แปลงวันที่เป็นรูปแบบ YYYY-MM-DD (local timezone)
 * ถ้าไม่มีวันที่ จะใช้วันที่ปัจจุบัน
 *
 * @param dateString วันที่ในรูปแบบ string (YYYY-MM-DD)
 * @returns วันที่ในรูปแบบ YYYY-MM-DD
 */
function formatDate(dateString: string): string {
  if (!dateString) {
    // ไม่มีวันที่: ใช้วันที่ปัจจุบัน
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');  // เดือน 0-11 ต้องบวก 1
    const day = String(today.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  return dateString;
}

/**
 * แปลง Date object เป็น string รูปแบบ YYYY-MM-DD (local timezone)
 * ใช้สำหรับบันทึกข้อมูลกลับไปยัง Kintone
 *
 * @param date Date object
 * @returns วันที่ในรูปแบบ YYYY-MM-DD
 */
function formatDateLocal(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * คำนวณจำนวนวันระหว่างสองวันที่
 *
 * @param date1 วันที่แรก (YYYY-MM-DD)
 * @param date2 วันที่สอง (YYYY-MM-DD)
 * @returns จำนวนวัน (เป็นจำนวนเต็ม)
 */
function daysBetween(date1: string, date2: string): number {
  const d1 = new Date(date1);
  const d2 = new Date(date2);
  const diffTime = Math.abs(d2.getTime() - d1.getTime());
  // แปลง milliseconds เป็นวัน (1 วัน = 1000 * 60 * 60 * 24 ms)
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}

/**
 * เพิ่มจำนวนวันให้กับวันที่
 *
 * @param dateString วันที่เริ่มต้น (YYYY-MM-DD)
 * @param days จำนวนวันที่จะเพิ่ม
 * @returns วันที่ใหม่ในรูปแบบ YYYY-MM-DD
 */
function addDays(dateString: string, days: number): string {
  const date = new Date(dateString);
  date.setDate(date.getDate() + days);
  return date.toISOString().split('T')[0];  // ตัดเอาแค่ส่วนวันที่
}

/**
 * แปลงวันที่เป็นรูปแบบสั้น (DD MMM)
 * ใช้สำหรับแสดงใน popup tooltip
 *
 * @param dateString วันที่ (YYYY-MM-DD)
 * @returns วันที่ในรูปแบบ "12 Oct"
 */
function formatDateShort(dateString: string): string {
  const date = new Date(dateString);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = date.getDate();
  const month = months[date.getMonth()];
  return `${day} ${month}`;
}

/**
 * แปลงวันที่สิ้นสุดสำหรับแสดงใน Gantt Chart
 * ตั้งเวลาเป็น 23:59:59 เพื่อให้แถบงานแสดงถึงสิ้นวัน
 *
 * ตัวอย่าง: "2025-10-12" → Date object ที่ 2025-10-12 23:59:59
 *
 * @param dateString วันที่ (YYYY-MM-DD)
 * @returns ISO string พร้อม timezone
 */
function formatEndDateForGantt(dateString: string): string {
  // แยกวันที่ออกเป็น year, month, day
  const [year, month, day] = dateString.split('-').map(Number);
  // สร้าง Date object ใน local timezone เวลา 23:59:59
  const date = new Date(year, month - 1, day, 23, 59, 59);
  return date.toISOString();
}

/**
 * แปลง Date object จาก Gantt กลับเป็นรูปแบบ YYYY-MM-DD
 * ใช้สำหรับบันทึกกลับไปยัง Kintone (เก็บแค่วันที่ ไม่เก็บเวลา)
 *
 * @param date Date object ที่มีเวลา 23:59:59
 * @returns วันที่ในรูปแบบ YYYY-MM-DD
 */
function formatEndDateFromGantt(date: Date): string {
  // ดึงวันที่ใน local timezone (ไม่สนใจเวลา)
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * กำหนดสีข้อความตามความสำคัญของงาน
 *
 * @param priority ระดับความสำคัญ (ด่วนมาก, ด่วน, ปกติ)
 * @returns สี hex code สำหรับข้อความ
 */
function getPriorityTextColor(priority: string): string {
  switch (priority) {
    case 'ด่วนมาก':
      return '#DC2626'; // Red-600 สำหรับงานด่วนมาก
    case 'ด่วน':
      return '#EA580C'; // Orange-600 สำหรับงานด่วน
    case 'ปกติ':
    default:
      return '#1F2937'; // Gray-800 สำหรับงานปกติ
  }
}

// ============================================================================
// Automatic Rescheduling - ระบบจัดลำดับงานอัตโนมัติ
// ============================================================================

/**
 * ฟังก์ชันสำหรับจัดลำดับงานอัตโนมัติ
 * เมื่อมีการเปลี่ยนแปลงวันที่ของงานหนึ่ง งานอื่นๆ ของช่างคนเดียวกันจะถูกจัดเรียงใหม่อัตโนมัติ
 *
 * หลักการทำงาน:
 * 1. หางานทั้งหมดของช่างคนเดียวกัน (ยกเว้นงานที่กำลังแก้ไข)
 * 2. เรียงลำดับตามความสำคัญ (ด่วนมาก > ด่วน > ปกติ) และวันที่เริ่มต้น
 * 3. จัดเรียงวันที่ใหม่ให้งานต่อเนื่องกัน (ไม่ซ้อนทับ)
 * 4. อัพเดตข้อมูลกลับไปยัง Kintone
 * 5. Reload หน้าเพื่อแสดงข้อมูลใหม่
 *
 * @param updatedTaskId ID ของงานที่ถูกแก้ไข
 * @param workerCode รหัสช่างที่ทำงานนี้
 * @param newEndDate วันที่สิ้นสุดใหม่ของงานที่แก้ไข
 * @param allRecords เรคคอร์ดทั้งหมดในแอป
 */
async function reschedulePendingTasks(
  updatedTaskId: string,
  workerCode: string,
  newEndDate: string,
  allRecords: WorkerProductionOrderRecord[]
): Promise<void> {
  console.log('=== เริ่มต้นการจัดลำดับงานอัตโนมัติ ===');
  console.log('ID งานที่อัพเดต:', updatedTaskId);
  console.log('รหัสช่าง:', workerCode);
  console.log('วันที่สิ้นสุดใหม่:', newEndDate);
  console.log('จำนวนเรคคอร์ดทั้งหมด:', allRecords.length);

  // ============================================================================
  // ขั้นตอนที่ 1: กรองหางานของช่างคนเดียวกัน (ยกเว้นงานที่กำลังแก้ไข)
  // ============================================================================

  const pendingTasks = allRecords
    .filter(record => {
      const code = record.worker_code?.value;
      const id = record.$id.value;
      const startDate = record.start_date?.value;

      console.log(`กำลังตรวจสอบเรคคอร์ด ${id}: ช่าง=${code}, วันเริ่ม=${startDate}`);

      // เงื่อนไขในการกรอง:
      const isSameWorker = code === workerCode;        // ช่างคนเดียวกัน
      const isNotUpdatedTask = id !== updatedTaskId;  // ไม่ใช่งานที่กำลังแก้ไข
      const hasStartDate = !!startDate;                // มีวันที่เริ่มต้น

      console.log(`  - ช่างเดียวกัน: ${isSameWorker}, ไม่ใช่งานที่แก้ไข: ${isNotUpdatedTask}, มีวันเริ่ม: ${hasStartDate}`);

      return isSameWorker && isNotUpdatedTask && hasStartDate;
    })
    .map(record => ({
      id: record.$id.value,
      priority: record.priority?.value || 'ปกติ',
      startDate: record.start_date?.value,
      endDate: record.end_date?.value,
      // คำนวณระยะเวลาการทำงานเดิม (จำนวนวัน)
      duration: record.start_date?.value && record.end_date?.value
        ? daysBetween(record.start_date.value, record.end_date.value)
        : 1
    }))
    .filter(task => task.startDate && task.endDate);  // กรองเฉพาะงานที่มีวันที่ครบ

  console.log('พบงานที่ต้องจัดลำดับใหม่:', pendingTasks.length);
  console.log('รายละเอียดงาน:', pendingTasks);

  // ถ้าไม่มีงานที่ต้องจัดลำดับใหม่ ให้หยุดทำงาน
  if (pendingTasks.length === 0) {
    console.log('ไม่มีงานที่ต้องจัดลำดับใหม่');
    return;
  }

  // ============================================================================
  // ขั้นตอนที่ 2: เตรียมข้อมูลงานที่อัพเดตเพื่อนำไปจัดลำดับด้วย
  // ============================================================================

  const updatedTask = allRecords.find(r => r.$id.value === updatedTaskId);
  const updatedTaskPriority = updatedTask?.priority?.value || 'ปกติ';

  console.log('ความสำคัญของงานที่อัพเดต:', updatedTaskPriority);

  // รวมงานที่อัพเดตเข้ากับงานที่ต้องจัดลำดับ
  const allTasksIncludingUpdated = [
    {
      id: updatedTaskId,
      priority: updatedTaskPriority,
      startDate: addDays(newEndDate, -daysBetween(updatedTask?.start_date?.value || newEndDate, newEndDate)),
      endDate: newEndDate,
      duration: updatedTask?.start_date?.value && updatedTask?.end_date?.value
        ? daysBetween(updatedTask.start_date.value, updatedTask.end_date.value)
        : 1,
      isUpdated: true  // ทำเครื่องหมายว่านี่คืองานที่ถูกแก้ไข
    },
    ...pendingTasks.map(t => ({ ...t, isUpdated: false }))
  ];

  // ============================================================================
  // ขั้นตอนที่ 3: จัดเรียงงานตามความสำคัญและวันที่
  // ============================================================================

  // กำหนดลำดับความสำคัญ (เลขน้อย = สำคัญกว่า)
  const priorityOrder = { 'ด่วนมาก': 0, 'ด่วน': 1, 'ปกติ': 2 };

  allTasksIncludingUpdated.sort((a, b) => {
    // เรียงตามความสำคัญก่อน
    const priorityDiff = priorityOrder[a.priority as keyof typeof priorityOrder] -
                         priorityOrder[b.priority as keyof typeof priorityOrder];
    if (priorityDiff !== 0) return priorityDiff;

    // ถ้าความสำคัญเท่ากัน เรียงตามวันที่เริ่มต้น
    return new Date(a.startDate!).getTime() - new Date(b.startDate!).getTime();
  });

  console.log('งานที่เรียงตามลำดับแล้ว (รวมงานที่อัพเดต):', allTasksIncludingUpdated);

  // ============================================================================
  // ขั้นตอนที่ 4: คำนวณวันที่ใหม่สำหรับแต่ละงาน
  // ============================================================================

  const tasksToUpdate: Array<{ id: string; startDate: string; endDate: string }> = [];
  let currentStartDate: string | null = null;

  for (let i = 0; i < allTasksIncludingUpdated.length; i++) {
    const task = allTasksIncludingUpdated[i];

    if (task.isUpdated) {
      // นี่คืองานที่ถูกแก้ไข ใช้วันที่ใหม่เป็นจุดอ้างอิง
      currentStartDate = addDays(task.endDate, 1);  // งานถัดไปเริ่มหลังจากงานนี้จบ 1 วัน
      console.log(`พบงานที่อัพเดตที่ตำแหน่ง ${i}, งานถัดไปเริ่ม: ${currentStartDate}`);
    } else {
      // นี่คืองานที่ต้องจัดลำดับใหม่
      if (currentStartDate) {
        // จัดลำดับหลังจากงานที่อัพเดตหรืองานก่อนหน้า
        const newStart = currentStartDate;
        const newEnd = addDays(currentStartDate, task.duration);

        tasksToUpdate.push({
          id: task.id,
          startDate: newStart,
          endDate: newEnd
        });

        console.log(`จัดลำดับใหม่สำหรับงาน ${task.id}: ${newStart} ถึง ${newEnd} (ระยะเวลา: ${task.duration} วัน)`);

        // งานถัดไปเริ่มหลังจากงานนี้จบ 1 วัน
        currentStartDate = addDays(newEnd, 1);
      } else {
        // งานนี้อยู่ก่อนงานที่อัพเดต ไม่ต้องจัดลำดับใหม่
        console.log(`งาน ${task.id} อยู่ก่อนงานที่อัพเดต ข้าม`);
      }
    }
  }

  // ============================================================================
  // ขั้นตอนที่ 5: อัพเดตข้อมูลกลับไปยัง Kintone
  // ============================================================================

  if (tasksToUpdate.length > 0) {
    try {
      // แสดง Loading Modal พร้อม Spinner
      const modalOverlay = document.createElement('div');
      modalOverlay.id = 'gantt-batch-loading-overlay';
      modalOverlay.style.position = 'fixed';
      modalOverlay.style.top = '0';
      modalOverlay.style.left = '0';
      modalOverlay.style.width = '100%';
      modalOverlay.style.height = '100%';
      modalOverlay.style.backgroundColor = 'rgba(0, 0, 0, 0.5)';
      modalOverlay.style.zIndex = '9999';
      modalOverlay.style.display = 'flex';
      modalOverlay.style.justifyContent = 'center';
      modalOverlay.style.alignItems = 'center';

      const loadingDiv = document.createElement('div');
      loadingDiv.id = 'gantt-batch-loading';
      loadingDiv.style.background = '#ffffff';
      loadingDiv.style.color = '#1f2937';
      loadingDiv.style.padding = '40px';
      loadingDiv.style.borderRadius = '12px';
      loadingDiv.style.boxShadow = '0 10px 40px rgba(0, 0, 0, 0.3)';
      loadingDiv.style.textAlign = 'center';
      loadingDiv.style.minWidth = '300px';

      // สร้าง Spinner สำหรับแสดงระหว่างอัพเดต
      const batchSpinner = document.createElement('div');
      batchSpinner.style.width = '50px';
      batchSpinner.style.height = '50px';
      batchSpinner.style.border = '5px solid #f3f4f6';
      batchSpinner.style.borderTop = '5px solid #3b82f6';
      batchSpinner.style.borderRadius = '50%';
      batchSpinner.style.margin = '0 auto 20px';
      batchSpinner.style.animation = 'spin 1s linear infinite';

      // เพิ่ม CSS animation สำหรับ Spinner
      if (!document.getElementById('spinner-keyframes')) {
        const style = document.createElement('style');
        style.id = 'spinner-keyframes';
        style.textContent = `
          @keyframes spin {
            0% { transform: rotate(0deg); }
            100% { transform: rotate(360deg); }
          }
        `;
        document.head.appendChild(style);
      }

      loadingDiv.innerHTML = `
        <div style="text-align: center;">
          <div style="font-size: 18px; font-weight: 600; margin-bottom: 12px;">กำลังจัดลำดับงาน</div>
          <div style="font-size: 14px; color: #6b7280; margin-bottom: 8px;">กำลังประมวลผล ${tasksToUpdate.length} งาน...</div>
          <div style="font-size: 12px; color: #9ca3af;">กรุณารอสักครู่ อย่าปิดหน้าต่างนี้</div>
        </div>
      `;

      loadingDiv.insertBefore(batchSpinner, loadingDiv.firstChild);
      modalOverlay.appendChild(loadingDiv);
      document.body.appendChild(modalOverlay);

      // อัพเดตเรคคอร์ดทีละรายการ
      const updatePromises = tasksToUpdate.map(task =>
        kintone.api(kintone.api.url('/k/v1/record', true), 'PUT', {
          app: kintone.app.getId(),
          id: task.id,
          record: {
            start_date: { value: task.startDate },
            end_date: { value: task.endDate }
          }
        })
      );

      // รอให้อัพเดตทุกรายการเสร็จสิ้น
      await Promise.all(updatePromises);

      // ลบ Loading Modal
      const overlay = document.getElementById('gantt-batch-loading-overlay');
      if (overlay) {
        document.body.removeChild(overlay);
      }

      // แสดง Success Modal พร้อม Spinner ระหว่าง Reload
      const reloadOverlay = document.createElement('div');
      reloadOverlay.id = 'gantt-reload-overlay';
      reloadOverlay.style.position = 'fixed';
      reloadOverlay.style.top = '0';
      reloadOverlay.style.left = '0';
      reloadOverlay.style.width = '100%';
      reloadOverlay.style.height = '100%';
      reloadOverlay.style.backgroundColor = 'rgba(0, 0, 0, 0.5)';
      reloadOverlay.style.zIndex = '9999';
      reloadOverlay.style.display = 'flex';
      reloadOverlay.style.justifyContent = 'center';
      reloadOverlay.style.alignItems = 'center';

      const reloadDiv = document.createElement('div');
      reloadDiv.style.background = '#ffffff';
      reloadDiv.style.color = '#1f2937';
      reloadDiv.style.padding = '40px';
      reloadDiv.style.borderRadius = '12px';
      reloadDiv.style.boxShadow = '0 10px 40px rgba(0, 0, 0, 0.3)';
      reloadDiv.style.textAlign = 'center';
      reloadDiv.style.minWidth = '320px';

      // สร้าง Spinner สำหรับหน้า Reload
      const reloadSpinner = document.createElement('div');
      reloadSpinner.style.width = '50px';
      reloadSpinner.style.height = '50px';
      reloadSpinner.style.border = '5px solid #f3f4f6';
      reloadSpinner.style.borderTop = '5px solid #10B981';
      reloadSpinner.style.borderRadius = '50%';
      reloadSpinner.style.margin = '0 auto 20px';
      reloadSpinner.style.animation = 'spin 1s linear infinite';

      reloadDiv.innerHTML = `
        <div style="text-align: center;">
          <div style="font-size: 20px; font-weight: 600; margin-bottom: 8px; color: #10B981;">✓ สำเร็จ!</div>
          <div style="font-size: 14px; color: #6b7280; margin-bottom: 8px;">จัดลำดับ ${tasksToUpdate.length} งานเรียบร้อย</div>
          <div style="font-size: 13px; color: #9ca3af;">กำลังโหลดข้อมูลใหม่...</div>
        </div>
      `;

      reloadDiv.insertBefore(reloadSpinner, reloadDiv.firstChild);
      reloadOverlay.appendChild(reloadDiv);
      document.body.appendChild(reloadOverlay);

      console.log('✓ จัดลำดับงานเสร็จสิ้น');
      console.log(`อัพเดต ${tasksToUpdate.length} งาน`);
      console.log('จะ Reload หน้าใน 1 วินาที...');

      // Reload หน้าอัตโนมัติหลังจาก 1 วินาที
      setTimeout(() => {
        location.reload();
      }, 1000);

    } catch (error) {
      console.error('เกิดข้อผิดพลาดในการจัดลำดับงาน:', error);

      // ลบ Loading Modal ถ้ายังมี
      const overlay = document.getElementById('gantt-batch-loading-overlay');
      if (overlay) {
        document.body.removeChild(overlay);
      }

      // แสดงข้อความแจ้งเตือนข้อผิดพลาด
      const errorDiv = document.createElement('div');
      errorDiv.style.position = 'fixed';
      errorDiv.style.top = '20px';
      errorDiv.style.right = '20px';
      errorDiv.style.background = '#EF4444';
      errorDiv.style.color = 'white';
      errorDiv.style.padding = '12px 24px';
      errorDiv.style.borderRadius = '8px';
      errorDiv.style.zIndex = '10000';
      errorDiv.innerHTML = `
        <strong>✗ จัดลำดับงานล้มเหลว</strong><br>
        <small>งานบางรายการอาจไม่ได้รับการอัพเดต</small>
      `;
      document.body.appendChild(errorDiv);

      // ลบข้อความข้อผิดพลาดหลังจาก 5 วินาที
      setTimeout(() => {
        document.body.removeChild(errorDiv);
      }, 5000);
    }
  }
}

// ============================================================================
// Gantt Chart Rendering - การสร้างและแสดงผล Gantt Chart
// ============================================================================

/**
 * สร้าง Gantt Chart ในหน้ารายการ (Index Page)
 * แสดงที่ Header Space ของ Kintone
 * ใช้สำหรับแสดงงานของช่างทุกคน
 *
 * @param records เรคคอร์ดทั้งหมดที่จะแสดง
 * @param filterWorkerCode (optional) รหัสช่างสำหรับกรองข้อมูล
 * @param readOnly (default: false) โหมดอ่านอย่างเดียว (ไม่สามารถแก้ไขได้)
 * @param viewMode (default: 'Day') โหมดการแสดงผล (Day, Week, Month)
 */
function createGanttChart(records: WorkerProductionOrderRecord[], filterWorkerCode?: string, readOnly: boolean = false, viewMode: string = 'Day'): void {
  // ดึง element ของ header space จาก Kintone
  const headerSpace = kintone.app.getHeaderSpaceElement();
  if (!headerSpace) return;

  // ล้างเนื้อหาเดิมออก
  headerSpace.innerHTML = '';

  // เรียกใช้ฟังก์ชันภายในสำหรับสร้าง chart
  _renderGanttChart(headerSpace, records, filterWorkerCode, readOnly, viewMode);
}

/**
 * สร้าง Gantt Chart ใน Space Field (Detail/Create/Edit Page)
 * แสดงที่ Space Field ที่กำหนดชื่อว่า 'gantt_chart'
 * ใช้สำหรับแสดงงานของช่างคนเดียวที่กำลังดูหรือแก้ไข
 *
 * @param records เรคคอร์ดทั้งหมดที่จะแสดง
 * @param filterWorkerCode (optional) รหัสช่างสำหรับกรองข้อมูล
 * @param readOnly (default: false) โหมดอ่านอย่างเดียว
 * @param viewMode (default: 'Week') โหมดการแสดงผล
 */
function createGanttChartInSpaceField(records: WorkerProductionOrderRecord[], filterWorkerCode?: string, readOnly: boolean = false, viewMode: string = 'Week'): void {
  // ดึง space field element จาก Kintone
  const spaceField = kintone.app.record.getSpaceElement('gantt_chart');
  if (!spaceField) return;

  // ล้างเนื้อหาเดิมออก
  spaceField.innerHTML = '';

  // เรียกใช้ฟังก์ชันภายในสำหรับสร้าง chart
  _renderGanttChart(spaceField, records, filterWorkerCode, readOnly, viewMode);
}

/**
 * ฟังก์ชันภายในสำหรับสร้างและแสดงผล Gantt Chart
 * ใช้ร่วมกันระหว่าง index page และ detail/create/edit page
 *
 * หลักการทำงาน:
 * 1. กรองเรคคอร์ดตามช่าง (ถ้ามีการระบุ)
 * 2. สร้าง UI container พร้อมปุ่มควบคุม
 * 3. แปลงเรคคอร์ดเป็นรูปแบบที่ frappe-gantt เข้าใจ
 * 4. สร้าง Gantt Chart พร้อม event handlers
 * 5. ตั้งค่าการแก้ไขโดยการลาก (drag) ถ้าไม่ใช่โหมดอ่านอย่างเดียว
 *
 * @param containerElement Element ที่จะใส่ chart
 * @param records เรคคอร์ดทั้งหมด
 * @param filterWorkerCode (optional) รหัสช่างสำหรับกรอง
 * @param readOnly (default: false) โหมดอ่านอย่างเดียว
 * @param viewMode (default: 'Week') โหมดการแสดงผล
 */
function _renderGanttChart(containerElement: HTMLElement, records: WorkerProductionOrderRecord[], filterWorkerCode?: string, readOnly: boolean = false, viewMode: string = 'Week'): void {

  // ============================================================================
  // ขั้นตอนที่ 1: กรองเรคคอร์ดตามช่าง (ถ้ามีการระบุ)
  // ============================================================================

  if (filterWorkerCode) {
    records = records.filter(record => record.worker_code?.value === filterWorkerCode);
  }

  // ============================================================================
  // ขั้นตอนที่ 2: สร้าง UI Container
  // ============================================================================

  // สร้าง container หลัก
  const container = document.createElement('div');
  container.id = 'gantt-container';
  container.style.padding = '20px';
  container.style.backgroundColor = '#ffffff';
  container.style.borderRadius = '8px';
  container.style.boxShadow = '0 2px 8px rgba(0,0,0,0.1)';
  container.style.marginBottom = '20px';

  // สร้างแถวหัวเรื่องพร้อมปุ่ม
  const headerRow = document.createElement('div');
  headerRow.style.display = 'flex';
  headerRow.style.justifyContent = 'space-between';
  headerRow.style.alignItems = 'center';
  headerRow.style.marginBottom = '16px';
  headerRow.style.flexWrap = 'wrap';
  headerRow.style.gap = '12px';

  // สร้างชื่อหัวเรื่อง
  const title = document.createElement('h2');
  title.textContent = 'Production Schedule - Gantt Chart';
  title.style.fontSize = '20px';
  title.style.fontWeight = 'bold';
  title.style.color = '#1F2937';
  title.style.margin = '0';

  headerRow.appendChild(title);

  // เพิ่มปุ่ม Toggle (ถ้าไม่ใช่โหมดอ่านอย่างเดียว)
  if (!readOnly) {
    const toggleButton = document.createElement('button');
    toggleButton.textContent = '▼ ซ่อนกราฟ';
    toggleButton.style.padding = '8px 16px';
    toggleButton.style.borderRadius = '6px';
    toggleButton.style.border = '1px solid #D1D5DB';
    toggleButton.style.backgroundColor = '#ffffff';
    toggleButton.style.color = '#374151';
    toggleButton.style.cursor = 'pointer';
    toggleButton.style.fontSize = '14px';
    toggleButton.style.fontWeight = '500';
    toggleButton.style.transition = 'all 0.2s ease';

    headerRow.appendChild(toggleButton);
  }

  container.appendChild(headerRow);

  // ============================================================================
  // ขั้นตอนที่ 3: สร้าง Legend และ SVG Container
  // ============================================================================

  let legend: HTMLElement;
  let svgContainer: HTMLElement;

  if (!readOnly) {
    // โหมดแก้ไขได้: มี wrapper สำหรับ toggle
    const contentWrapper = document.createElement('div');
    contentWrapper.id = 'gantt-content';
    contentWrapper.style.display = 'block';
    contentWrapper.style.transition = 'all 0.3s ease';

    // สร้าง Legend (แสดงสีของช่างแต่ละคน)
    legend = document.createElement('div');
    legend.style.display = 'flex';
    legend.style.flexWrap = 'wrap';
    legend.style.gap = '12px';
    legend.style.marginBottom = '16px';

    // สร้าง SVG Container สำหรับ Gantt Chart
    svgContainer = document.createElement('div');
    svgContainer.id = 'gantt-chart';
    svgContainer.style.overflow = 'auto';

    contentWrapper.appendChild(legend);
    contentWrapper.appendChild(svgContainer);
    container.appendChild(contentWrapper);

    // ตั้งค่า Toggle Button Event
    const toggleButton = headerRow.querySelector('button') as HTMLElement;
    let isChartVisible = true;
    toggleButton.addEventListener('click', () => {
      isChartVisible = !isChartVisible;
      if (isChartVisible) {
        contentWrapper.style.display = 'block';
        toggleButton.textContent = '▼ ซ่อนกราฟ';
      } else {
        contentWrapper.style.display = 'none';
        toggleButton.textContent = '▶ แสดงกราฟ';
      }
    });
  } else {
    // โหมดอ่านอย่างเดียว: แสดงตรงๆ ไม่มี scroll
    legend = document.createElement('div');
    legend.style.display = 'flex';
    legend.style.flexWrap = 'wrap';
    legend.style.gap = '12px';
    legend.style.marginBottom = '16px';

    svgContainer = document.createElement('div');
    svgContainer.id = 'gantt-chart';
    svgContainer.className = 'gantt-chart-readonly';
    svgContainer.style.overflow = 'hidden !important';
    svgContainer.style.width = '100%';
    svgContainer.style.maxWidth = '100%';
    svgContainer.style.position = 'relative';
    svgContainer.style.pointerEvents = 'auto';

    // ป้องกันการ scroll ทั้งหมด
    const preventScroll = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      return false;
    };

    svgContainer.addEventListener('wheel', preventScroll, { passive: false });
    svgContainer.addEventListener('touchmove', preventScroll, { passive: false });
    svgContainer.addEventListener('scroll', (e) => {
      (e.target as HTMLElement).scrollTop = 0;
      (e.target as HTMLElement).scrollLeft = 0;
    });

    container.appendChild(legend);
    container.appendChild(svgContainer);
  }

  containerElement.appendChild(container);

  // ============================================================================
  // ขั้นตอนที่ 4: แปลงเรคคอร์ดเป็น Gantt Tasks
  // ============================================================================

  const tasks = records
    .filter(record => record.start_date?.value && record.end_date?.value)  // มีวันที่ครบเท่านั้น
    .map(record => {
      const workerCode = record.worker_code?.value || 'Unknown';
      const workerName = record.worker_name?.value || 'Unknown Worker';
      const color = getWorkerColor(workerCode);  // ดึงสีของช่าง
      const priority = record.priority?.value || 'ปกติ';
      const textColor = getPriorityTextColor(priority);  // สีข้อความตามความสำคัญ

      const task = {
        id: record.$id.value,
        name: `${record.worker_order_no?.value || 'N/A'} - ${record.job_name?.value || 'Untitled'}`,
        start: formatDate(record.start_date.value),
        end: formatEndDateForGantt(record.end_date.value),  // แปลงเป็น 23:59:59
        progress: 0,
        custom_class: `worker-${workerCode}`,
        dependencies: '',
        worker_code: workerCode,
        worker_name: workerName,
        worker_order_no: record.worker_order_no?.value || 'N/A',
        job_name: record.job_name?.value || 'Untitled',
        priority: priority,
        color: color,
        textColor: textColor
      };

      console.log('สร้างงานแล้ว:', {
        id: task.id,
        worker_order_no: task.worker_order_no,
        original_start: record.start_date.value,
        original_end: record.end_date.value,
        formatted_start: task.start,
        formatted_end: task.end,
        formatted_end_date: new Date(task.end)
      });

      return task;
    });

  console.log('จำนวนงานทั้งหมดที่สร้าง:', tasks.length);

  // ============================================================================
  // ขั้นตอนที่ 5: สร้าง Legend (คำอธิบายสี)
  // ============================================================================

  const uniqueWorkers = new Map<string, { name: string; color: string }>();
  tasks.forEach(task => {
    if (!uniqueWorkers.has(task.worker_code)) {
      uniqueWorkers.set(task.worker_code, {
        name: task.worker_name,
        color: task.color
      });
    }
  });

  // เพิ่มรายการช่างใน Legend
  uniqueWorkers.forEach((worker, code) => {
    const legendItem = document.createElement('div');
    legendItem.style.display = 'flex';
    legendItem.style.alignItems = 'center';
    legendItem.style.gap = '6px';

    // กล่องสี
    const colorBox = document.createElement('div');
    colorBox.style.width = '16px';
    colorBox.style.height = '16px';
    colorBox.style.backgroundColor = worker.color;
    colorBox.style.borderRadius = '3px';

    // ชื่อช่าง
    const label = document.createElement('span');
    label.textContent = `${code} - ${worker.name}`;
    label.style.fontSize = '14px';
    label.style.color = '#4B5563';

    legendItem.appendChild(colorBox);
    legendItem.appendChild(label);
    legend.appendChild(legendItem);
  });

  // ถ้าไม่มีงาน แสดงข้อความแจ้งเตือน
  if (tasks.length === 0) {
    svgContainer.innerHTML = '<p style="padding: 20px; text-align: center; color: #9CA3AF;">ไม่พบงานที่มีวันที่เริ่มต้นและสิ้นสุด</p>';
    return;
  }

  // ============================================================================
  // ขั้นตอนที่ 6: ตัวแปรสำหรับติดตามการลาก
  // ============================================================================

  let isDragging = false;  // กำลังลากอยู่หรือไม่
  let pendingUpdate: { task: any; startDate: string; endDate: string; originalStartDate: string; originalEndDate: string } | null = null;

  // ============================================================================
  // ขั้นตอนที่ 7: สร้าง Gantt Chart Configuration
  // ============================================================================

  const ganttConfig: any = {
    view_mode: viewMode,  // โหมดการแสดงผล (Day, Week, Month)
    date_format: 'YYYY-MM-DD',
    language: 'en',
    // กำหนด HTML สำหรับ Popup Tooltip
    custom_popup_html: (task: any) => {
      const recordUrl = `/k/${kintone.app.getId()}/show#record=${task.id}`;
      const startFormatted = formatDateShort(task.start);
      const endFormatted = formatDateShort(task.end);
      const durationDays = daysBetween(task.start, task.end);

      return `
        <div class="gantt-popup" style="pointer-events: auto;">
          <h3 style="margin: 0 0 12px 0;">
            <a href="${recordUrl}" target="_blank"
               style="color: #3b82f6; text-decoration: none; cursor: pointer; font-weight: 600;"
               onmouseover="this.style.textDecoration='underline'"
               onmouseout="this.style.textDecoration='none'">
              ${task.worker_order_no}
            </a>
          </h3>
          <p style="margin: 6px 0;"><strong>งาน:</strong> ${task.job_name}</p>
          <p style="margin: 6px 0;"><strong>ช่าง:</strong> ${task.worker_code} - ${task.worker_name}</p>
          <p style="margin: 6px 0;"><strong>ระยะเวลา:</strong> ${startFormatted} - ${endFormatted} (${durationDays} วัน)</p>
        </div>
      `;
    }
  };

  // ============================================================================
  // ขั้นตอนที่ 8: ตั้งค่า Event Handler สำหรับการลาก (ถ้าไม่ใช่โหมดอ่านอย่างเดียว)
  // ============================================================================

  if (!readOnly) {
    /**
     * Event Handler เมื่อมีการเปลี่ยนแปลงวันที่โดยการลาก
     * จะถูกเรียกทุกครั้งที่ผู้ใช้ลากแถบงาน
     */
    ganttConfig.on_date_change = (task: any, start: Date, end: Date) => {
      isDragging = true;  // ทำเครื่องหมายว่ากำลังลาก

      // ดึงวันที่เดิมจากเรคคอร์ด
      const originalRecord = records.find(r => r.$id.value === task.id);
      const originalStartDate = originalRecord?.start_date?.value || '';
      const originalEndDate = originalRecord?.end_date?.value || '';

      // แปลงวันที่เป็นรูปแบบ YYYY-MM-DD (local timezone)
      const startDate = formatDateLocal(start);
      const endDate = formatEndDateFromGantt(end);  // แปลงจาก 23:59:59 กลับเป็นวันที่ธรรมดา

      console.log('ตรวจพบการเปลี่ยนแปลงวันที่:', {
        start,
        end,
        startDate,
        endDate
      });

      // เก็บข้อมูลการอัพเดตไว้ แต่ยังไม่ execute
      pendingUpdate = {
        task: task,
        startDate: startDate,
        endDate: endDate,
        originalStartDate: originalStartDate,
        originalEndDate: originalEndDate
      };

      // อัพเดต task object เพื่อแสดงผลทันที
      task.start = startDate;
      task.end = endDate;
    };
  }

  // ============================================================================
  // ขั้นตอนที่ 9: สร้าง Gantt Chart จริง
  // ============================================================================

  const gantt = new Gantt('#gantt-chart', tasks, ganttConfig);

  // ใช้สีข้อความตามความสำคัญ
  setTimeout(() => {
    tasks.forEach(task => {
      const barLabel = svgContainer.querySelector(`[data-id="${task.id}"] .bar-label`);
      if (barLabel) {
        (barLabel as SVGElement).style.fill = task.textColor;
      }
    });
  }, 100);

  // ============================================================================
  // ขั้นตอนที่ 10: ตั้งค่าการป้องกัน Scroll (โหมดอ่านอย่างเดียว)
  // ============================================================================

  if (readOnly) {
    setTimeout(() => {
      const ganttContainer = svgContainer.querySelector('.gantt-container');
      const svg = svgContainer.querySelector('svg');
      const allScrollableElements = svgContainer.querySelectorAll('*');

      const preventScroll = (e: Event) => {
        e.preventDefault();
        e.stopPropagation();
        return false;
      };

      // ใช้กับ container หลัก
      if (ganttContainer) {
        const container = ganttContainer as HTMLElement;
        container.style.overflow = 'hidden';
        container.style.scrollbarWidth = 'none';
        (container.style as any).msOverflowStyle = 'none';
        container.addEventListener('wheel', preventScroll, { passive: false, capture: true });
        container.addEventListener('scroll', (e) => {
          (e.target as HTMLElement).scrollTop = 0;
          (e.target as HTMLElement).scrollLeft = 0;
        }, { capture: true });
      }

      // ใช้กับ SVG
      if (svg) {
        svg.addEventListener('wheel', preventScroll, { passive: false, capture: true });
      }

      // ใช้กับ element ทั้งหมด
      allScrollableElements.forEach(el => {
        const element = el as HTMLElement;
        element.style.overflow = 'hidden';
        element.style.scrollbarWidth = 'none';
        (element.style as any).msOverflowStyle = 'none';
        el.addEventListener('wheel', preventScroll, { passive: false, capture: true });
      });
    }, 100);
  }

  // ============================================================================
  // ขั้นตอนที่ 11: ตั้งค่า MouseUp Event Handler (สำหรับบันทึกการเปลี่ยนแปลง)
  // ============================================================================

  if (!readOnly) {
    /**
     * Event Handler เมื่อปล่อยเมาส์หลังจากลาก
     * จะทำการบันทึกข้อมูลกลับไปยัง Kintone และจัดลำดับงานอัตโนมัติ
     */
    svgContainer.addEventListener('mouseup', async () => {
      if (pendingUpdate && isDragging) {
      const { task, startDate, endDate, originalStartDate, originalEndDate } = pendingUpdate;

      // ตรวจสอบว่าวันที่เปลี่ยนแปลงจริงหรือไม่
      if (startDate === originalStartDate && endDate === originalEndDate) {
        console.log('ไม่มีการเปลี่ยนแปลงวันที่ ข้ามการอัพเดต');
        pendingUpdate = null;
        isDragging = false;
        return;
      }

      try {
        // แสดง Loading Modal พร้อม Spinner
        const modalOverlay = document.createElement('div');
        modalOverlay.id = 'gantt-loading-overlay';
        modalOverlay.style.position = 'fixed';
        modalOverlay.style.top = '0';
        modalOverlay.style.left = '0';
        modalOverlay.style.width = '100%';
        modalOverlay.style.height = '100%';
        modalOverlay.style.backgroundColor = 'rgba(0, 0, 0, 0.5)';
        modalOverlay.style.zIndex = '9999';
        modalOverlay.style.display = 'flex';
        modalOverlay.style.justifyContent = 'center';
        modalOverlay.style.alignItems = 'center';

        const loadingDiv = document.createElement('div');
        loadingDiv.id = 'gantt-loading';
        loadingDiv.style.background = '#ffffff';
        loadingDiv.style.color = '#1f2937';
        loadingDiv.style.padding = '40px';
        loadingDiv.style.borderRadius = '12px';
        loadingDiv.style.boxShadow = '0 10px 40px rgba(0, 0, 0, 0.3)';
        loadingDiv.style.textAlign = 'center';
        loadingDiv.style.minWidth = '300px';

        // สร้าง Spinner
        const updateSpinner = document.createElement('div');
        updateSpinner.style.width = '50px';
        updateSpinner.style.height = '50px';
        updateSpinner.style.border = '5px solid #f3f4f6';
        updateSpinner.style.borderTop = '5px solid #3b82f6';
        updateSpinner.style.borderRadius = '50%';
        updateSpinner.style.margin = '0 auto 20px';
        updateSpinner.style.animation = 'spin 1s linear infinite';

        loadingDiv.innerHTML = `
          <div style="text-align: center;">
            <div style="font-size: 18px; font-weight: 600; margin-bottom: 12px;">กำลังอัพเดตข้อมูล</div>
            <div style="font-size: 14px; color: #6b7280;">กรุณารอสักครู่...</div>
          </div>
        `;

        loadingDiv.insertBefore(updateSpinner, loadingDiv.firstChild);
        modalOverlay.appendChild(loadingDiv);
        document.body.appendChild(modalOverlay);

        // อัพเดตเรคคอร์ดผ่าน kintone REST API
        const body = {
          app: kintone.app.getId(),
          id: task.id,
          record: {
            start_date: {
              value: startDate
            },
            end_date: {
              value: endDate
            }
          }
        };

        await kintone.api(kintone.api.url('/k/v1/record', true), 'PUT', body);

        // ลบ Loading Modal
        const overlay = document.getElementById('gantt-loading-overlay');
        if (overlay) {
          document.body.removeChild(overlay);
        }

        // แสดงข้อความสำเร็จ
        const successDiv = document.createElement('div');
        successDiv.style.position = 'fixed';
        successDiv.style.top = '20px';
        successDiv.style.right = '20px';
        successDiv.style.background = '#10B981';
        successDiv.style.color = 'white';
        successDiv.style.padding = '12px 24px';
        successDiv.style.borderRadius = '8px';
        successDiv.style.zIndex = '10000';
        successDiv.style.boxShadow = '0 4px 6px rgba(0, 0, 0, 0.1)';
        successDiv.innerHTML = `
          <strong>✓ อัพเดตสำเร็จ</strong><br>
          <small>เริ่ม: ${startDate} | สิ้นสุด: ${endDate}</small>
        `;
        document.body.appendChild(successDiv);

        console.log('✓ อัพเดตเรคคอร์ดสำเร็จ');
        console.log(`ID งาน: ${task.id}, เริ่ม: ${startDate}, สิ้นสุด: ${endDate}`);
        console.log('เริ่มการจัดลำดับงานอัตโนมัติ...');

        // เรียกใช้ฟังก์ชันจัดลำดับงานอัตโนมัติ
        await reschedulePendingTasks(task.id, task.worker_code, endDate, records);

        // ลบข้อความสำเร็จแรก (หลังจากจัดลำดับเสร็จ)
        if (successDiv.parentNode) {
          document.body.removeChild(successDiv);
        }

        // Reload หน้าเพื่อแสดงข้อมูลใหม่
        console.log('กำลัง Reload หน้าเพื่อแสดง Gantt Chart ใหม่...');
        location.reload();

      } catch (error) {
        console.error('เกิดข้อผิดพลาดในการอัพเดตเรคคอร์ด:', error);

        // ลบ Loading Modal ถ้ามี
        const overlay = document.getElementById('gantt-loading-overlay');
        if (overlay) {
          document.body.removeChild(overlay);
        }

        // แสดงข้อความข้อผิดพลาด
        const errorDiv = document.createElement('div');
        errorDiv.style.position = 'fixed';
        errorDiv.style.top = '20px';
        errorDiv.style.right = '20px';
        errorDiv.style.background = '#EF4444';
        errorDiv.style.color = 'white';
        errorDiv.style.padding = '12px 24px';
        errorDiv.style.borderRadius = '8px';
        errorDiv.style.zIndex = '10000';
        errorDiv.style.boxShadow = '0 4px 6px rgba(0, 0, 0, 0.1)';
        errorDiv.innerHTML = `
          <strong>✗ อัพเดตล้มเหลว</strong><br>
          <small>กรุณาลองใหม่อีกครั้งหรือ Refresh หน้า</small>
        `;
        document.body.appendChild(errorDiv);

        // ลบข้อความข้อผิดพลาดหลังจาก 5 วินาที
        setTimeout(() => {
          document.body.removeChild(errorDiv);
        }, 5000);
      } finally {
        // ล้างข้อมูลการอัพเดต
        pendingUpdate = null;
      }
      }
    });
  }

  // ============================================================================
  // ขั้นตอนที่ 12: ใช้สีกับแถบงาน
  // ============================================================================

  tasks.forEach(task => {
    const bar = document.querySelector(`.bar-wrapper[data-id="${task.id}"] .bar`) as HTMLElement;
    if (bar) {
      bar.style.fill = task.color;
    }
  });

  // ============================================================================
  // ขั้นตอนที่ 13: สร้างปุ่มเปลี่ยนโหมดการแสดงผล
  // ============================================================================

  const viewModeContainer = document.createElement('div');
  viewModeContainer.style.marginTop = '16px';
  viewModeContainer.style.display = 'flex';
  viewModeContainer.style.gap = '8px';

  const viewModes = [
    { label: 'Day', value: 'Day' },
    { label: 'Week', value: 'Week' },
    { label: 'Month', value: 'Month' }
  ];

  viewModes.forEach(mode => {
    const button = document.createElement('button');
    button.textContent = mode.label;
    button.style.padding = '8px 16px';
    button.style.borderRadius = '6px';
    button.style.border = '1px solid #D1D5DB';
    button.style.backgroundColor = mode.value === 'Week' ? '#3B82F6' : '#ffffff';
    button.style.color = mode.value === 'Week' ? '#ffffff' : '#374151';
    button.style.cursor = 'pointer';
    button.style.fontSize = '14px';
    button.style.fontWeight = '500';

    button.onclick = () => {
      gantt.change_view_mode(mode.value);
      // อัพเดตสไตล์ปุ่ม
      viewModeContainer.querySelectorAll('button').forEach(btn => {
        (btn as HTMLElement).style.backgroundColor = '#ffffff';
        (btn as HTMLElement).style.color = '#374151';
      });
      button.style.backgroundColor = '#3B82F6';
      button.style.color = '#ffffff';
    };

    viewModeContainer.appendChild(button);
  });

  container.appendChild(viewModeContainer);
}

// ============================================================================
// Event Handlers - จัดการ Events ต่างๆ ของ Kintone
// ============================================================================

(function () {
  'use strict';

  /**
   * Event: แสดง Gantt Chart ในหน้ารายการ (Index Page)
   * แสดงงานของช่างทุกคน ไม่มีการกรอง
   */
  kintone.events.on('app.record.index.show', async (event: any) => {
    try {
      const records = event.records as WorkerProductionOrderRecord[];
      createGanttChart(records);
    } catch (error) {
      console.error('เกิดข้อผิดพลาดในการสร้าง Gantt Chart ที่หน้ารายการ:', error);
    }
    return event;
  });

  /**
   * Event: แสดง Gantt Chart ในหน้ารายละเอียด (Detail Page)
   * แสดงงานของช่างคนเดียวที่กำลังดู (กรองตาม worker_code)
   * โหมดแก้ไขได้ (ไม่ใช่ read-only)
   */
  kintone.events.on('app.record.detail.show', async (event: any) => {
    try {
      const appId = kintone.app.getId();
      if (!appId) return event;

      // ดึงรหัสช่างจากเรคคอร์ดปัจจุบัน
      const currentWorkerCode = event.record.worker_code?.value;

      // ดึงเรคคอร์ดทั้งหมดจาก Kintone
      const resp = await kintone.api(kintone.api.url('/k/v1/records', true), 'GET', {
        app: appId,
        query: 'order by start_date asc',
        fields: ['$id', 'worker_order_no', 'pdd_no', 'job_name', 'worker_code', 'worker_name', 'start_date', 'end_date', 'priority']
      });

      const records = resp.records as WorkerProductionOrderRecord[];

      // สร้าง Gantt Chart กรองตามช่างปัจจุบัน (โหมดแก้ไขได้)
      createGanttChartInSpaceField(records, currentWorkerCode, false);
    } catch (error) {
      console.error('เกิดข้อผิดพลาดในการสร้าง Gantt Chart ที่หน้ารายละเอียด:', error);
    }
    return event;
  });

  /**
   * Event: แสดง Gantt Chart ในหน้าสร้าง/แก้ไข (Create/Edit Page)
   * แสดงงานของช่างคนเดียวที่กำลังสร้าง/แก้ไข (กรองตาม worker_code)
   * โหมดแก้ไขได้
   */
  kintone.events.on(['app.record.create.show', 'app.record.edit.show'], async (event: any) => {
    try {
      const appId = kintone.app.getId();
      if (!appId) return event;

      // ดึงรหัสช่างจากฟอร์ม
      const currentWorkerCode = event.record.worker_code?.value;

      // ดึงเรคคอร์ดทั้งหมดจาก Kintone
      const resp = await kintone.api(kintone.api.url('/k/v1/records', true), 'GET', {
        app: appId,
        query: 'order by start_date asc',
        fields: ['$id', 'worker_order_no', 'pdd_no', 'job_name', 'worker_code', 'worker_name', 'start_date', 'end_date', 'priority']
      });

      const records = resp.records as WorkerProductionOrderRecord[];

      // สร้าง Gantt Chart กรองตามช่างปัจจุบัน (โหมดแก้ไขได้)
      createGanttChartInSpaceField(records, currentWorkerCode, false);
    } catch (error) {
      console.error('เกิดข้อผิดพลาดในการสร้าง Gantt Chart ที่หน้าสร้าง/แก้ไข:', error);
    }
    return event;
  });

  /**
   * Event: อัพเดต Gantt Chart เมื่อเปลี่ยนชื่อช่างในหน้าสร้าง
   * เมื่อผู้ใช้เปลี่ยนช่าง จะ reload Gantt Chart เพื่อแสดงงานของช่างคนใหม่
   */
  kintone.events.on('app.record.create.change.worker_name', async (event: any) => {
    try {
      const appId = kintone.app.getId();
      if (!appId) return event;

      // ใช้ worker_code ในการกรอง แม้ว่า event จะถูก trigger โดย worker_name
      const currentWorkerCode = event.record.worker_code?.value;
      if (!currentWorkerCode) return event;

      // ดึงเรคคอร์ดทั้งหมด
      const resp = await kintone.api(kintone.api.url('/k/v1/records', true), 'GET', {
        app: appId,
        query: 'order by start_date asc',
        fields: ['$id', 'worker_order_no', 'pdd_no', 'job_name', 'worker_code', 'worker_name', 'start_date', 'end_date', 'priority']
      });

      const records = resp.records as WorkerProductionOrderRecord[];
      createGanttChartInSpaceField(records, currentWorkerCode, false);
    } catch (error) {
      console.error('เกิดข้อผิดพลาดในการอัพเดต Gantt Chart:', error);
    }
    return event;
  });

  /**
   * Event: อัพเดต Gantt Chart เมื่อเปลี่ยนชื่อช่างในหน้าแก้ไข
   * เมื่อผู้ใช้เปลี่ยนช่าง จะ reload Gantt Chart เพื่อแสดงงานของช่างคนใหม่
   */
  kintone.events.on('app.record.edit.change.worker_name', async (event: any) => {
    try {
      const appId = kintone.app.getId();
      if (!appId) return event;

      // ใช้ worker_code ในการกรอง แม้ว่า event จะถูก trigger โดย worker_name
      const currentWorkerCode = event.record.worker_code?.value;
      if (!currentWorkerCode) return event;

      // ดึงเรคคอร์ดทั้งหมด
      const resp = await kintone.api(kintone.api.url('/k/v1/records', true), 'GET', {
        app: appId,
        query: 'order by start_date asc',
        fields: ['$id', 'worker_order_no', 'pdd_no', 'job_name', 'worker_code', 'worker_name', 'start_date', 'end_date', 'priority']
      });

      const records = resp.records as WorkerProductionOrderRecord[];
      createGanttChartInSpaceField(records, currentWorkerCode, false);
    } catch (error) {
      console.error('เกิดข้อผิดพลาดในการอัพเดต Gantt Chart:', error);
    }
    return event;
  });
})();
