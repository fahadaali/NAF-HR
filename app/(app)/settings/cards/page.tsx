import { asc } from "drizzle-orm"

import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/common/controls"
import { ActionForm, FormField, SubmitBar } from "@/components/common/action-form"
import { Forbidden } from "@/components/common/forbidden"
import { CategoryDesigns, type DesignCategory } from "@/components/card/category-designs"
import { designUrl } from "@/lib/card-design"
import { makeDefaultCategory, saveCategory } from "@/lib/actions/card"
import { userWith } from "@/lib/auth/session"
import { getDb, schema } from "@/lib/db"
import { T } from "@/lib/terms"

const C = T.card
const A = C.admin

type Category = typeof schema.cardCategories.$inferSelect

/** فئات بطاقات العمل: ألوانها وتصاميمها. انتقلت من «بطاقات العمل» إلى الإعدادات — §١٦-١٤. */
export default async function CardSettingsPage() {
  const { user, allowed } = await userWith("cards.manage")
  if (!allowed) return <Forbidden />

  const categories = await getDb().select().from(schema.cardCategories).orderBy(asc(schema.cardCategories.sortOrder))

  return (
    <Card>
      <CardHeader>
        <CardTitle>{A.categories}</CardTitle>
        <CardDescription>{A.categoriesHint}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {categories.map((c) => (
          <div key={c.id} className="rounded-lg border border-border p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <Swatch category={c} />
              {c.isDefault ? (
                <Badge variant="info">{A.defaultTag}</Badge>
              ) : (
                <ActionForm action={makeDefaultCategory.bind(null, c.id)}>
                  <SubmitBar label={A.makeDefault} pendingLabel={T.loading.saving} variant="outline" size="sm" />
                </ActionForm>
              )}
            </div>
            <CategoryForm category={c} />
            <CategoryDesigns category={designOf(c)} sampleName={user.employee.cardNameAr?.trim() || user.employee.nameAr} />
          </div>
        ))}
        {categories.length < 5 ? (
          <details className="rounded-lg border border-border p-4">
            <summary className="cursor-pointer font-medium rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">{A.addCategory}</summary>
            <div className="mt-4">
              <CategoryForm category={null} />
            </div>
          </details>
        ) : (
          <p className="text-sm text-muted-foreground">{A.maxCategories}</p>
        )}
      </CardContent>
    </Card>
  )
}

/** تصاميم الفئة بروابطها النسبية — للمصغّرات ونافذة القصّ. */
function designOf(c: Category): DesignCategory {
  const url = (surface: "print" | "apple" | "google", key: string | null) => (key ? designUrl("", c.id, surface, key) : null)
  return {
    id: c.id,
    bgColor: c.bgColor,
    fgColor: c.fgColor,
    printLogo: c.printDesignLogo === 1,
    urls: { print: url("print", c.printDesignKey), apple: url("apple", c.appleStripKey), google: url("google", c.googleHeroKey) },
  }
}

/** عيّنة لون الفئة. الألوان بيانات المحفظة لا رموز واجهة — انظر schema.cardCategories. */
function Swatch({ category }: { category: Category }) {
  return (
    <span className="inline-flex items-center gap-2 font-medium">
      <span aria-hidden="true" className="inline-flex size-8 items-center justify-center rounded-md border border-border text-sm font-bold" style={{ background: category.bgColor, color: category.fgColor }}>
        {category.nameAr.charAt(0)}
      </span>
      {category.nameAr}
    </span>
  )
}

function CategoryForm({ category }: { category: Category | null }) {
  const p = category?.id ?? "newcat"
  return (
    <ActionForm action={saveCategory.bind(null, category?.id ?? null)} keepValues={Boolean(category)}>
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField name="nameAr" label={A.catName} htmlFor={`${p}-name`}>
          <Input id={`${p}-name`} name="nameAr" defaultValue={category?.nameAr ?? ""} />
        </FormField>
        <FormField name="bgColor" label={A.bg} htmlFor={`${p}-bg`} hint={A.colorHint}>
          <Input id={`${p}-bg`} name="bgColor" dir="ltr" defaultValue={category?.bgColor ?? ""} pattern="#[0-9A-Fa-f]{6}" />
        </FormField>
        <FormField name="fgColor" label={A.fg} htmlFor={`${p}-fg`} hint={A.colorHint}>
          <Input id={`${p}-fg`} name="fgColor" dir="ltr" defaultValue={category?.fgColor ?? ""} pattern="#[0-9A-Fa-f]{6}" />
        </FormField>
      </div>
      <SubmitBar label={category ? T.actions.save : A.addCategory} pendingLabel={T.loading.saving} />
    </ActionForm>
  )
}
