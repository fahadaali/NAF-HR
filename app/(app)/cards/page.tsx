import { asc, desc } from "drizzle-orm"
import { CircleCheck, CircleSlash, Download, Printer, ShieldAlert, ShieldCheck } from "lucide-react"

import { Page } from "@/components/ui/app-shell"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Input, Select, Textarea } from "@/components/common/controls"
import { ActionForm, FormField, SubmitBar } from "@/components/common/action-form"
import { Forbidden } from "@/components/common/forbidden"
import { PageHeader } from "@/components/common/page-header"
import { CardStats } from "@/components/card/stats"
import { ContactsTable } from "@/components/card/contacts-table"
import { CategoryDesigns, type DesignCategory } from "@/components/card/category-designs"
import { designUrl } from "@/lib/card-design"
import { makeDefaultCategory, saveCategory, sendWalletNotification, setCardActive, setCardCategory } from "@/lib/actions/card"
import { userWith } from "@/lib/auth/session"
import { asRange, scanStats, topCards } from "@/lib/card-server"
import { contactsOf } from "@/lib/contacts"
import { getDb, getEnv, schema } from "@/lib/db"
import { walletStatus } from "@/lib/wallet/sync"
import type { WalletEnv } from "@/lib/wallet/config"
import { formatDateTime, formatNumber } from "@/lib/format"
import { riyadhClock } from "@/lib/time"
import { cn } from "@/lib/utils"
import { T } from "@/lib/terms"

const C = T.card
const A = C.admin
const P = C.print
const N = C.wallet.notify
const WS = C.wallet.status

type Category = typeof schema.cardCategories.$inferSelect

export default async function CardsAdminPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const { user, allowed } = await userWith("cards.manage")
  if (!allowed) return <Page><Forbidden /></Page>

  const range = asRange((await searchParams).range)
  const db = getDb()
  const [stats, top, categories, employees, departments, contacts, notices] = await Promise.all([
    scanStats(range),
    topCards(range),
    db.select().from(schema.cardCategories).orderBy(asc(schema.cardCategories.sortOrder)),
    db.select().from(schema.employees).orderBy(asc(schema.employees.nameAr)),
    db.select({ id: schema.departments.id, nameAr: schema.departments.nameAr }).from(schema.departments),
    contactsOf(null),
    db.select().from(schema.walletNotifications).orderBy(desc(schema.walletNotifications.createdAt)).limit(10),
  ])
  const wallet = walletStatus(getEnv() as CloudflareEnv & WalletEnv)
  const catName = new Map(categories.map((c) => [c.id, c.nameAr]))
  const deptName = new Map(departments.map((d) => [d.id, d.nameAr]))
  const active = employees.filter((e) => e.status === "active")

  return (
    <Page width="wide">
      <PageHeader title={A.title} />
      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader>
            <CardTitle>{C.stats.title}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            <CardStats stats={stats} range={range} basePath="/cards" />
            {top.length > 0 && (
              <div className="flex flex-col gap-2">
                <h3 className="font-semibold">{C.stats.top}</h3>
                <ol className="grid gap-1">
                  {top.map((t) => (
                    <li key={t.employeeId} className="flex justify-between gap-4 border-b border-border py-2">
                      <span>{t.name}</span>
                      <span className="tabular-nums text-muted-foreground">
                        <bdi>{formatNumber(t.n)}</bdi>
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </CardContent>
        </Card>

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

        <Card>
          <CardHeader>
            <CardTitle>{N.title}</CardTitle>
            <CardDescription>{N.hint}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            <dl className="flex flex-wrap gap-3">
              {([["apple", wallet.apple], ["google", wallet.google]] as const).map(([k, ok]) => (
                <div key={k} className="flex items-center gap-2">
                  <dt className="text-sm font-medium">{WS[k]}</dt>
                  <dd>
                    {ok ? (
                      <Badge variant="success" className="gap-1"><ShieldCheck aria-hidden="true" size={14} />{WS.ready}</Badge>
                    ) : (
                      <Badge variant="destructive" className="gap-1"><ShieldAlert aria-hidden="true" size={14} />{WS.missing}</Badge>
                    )}
                  </dd>
                </div>
              ))}
            </dl>
            {!(wallet.apple && wallet.google) && <p className="text-sm text-muted-foreground">{WS.hint}</p>}
            <ActionForm action={sendWalletNotification}>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <FormField name="message" label={N.message} htmlFor="wn-message">
                    <Textarea id="wn-message" name="message" rows={2} maxLength={150} />
                  </FormField>
                </div>
                <FormField name="categoryId" label={N.target} htmlFor="wn-target">
                  <Select id="wn-target" name="categoryId" defaultValue="">
                    <option value="">{N.all}</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.nameAr}</option>
                    ))}
                  </Select>
                </FormField>
              </div>
              <SubmitBar label={N.send} pendingLabel={T.loading.sending} />
            </ActionForm>
            <div className="flex flex-col gap-2">
              <h3 className="font-semibold">{N.history}</h3>
              {notices.length === 0 ? (
                <p className="text-sm text-muted-foreground">{N.empty}</p>
              ) : (
                <ul className="grid gap-2">
                  {notices.map((n) => (
                    <li key={n.id} className="border-b border-border pb-2">
                      <p>{n.message}</p>
                      <p className="text-sm text-muted-foreground">
                        <bdi>{formatDateTime(riyadhClock(n.createdAt))}</bdi>
                        {" · "}
                        {n.categoryId ? catName.get(n.categoryId) : N.all}
                        {" · "}
                        {N.recipients} <bdi>{formatNumber(n.recipients)}</bdi>
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{P.action}</CardTitle>
            <CardDescription>{P.hint}</CardDescription>
          </CardHeader>
          <CardContent>
            {/* نموذج GET يفتح ملف الطباعة في لسان جديد. خانات الموظفين في الجدول أدناه تنتمي إليه بالسمة form */}
            <form id="print-cards" action="/print/cards" method="get" target="_blank" className="flex flex-col gap-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <fieldset className="flex flex-col gap-2">
                  <legend className="mb-2 text-sm font-medium">{P.sides}</legend>
                  <div className="flex flex-wrap gap-x-5 gap-y-2">
                    <label className="flex items-center gap-2 text-sm">
                      <input type="radio" name="sides" value="2" defaultChecked className="size-4 accent-primary" />
                      {P.two}
                    </label>
                    <label className="flex items-center gap-2 text-sm">
                      <input type="radio" name="sides" value="1" className="size-4 accent-primary" />
                      {P.one}
                    </label>
                  </div>
                </fieldset>
                <div className="flex flex-col gap-2">
                  <label htmlFor="print-category" className="text-sm font-medium">
                    {P.scope}
                  </label>
                  <Select id="print-category" name="category" defaultValue="" aria-describedby="print-selected-hint">
                    <option value="">{P.allActive}</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>{c.nameAr}</option>
                    ))}
                  </Select>
                  <p id="print-selected-hint" className="text-sm text-muted-foreground">{P.selectedHint}</p>
                </div>
              </div>
              <div>
                <Button type="submit" className="gap-2">
                  <Printer aria-hidden="true" />
                  {P.action}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{A.employees}</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead><span className="sr-only">{P.select}</span></TableHead>
                  <TableHead>{T.card.contacts.name}</TableHead>
                  <TableHead>{T.employee.f.department}</TableHead>
                  <TableHead>{A.category}</TableHead>
                  <TableHead>{T.fields.status}</TableHead>
                  <TableHead><span className="sr-only">{T.fields.status}</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {active.map((e) => (
                  <TableRow key={e.id}>
                    <TableCell>
                      <input
                        type="checkbox"
                        form="print-cards"
                        name="ids"
                        value={e.id}
                        disabled={!e.cardActive}
                        aria-label={`${P.select}: ${e.nameAr}`}
                        className="size-4 accent-primary"
                      />
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{e.nameAr}</div>
                      {e.cardSlug && (
                        <a href={`/c/${e.cardSlug}`} target="_blank" rel="noopener noreferrer" className="text-sm text-primary underline-offset-4 hover:underline rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">
                          <bdi dir="ltr">/c/{e.cardSlug}</bdi>
                        </a>
                      )}
                    </TableCell>
                    <TableCell>{e.departmentId ? deptName.get(e.departmentId) : null}</TableCell>
                    <TableCell>
                      <ActionForm action={setCardCategory.bind(null, e.id)} className="flex-row flex-wrap items-center gap-2">
                        <Select name="categoryId" defaultValue={e.cardCategoryId ?? ""} aria-label={A.category} className="w-40">
                          <option value="">{A.noCategory}</option>
                          {categories.map((c) => (
                            <option key={c.id} value={c.id}>{c.nameAr}</option>
                          ))}
                        </Select>
                        <SubmitBar label={T.actions.save} pendingLabel={T.loading.saving} variant="outline" size="sm" />
                      </ActionForm>
                    </TableCell>
                    <TableCell>
                      {e.cardActive ? (
                        <Badge variant="success" className="gap-1"><CircleCheck aria-hidden="true" size={14} />{A.active}</Badge>
                      ) : (
                        <Badge variant="default" className="gap-1"><CircleSlash aria-hidden="true" size={14} />{A.inactive}</Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <ActionForm action={setCardActive.bind(null, e.id, !e.cardActive)}>
                        <SubmitBar label={e.cardActive ? A.disable : A.enable} pendingLabel={T.loading.saving} variant="ghost" size="sm" />
                      </ActionForm>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
            <CardTitle>{A.allContacts}</CardTitle>
            {contacts.length > 0 && (
              <a href="/api/cards/contacts?all=1" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-2")}>
                <Download aria-hidden="true" />
                {C.contacts.export}
              </a>
            )}
          </CardHeader>
          <CardContent>
            <ContactsTable rows={contacts} showOwner />
          </CardContent>
        </Card>
      </div>
    </Page>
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
