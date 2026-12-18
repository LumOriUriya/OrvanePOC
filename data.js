// "LumOU DB" (Supabase). The anon key is public by design; RLS lets anon read available variants and insert viewings only.
window.DB = {
  url: "https://hjlxuihsfsmnypzvrpwr.supabase.co",
  key: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhqbHh1aWhzZnNtbnlwenZycHdyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYzMTUwMjMsImV4cCI6MjExMTg5MTAyM30.Y1mDdNGX3MtqXDED7kO2zLrP9juIHU2zxB2YaG1a4V4",
  schema: "orvane",
};

// Fictional demo maison. The contact email stays a placeholder until a client gives one; placeholders are never shown.
window.BRAND = { id: "orvane", name: "ORVANE", product: "Orvane Seconde", email: "hello@example.com", lang: "en" };

// Fallback when orvane.variants is not reachable (before setup.sql runs, or offline).
// dial_hex fills the swatch; text_hex is the readable tint of the dial on #0A0A0B (Forest is too dark for text).
window.VARIANTS = [
  { slug: "forest", name: { he: "יער", en: "Forest", ru: "Лес", ar: "غابة" }, dial_hex: "#2F4A35", text_hex: "#7FA886",
    strap: { he: "עור חום בטקסטורת תנין", en: "brown alligator-grain leather", ru: "коричневая кожа с тиснением под аллигатора", ar: "جلد بني بملمس التمساح" },
    image: "w4", price: 38500, available: true, sort: 1 },
  { slug: "salmon", name: { he: "סלמון", en: "Salmon", ru: "Лосось", ar: "سلمون" }, dial_hex: "#E3A08C", text_hex: "#E3A08C",
    strap: { he: "עור כחול כהה", en: "navy leather", ru: "тёмно-синяя кожа", ar: "جلد كحلي" },
    image: "w6", price: 38500, available: true, sort: 2 },
  { slug: "glacier", name: { he: "קרחון", en: "Glacier", ru: "Ледник", ar: "جليد" }, dial_hex: "#BFD3E0", text_hex: "#BFD3E0",
    strap: { he: "זמש אפור", en: "grey suede", ru: "серая замша", ar: "شامواه رمادي" },
    image: "w7", price: 38500, available: true, sort: 3 },
];
