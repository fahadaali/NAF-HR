import type { Metadata } from "next"

import { APPEARANCE_BOOT_SCRIPT } from "@/lib/appearance"
import { T } from "@/lib/terms"
import "./globals.css"

export const metadata: Metadata = {
  title: T.platformName,
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning>
      <head>
        {/* يطبّق آخر نسخة في المتصفّح قبل الرسم الأول؛ ثم يغلبها ما في الحساب — naf-appearance.md في السجلّ. */}
        <script dangerouslySetInnerHTML={{ __html: APPEARANCE_BOOT_SCRIPT }} />
      </head>
      <body className="font-sans antialiased bg-background text-foreground">{children}</body>
    </html>
  )
}
