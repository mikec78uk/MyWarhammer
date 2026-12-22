/* ==========================================================================
   My Warhammer prototype – sample data
   Library titles come from js/library-data.js (captured from the live site);
   ownership is illustrative only.
   ========================================================================== */
window.MW_DATA = (function () {
  const LOCALES = [
    ["en_GB", "UK", "English"], ["en_US", "US", "English"], ["en_AU", "Australia", "English"],
    ["fr_BE", "België", "Français"], ["en_BE", "Belgium", "English"], ["en_CA", "Canada", "English"],
    ["fr_CA", "Canada", "Français"], ["en_CZ", "Czech Republic", "English"], ["en_DK", "Denmark", "English"],
    ["de_DE", "Deutschland", "Deutsch"], ["es_ES", "España", "Español"], ["en_FI", "Finland", "English"],
    ["fr_FR", "France", "Français"], ["en_IE", "Ireland", "English"], ["it_IT", "Italia", "Italiano"],
    ["ja_JP", "日本", "日本語"], ["en_JP", "Japan", "English"], ["ko_KR", "대한민국", "한국어"],
    ["en_NL", "Netherlands", "English"], ["en_NZ", "New Zealand", "English"], ["en_NO", "Norway", "English"],
    ["de_AT", "Österreich", "Deutsch"], ["en_PL", "Poland", "English"], ["en_SE", "Sweden", "English"],
    ["en_EU", "Rest of EU", "English"], ["en_WW", "Rest of World", "English"]
  ].map(([code, region, lang]) => ({ code, region, lang }));

  // ~12 Warhammer properties for the global navigation. Final list + URLs TBC.
  const PROPERTIES = [
    { id: "store", name: "Warhammer.com", desc: "Shop miniatures, books & paints", url: "https://www.warhammer.com/en-GB/home" },
    { id: "community", name: "Warhammer Community", desc: "News, reveals and articles", url: "https://www.warhammer-community.com" },
    { id: "plus", name: "Warhammer+", desc: "Animation, shows & the Vault", url: "https://warhammerplus.com/" },
    { id: "app40k", name: "Warhammer 40,000: The App", desc: "Rules & army building", url: "#" },
    { id: "appaos", name: "Age of Sigmar: The App", desc: "Rules & army building", url: "#" },
    { id: "tv", name: "Warhammer TV", desc: "Painting & battle report shows", url: "#" },
    { id: "vault", name: "Warhammer Vault", desc: "Digital archive of books & magazines", url: "#" },
    { id: "bl", name: "Black Library", desc: "Novels, audio & ebooks", url: "https://www.blacklibrary.com" },
    { id: "fw", name: "Forge World", desc: "Specialist resin models", url: "https://www.forgeworld.co.uk" },
    { id: "wd", name: "White Dwarf", desc: "The monthly hobby magazine", url: "#" },
    { id: "academy", name: "Warhammer Academy", desc: "Start the hobby, step by step", url: "#" },
    { id: "world", name: "Warhammer World", desc: "Visit the home of Warhammer", url: "https://warhammerworld.warhammer-community.com/" }
  ];

  const S40 = "Warhammer 40,000", SAOS = "Warhammer Age of Sigmar";

  const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  // Live catalogue (js/library-data.js), in the live site's default order: newest first.
  // The live page shows no release dates, so `year` comes from the store URL
  // (falling back to the previous item's year) and `rank` keeps the live order.
  let lastYear = "2026";
  const BOOKS = (window.MW_LIBRARY_RAW || []).map(([eyebrow, title, url, cover], i) => {
    const is40k = /40,000/.test(eyebrow);
    const ed = (eyebrow.match(/-\s*(\d+\w*)\s+EDITION/i) || [])[1] || "";
    const edition = ed ? ed.toLowerCase() + " Edition" : "";
    const y = (url.match(/20(1\d|2\d)/) || [])[0];
    if (y) lastYear = y;
    return {
      id: slug(title + " " + edition), title: title.trim(), url: url.trim(),
      cover: cover ? "https://codex-assets.warhammer40000.com/" + cover : "",
      system: is40k ? S40 : SAOS, sysShort: is40k ? "40k" : "aos",
      edition, year: y || lastYear, rank: i
    };
  });

  // Owned by the sample customer at the start of a session (the account used to
  // capture the catalogue had nothing unlocked, so ownership is illustrative)
  const DEFAULT_OWNED = [
    "codex-space-marines-11th-edition", "codex-orks-11th-edition",
    "order-battletome-seraphon-4th-edition", "general-s-handbook-2026-27-4th-edition",
    "codex-supplement-dark-angels-10th-edition", "codex-necrons-10th-edition",
    "battletome-seraphon-3rd-edition"
  ];

  return { LOCALES, PROPERTIES, BOOKS, DEFAULT_OWNED, S40, SAOS };
})();
