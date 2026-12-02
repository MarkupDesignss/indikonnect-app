
import FooterPolicyClient from "@/features/policies/routes/[slug]/FooterPolicyClient"

export function generateStaticParams() {
  return [
    { slug: 'return-refund-policy' },
    { slug: 'privacy-policy' },
    { slug: 'terms-of-use' },
    { slug: 'cookie-preferences' },
    { slug: 'faqs' },
  ]
}

export default function Page() {
  return <FooterPolicyClient />
}
