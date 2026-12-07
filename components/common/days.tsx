import { formatDecimal, formatNumber } from "@/lib/format"

/** عدد أيام قد يكون كسرياً (الاستحقاق بالتناسب)، معزولاً بأرقام متساوية العرض. */
export function Days({ value }: { value: number }) {
  const text = Number.isInteger(value) ? formatNumber(value) : formatDecimal(value)
  return <bdi className="tabular-nums">{text}</bdi>
}
