// مخطّط قاعدة D1 لمنصة الموارد البشرية وبطاقات العمل.
//
// اصطلاحات:
// - التواريخ اليومية نصٌّ بصيغة YYYY-MM-DD، والأوقات الزمنية epoch بالثواني.
// - المبالغ بالهللة (عدد صحيح) لتجنّب أخطاء الكسور العشرية.
// - لا حذف لسجلّ موظف: تتغيّر حالته فقط.
import { sql } from "drizzle-orm"
import {
  sqliteTable,
  text,
  integer,
  real,
  primaryKey,
  index,
  uniqueIndex,
} from "drizzle-orm/sqlite-core"

const now = sql`(unixepoch())`

/* ── الأعضاء: جدول naf-auth (لا تُغيَّر أسماء أعمدته) ── */
export const members = sqliteTable(
  "members",
  {
    userId: text("user_id").primaryKey(), // sub من naf-id
    displayName: text("display_name"),
    email: text("email"),
    role: text("role").notNull().default("employee"), // employee | manager | hr | admin
    perms: text("perms"),
    isActive: integer("is_active").notNull().default(1),
    lastSeenAt: integer("last_seen_at"),
    createdAt: integer("created_at").notNull(),
  },
  (t) => [index("idx_members_email").on(t.email)],
)

/* ── الهيكل التنظيمي ── */
export const departments = sqliteTable("departments", {
  id: text("id").primaryKey(),
  nameAr: text("name_ar").notNull(),
  nameEn: text("name_en"),
  parentId: text("parent_id"),
  headEmployeeId: text("head_employee_id"),
  createdAt: integer("created_at").notNull().default(now),
})

export const shifts = sqliteTable("shifts", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  startTime: text("start_time").notNull(), // HH:MM
  endTime: text("end_time").notNull(),
  graceMinutes: integer("grace_minutes").notNull().default(0),
  workDays: text("work_days").notNull().default("[0,1,2,3,4]"), // JSON — 0 = الأحد
  isDefault: integer("is_default").notNull().default(0),
})

export const employees = sqliteTable(
  "employees",
  {
    id: text("id").primaryKey(),
    employeeNo: text("employee_no").notNull(),
    email: text("email").notNull(),
    nameAr: text("name_ar").notNull(),
    nameEn: text("name_en"),
    titleAr: text("title_ar"),
    titleEn: text("title_en"),
    departmentId: text("department_id"),
    managerId: text("manager_id"),
    shiftId: text("shift_id"),
    mobile: text("mobile"),
    workPhone: text("work_phone"),
    nationality: text("nationality"),
    // فئة التأمينات الاجتماعية: saudi_old | saudi_new | non_saudi | exempt — تحدّدها الموارد البشرية
    gosiClass: text("gosi_class"),
    idType: text("id_type"), // national | iqama
    idNumber: text("id_number"),
    idExpiry: text("id_expiry"),
    passportNo: text("passport_no"),
    passportExpiry: text("passport_expiry"),
    birthDate: text("birth_date"),
    gender: text("gender"), // male | female
    hireDate: text("hire_date"),
    contractType: text("contract_type"), // fixed | indefinite
    contractEnd: text("contract_end"),
    status: text("status").notNull().default("active"), // active | suspended | terminated
    // آخر يوم عمل وسبب الانتهاء: يحدّدان شهر التسوية والمكافأة (lib/settlement.ts)
    terminationDate: text("termination_date"),
    terminationReason: text("termination_reason"),
    iban: text("iban"),
    bankName: text("bank_name"),
    gosiApplicable: integer("gosi_applicable").notNull().default(1),
    photoKey: text("photo_key"),
    // صورة حساب الموظف في المركز (مطالبة picture من naf-id)، تُحدَّث عند كل دخول.
    // صورة البطاقة الافتراضية ما لم يُرفع photoKey — lib/photo.ts › cardPhoto
    accountPicture: text("account_picture"),
    cardSlug: text("card_slug"),
    cardCategoryId: text("card_category_id"),
    // ما يعدّله الموظف في بطاقته: اسم العرض وإظهار الجوال (مغلق افتراضياً — قرار ناف)
    cardNameAr: text("card_name_ar"),
    cardNameEn: text("card_name_en"),
    cardShowMobile: integer("card_show_mobile").notNull().default(0),
    cardActive: integer("card_active").notNull().default(1),
    createdAt: integer("created_at").notNull().default(now),
    updatedAt: integer("updated_at").notNull().default(now),
  },
  (t) => [
    uniqueIndex("uq_employees_email").on(t.email),
    uniqueIndex("uq_employees_no").on(t.employeeNo),
    uniqueIndex("uq_employees_slug").on(t.cardSlug),
    index("idx_employees_manager").on(t.managerId),
    index("idx_employees_department").on(t.departmentId),
  ],
)

export const employeeDocuments = sqliteTable(
  "employee_documents",
  {
    id: text("id").primaryKey(),
    employeeId: text("employee_id").notNull(),
    kind: text("kind").notNull(), // id | passport | contract | certificate | other
    title: text("title").notNull(),
    fileKey: text("file_key").notNull(),
    expiresOn: text("expires_on"),
    uploadedBy: text("uploaded_by"),
    createdAt: integer("created_at").notNull().default(now),
  },
  (t) => [index("idx_documents_employee").on(t.employeeId)],
)

export const salaryComponents = sqliteTable(
  "salary_components",
  {
    id: text("id").primaryKey(),
    employeeId: text("employee_id").notNull(),
    kind: text("kind").notNull(), // basic | housing | transport | other
    label: text("label"),
    amount: integer("amount").notNull(), // هللة شهرياً
    effectiveFrom: text("effective_from").notNull(),
  },
  (t) => [index("idx_salary_employee").on(t.employeeId)],
)

/* ── الإجازات ── */
export const leaveTypes = sqliteTable("leave_types", {
  id: text("id").primaryKey(),
  nameAr: text("name_ar").notNull(),
  // annual: رصيد سنوي · event: لكل واقعة حدٌّ أقصى · sick: أدوار نظام العمل م117
  // once: مرة في الخدمة · open: بلا رصيد (بدون أجر، امتحان)
  kind: text("kind").notNull().default("event"),
  annualDays: real("annual_days").notNull().default(0),
  seniorDays: real("senior_days"), // السنوية بعد مدة خدمة
  seniorAfterYears: integer("senior_after_years"),
  minServiceYears: real("min_service_years"),
  gender: text("gender"), // null | female
  excludeHolidays: integer("exclude_holidays").notNull().default(0),
  legalRef: text("legal_ref"),
  sortOrder: integer("sort_order").notNull().default(0),
  accrual: text("accrual").notNull().default("yearly"), // yearly | monthly | none
  paid: integer("paid").notNull().default(1),
  requiresAttachment: integer("requires_attachment").notNull().default(0),
  maxPerRequest: real("max_per_request"),
  active: integer("active").notNull().default(1),
})

export const leaveBalances = sqliteTable(
  "leave_balances",
  {
    employeeId: text("employee_id").notNull(),
    leaveTypeId: text("leave_type_id").notNull(),
    year: integer("year").notNull(),
    entitled: real("entitled").notNull().default(0),
    carried: real("carried").notNull().default(0),
    adjusted: real("adjusted").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.employeeId, t.leaveTypeId, t.year] })],
)

export const leaveRequests = sqliteTable(
  "leave_requests",
  {
    id: text("id").primaryKey(),
    employeeId: text("employee_id").notNull(),
    leaveTypeId: text("leave_type_id").notNull(),
    startDate: text("start_date").notNull(),
    endDate: text("end_date").notNull(),
    days: real("days").notNull(),
    reason: text("reason"),
    attachmentKey: text("attachment_key"),
    payTiers: text("pay_tiers"), // للمرضية: {"full":n,"threeQuarter":n,"unpaid":n} — يقرؤها المسير
    status: text("status").notNull().default("pending"), // pending | approved | rejected | cancelled
    createdAt: integer("created_at").notNull().default(now),
  },
  (t) => [index("idx_leave_employee").on(t.employeeId, t.startDate)],
)

export const holidays = sqliteTable("holidays", {
  date: text("date").primaryKey(),
  name: text("name").notNull(),
})

/* ── الموافقات: محرّك عام لكل المسارات ── */
export const approvals = sqliteTable(
  "approvals",
  {
    id: text("id").primaryKey(),
    subjectType: text("subject_type").notNull(), // leave | request | attendance_correction | payroll
    subjectId: text("subject_id").notNull(),
    step: integer("step").notNull(),
    approverRole: text("approver_role").notNull(), // manager | hr | admin
    approverId: text("approver_id"), // للمدير المباشر: معرّف الموظف
    decision: text("decision").notNull().default("pending"), // pending | approved | rejected | skipped
    decidedBy: text("decided_by"),
    note: text("note"),
    decidedAt: integer("decided_at"),
    createdAt: integer("created_at").notNull().default(now),
  },
  (t) => [
    index("idx_approvals_subject").on(t.subjectType, t.subjectId),
    index("idx_approvals_pending").on(t.decision, t.approverRole),
  ],
)

/* ── الحضور ── */
export const officeLocations = sqliteTable("office_locations", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  lat: real("lat").notNull(),
  lng: real("lng").notNull(),
  radiusM: integer("radius_m").notNull().default(150),
  active: integer("active").notNull().default(1),
})

export const attendanceRecords = sqliteTable(
  "attendance_records",
  {
    id: text("id").primaryKey(),
    employeeId: text("employee_id").notNull(),
    date: text("date").notNull(),
    checkIn: integer("check_in"),
    checkOut: integer("check_out"),
    inLat: real("in_lat"),
    inLng: real("in_lng"),
    outLat: real("out_lat"),
    outLng: real("out_lng"),
    // الموقع المطابق وهل كان التسجيل خارج نطاقه — يُقبل موسوماً (قرار ناف)
    inLocationId: text("in_location_id"),
    outLocationId: text("out_location_id"),
    inOutside: integer("in_outside").notNull().default(0),
    outOutside: integer("out_outside").notNull().default(0),
    inAccuracyM: integer("in_accuracy_m"),
    outAccuracyM: integer("out_accuracy_m"),
    lateMinutes: integer("late_minutes").notNull().default(0),
    earlyMinutes: integer("early_minutes").notNull().default(0),
    status: text("status").notNull().default("present"), // present | absent | leave | holiday | weekend
    source: text("source").notNull().default("mobile"), // mobile | correction | system
  },
  (t) => [uniqueIndex("uq_attendance_day").on(t.employeeId, t.date)],
)

export const attendanceCorrections = sqliteTable("attendance_corrections", {
  id: text("id").primaryKey(),
  employeeId: text("employee_id").notNull(),
  date: text("date").notNull(),
  checkIn: integer("check_in"),
  checkOut: integer("check_out"),
  kind: text("kind").notNull().default("both"), // check_in | check_out | both
  reason: text("reason").notNull(),
  status: text("status").notNull().default("pending"),
  createdAt: integer("created_at").notNull().default(now),
})

/* ── الطلبات والخطابات ── */
export const requestTypes = sqliteTable("request_types", {
  id: text("id").primaryKey(),
  nameAr: text("name_ar").notNull(),
  kind: text("kind").notNull().default("general"), // letter | general
  template: text("template"), // نصّ الخطاب بمتغيّرات {{name}}
  approvalChain: text("approval_chain").notNull().default('["manager","hr"]'),
  // يُعتمد الطلب حين يُقدَّم ويصدر خطابه بلا موافقات — للخطابات وحدها (§١٦-١٧)
  autoIssue: integer("auto_issue").notNull().default(0),
  active: integer("active").notNull().default(1),
})

export const requests = sqliteTable(
  "requests",
  {
    id: text("id").primaryKey(),
    employeeId: text("employee_id").notNull(),
    requestTypeId: text("request_type_id").notNull(),
    addressee: text("addressee"),
    details: text("details"),
    status: text("status").notNull().default("pending"),
    letterRef: text("letter_ref"),
    createdAt: integer("created_at").notNull().default(now),
  },
  (t) => [index("idx_requests_employee").on(t.employeeId)],
)

export const letters = sqliteTable("letters", {
  ref: text("ref").primaryKey(),
  requestId: text("request_id").notNull(),
  employeeId: text("employee_id").notNull(),
  // لقطة وقت الإصدار: صفحة التحقق تعرض ما صدر لا ما تغيّر بعده
  employeeName: text("employee_name").notNull().default(""),
  typeName: text("type_name").notNull().default(""),
  body: text("body").notNull(),
  // بيانات المنشأة وقت الإصدار (JSON) — تذييل الخطاب لا يتغيّر بتغيّرها (§١٦-١٥)
  org: text("org"),
  issuedBy: text("issued_by"),
  issuedAt: integer("issued_at").notNull().default(now),
})

/* ── تنبيهات انتهاء الوثائق ── */
// ما أُرسل من تنبيهات: لكل وثيقة وتاريخ انتهائها ومرحلتها تنبيهٌ واحد.
// تجديد الوثيقة يغيّر تاريخها فتبدأ مراحلها من جديد.
export const expiryAlerts = sqliteTable(
  "expiry_alerts",
  {
    id: text("id").primaryKey(),
    employeeId: text("employee_id").notNull(),
    kind: text("kind").notNull(), // id | passport | contract | document
    ref: text("ref").notNull(), // معرّف المستند، أو معرّف الموظف لحقول ملفه
    expiresOn: text("expires_on").notNull(),
    stage: integer("stage").notNull(), // 60 | 30 | 7 | 0
    sentAt: integer("sent_at").notNull().default(now),
  },
  (t) => [uniqueIndex("uq_expiry_alert").on(t.kind, t.ref, t.expiresOn, t.stage)],
)

/* ── الرواتب ── */
export const payrollRuns = sqliteTable(
  "payroll_runs",
  {
    id: text("id").primaryKey(),
    month: text("month").notNull(), // YYYY-MM
    status: text("status").notNull().default("draft"), // draft | review | approved | closed
    totalNet: integer("total_net").notNull().default(0),
    createdBy: text("created_by"),
    submittedBy: text("submitted_by"),
    approvedBy: text("approved_by"),
    closedAt: integer("closed_at"),
    createdAt: integer("created_at").notNull().default(now),
  },
  (t) => [uniqueIndex("uq_payroll_month").on(t.month)],
)

export const payrollAdjustments = sqliteTable("payroll_adjustments", {
  id: text("id").primaryKey(),
  employeeId: text("employee_id").notNull(),
  month: text("month").notNull(),
  kind: text("kind").notNull(), // addition | deduction
  label: text("label").notNull(),
  amount: integer("amount").notNull(),
  createdBy: text("created_by"),
  createdAt: integer("created_at").notNull().default(now),
})

export const payrollItems = sqliteTable(
  "payroll_items",
  {
    id: text("id").primaryKey(),
    runId: text("run_id").notNull(),
    employeeId: text("employee_id").notNull(),
    basic: integer("basic").notNull().default(0),
    housing: integer("housing").notNull().default(0),
    transport: integer("transport").notNull().default(0),
    otherAllowances: integer("other_allowances").notNull().default(0),
    additions: integer("additions").notNull().default(0),
    deductions: integer("deductions").notNull().default(0),
    absenceDeduction: integer("absence_deduction").notNull().default(0),
    lateDeduction: integer("late_deduction").notNull().default(0),
    unpaidLeaveDeduction: integer("unpaid_leave_deduction").notNull().default(0),
    gosiEmployee: integer("gosi_employee").notNull().default(0),
    gosiEmployer: integer("gosi_employer").notNull().default(0),
    gosiBase: integer("gosi_base").notNull().default(0),
    paidDays: integer("paid_days").notNull().default(30),
    // التسوية النهائية في شهر انتهاء الخدمة: مكافأة نهاية الخدمة (م84 وم85) وبدل الإجازة (م111)
    eosAward: integer("eos_award").notNull().default(0),
    leaveEncashment: integer("leave_encashment").notNull().default(0),
    // عدّلت الموارد البشرية الخصومات المقترحة فلا يكتبها إعادة الاحتساب
    edited: integer("edited").notNull().default(0),
    net: integer("net").notNull().default(0),
    details: text("details"), // JSON
  },
  (t) => [uniqueIndex("uq_payroll_item").on(t.runId, t.employeeId)],
)

/* ── بطاقات العمل والمحفظة ── */
export const cardCategories = sqliteTable("card_categories", {
  id: text("id").primaryKey(),
  nameAr: text("name_ar").notNull(),
  // ألوان البطاقة بيانات تُرسل إلى Apple وGoogle Wallet بصيغتهما، لا رموز واجهة.
  bgColor: text("bg_color").notNull(),
  fgColor: text("fg_color").notNull(),
  // تصاميم الفئة: مفاتيح R2 لصورةٍ لكل سطح، بيانات كاللونين — lib/card-design.ts.
  // الفئة بلا تصميم تظهر بلونيها.
  printDesignKey: text("print_design_key"),
  // 1: ترسم المنصة شعار ناف فوق التصميم المطبوع (الافتراضي). 0: الشعار داخل التصميم.
  printDesignLogo: integer("print_design_logo").notNull().default(1),
  appleStripKey: text("apple_strip_key"),
  googleHeroKey: text("google_hero_key"),
  sortOrder: integer("sort_order").notNull().default(0),
  isDefault: integer("is_default").notNull().default(0),
})

export const passes = sqliteTable("passes", {
  serial: text("serial").primaryKey(),
  employeeId: text("employee_id").notNull(),
  platform: text("platform").notNull(), // apple | google
  authToken: text("auth_token").notNull(),
  addedAt: integer("added_at"),
  updatedAt: integer("updated_at").notNull().default(now),
})

// إشعارات Google Wallet المستلمة: nonce يمنع عدّ الإشعار المكرر مرتين
export const googleCallbacks = sqliteTable("google_callbacks", {
  nonce: text("nonce").primaryKey(),
  serial: text("serial").notNull(),
  eventType: text("event_type").notNull(), // save | del
  createdAt: integer("created_at").notNull().default(now),
})

export const appleRegistrations = sqliteTable(
  "apple_registrations",
  {
    deviceId: text("device_id").notNull(),
    serial: text("serial").notNull(),
    pushToken: text("push_token").notNull(),
    createdAt: integer("created_at").notNull().default(now),
  },
  (t) => [primaryKey({ columns: [t.deviceId, t.serial] })],
)

export const scanEvents = sqliteTable(
  "scan_events",
  {
    id: text("id").primaryKey(),
    employeeId: text("employee_id").notNull(),
    kind: text("kind").notNull(), // page_open | vcard_download | wallet_add
    country: text("country"),
    createdAt: integer("created_at").notNull().default(now),
  },
  (t) => [index("idx_scans_employee").on(t.employeeId, t.createdAt)],
)

export const collectedContacts = sqliteTable(
  "collected_contacts",
  {
    id: text("id").primaryKey(),
    employeeId: text("employee_id").notNull(),
    name: text("name"),
    title: text("title"),
    company: text("company"),
    phone: text("phone"),
    email: text("email"),
    website: text("website"),
    notes: text("notes"),
    source: text("source").notNull().default("scan"), // scan | manual
    createdAt: integer("created_at").notNull().default(now),
  },
  (t) => [index("idx_contacts_employee").on(t.employeeId)],
)

export const walletNotifications = sqliteTable("wallet_notifications", {
  id: text("id").primaryKey(),
  message: text("message").notNull(),
  categoryId: text("category_id"),
  sentBy: text("sent_by"),
  recipients: integer("recipients").notNull().default(0),
  createdAt: integer("created_at").notNull().default(now),
})

/* ── النظام ── */
export const auditLog = sqliteTable(
  "audit_log",
  {
    id: text("id").primaryKey(),
    actorId: text("actor_id"),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    before: text("before"),
    after: text("after"),
    createdAt: integer("created_at").notNull().default(now),
  },
  (t) => [index("idx_audit_entity").on(t.entity, t.entityId), index("idx_audit_time").on(t.createdAt)],
)

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(), // JSON
})
