"use client"

import * as React from "react"
import { useFormStatus } from "react-dom"

import { Button, type ButtonProps } from "@/components/ui/button"
import { initialFormState, type FormAction, type FormState } from "@/lib/forms"
import { cn } from "@/lib/utils"

const StateContext = React.createContext<FormState>(initialFormState)
const PendingContext = React.createContext(false)

/**
 * يرسل النموذج داخل انتقال بدل خاصية action: React يفرّغ النموذج غير المتحكَّم
 * فيه بعد كل إرسالٍ عبر action، فيضيع ما كتبه المستخدم إذا رُدّ بخطأ تحقق.
 */
export function useSubmit(dispatch: (formData: FormData) => void) {
  return React.useCallback(
    (event: React.FormEvent<HTMLFormElement>) => {
      event.preventDefault()
      const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLElement | null
      const formData = new FormData(event.currentTarget, submitter)
      React.startTransition(() => dispatch(formData))
    },
    [dispatch],
  )
}

/**
 * نموذجٌ يستدعي إجراء خادم ويعرض نتيجته. الصفحات الخادمية تركّب حقوله
 * بـ FormField، فتظهر أخطاء الحقول عند حقولها والرسالة العامة بجانب الزرّ.
 * عند النجاح يُفرَّغ النموذج ما لم يُطلب إبقاؤه، وعند الخطأ يبقى ما كُتب.
 */
export function ActionForm({
  action,
  children,
  className,
  keepValues = false,
}: {
  action: FormAction
  children: React.ReactNode
  className?: string
  keepValues?: boolean
}) {
  const [state, formAction, pending] = React.useActionState(action, initialFormState)
  const ref = React.useRef<HTMLFormElement>(null)
  const onSubmit = useSubmit(formAction)

  React.useEffect(() => {
    if (state.ok && !keepValues) ref.current?.reset()
  }, [state.nonce, state.ok, keepValues])

  return (
    <StateContext.Provider value={state}>
      <PendingContext.Provider value={pending}>
        <form ref={ref} onSubmit={onSubmit} className={cn("flex flex-col gap-4", className)}>
          {children}
        </form>
      </PendingContext.Provider>
    </StateContext.Provider>
  )
}

/** ما يحتاجه عنصر الإدخال ليرتبط بتسميته وخطئه لقارئ الشاشة. */
export const FieldA11yContext = React.createContext<{ invalid?: boolean; describedBy?: string }>({})

/**
 * حقلٌ يقرأ خطأه من حال النموذج باسمه. لا يستنسخ عنصر الإدخال: الصفحة
 * الخادمية قد تمرّره مرجعاً مؤجّلاً لا يُستنسخ، فتصله الخصائص عبر سياقٍ
 * تقرؤه حقول components/common/controls.tsx.
 */
export function FormField({
  name,
  label,
  htmlFor,
  hint,
  className,
  children,
}: {
  name: string
  label: string
  htmlFor?: string
  hint?: string
  className?: string
  children: React.ReactNode
}) {
  const state = React.useContext(StateContext)
  const id = htmlFor ?? name
  const error = state.fieldErrors?.[name]
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <FieldA11yContext.Provider value={{ invalid: error ? true : undefined, describedBy }}>{children}</FieldA11yContext.Provider>
      {error ? (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

/** زرّ الإرسال: نصّه يتبدّل أثناء التنفيذ، والرسالة بجانبه. */
export function SubmitBar({
  label,
  pendingLabel,
  icon,
  variant,
  size,
  children,
}: {
  label: string
  pendingLabel: string
  icon?: React.ReactNode
  variant?: ButtonProps["variant"]
  size?: ButtonProps["size"]
  children?: React.ReactNode
}) {
  const state = React.useContext(StateContext)
  return (
    <div className="flex flex-wrap items-center gap-3">
      <SubmitButton label={label} pendingLabel={pendingLabel} icon={icon} variant={variant} size={size} />
      {children}
      <FormMessage state={state} />
    </div>
  )
}

export function SubmitButton({
  label,
  pendingLabel,
  icon,
  variant,
  size,
  name,
  value,
}: {
  label: string
  pendingLabel: string
  icon?: React.ReactNode
  variant?: ButtonProps["variant"]
  size?: ButtonProps["size"]
  name?: string
  value?: string
}) {
  const status = useFormStatus()
  const pending = React.useContext(PendingContext) || status.pending
  return (
    <Button type="submit" variant={variant} size={size} disabled={pending} name={name} value={value}>
      {icon}
      {pending ? pendingLabel : label}
    </Button>
  )
}

/** رسالة النتيجة: تُقرأ لقارئ الشاشة عند ظهورها. */
export function FormMessage({ state }: { state?: FormState }) {
  const ctx = React.useContext(StateContext)
  const s = state ?? ctx
  if (!s.message) return <span role="status" />
  return (
    <span role={s.ok ? "status" : "alert"} className={cn("text-sm", s.ok ? "text-success-strong" : "text-destructive-strong")}>
      {s.message}
    </span>
  )
}

export function useFormStateContext() {
  return React.useContext(StateContext)
}

/** خطأ حقلٍ لمجموعة خانات لا يناسبها FormField (fieldset ووسيلة إيضاحه). */
export function FieldError({ name, id }: { name: string; id: string }) {
  const state = React.useContext(StateContext)
  const error = state.fieldErrors?.[name]
  return error ? (
    <p id={id} className="text-sm text-destructive">
      {error}
    </p>
  ) : null
}
