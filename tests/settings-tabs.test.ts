import { describe, expect, it } from "vitest"

import { navFor } from "@/components/shell/nav"
import { SETTINGS_TABS, settingsTabsFor } from "@/lib/settings-tabs"

describe("تبويبات الإعدادات — §١٦-١٤", () => {
  it("المسؤول يرى كل التبويبات", () => {
    expect(settingsTabsFor("admin").map((t) => t.slug)).toEqual(SETTINGS_TABS.map((t) => t.slug))
  })

  it("الموارد البشرية ترى إعداداتها دون المستخدمين", () => {
    const slugs = settingsTabsFor("hr").map((t) => t.slug)
    expect(slugs).not.toContain("users")
    expect(slugs).toEqual(expect.arrayContaining(["org", "notifications", "shifts", "locations", "leave-types", "holidays", "request-types", "payroll", "cards"]))
  })

  it("«الإعدادات» في لوحة الأقسام لمن يملك تبويباً، ولا تظهر لغيره", () => {
    expect(navFor("hr").settings?.href).toBe("/settings")
    expect(navFor("admin").settings?.href).toBe("/settings")
    expect(navFor("manager").settings).toBeNull()
    expect(navFor("employee").settings).toBeNull()
    expect(navFor("manager").groups.system).toBeUndefined()
  })
})
