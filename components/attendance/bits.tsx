import { MapPinOff } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { formatNumber, formatTime } from "@/lib/format"
import { epochDate } from "@/lib/time"
import { T } from "@/lib/terms"

const A = T.attendance

/** وقتٌ بتوقيت الرياض من لحظةٍ بالثواني، أو شرطة. */
export function Clock24({ at }: { at: number | null }) {
  if (at === null) return <span className="text-muted-foreground">—</span>
  return <bdi className="tabular-nums">{formatTime(epochDate(at))}</bdi>
}

export function Minutes({ value }: { value: number }) {
  if (!value) return <span className="text-muted-foreground">—</span>
  return (
    <span>
      <bdi className="tabular-nums">{formatNumber(value)}</bdi> {A.minutes}
    </span>
  )
}

/** وسم «خارج النطاق»: أيقونة ونصّ ولون معاً. */
export function OutsideBadge() {
  return (
    <Badge variant="warning">
      <MapPinOff aria-hidden="true" />
      {A.outside}
    </Badge>
  )
}
