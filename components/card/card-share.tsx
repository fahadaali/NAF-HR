/**
 * رمز البطاقة ورابطها العام. أفعالهما — النسخ والتنزيل والفتح — في قائمة «المزيد»
 * من components/card/card-actions.tsx (naf-terms.md §١٦، ترتيب إجراءات «بطاقتي»).
 */
export function CardShare({ url, svg }: { url: string; svg: string }) {
  return (
    <div className="flex flex-col items-center gap-4">
      <div
        className="size-48 rounded-lg bg-card text-foreground p-2 border border-border"
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <p className="text-sm text-muted-foreground break-all text-center">
        <bdi dir="ltr">{url}</bdi>
      </p>
    </div>
  )
}
