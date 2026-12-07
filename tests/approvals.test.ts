import { describe, expect, it } from "vitest"

import { canAct, currentStep, outcome, parseChain, planSteps } from "@/lib/approvals-core"
import { letterVariables, renderTemplate } from "@/lib/letters"

describe("مسار الاعتماد", () => {
  it("المدير ثم الموارد البشرية", () => {
    const steps = planSteps(["manager", "hr"], "emp_mgr")
    expect(steps.map((s) => [s.approverRole, s.approverId, s.decision])).toEqual([
      ["manager", "emp_mgr", "pending"],
      ["hr", null, "pending"],
    ])
    expect(currentStep(steps)?.step).toBe(1)
  })

  it("تُتخطّى خطوة المدير لمن لا مدير له", () => {
    const steps = planSteps(["manager", "hr"], null)
    expect(steps[0].decision).toBe("skipped")
    expect(currentStep(steps)?.approverRole).toBe("hr")
  })

  it("لا يُعتمد طلبٌ بلا إنسان يبتّ فيه", () => {
    const steps = planSteps(["manager"], null)
    expect(steps.at(-1)).toMatchObject({ approverRole: "hr", decision: "pending" })
  })

  it("المسار التالف يعود إلى الافتراضي", () => {
    expect(parseChain("not json")).toEqual(["manager", "hr"])
    expect(parseChain('["hr"]')).toEqual(["hr"])
  })

  it("النتيجة", () => {
    expect(outcome([{ decision: "approved" }, { decision: "pending" }])).toBe("pending")
    expect(outcome([{ decision: "skipped" }, { decision: "approved" }])).toBe("approved")
    expect(outcome([{ decision: "approved" }, { decision: "rejected" }])).toBe("rejected")
    expect(currentStep([{ step: 1, decision: "rejected" }, { step: 2, decision: "pending" }])).toBeNull()
  })

  it("من يبتّ", () => {
    const mgrStep = { approverRole: "manager", approverId: "emp_mgr" }
    const hrStep = { approverRole: "hr", approverId: null }
    expect(canAct(mgrStep, { employeeId: "emp_mgr", role: "manager" }, "emp_staff")).toBe(true)
    expect(canAct(mgrStep, { employeeId: "emp_other", role: "manager" }, "emp_staff")).toBe(false)
    expect(canAct(hrStep, { employeeId: "emp_hr", role: "hr" }, "emp_staff")).toBe(true)
    expect(canAct(hrStep, { employeeId: "emp_mgr", role: "manager" }, "emp_staff")).toBe(false)
    // لا يعتمد أحدٌ طلبه
    expect(canAct(hrStep, { employeeId: "emp_hr", role: "hr" }, "emp_hr")).toBe(false)
  })
  it("خطوة مديرٍ تعذّر عليه البتّ تتولّاها الموارد البشرية", () => {
    const mgrStep = { approverRole: "manager", approverId: "emp_mgr" }
    expect(canAct(mgrStep, { employeeId: "emp_hr", role: "hr" }, "emp_staff")).toBe(false)
    expect(canAct(mgrStep, { employeeId: "emp_hr", role: "hr" }, "emp_staff", true)).toBe(true)
    expect(canAct(mgrStep, { employeeId: "emp_other", role: "manager" }, "emp_staff", true)).toBe(false)
    // والمدير نفسه يبقى قادراً متى صار مؤهّلاً
    expect(canAct(mgrStep, { employeeId: "emp_mgr", role: "manager" }, "emp_staff", true)).toBe(true)
    // ولا يعتمد أحدٌ طلبه ولو تولّى
    expect(canAct(mgrStep, { employeeId: "emp_hr", role: "hr" }, "emp_hr", true)).toBe(false)
  })
})

describe("قالب الخطاب", () => {
  const employee = { nameAr: "سارة", idNumber: "1000000000", titleAr: "محامية", hireDate: "2023-09-01", gender: "female" }

  it("يملأ المتغيّرات ويصرّف الفعل للمؤنث", () => {
    const vars = letterVariables(employee, { addressee: null, salaryHalalas: 1_240_000, company: "شركة ناف القانونية" })
    const out = renderTemplate("{{addressee}} — {{name}} {{works}} {{earns}} {{salary}} {{hireDate}}", vars)
    expect(out).toBe("إلى من يهمه الأمر — سارة تعمل وتتقاضى 12,400.00 ر.س 2023/09/01")
  })

  it("شهادة الخبرة: المنشأة وانتهاء الخدمة أو «تاريخه» — §١٦-١٧", () => {
    const opts = { addressee: null, salaryHalalas: 0, company: "منشأة" }
    const tpl = "{{company}} {{worked}} إلى {{endDate}}"
    expect(renderTemplate(tpl, letterVariables(employee, opts))).toBe("منشأة عملت إلى تاريخه")
    expect(renderTemplate(tpl, letterVariables({ ...employee, gender: "male", terminationDate: "2026-11-30" }, opts))).toBe(
      "منشأة عمل إلى 2026/11/30",
    )
  })

  it("المتغيّر المجهول يبقى ظاهراً", () => {
    expect(renderTemplate("{{unknown}}", {})).toBe("{{unknown}}")
  })
})
