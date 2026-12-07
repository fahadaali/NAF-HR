"use client"

import * as React from "react"

import { Textarea } from "@/components/common/controls"
import { renderTemplate } from "@/lib/letters"
import { T } from "@/lib/terms"

/**
 * قالب الخطاب ومعاينته حيّةً بقيمٍ تجريبية — naf-terms.md §١٦-١٧. القيم من ملف
 * من يحرّر القالب، فلا يُخترع اسمٌ ولا رقم، والخطاب الصادر يأخذ بيانات مقدّم الطلب.
 */
export function TemplateField({ id, defaultValue, sample }: { id: string; defaultValue: string; sample: Record<string, string> }) {
  const [text, setText] = React.useState(defaultValue)
  const preview = renderTemplate(text, sample).trim()
  return (
    <div className="flex flex-col gap-4">
      <Textarea id={id} name="template" rows={6} defaultValue={defaultValue} dir="auto" onInput={(e) => setText(e.currentTarget.value)} />
      {preview ? (
        <section aria-labelledby={`${id}-preview`} className="flex flex-col gap-2 rounded-md border border-border bg-muted p-4">
          <h3 id={`${id}-preview`} className="text-sm font-semibold">
            {T.actions.preview}
          </h3>
          <p className="text-sm text-muted-foreground">{T.requests.previewHint}</p>
          <div className="whitespace-pre-line text-sm leading-prose">{preview}</div>
        </section>
      ) : null}
    </div>
  )
}
