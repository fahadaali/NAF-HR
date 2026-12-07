import { Trash2 } from "lucide-react"

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ActionForm, SubmitBar } from "@/components/common/action-form"
import { EmptyState } from "@/components/common/empty-state"
import { removeContact } from "@/lib/actions/card"
import { formatDate } from "@/lib/format"
import { epochDate } from "@/lib/time"
import type { schema } from "@/lib/db"
import { T } from "@/lib/terms"

const F = T.card.contacts

type Row = { c: typeof schema.collectedContacts.$inferSelect; owner: string }

export function ContactsTable({ rows, showOwner = false, canRemove = false }: { rows: Row[]; showOwner?: boolean; canRemove?: boolean }) {
  if (!rows.length) return <EmptyState text={F.empty} />
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{F.name}</TableHead>
            <TableHead>{F.company}</TableHead>
            <TableHead>{F.phone}</TableHead>
            <TableHead>{F.email}</TableHead>
            <TableHead>{F.source}</TableHead>
            {showOwner && <TableHead>{F.owner}</TableHead>}
            <TableHead>{T.fields.createdAt}</TableHead>
            {canRemove && <TableHead><span className="sr-only">{T.actions.delete}</span></TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map(({ c, owner }) => (
            <TableRow key={c.id}>
              <TableCell>
                <div className="font-medium">{c.name}</div>
                {c.title && <div className="text-sm text-muted-foreground">{c.title}</div>}
              </TableCell>
              <TableCell>{c.company}</TableCell>
              <TableCell>{c.phone && <bdi dir="ltr">{c.phone}</bdi>}</TableCell>
              <TableCell className="break-all">{c.email && <bdi dir="ltr">{c.email}</bdi>}</TableCell>
              <TableCell>{c.source === "manual" ? F.manual : F.scan}</TableCell>
              {showOwner && <TableCell>{owner}</TableCell>}
              <TableCell className="tabular-nums">
                <bdi>{formatDate(epochDate(c.createdAt))}</bdi>
              </TableCell>
              {canRemove && (
                <TableCell>
                  <ActionForm action={removeContact.bind(null, c.id)}>
                    <SubmitBar label={T.actions.delete} pendingLabel={T.loading.saving} variant="ghost" size="sm" icon={<Trash2 aria-hidden="true" />} />
                  </ActionForm>
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
