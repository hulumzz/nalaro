const configured = (value: string | undefined) => value?.trim() || "";
export const site = {
  name: "Nalaro Digital",
  alternateName: "Nalaro",
  metaTitle: "Nalaro Digital - Bikin Website & Aplikasi untuk Bisnismu",
  favicon: "/favicon-96x96.png",
  organizationLogo: "/android-chrome-512x512.png",
  tagline: "Digital Product Studio",
  headline: "Solusi digital untuk bisnismu.",
  subheadline: "Kami membuat website untuk usaha, aplikasi untuk tim, dan sistem untuk pekerjaan yang masih ditangani manual.",
  description: "Nalaro Digital membuat website, aplikasi, sistem informasi, dan produk SaaS untuk bisnis, UMKM, institusi, serta komunitas. Konsultasikan proyekmu.",
  closing: "Build better experiences.",
  domain: configured(import.meta.env.PUBLIC_SITE_URL) || "https://nalaro.digital",
  email: configured(import.meta.env.PUBLIC_CONTACT_EMAIL) || "business@nalaro.digital",
  whatsapp: (configured(import.meta.env.PUBLIC_WHATSAPP) || "6285771298582").replace(/\D/g, ""),
  social: { instagram: "", linkedin: "", github: "" },
  logo: "/brand/nalaro.png",
  founded: "", location: "",
  ctaPrimary: "Lihat produk",
  ctaSecondary: "Bahas proyek",
};
export const nav = [
  { id: "products", label: "Produk", number: "01" },
  { id: "solutions", label: "Solusi", number: "02" },
  { id: "works", label: "Proses", number: "03" },
  { id: "about", label: "Studio", number: "04" },
] as const;
export type NavItem = (typeof nav)[number];
