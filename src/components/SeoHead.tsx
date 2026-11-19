import { useEffect } from "react";
import { useLocation } from "react-router-dom";

interface SeoHeadProps {
  title: string;
  description: string;
  keywords?: string;
  canonicalPath?: string;
  ogType?: "website" | "article";
  jsonLd?: Record<string, unknown> | null;
}

function upsertMeta(attr: "name" | "property", key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function upsertCanonical(href: string) {
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement("link");
    link.setAttribute("rel", "canonical");
    document.head.appendChild(link);
  }
  link.setAttribute("href", href);
}

export default function SeoHead({
  title,
  description,
  keywords,
  canonicalPath,
  ogType = "website",
  jsonLd = null,
}: SeoHeadProps) {
  const { pathname } = useLocation();

  useEffect(() => {
    const resolvedPath = canonicalPath ?? pathname;
    const origin =
      typeof window !== "undefined" && window.location?.origin
        ? window.location.origin
        : "https://provault.vercel.app";
    const canonicalUrl = `${origin}${resolvedPath === "/" ? "/" : resolvedPath}`;
    const ogImageUrl = `${origin}/pwa-512x512.png`;

    document.title = title;
    upsertMeta("name", "description", description);
    upsertMeta(
      "name",
      "keywords",
      keywords ||
        "ProVault, student coding platform, online code compiler, Monaco code editor, 15GB cloud storage, Python JavaScript C C++ Java runner",
    );
    upsertMeta("name", "author", "Nikhil Kumar Karingu");
    upsertMeta("name", "robots", "index, follow");

    upsertCanonical(canonicalUrl);

    upsertMeta("property", "og:site_name", "ProVault");
    upsertMeta("property", "og:locale", "en_US");
    upsertMeta("property", "og:type", ogType);
    upsertMeta("property", "og:title", title);
    upsertMeta("property", "og:description", description);
    upsertMeta("property", "og:url", canonicalUrl);
    upsertMeta("property", "og:image", ogImageUrl);
    upsertMeta("property", "og:image:alt", title);

    upsertMeta("name", "twitter:card", "summary_large_image");
    upsertMeta("name", "twitter:title", title);
    upsertMeta("name", "twitter:description", description);
    upsertMeta("name", "twitter:image", ogImageUrl);
    upsertMeta("name", "twitter:image:alt", title);

    const structuredData =
      jsonLd ??
      ({
        "@context": "https://schema.org",
        "@type": "WebPage",
        name: title,
        description,
        url: canonicalUrl,
        isPartOf: {
          "@type": "WebSite",
          name: "ProVault",
          url: `${origin}/`,
        },
        ...(resolvedPath !== "/"
          ? {
              breadcrumb: {
                "@type": "BreadcrumbList",
                itemListElement: [
                  {
                    "@type": "ListItem",
                    position: 1,
                    name: "Home",
                    item: `${origin}/`,
                  },
                  {
                    "@type": "ListItem",
                    position: 2,
                    name: title,
                    item: canonicalUrl,
                  },
                ],
              },
            }
          : {}),
      } satisfies Record<string, unknown>);

    let script = document.getElementById("provault-page-jsonld") as HTMLScriptElement | null;
    if (!script) {
      script = document.createElement("script");
      script.id = "provault-page-jsonld";
      script.type = "application/ld+json";
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify(structuredData);
  }, [title, description, keywords, canonicalPath, ogType, pathname, jsonLd]);

  return null;
}
