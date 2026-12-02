import { ROUTES } from "@/lib/constants/routes";

export interface NavItem {
  name: string;
  href: string;
  icon?: string;
  children?: NavItem[];
}

export const mainNav: NavItem[] = [
  { name: "Shop", href: ROUTES.common.shop },
  { name: "Collections", href: ROUTES.common.collections },
  { name: "Opportunity", href: ROUTES.common.opportunity },
  { name: "Journal", href: ROUTES.common.journal },
];

// Only expose pages implemented by the supplied application.
export const footerNav = {
  company: [
    { name: "About Us", href: ROUTES.common.about },
    { name: "Contact", href: ROUTES.common.contact },
  ],
  support: [
    { name: "Help Center", href: ROUTES.common.support },
    { name: "Returns", href: "/policies/return-refund-policy" },
    { name: "FAQ", href: ROUTES.common.faq },
  ],
  legal: [
    { name: "Privacy Policy", href: ROUTES.common.privacy },
    { name: "Terms of Service", href: ROUTES.common.terms },
    { name: "Cookie Policy", href: "/policies/cookie-preferences" },
  ],
};
