import { serializeJsonLd, type JsonLdData } from "@/server/seo/json-ld";

export function JsonLd({ data }: { data: JsonLdData }) {
  return (
    <script
      type="application/ld+json"
      // serializeJsonLd() escape < ไว้แล้ว
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}
