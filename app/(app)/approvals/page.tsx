import { CircleCheck, CircleX, Paperclip } from "lucide-react"

import { Page } from "@/components/ui/app-shell"
import { Card, CardContent } from "@/components/ui/card"
import { Textarea } from "@/components/common/controls"
import { ActionForm, FormField, FormMessage, SubmitButton } from "@/components/common/action-form"
import { EmptyState } from "@/components/common/empty-state"
import { Forbidden } from "@/components/common/forbidden"
import { PageHeader } from "@/components/common/page-header"
import { decide } from "@/lib/actions/approvals"
import { pendingFor, type SubjectType } from "@/lib/approvals"
import { describeSubjects, subjectEmployees, type SubjectSummary } from "@/lib/approval-subjects"
import { userWith } from "@/lib/auth/session"
import { formatDate, formatNumber } from "@/lib/format"
import { epochDate } from "@/lib/time"
import { T } from "@/lib/terms"

const A = T.approvals

export default async function ApprovalsPage() {
  const { user, allowed } = await userWith("team.approve")
  if (!allowed) return <Page><Forbidden /></Page>

  const pending = await pendingFor(user, subjectEmployees)
  const ofType = (type: SubjectType) => pending.filter((p) => p.subjectType === type).map((p) => p.subjectId)
  const [leaves, requests, corrections] = await Promise.all([
    describeSubjects("leave", ofType("leave")),
    describeSubjects("request", ofType("request")),
    describeSubjects("attendance_correction", ofType("attendance_correction")),
  ])
  const described = { leave: leaves, request: requests, attendance_correction: corrections }

  return (
    <Page>
      <PageHeader title={A.title} description={A.description} />
      {pending.length === 0 ? (
        <Card>
          <CardContent className="pt-6">
            <EmptyState text={A.empty} />
          </CardContent>
        </Card>
      ) : (
        <ul className="flex flex-col gap-4">
          {pending.map((p) => {
            const s = described[p.subjectType as SubjectType]?.get(p.subjectId)
            if (!s) return null
            return (
              <li key={p.id}>
                <Card>
                  <CardContent className="pt-6 flex flex-col gap-4">
                    <Summary s={s} step={p.approverRole} />
                    <ActionForm action={decide.bind(null, p.id)}>
                      <FormField name="note" label={A.note} htmlFor={`note-${p.id}`}>
                        <Textarea id={`note-${p.id}`} name="note" rows={2} />
                      </FormField>
                      <div className="flex flex-wrap items-center gap-3">
                        <SubmitButton
                          name="decision"
                          value="approved"
                          variant="success"
                          label={T.actions.approve}
                          pendingLabel={T.loading.approving}
                          icon={<CircleCheck aria-hidden="true" />}
                        />
                        <SubmitButton
                          name="decision"
                          value="rejected"
                          variant="outline"
                          label={T.actions.reject}
                          pendingLabel={T.loading.saving}
                          icon={<CircleX aria-hidden="true" />}
                        />
                        <FormMessage />
                      </div>
                    </ActionForm>
                  </CardContent>
                </Card>
              </li>
            )
          })}
        </ul>
      )}
    </Page>
  )
}

function Summary({ s, step }: { s: SubjectSummary; step: string }) {
  return (
    <dl className="grid gap-3 sm:grid-cols-2">
      <div>
        <dt className="text-sm text-muted-foreground">{A.requester}</dt>
        <dd className="font-medium">{s.employeeName}</dd>
      </div>
      <div>
        <dt className="text-sm text-muted-foreground">{A.subject}</dt>
        <dd className="font-medium">{s.title}</dd>
      </div>
      {s.startDate && s.days === undefined ? (
        <div>
          <dt className="text-sm text-muted-foreground">{T.attendance.date}</dt>
          <dd>
            <bdi>{formatDate(s.startDate)}</bdi>
          </dd>
        </div>
      ) : s.startDate && s.endDate ? (
        <div>
          <dt className="text-sm text-muted-foreground">{T.leaves.period}</dt>
          <dd>
            <bdi>{formatDate(s.startDate)}</bdi> – <bdi>{formatDate(s.endDate)}</bdi> ·{" "}
            {T.leaves.days}: <bdi className="tabular-nums">{formatNumber(s.days ?? 0)}</bdi>
          </dd>
        </div>
      ) : null}
      <div>
        <dt className="text-sm text-muted-foreground">{A.submittedAt}</dt>
        <dd>
          <bdi>{formatDate(epochDate(s.createdAt))}</bdi>
        </dd>
      </div>
      <div>
        <dt className="text-sm text-muted-foreground">{A.step}</dt>
        <dd>{step === "manager" ? A.stepManager : A.stepHr}</dd>
      </div>
      {s.text ? (
        <div className="sm:col-span-2">
          <dt className="text-sm text-muted-foreground">{T.fields.details}</dt>
          <dd className="whitespace-pre-line">{s.text}</dd>
        </div>
      ) : null}
      {s.attachmentHref ? (
        <div className="sm:col-span-2">
          <a href={s.attachmentHref} className="inline-flex items-center gap-1 text-primary-strong hover:underline">
            <Paperclip size={16} aria-hidden="true" />
            {T.leaves.attachment}
          </a>
        </div>
      ) : null}
    </dl>
  )
}
