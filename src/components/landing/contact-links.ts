export function getContactHref(whatsapp: string, email: string) {
  const digits = whatsapp.replace(/\D/g, "");
  return digits.length >= 8 ? `https://wa.me/${digits}` : `mailto:${email}`;
}
