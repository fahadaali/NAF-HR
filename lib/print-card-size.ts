// مقاس بطاقة CR80 طولياً (ISO/IEC 7810) مع هامش القصّ والمنطقة الآمنة، بالملّيمتر.
// منفصل عن lib/print-card.ts ليستورده المتصفّح (أداة القصّ) دون وثيقة الطباعة.
export const CR80 = { width: 53.98, height: 85.6, bleed: 3, safe: 3 }

// نطاقا ملفّي الخطّ العربي واللاتيني في public/fonts — لوثيقة الطباعة ولصورة البطاقة المنزّلة.
export const FONT_RANGES = {
  arabic: "U+0600-06FF, U+0750-077F, U+08A0-08FF, U+200C-200E, U+FB50-FDFF, U+FE70-FEFC",
  latin: "U+0000-00FF, U+2010-205F, U+20AC",
}
