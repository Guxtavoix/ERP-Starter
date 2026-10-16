import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

// Só o site público entra no Google; as telas do sistema exigem login.
export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: `${SITE_URL}/`, changeFrequency: "monthly", priority: 1 }];
}
