"use client"

import * as React from "react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select } from "@/components/ui/select"
import { Field, FieldGrid, FormSection } from "@/components/common/field"
import { useSubmit } from "@/components/common/action-form"
import type { EmployeeFormState } from "@/lib/actions/employees"
import { TERMINATION_REASONS } from "@/lib/settlement"
import { PHOTO_ACCEPT } from "@/lib/photo-types"
import { T } from "@/lib/terms"

type Option = { id: string; label: string }

export interface EmployeeValues {
  employeeNo?: string | null
  email?: string | null
  nameAr?: string | null
  nameEn?: string | null
  titleAr?: string | null
  titleEn?: string | null
  departmentId?: string | null
  managerId?: string | null
  shiftId?: string | null
  mobile?: string | null
  workPhone?: string | null
  nationality?: string | null
  idType?: string | null
  idNumber?: string | null
  idExpiry?: string | null
  passportNo?: string | null
  passportExpiry?: string | null
  birthDate?: string | null
  gender?: string | null
  hireDate?: string | null
  contractType?: string | null
  contractEnd?: string | null
  status?: string | null
  terminationDate?: string | null
  terminationReason?: string | null
  iban?: string | null
  bankName?: string | null
  gosiApplicable?: number | null
  gosiClass?: string | null
  cardCategoryId?: string | null
}

const F = T.employee.f
const O = T.employee.opt

export function EmployeeForm({
  action,
  values = {},
  departments,
  managers,
  shifts,
  categories,
  submitLabel,
}: {
  action: (state: EmployeeFormState, formData: FormData) => Promise<EmployeeFormState>
  values?: EmployeeValues
  departments: Option[]
  managers: Option[]
  shifts: Option[]
  categories: Option[]
  submitLabel: string
}) {
  const [state, formAction, pending] = React.useActionState(action, { ok: false })
  const onSubmit = useSubmit(formAction)
  const err = state.fieldErrors ?? {}
  const v = (k: keyof EmployeeValues) => (values[k] ?? "") as string

  const text = (name: keyof EmployeeValues, label: string, opts: { type?: string; dir?: "ltr" } = {}) => (
    <Field label={label} htmlFor={name} error={err[name]}>
      <Input id={name} name={name} type={opts.type ?? "text"} defaultValue={v(name)} dir={opts.dir} />
    </Field>
  )

  const select = (name: keyof EmployeeValues, label: string, options: Option[], empty = true) => (
    <Field label={label} htmlFor={name} error={err[name]}>
      <Select id={name} name={name} defaultValue={v(name)}>
        {empty ? <option value="">{O.none}</option> : null}
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </Select>
    </Field>
  )

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-8" encType="multipart/form-data">
      <FormSection title={T.employee.sections.basic}>
        <FieldGrid>
          {text("employeeNo", F.employeeNo, { dir: "ltr" })}
          {text("email", F.email, { type: "email", dir: "ltr" })}
          {text("nameAr", F.nameAr)}
          {text("nameEn", F.nameEn, { dir: "ltr" })}
          {text("mobile", F.mobile, { type: "tel", dir: "ltr" })}
          {text("workPhone", F.workPhone, { type: "tel", dir: "ltr" })}
          {text("birthDate", F.birthDate, { type: "date" })}
          {select("gender", F.gender, [
            { id: "male", label: O.male },
            { id: "female", label: O.female },
          ])}
          {text("nationality", F.nationality)}
          <Field label={F.photo} htmlFor="photo">
            <Input id="photo" name="photo" type="file" accept={PHOTO_ACCEPT} />
          </Field>
        </FieldGrid>
      </FormSection>

      <FormSection title={T.employee.sections.job}>
        <FieldGrid>
          {text("titleAr", F.titleAr)}
          {text("titleEn", F.titleEn, { dir: "ltr" })}
          {select("departmentId", F.department, departments)}
          {select("managerId", F.manager, managers)}
          {select("shiftId", F.shift, shifts)}
          {select("cardCategoryId", F.cardCategory, categories)}
          {select(
            "status",
            F.status,
            [
              { id: "active", label: T.status.active },
              { id: "suspended", label: T.status.disabled },
              { id: "terminated", label: T.status.terminated },
            ],
            false,
          )}
        </FieldGrid>
      </FormSection>

      <FormSection title={T.employee.sections.contract}>
        <FieldGrid>
          {text("hireDate", F.hireDate, { type: "date" })}
          {select("contractType", F.contractType, [
            { id: "fixed", label: O.fixed },
            { id: "indefinite", label: O.indefinite },
          ])}
          {text("contractEnd", F.contractEnd, { type: "date" })}
          {text("terminationDate", F.terminationDate, { type: "date" })}
          {select(
            "terminationReason",
            F.terminationReason,
            TERMINATION_REASONS.map((r) => ({ id: r, label: T.employee.termination[r] })),
          )}
        </FieldGrid>
      </FormSection>

      <FormSection title={T.employee.sections.identity}>
        <FieldGrid>
          {select("idType", F.idType, [
            { id: "national", label: O.national },
            { id: "iqama", label: O.iqama },
          ])}
          {text("idNumber", F.idNumber, { dir: "ltr" })}
          {text("idExpiry", F.idExpiry, { type: "date" })}
          {text("passportNo", F.passportNo, { dir: "ltr" })}
          {text("passportExpiry", F.passportExpiry, { type: "date" })}
        </FieldGrid>
      </FormSection>

      <FormSection title={T.employee.sections.bank}>
        <FieldGrid>
          {text("iban", F.iban, { dir: "ltr" })}
          {text("bankName", F.bankName)}
          {select(
            "gosiClass",
            T.payroll.settings.classLabel,
            (["saudi_old", "saudi_new", "non_saudi", "exempt"] as const).map((c) => ({ id: c, label: T.payroll.settings.class[c] })),
          )}
        </FieldGrid>
      </FormSection>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? T.loading.saving : submitLabel}
        </Button>
        <span role="status" className="text-sm text-muted-foreground">
          {state.message}
        </span>
      </div>
    </form>
  )
}
