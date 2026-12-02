import LegacyRouteRedirect from "@/app/_routing/LegacyRouteRedirect";

export function generateStaticParams() {
  return [
    { slug: "return-refund-policy" },
    { slug: "privacy-policy" },
    { slug: "terms-of-use" },
    { slug: "cookie-preferences" },
    { slug: "FAQs" },
  ];
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const segment = encodeURIComponent(slug);
  return <LegacyRouteRedirect from={`/footer-policy/${segment}`} to={`/policies/${slug.toLowerCase() === "faqs" ? "faqs" : segment}`} />;
}
