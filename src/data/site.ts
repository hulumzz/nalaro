const configured = (value: string | undefined) => value?.trim() || "";
export const site = {
  name: "Nalaro",
  tagline: "Digital Product Studio",
  headline: "Website dan aplikasi untuk kerja sehari-hari.",
  subheadline: "Nalaro membuat produk untuk riset, kelas, toko online, dan undangan. Kami juga mengembangkan sistem khusus untuk timmu.",
  description: "Nalaro Digital membangun Produk SaaS, AI untuk riset, Platform Pendidikan, Toko Online, Undangan Digital dan Layanan Custom Web App sesuai kebutuhan pelanggan.",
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
