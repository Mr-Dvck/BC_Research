import type { MetadataRoute } from "next";
import { getAllLatestSignals } from "@/lib/data";
import { getAllReports } from "@/lib/reports";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = (
    process.env.NEXT_PUBLIC_SITE_URL || "https://bcresearch.net"
  ).replace(/\/$/, "");

  const [companies, reports] = await Promise.all([
    getAllLatestSignals(),
    Promise.resolve(getAllReports()),
  ]);

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}/`,
      lastModified: new Date(),
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: `${baseUrl}/reports`,
      lastModified: new Date(),
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/pricing`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/briefs`,
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 0.8,
    },
  ];

  const companyRoutes: MetadataRoute.Sitemap = companies.map((c) => ({
    url: `${baseUrl}/company/${c.slug}`,
    lastModified: c.score_date ? new Date(c.score_date) : new Date(),
    changeFrequency: "daily",
    priority: 0.7,
  }));

  const reportRoutes: MetadataRoute.Sitemap = reports.map((r) => ({
    url: `${baseUrl}/reports/${r.slug}`,
    lastModified: new Date(r.publishedAt),
    changeFrequency: "monthly",
    priority: 0.8,
  }));

  return [...staticRoutes, ...reportRoutes, ...companyRoutes];
}
