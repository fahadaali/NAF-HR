import { headers } from "next/headers"
import { Download, Info, Printer, TriangleAlert } from "lucide-react"

import { Page } from "@/components/ui/app-shell"
import { Alert } from "@/components/ui/alert"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { buttonVariants } from "@/components/ui/button"
import { Input, Textarea } from "@/components/common/controls"
import { ActionForm, FormField, SubmitBar } from "@/components/common/action-form"
import { PageHeader } from "@/components/common/page-header"
import { NafLogo } from "@/components/naf-logo"
import { WalletAdd, type WalletCardPreview } from "@/components/card/wallet-add"
import { CardShare } from "@/components/card/card-share"
import { CardStats } from "@/components/card/stats"
import { ContactsTable } from "@/components/card/contacts-table"
import { Scanner } from "@/components/card/scanner"
import { addContact, saveMyCard } from "@/lib/actions/card"
import { requireUser } from "@/lib/auth/session"
import { asRange, cardOf, categoryFor, originOf, scanStats } from "@/lib/card-server"
import { contactsOf } from "@/lib/contacts"
import { formatPhone } from "@/lib/format"
import { qrSvg } from "@/lib/qr"
import { CR80, logoFor } from "@/lib/print-card"
import { designUrl, PRINT_BLEED_SCALE } from "@/lib/card-design"
import { getEnv } from "@/lib/db"
import { walletStatus } from "@/lib/wallet/sync"
import type { WalletEnv } from "@/lib/wallet/config"
import { cn } from "@/lib/utils"
import { DEFAULT_CARD_COLORS } from "@/lib/card"
import { isDark } from "@/lib/color"
import { PHOTO_ACCEPT } from "@/lib/photo-types"
import { T } from "@/lib/terms"

const C = T.card
const E = C.edit
const F = C.contacts

export default async function MyCardPage({ searchParams }: { searchParams: Promise<{ range?: string }> }) {
  const user = await requireUser()
  const employee = user.employee
  const live = employee.cardActive === 1
  const range = asRange((await searchParams).range)
  const [card, category, stats, contacts, h] = await Promise.all([
    cardOf(employee),
    categoryFor(employee.cardCategoryId),
    scanStats(range, [employee.id]),
    contactsOf(employee.id),
    headers(),
  ])
  const url = card ? `${originOf(h)}/c/${card.slug}` : null
  const wallet = walletStatus(getEnv() as CloudflareEnv & WalletEnv)
  // معاينة المحفظتين بما يُرسل إليهما: لونا الفئة وصورتاها وشعار البطاقة وQR الصفحة العامة.
  const walletBg = category?.bgColor ?? DEFAULT_CARD_COLORS.bg
  const walletPreview = (image: string | null): WalletCardPreview | null =>
    card
      ? {
          name: card.nameAr,
          title: card.titleAr ?? null,
          department: card.departmentAr ?? null,
          bg: walletBg,
          fg: category?.fgColor ?? DEFAULT_CARD_COLORS.fg,
          logo: `/api/public/wallet/${isDark(walletBg) ? "logo-light" : "logo-dark"}@3x.png`,
          mark: `/api/public/wallet/${isDark(walletBg) ? "mark-light" : "mark-dark"}@3x.png`,
          photo: card.hasPhoto && live ? `/c/${card.slug}/photo` : null,
          image,
          qr: url ? qrSvg(url, C.qr) : null,
        }
      : null
  const applePreview = walletPreview(category?.appleStripKey ? designUrl("", category.id, "apple", category.appleStripKey) : null)
  const googlePreview = walletPreview(category?.googleHeroKey ? designUrl("", category.id, "google", category.googleHeroKey) : null)

  return (
    <Page width="wide">
      <PageHeader title={C.title} />
      <div className="flex flex-col gap-6">
        {!employee.cardActive && (
          <Alert variant="warning" className="flex items-start gap-2">
            <TriangleAlert aria-hidden="true" size={20} />
            <span>{C.inactive}</span>
          </Alert>
        )}
        {!card && (
          <Alert variant="info" className="flex items-start gap-2">
            <Info aria-hidden="true" size={20} />
            <span>{C.noSlug}</span>
          </Alert>
        )}

        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>{C.preview}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-6">
              {card && (
                // معاينة بطاقة المحفظة بألوان فئتها: بيانات تُرسل إلى Apple وGoogle Wallet
                // بصيغتهما، فتُعرض كما ستظهر هناك لا بألوان المظهر — كمعاينة البريد في CLAUDE.md §1.
                // الاتجاه طوليّ بنسبة CR80 نفسها التي تُطبع بها البطاقة البلاستيكية (قرار ناف).
                <div
                  className="w-56 self-center rounded-lg p-5 flex flex-col items-center gap-3 text-center border border-border"
                  style={{
                    aspectRatio: `${CR80.width} / ${CR80.height}`,
                    ...(category ? { backgroundColor: category.bgColor, color: category.fgColor } : {}),
                    // التصميم المطبوع للفئة بلا هامش قصّه: الصورة أكبر من الوجه بنسبة الهامش ومتوسّطة
                    ...(category?.printDesignKey
                      ? {
                          backgroundImage: `url(${designUrl("", category.id, "print", category.printDesignKey)})`,
                          backgroundSize: `${PRINT_BLEED_SCALE.x * 100}% ${PRINT_BLEED_SCALE.y * 100}%`,
                          backgroundPosition: "center",
                        }
                      : {}),
                  }}
                >
                  {category?.printDesignKey && !category.printDesignLogo ? null : category ? (
                    // eslint-disable-next-line @next/next/no-img-element -- شعار يتبع لون الفئة لا وضع المظهر
                    <img src={logoFor(category.bgColor, "")} alt={C.org} className="h-14" />
                  ) : (
                    <NafLogo className="h-14" />
                  )}
                  {card.hasPhoto && live && (
                    // eslint-disable-next-line @next/next/no-img-element -- صورة من R2
                    <img src={`/c/${card.slug}/photo`} alt="" className="size-16 rounded-full object-cover" />
                  )}
                  <div className="my-auto">
                    <p className="text-lg font-bold">{card.nameAr}</p>
                    {card.titleAr && <p className="text-sm">{card.titleAr}</p>}
                    {card.departmentAr && <p className="text-xs">{card.departmentAr}</p>}
                  </div>
                  <div className="grid gap-0.5 text-xs">
                    {card.workPhone && <bdi dir="ltr">{formatPhone(card.workPhone)}</bdi>}
                    {card.mobile && <bdi dir="ltr">{formatPhone(card.mobile)}</bdi>}
                    <bdi dir="ltr" className="break-all">{card.email}</bdi>
                  </div>
                </div>
              )}
              {/* البطاقة المعطّلة لا رابط عاماً لها: لا QR ولا مشاركة ولا vCard تقود إلى صفحة غير موجودة */}
              {card && url && live && <CardShare url={url} svg={qrSvg(url, C.qr)} fileName={card.slug} />}
              {card && (
                <div className="flex flex-wrap justify-center gap-2">
                  {live ? (
                    <a href={`/c/${card.slug}/vcard`} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-2")}>
                      <Download aria-hidden="true" />
                      {C.downloadVcard}
                    </a>
                  ) : null}
                  {employee.cardActive ? (
                    <>
                      <a href="/print/cards?sides=2" target="_blank" rel="noopener" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-2")}>
                        <Printer aria-hidden="true" />
                        {`${C.print.preview}: ${C.print.two}`}
                      </a>
                      <a href="/print/cards?sides=1" target="_blank" rel="noopener" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-2")}>
                        <Printer aria-hidden="true" />
                        {`${C.print.preview}: ${C.print.one}`}
                      </a>
                    </>
                  ) : null}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{E.title}</CardTitle>
              <CardDescription>{E.fromProfile}</CardDescription>
            </CardHeader>
            <CardContent>
              <ActionForm action={saveMyCard} keepValues>
                <FormField name="cardNameAr" label={E.nameAr} htmlFor="card-name-ar" hint={E.nameHint}>
                  <Input id="card-name-ar" name="cardNameAr" defaultValue={employee.cardNameAr ?? ""} placeholder={employee.nameAr} maxLength={80} />
                </FormField>
                <FormField name="cardNameEn" label={E.nameEn} htmlFor="card-name-en">
                  <Input id="card-name-en" name="cardNameEn" dir="ltr" defaultValue={employee.cardNameEn ?? ""} placeholder={employee.nameEn ?? ""} maxLength={80} />
                </FormField>
                <FormField name="photo" label={E.photo} htmlFor="card-photo" hint={E.photoHint}>
                  <Input id="card-photo" name="photo" type="file" accept={PHOTO_ACCEPT} />
                </FormField>
                <div className="flex flex-col gap-1">
                  <label className="flex items-center gap-2 text-sm font-medium">
                    <input
                      type="checkbox"
                      name="cardShowMobile"
                      defaultChecked={Boolean(employee.cardShowMobile)}
                      disabled={!employee.mobile}
                      aria-describedby="card-mobile-hint"
                      className="size-4 accent-primary"
                    />
                    {E.showMobile}
                  </label>
                  <p id="card-mobile-hint" className="text-sm text-muted-foreground ps-6">
                    {employee.mobile ? E.showMobileHint : E.noMobile}
                  </p>
                </div>
                <SubmitBar label={T.actions.save} pendingLabel={T.loading.saving} />
              </ActionForm>
            </CardContent>
          </Card>
        </div>

        {card && employee.cardActive ? (
          <Card>
            <CardHeader>
              <CardTitle>{C.wallet.title}</CardTitle>
              <CardDescription>{wallet.apple || wallet.google ? C.wallet.hint : C.wallet.notConfigured}</CardDescription>
            </CardHeader>
            {(wallet.apple || wallet.google) && (
              <CardContent className="flex flex-wrap gap-4">
                {/* الشارتان الرسميتان كما وردتا من Apple وGoogle، بلا تعديل — naf-terms.md §١٦-٧.
                    الاسم المقروء نصُّ الشارة نفسه. */}
                {wallet.apple && applePreview && <WalletAdd kind="apple" preview={applePreview} />}
                {wallet.google && googlePreview && <WalletAdd kind="google" preview={googlePreview} />}
              </CardContent>
            )}
          </Card>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle>{C.stats.title}</CardTitle>
          </CardHeader>
          <CardContent>
            <CardStats stats={stats} range={range} basePath="/card" />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{C.scan.title}</CardTitle>
          </CardHeader>
          <CardContent>
            <Scanner />
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
            <CardTitle>{F.title}</CardTitle>
            {contacts.length > 0 && (
              <a href="/api/cards/contacts" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-2")}>
                <Download aria-hidden="true" />
                {F.export}
              </a>
            )}
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            <ContactsTable rows={contacts} canRemove />
            <details className="rounded-lg border border-border p-4">
              <summary className="cursor-pointer font-medium rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2">{F.add}</summary>
              <ActionForm action={addContact} className="mt-4">
                <div className="grid gap-4 sm:grid-cols-3">
                  <FormField name="name" label={F.name} htmlFor="ct-name">
                    <Input id="ct-name" name="name" />
                  </FormField>
                  <FormField name="title" label={F.jobTitle} htmlFor="ct-title">
                    <Input id="ct-title" name="title" />
                  </FormField>
                  <FormField name="company" label={F.company} htmlFor="ct-company">
                    <Input id="ct-company" name="company" />
                  </FormField>
                  <FormField name="phone" label={F.phone} htmlFor="ct-phone">
                    <Input id="ct-phone" name="phone" dir="ltr" type="tel" />
                  </FormField>
                  <FormField name="email" label={F.email} htmlFor="ct-email">
                    <Input id="ct-email" name="email" dir="ltr" type="email" />
                  </FormField>
                  <FormField name="website" label={F.website} htmlFor="ct-website">
                    <Input id="ct-website" name="website" dir="ltr" />
                  </FormField>
                </div>
                <FormField name="notes" label={F.notes} htmlFor="ct-notes">
                  <Textarea id="ct-notes" name="notes" rows={2} />
                </FormField>
                <SubmitBar label={F.add} pendingLabel={T.loading.saving} />
              </ActionForm>
            </details>
          </CardContent>
        </Card>
      </div>
    </Page>
  )
}
