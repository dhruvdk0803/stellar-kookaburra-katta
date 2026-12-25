/**
 * Customer-facing product names. Stored names carry the brand and supplier
 * shorthand ("Rockstar 0.8mm 1715 - HG | GRETA LIGHT"); shoppers look for the
 * design name first, so that reads "Greta Light, 0.8mm 1715 HG".
 *
 * Display only: carts, orders and WhatsApp messages keep the stored name.
 */
const titleCase = (text: string) => text.toLowerCase().replace(/(^|[\s(])\p{L}/gu, (match) => match.toUpperCase());

export const displayProductName = (name: string, brandName?: string | null): string => {
  let text = name.trim();
  if (brandName && text.toLowerCase().startsWith(`${brandName.toLowerCase()} `)) text = text.slice(brandName.length).trim();

  const parts = text.split('|').map((part) => part.trim()).filter(Boolean);
  if (parts.length !== 2) return text || name;
  const [code, design] = parts;
  const isShouted = design === design.toUpperCase() && /\p{L}{3}/u.test(design);
  return isShouted ? `${titleCase(design)}, ${code.replace(/\s+-\s+/g, ' ')}` : `${code}, ${design}`;
};
