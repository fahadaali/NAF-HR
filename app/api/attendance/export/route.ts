import { can } from "@/lib/auth/roles"
import { getCurrentUser } from "@/lib/auth/session"
import { dayReport, monthReport, reportScope } from "@/lib/attendance-report"
import { toCsv } from "@/lib/csv"
import { isDate } from "@/lib/forms"
import { formatTime } from "@/lib/format"
import { epochDate, todayRiyadh } from "@/lib/time"
import { T } from "@/lib/terms"

const A = T.attendance
const R = A.report

const time = (at: number | null | undefined) => (at == null ? "" : formatTime(epochDate(at)))

/** تصدير التقرير CSV: يومٌ بـ ?date= أو شهرٌ بـ ?month=. النطاق نطاق صفحة التقرير نفسه. */
export async function GET(request: Request) {
  const user = await getCurrentUser()
  if (!user || !can(user.role, "team.view")) return new Response(null, { status: 403 })

  const url = new URL(request.url)
  const today = todayRiyadh()
  const monthParam = url.searchParams.get("month") ?? ""
  const month = /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : null
  const dateParam = url.searchParams.get("date") ?? ""
  const date = isDate(dateParam) ? dateParam : today
  const employees = await reportScope(user)

  let rows: (string | number | null)[][]
  if (month) {
    const data = await monthReport(employees, month)
    rows = [
      [T.employee.f.employeeNo, R.employee, R.presentDays, R.absentDays, R.leaveDays, R.lateTotal, R.earlyTotal, R.outsideCount],
      ...data.map((r) => [r.employee.employeeNo, r.employee.nameAr, r.present, r.absent, r.leave, r.late, r.early, r.outside]),
    ]
  } else {
    const data = await dayReport(employees, date, today)
    rows = [
      [T.employee.f.employeeNo, R.employee, T.fields.status, A.in, A.out, A.late, A.early, A.outside],
      ...data.map(({ employee: e, record: r, status }) => [
        e.employeeNo,
        e.nameAr,
        status ? A.status[status] : "",
        time(r?.checkIn),
        time(r?.checkOut),
        r?.lateMinutes ?? 0,
        r?.earlyMinutes ?? 0,
        r && (r.inOutside || r.outOutside) ? A.outside : "",
      ]),
    ]
  }
  return new Response(toCsv(rows), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="attendance-${month ?? date}.csv"`,
      "cache-control": "no-store",
    },
  })
}
