import { db } from "@/lib/db";

const DEFAULTS = {
  style: ["Contemporary Luxury", "Modern Minimalist", "Classic Elegance", "Sculptural", "Mediterranean", "Maximalist", "Architectural"],
  theme: ["Romantic Garden", "Floral Experience", "Old Hollywood", "Desert Modern", "Coastal", "Enchanted Forest"],
  eventType: ["Wedding", "Engagement", "Henna", "Birthday", "Gala Dinner", "Product Launch", "Conference", "Brand Activation"],
  productionType: ["Custom fabrication", "Floral installation", "Fabric & drapery", "Printed surfaces", "Lighting rig", "Rental & styling"],
};

export async function suggestions() {
  const rows = await db.design.findMany({ select: { style: true, theme: true, eventType: true, productionType: true } });
  const merge = (k: keyof typeof DEFAULTS) => [...new Set([...rows.map((r) => r[k]).filter((x): x is string => !!x), ...DEFAULTS[k]])].sort();
  return { style: merge("style"), theme: merge("theme"), eventType: merge("eventType"), productionType: merge("productionType") };
}
