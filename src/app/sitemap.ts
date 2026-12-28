import type { MetadataRoute } from "next";

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://baaqi.pk").replace(
  /\/+$/,
  ""
);

const PUBLIC_ROUTES = [
  "/",
  "/frames",
  "/sets",
  "/guide",
  "/about",
  "/studio",
  "/faq",
  "/contact",
  "/policies",
] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  return PUBLIC_ROUTES.map((route) => ({
    url: `${SITE_URL}${route}`,
    changeFrequency: route === "/" || route === "/frames" || route === "/sets" ? "weekly" : "monthly",
    priority: route === "/" ? 1 : route === "/frames" || route === "/studio" || route === "/sets" ? 0.9 : 0.7,
  }));
}
