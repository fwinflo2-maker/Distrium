// Coordonnées publiques saisies dans la console éditeur, transformées en liens.

/** Numéro international (+242… ou 00242…) réduit aux chiffres ; "" s'il n'est pas exploitable. */
export function whatsappDigits(value: string): string {
  const v = value.trim();
  if (!/^(\+|00)[\d\s().-]+$/.test(v)) return "";
  const digits = v.replace(/\D/g, "").replace(/^00/, "");
  return digits.length >= 8 && digits.length <= 15 ? digits : "";
}

export function contactLinks(v: { contactWhatsapp?: string | null; contactEmail?: string | null }) {
  const digits = whatsappDigits(v.contactWhatsapp ?? "");
  const email = v.contactEmail?.trim() || null;
  const subject = "Demande de démonstration Distrium";
  const message = "Bonjour, je souhaite une démonstration de Distrium.";
  const whatsapp = digits ? { label: v.contactWhatsapp!.trim(), href: `https://wa.me/${digits}?text=${encodeURIComponent(message)}`, plain: `https://wa.me/${digits}` } : null;
  const mail = email ? { label: email, href: `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`, plain: `mailto:${email}` } : null;
  /** Demande de démonstration : WhatsApp d'abord, sinon e-mail, sinon rien. */
  return { whatsapp, mail, demo: whatsapp?.href ?? mail?.href ?? null };
}
