import type { Library } from "@prisma/client";

export const LIBRARY_META: Record<Library, { path: string; name: string; short: string; intro: string }> = {
  WEDDING: {
    path: "weddings",
    name: "Wedding Design Library",
    short: "Weddings & Celebrations",
    intro: "An archive of the backdrops, entrances, tablescapes and installations we have imagined, built and lit for the most personal days of our clients’ lives.",
  },
  CORPORATE: {
    path: "corporate",
    name: "Corporate Events Library",
    short: "Corporate Events & Experiences",
    intro: "Stages, launches, galas and brand worlds. Architecture for audiences, engineered to the millimetre and staged with intent.",
  },
};

export const libraryFromPath = (p: string): Library | null =>
  p === "weddings" ? "WEDDING" : p === "corporate" ? "CORPORATE" : null;

export const DEFAULT_CATEGORIES: Record<Library, [string, string][]> = {
  WEDDING: [
    ["Backdrops", "Ceremony and stage backdrops, from sculpted drapery to architectural frames."],
    ["Guest Entrances", "The first impression: tunnels, arches, pathways and arrival moments."],
    ["Welcome Signs", "Signage that sets the tone at the door."],
    ["Centerpieces", "Florals, candlelight and sculptural objects at the heart of every table."],
    ["Table Setups", "Layouts, linens, tableware and the choreography of the dinner."],
    ["Bars", "Bars designed as installations in their own right."],
    ["Surroundings & Venue Installations", "Transforming the venue itself, from gardens to ballrooms."],
    ["Printing & Stationery", "Menus, invitations, seating charts and printed details."],
    ["Stage Designs", "Stages for the couple, the band and the moment."],
    ["Ceiling Installations", "Suspended florals, fabric, light and sculpture overhead."],
    ["Dance Floors", "Printed, mirrored and illuminated floors."],
    ["Floral Installations", "Large-scale floral architecture."],
    ["Lighting Designs", "Light as material: mood, rhythm and drama."],
    ["Lounge Areas", "Seating landscapes for conversation."],
    ["Other Creative Installations", "Everything that defies a category."],
  ],
  CORPORATE: [
    ["Corporate Stage Designs", "Keynote and plenary stages."],
    ["Conferences", "Multi-day programmes and their spaces."],
    ["Gala Dinners", "Formal dinners with a sense of occasion."],
    ["Brand Activations", "Immersive brand moments that people remember."],
    ["Product Launches", "Reveals engineered for impact."],
    ["Exhibition Stands", "Stands that hold their own on a crowded floor."],
    ["Entrance Installations", "Arrival experiences for corporate audiences."],
    ["Registration Areas", "Welcome desks and accreditation zones."],
    ["LED & Screen Designs", "Content surfaces and screen architecture."],
    ["Set Design", "Built sets for broadcast, stage and film."],
    ["Corporate Table Setups", "Dinner layouts for brands and institutions."],
    ["Awards Ceremonies", "Stages and rooms for recognition."],
    ["Lighting & Production", "Rigging, lighting and technical production."],
    ["Printing & Branding", "Branded surfaces, signage and print."],
    ["Exhibition Experiences", "Curated walk-through experiences."],
    ["Outdoor Events", "Open-air staging and structures."],
  ],
};

export const FILTER_FIELDS = [
  { key: "style", label: "Style" },
  { key: "theme", label: "Theme" },
  { key: "eventType", label: "Event type" },
  { key: "setting", label: "Indoor / Outdoor" },
  { key: "year", label: "Year" },
  { key: "productionType", label: "Production" },
] as const;

export const SETTING_LABEL = { INDOOR: "Indoor", OUTDOOR: "Outdoor", BOTH: "Indoor & Outdoor" } as const;

/** Named colour families used by the colour filter. Hue ranges in degrees. */
export const COLOR_FAMILIES: { key: string; label: string; swatch: string }[] = [
  { key: "red", label: "Red & Burgundy", swatch: "#7a1f2b" },
  { key: "orange", label: "Terracotta & Orange", swatch: "#c2622d" },
  { key: "yellow", label: "Gold & Yellow", swatch: "#c9a443" },
  { key: "green", label: "Green & Olive", swatch: "#5f6b3a" },
  { key: "blue", label: "Blue", swatch: "#3e5a7a" },
  { key: "purple", label: "Purple & Plum", swatch: "#5e3a5e" },
  { key: "pink", label: "Pink & Blush", swatch: "#d9a0a6" },
  { key: "neutral", label: "Ivory & Neutral", swatch: "#e7dfd2" },
  { key: "dark", label: "Charcoal & Black", swatch: "#2a2725" },
];

export function colorFamily(hex: string): string {
  const r = parseInt(hex.slice(1, 3), 16) / 255, g = parseInt(hex.slice(3, 5), 16) / 255, b = parseInt(hex.slice(5, 7), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (l < 0.16) return "dark";
  if (s < 0.18) return l > 0.6 ? "neutral" : l < 0.3 ? "dark" : "neutral";
  let h = 0;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  if (h < 15 || h >= 345) return l > 0.68 ? "pink" : "red";
  if (h < 40) return "orange";
  if (h < 68) return "yellow";
  if (h < 170) return "green";
  if (h < 255) return "blue";
  if (h < 300) return "purple";
  return l > 0.6 ? "pink" : "red";
}
