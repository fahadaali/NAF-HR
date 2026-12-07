import {
  TreePalm,
  CalendarOff,
  UserRoundX,
  CircleCheck,
  CircleSlash,
  CircleOff,
  CircleX,
  Clock,
  FilePen,
  Lock,
  UserRoundMinus,
  type LucideIcon,
} from "lucide-react"

import { Badge, type BadgeProps } from "@/components/ui/badge"
import { T } from "@/lib/terms"

type Variant = NonNullable<BadgeProps["variant"]>

// الحالة أيقونةٌ ونصّ ولون معاً — لا تُبلَّغ باللون وحده.
const STATUS: Record<string, { label: string; Icon: LucideIcon; variant: Variant }> = {
  pending: { label: T.status.pending, Icon: Clock, variant: "warning" },
  review: { label: T.status.pending, Icon: Clock, variant: "warning" },
  approved: { label: T.status.approved, Icon: CircleCheck, variant: "success" },
  rejected: { label: T.status.rejected, Icon: CircleX, variant: "destructive" },
  cancelled: { label: T.status.cancelled, Icon: CircleOff, variant: "default" },
  draft: { label: T.status.draft, Icon: FilePen, variant: "default" },
  closed: { label: T.status.closed, Icon: Lock, variant: "default" },
  active: { label: T.status.active, Icon: CircleCheck, variant: "success" },
  suspended: { label: T.status.disabled, Icon: CircleSlash, variant: "default" },
  terminated: { label: T.status.terminated, Icon: UserRoundMinus, variant: "default" },
  // حال يوم الحضور — naf-icons.md «حالات الموارد البشرية — خاصة بناف»
  present: { label: T.attendance.status.present, Icon: CircleCheck, variant: "success" },
  absent: { label: T.attendance.status.absent, Icon: UserRoundX, variant: "destructive" },
  leave: { label: T.attendance.status.leave, Icon: TreePalm, variant: "info" },
  holiday: { label: T.attendance.status.holiday, Icon: CalendarOff, variant: "default" },
  weekend: { label: T.attendance.status.weekend, Icon: CalendarOff, variant: "default" },
}

export function StatusBadge({ status }: { status: string }) {
  const s = STATUS[status] ?? STATUS.pending
  const { Icon } = s
  return (
    <Badge variant={s.variant}>
      <Icon aria-hidden="true" />
      {s.label}
    </Badge>
  )
}
