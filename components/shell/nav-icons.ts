import {
  BanknoteArrowDown,
  ClipboardPen,
  Coins,
  Contact,
  Fingerprint,
  FolderTree,
  House,
  ListChecks,
  Settings,
  ShieldCheck,
  TreePalm,
  Users,
  WalletCards,
  type LucideIcon,
} from "lucide-react"

// الأيقونات لا تعبر حدّ الخادم/العميل كمكوّنات، فتُمرَّر بأسمائها.
const ICONS: Record<string, LucideIcon> = {
  BanknoteArrowDown,
  ClipboardPen,
  Coins,
  Contact,
  Fingerprint,
  FolderTree,
  House,
  ListChecks,
  Settings,
  ShieldCheck,
  TreePalm,
  Users,
  WalletCards,
}

export function iconFor(name: string): LucideIcon {
  return ICONS[name] ?? House
}
