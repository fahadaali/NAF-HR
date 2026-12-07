"use client"

import * as React from "react"
import { CircleAlert, ScanLine, TriangleAlert } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Alert } from "@/components/ui/alert"
import { ActionForm, SubmitBar, useFormStateContext } from "@/components/common/action-form"
import { saveScanned, scanCards, type ScanState } from "@/lib/actions/card"
import type { ScannedContact } from "@/lib/card"
import { T } from "@/lib/terms"

const S = T.card.scan
const F = T.card.contacts
const FIELDS: { key: keyof ScannedContact; label: string; dir?: "ltr" }[] = [
  { key: "name", label: F.name },
  { key: "title", label: F.jobTitle },
  { key: "company", label: F.company },
  { key: "phone", label: F.phone, dir: "ltr" },
  { key: "email", label: F.email, dir: "ltr" },
  { key: "website", label: F.website, dir: "ltr" },
]

const initial: ScanState = { ok: false, results: [] }

/** مسح حتى 10 بطاقات: قراءة، ثم مراجعة وتعديل، ثم حفظ. الصور لا تُحفظ. */
export function Scanner() {
  const [state, action, pending] = React.useActionState(scanCards, initial)
  const [rows, setRows] = React.useState<(ScannedContact & { key: string })[]>([])
  const [tooMany, setTooMany] = React.useState(false)
  const [saved, setSaved] = React.useState("")
  const onSaved = React.useCallback((message: string) => {
    setRows([])
    setSaved(message)
  }, [])

  // قراءة جديدة تستبدل المراجعة — تُضبط أثناء الرسم لا في effect
  const [seen, setSeen] = React.useState<number | undefined>(undefined)
  if (state.nonce !== seen) {
    setSeen(state.nonce)
    if (state.nonce) {
      setRows(state.results.map((r, i) => ({ ...r, key: `${state.nonce}-${i}` })))
      setSaved("")
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <form action={action} className="flex flex-col gap-3">
        <label htmlFor="scan-images" className="text-sm font-medium">
          {S.pick}
        </label>
        <Input
          id="scan-images"
          name="images"
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple
          aria-describedby="scan-hint"
          onChange={(e) => setTooMany((e.currentTarget.files?.length ?? 0) > 10)}
        />
        <p id="scan-hint" className="text-sm text-muted-foreground">
          {S.hint}
        </p>
        {tooMany && <p className="text-sm text-destructive-strong">{S.tooMany}</p>}
        <div>
          <Button type="submit" disabled={pending || tooMany} className="gap-2">
            <ScanLine aria-hidden="true" />
            {pending ? S.reading : S.read}
          </Button>
        </div>
        {state.message && !pending ? (
          <Alert variant={state.ok ? "warning" : "destructive"} role="status" className="flex items-start gap-2">
            {state.ok ? <TriangleAlert aria-hidden="true" size={20} /> : <CircleAlert aria-hidden="true" size={20} />}
            <span>{state.message}</span>
          </Alert>
        ) : null}
      </form>

      <p role="status" className="text-sm text-success-strong">
        {saved}
      </p>

      {rows.length > 0 && (
        <ActionForm action={saveScanned}>
          <ClearOnSave onSaved={onSaved} />
          <h3 className="font-semibold">{S.review}</h3>
          {rows.map((r, i) => (
            <fieldset key={r.key} className="rounded-lg border border-border p-4 grid gap-3 sm:grid-cols-3">
              <legend className="px-1 text-sm text-muted-foreground">
                <bdi>{i + 1}</bdi>
              </legend>
              {FIELDS.map((f) => (
                <label key={f.key} className="flex flex-col gap-2 text-sm">
                  <span className="font-medium">{f.label}</span>
                  <Input name={f.key} defaultValue={r[f.key]} dir={f.dir} />
                </label>
              ))}
              <div className="sm:col-span-3">
                <Button type="button" variant="ghost" size="sm" onClick={() => setRows((all) => all.filter((x) => x.key !== r.key))}>
                  {S.skip}
                </Button>
              </div>
            </fieldset>
          ))}
          <SubmitBar label={S.saveAll} pendingLabel={T.loading.saving} />
        </ActionForm>
      )}
    </div>
  )
}

/** بعد الحفظ تُفرَّغ المراجعة ويختفي نموذجها، فتُرفع رسالة النجاح إلى الماسح ليبقى ظاهراً. */
function ClearOnSave({ onSaved }: { onSaved: (message: string) => void }) {
  const state = useFormStateContext()
  React.useEffect(() => {
    if (state.ok) onSaved(state.message ?? "")
  }, [state.nonce, state.ok, state.message, onSaved])
  return null
}
