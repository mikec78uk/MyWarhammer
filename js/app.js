/* ==========================================================================
   My Warhammer prototype – app shell, router and screens
   Hash routes:
     #/                         Hub (signed-out or signed-in, from state)
     #/sign-in                  Single sign-on replica
     #/account/details          My Details
     #/account/subscriptions    My Subscriptions (+ /payment /upgrade /history /cancel)
     #/account/library          My Library (+ /read/:id)
     #/account/redeem           Redeem a Code
   ========================================================================== */
(function () {
  const { LOCALES, PROPERTIES, BOOKS, DEFAULT_OWNED, S40, SAOS } = window.MW_DATA;
  const URLS = {
    reward: "https://www.warhammer.com/en-GB/shop/necrons-ctan-shard-of-the-nightbringer-2026", // illustrative product page
    orders: "https://www.warhammer.com/en-GB/orders",
    contact: "https://www.warhammer.com/en-GB/contact-us#ContactUs",
    privacy: "https://www.warhammer.com/en-GB/legal/privacy-and-cookie-policy#Privacy%20Notice",
    cookie: "https://www.warhammer.com/en-GB/legal/privacy-and-cookie-policy#Cookie%20Notice",
    terms: "https://www.mywarhammer.com/termsandconditions",
    plus: "https://warhammerplus.com/",
    merch: "https://merch.warhammer.com/",
    wtv: "https://warhammertv.com/",
    vault: "https://warhammer-vault.com/",
    plusGift: "https://gifting.warhammerplus.com/",
    newsletter: "https://games-workshop.slgnt.eu/optiext/optiextension.dll?ID=PbkPioIi2OPuuZJNYIbPpPXeiNUE3YFeRk%2BgnKJ5zAj8YvRzzIHfFtC7TgGJCQRL3T2kUIo4g6QaHZRnvC&sg_lang=en&source=account",
    newsletterPrefs: "https://games-workshop.slgnt.eu/optiext/optiextension.dll?ID=PbkPioIi2OPuuZJNYIbPpPXeiNUE3YFeRk%2BgnKJ5zAj8YvRzzIHfFtC7TgGJCQRL3T2kUIo4g6QaHZRnvC&sg_lang=en&source=account", // TBC: real preference-centre page
    storeSearch: t => "https://www.warhammer.com/en-GB/plp?search=" + encodeURIComponent(t)
  };

  /* ---------------- State ---------------- */
  const KEY = "mw-proto-v4";
  // PRESENTATION AID: clicking a text field in "Add a new address" fills the form with the next of these.
  // It also lets the subscribe, payment and switch-to-annual buttons click straight through: anything left empty is filled with samples.
  // Set DEMO_ADDRESS_FILL to false for usability testing.
  const DEMO_ADDRESS_FILL = true;
  const DEMO_ADDRESSES = [
    { name: "Alex Morgan", line1: "12 Citadel Way", line2: "", city: "Nottingham", county: "Nottinghamshire", postcode: "NG7 2WS", country: "United Kingdom" },
    { name: "Alex Morgan", line1: "Studio 4, Foundry Lane", line2: "Holbeck", city: "Leeds", county: "West Yorkshire", postcode: "LS11 5QP", country: "United Kingdom" }
  ];
  // PRESENTATION AID: clicking a card field on Payment details fills in the first of these that isn't the current card.
  // Also switched off by DEMO_ADDRESS_FILL. These are published test numbers, not real cards.
  const DEMO_CARDS = [
    { name: "Alex Morgan", num: "5555 5555 5555 4444", exp: "09/29", cvv: "123" },
    { name: "Alex Morgan", num: "4242 4242 4242 4242", exp: "08/28", cvv: "123" }
  ];
  const defaults = () => ({
    signedIn: false,
    subscribed: true,
    plan: "monthly",          // monthly | annual
    cancelled: false,
    lapsed: false,
    provider: "web",         // web | apple | google
    newsletter: false,
    rewardChoice: null,
    rewards: "eligible",     // eligible | notyet
    device: "auto",          // auto | ios | android | desktop (app store badges)
    rewardPromptOff: false,
    locale: "en_GB",
    notes: false,
    user: { first: "Alex", last: "Morgan", email: "alex.morgan@example.com", phoneCode: "+44", phone: "07700 900123" },
    addresses: [],           // none saved by default; see DEMO_ADDRESSES
    addrDefault: "empty",
    owned: [],               // empty library by default; "Has books" loads DEFAULT_OWNED
    libDefault: "empty",
    pay: { brand: "Visa", last4: "4242", exp: "08/2028" }, // or { brand: "PayPal" }. Full card numbers are never stored
    cookies: { perf: true, func: true, target: false },
    payments: [
      { date: "2026-11-20", desc: "Warhammer+ Monthly", amount: 6.99, status: "Paid" },
      { date: "2026-10-20", desc: "Warhammer+ Monthly", amount: 6.99, status: "Paid" },
      { date: "2026-09-20", desc: "Warhammer+ Monthly", amount: 6.99, status: "Paid" },
      { date: "2026-08-20", desc: "Warhammer+ Monthly", amount: 0, status: "Gift voucher" }
    ]
  });
  let S;
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
    // One-off: browsers still holding the old, untouched "Has books" default move to the new empty default.
    if (!saved.libDefault && saved.owned && saved.owned.slice().sort().join() === DEFAULT_OWNED.slice().sort().join()) saved.owned = [];
    // Same for the old pair of pre-saved addresses, if they were never edited.
    const oldAddr = DEMO_ADDRESSES.map((a, i) => [i + 1, ...Object.values(a)].join("|")).join();
    const addrKey = l => l.map(a => [a.id, a.name, a.line1, a.line2, a.city, a.county, a.postcode, a.country].join("|")).join();
    if (!saved.addrDefault && saved.addresses && addrKey(saved.addresses) === oldAddr) saved.addresses = [];
    S = Object.assign(defaults(), saved);
  } catch (e) { S = defaults(); }
  S.provider = "web"; // only web billing is available for now; Apple/Google states are kept but hidden
  if (S.plan !== "monthly" && S.plan !== "annual") S.plan = "monthly"; // 40k App plan removed
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };
  // Every visit (new tab) starts with no saved addresses, so ones added in an earlier walkthrough don't carry over.
  try { if (!sessionStorage.getItem("mw-visit")) { sessionStorage.setItem("mw-visit", "1"); S.addresses = []; save(); } } catch (e) {}

  let flash = null;          // one-off message shown on next render
  let lastPath = null;
  const lib = { q: "", sys: "all", sort: "title-asc", tab: "owned", limit: 24, justAdded: null };
  const ui = { subDone: null, upgradeDone: false, cancelDone: false, redeem: null };

  /* ---------------- Helpers ---------------- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmtDate = (iso, opts) => new Date(iso + "T12:00:00").toLocaleDateString("en-GB", opts || { day: "numeric", month: "long", year: "numeric" });
  const money = n => n === 0 ? "£0.00" : "£" + n.toFixed(2);
  const initials = () => (S.user.first[0] || "") + (S.user.last[0] || "");
  const maskEmail = e => { const [a, d] = e.split("@"); return a[0] + "•••" + a.slice(-1) + "@" + d; };
  const locale = () => LOCALES.find(l => l.code === S.locale) || LOCALES[0];
  const localeShort = l => l.code.split("_")[0].toUpperCase();
  const ext = (href, label, cls = "") => `<a href="${href}" target="_blank" rel="noopener" class="${cls} ext">${label}<span class="sr-only"> (opens in a new tab)</span></a>`;
  const pin = n => `<span class="bw-pin pin" aria-hidden="true">${n}</span>`;
  const notes = list => `<aside class="notes-panel" aria-label="Notes for the team"><h2>Notes for the team</h2><div class="grid">${list.map(([n, t]) => `<div class="bw-note"><b>${n}</b><span>${t}</span></div>`).join("")}</div></aside>`;
  const ph = (label, style = "", cls = "") => `<div class="bw-ph ${cls}" style="${style}"><span>${label}</span></div>`;
  const nextBilling = () => S.plan === "annual" ? "18 December 2027" : "20 January 2027";
  const payLabel = () => S.pay.brand === "PayPal" ? "PayPal" : `${S.pay.brand} ending ${S.pay.last4}`;
  const PLANS = {
    monthly: { name: "Warhammer+ Monthly", price: "£6.99 a month", billed: "Billed monthly" },
    annual: { name: "Warhammer+ Annual", price: "£61.99 a year", billed: "Billed annually" }
  };
  const PROVIDERS = {
    web: { name: "warhammerplus.com", device: "" },
    apple: { name: "the Apple App Store", device: "Apple", help: "https://support.apple.com/en-gb/118428" },
    google: { name: "Google Play", device: "Android", help: "https://support.google.com/googleplay/answer/7018481" }
  };
  const subStatus = () => S.lapsed ? "lapsed" : S.cancelled ? "cancelled" : "active";
  const hasPlus = () => S.subscribed && !S.lapsed;
  // Flag emoji from the locale's region code (EU and Rest of World get their own symbols)
  const flag = code => { const r = code.split("_")[1]; if (r === "EU") return "🇪🇺"; if (r === "WW") return "🌐"; return String.fromCodePoint(...[...r].map(c => 0x1F1A5 + c.charCodeAt(0))); };
  const localeItems = () => LOCALES.map(l => `<li><button class="locale" data-action="set-locale" data-code="${l.code}" lang="${l.code.split("_")[0]}" aria-current="${l.code === S.locale}"><span class="flag" aria-hidden="true">${flag(l.code)}</span><span class="locale__name">${esc(l.region)} - ${esc(l.lang)}</span>${l.code === S.locale ? ico("check", "ico--sm") : ""}</button></li>`).join("");

  /* ---------------- Icons (1.5px stroked outlines) ---------------- */
  const P = {
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z"/>',
    chevDown: '<path d="M6 9l6 6 6-6"/>', chevRight: '<path d="M9 6l6 6-6 6"/>', chevLeft: '<path d="M15 6l-6 6 6 6"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 20c1.5-3.5 4.4-5 8-5s6.5 1.5 8 5"/>',
    home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
    star: '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>',
    book: '<path d="M4 5.5A2.5 2.5 0 016.5 3H20v15H6.5A2.5 2.5 0 004 20.5zM4 20.5A2.5 2.5 0 006.5 23H20v-5"/>',
    gift: '<rect x="3" y="8" width="18" height="5" rx="1"/><path d="M5 13v8h14v-8M12 8v13M12 8c-1.5-3.5-6-4-6-1.5S10 8 12 8zm0 0c1.5-3.5 6-4 6-1.5S14 8 12 8z"/>',
    box: '<path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 114 2c-.9.6-1.5 1.2-1.5 2.5M12 17h.01"/>',
    logout: '<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h11"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>', checkCircle: '<circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/>',
    alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="1.5"/><path d="M8 11V7.5a4 4 0 018 0V11"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', mail: '<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="M3.5 6l8.5 7 8.5-7"/>',
    card: '<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="M3 10h18M7 15h4"/>',
    phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a1 1 0 01-1 1A16 16 0 014 5a1 1 0 011-1z"/>',
    pin: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0114 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    tv: '<rect x="3" y="6" width="18" height="12" rx="1.5"/><path d="M8 21h8M9 3l3 3 3-3"/>',
    archive: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v11h14V9M10 13h4"/>',
    phoneApp: '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/>',
    sparkle: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"/>',
    ticket: '<path d="M3 8a2 2 0 002-2h14a2 2 0 002 2v2a2 2 0 000 4v2a2 2 0 00-2 2H5a2 2 0 00-2-2v-2a2 2 0 000-4z"/><path d="M14 6v12" stroke-dasharray="2 2"/>',
    history: '<path d="M4 12a8 8 0 102.3-5.7L4 8.5M4 4v4.5h4.5"/><path d="M12 8v4l3 2"/>',
    arrowRight: '<path d="M5 12h14M13 6l6 6-6 6"/>', eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    grid: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>',
    cookie: '<path d="M20.5 12.5A8.5 8.5 0 1111.5 3.5a3 3 0 003.5 3.5 3 3 0 003 3 3 3 0 002.5 2.5z"/><path d="M8 10h.01M9 15h.01M14 14h.01"/>',
    cog: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
    sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'
  };
  const ico = (n, cls = "") => `<svg class="ico ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[n] || ""}</svg>`;

  /* ---------------- Navigation model ---------------- */
  const NAV = [
    { id: "hub", label: "My Account", icon: "home", href: "#/" },
    { id: "details", label: "My Details", icon: "user", href: "#/account/details" },
    { id: "subscriptions", label: "My Subscriptions", icon: "star", href: "#/account/subscriptions" },
    { id: "library", label: "My Library", icon: "book", href: "#/account/library" },
    { id: "redeem", label: "Redeem a Code", icon: "gift", href: "#/account/redeem" },
    { sep: true },
    { id: "orders", label: "Order History", icon: "box", href: URLS.orders, external: true },
    { id: "contact", label: "Contact Us", icon: "help", href: URLS.contact, external: true },
    { sep: true },
    { id: "signout", label: "Sign Out", icon: "logout", action: "sign-out" }
  ];
  const navItem = (n, active, cls) => {
    if (n.sep) return `<li class="${cls === "menu-item" ? "menu-sep" : "lhn__sep"}" role="presentation"></li>`;
    const cur = n.id === active ? ' aria-current="page"' : "";
    const inner = `${ico(n.icon)}<span>${n.label}</span>`;
    if (n.action) return `<li><button type="button" class="${cls}" data-action="${n.action}">${inner}</button></li>`;
    if (n.external) return `<li><a class="${cls}" href="${n.href}" target="_blank" rel="noopener">${inner}<span class="ext" aria-hidden="true"></span><span class="sr-only"> (opens in a new tab)</span></a></li>`;
    return `<li><a class="${cls}" href="${n.href}"${cur}>${inner}</a></li>`;
  };

  /* ---------------- Global header ---------------- */
  // Explore Warhammer, in the global navigation. url: null = destination to be confirmed.
  const EXPLORE = [
    { title: "Learn Warhammer", items: [
      { logo: "academy.svg", size: [137, 48], name: "Warhammer Academy", desc: "Learn the hobby, step by step.", url: "https://academy.warhammer.com/" } ] },
    { title: "Shop Warhammer", items: [
      { logo: "warhammer-com.svg", size: [190, 16], name: "Warhammer.com", desc: "Shop miniatures, books and paints.", url: "https://www.warhammer.com/en-GB/home" },
      { logo: "merch.png", size: [163, 42], name: "Officially Licensed Merchandise", desc: "Shop clothing, gifts and collectibles.", url: URLS.merch } ] },
    { title: "Explore the Lore", items: [
      { logo: "community.svg", size: [166, 40], name: "Warhammer Community", desc: "Daily news, reveals, rules previews and hobby blogs.", url: "https://www.warhammer-community.com" },
      { logo: "tv.png", size: [108, 53], name: "Warhammer TV", desc: "Original animated series, Citadel Masterclasses and battle reports.", url: URLS.wtv },
      { logo: "vault.svg", size: [170, 34], name: "Warhammer Vault", desc: "Digital lore, out-of-print campaign books and over 500 issues of White Dwarf.", url: URLS.vault } ] },
    { title: "Visit Us", items: [
      { logo: "stores.png", size: [163, 24], name: "Our Warhammer stores", desc: "See what our stores have to offer.", url: "https://stores.warhammer.com/" },
      { logo: "store-finder.png", size: [150, 39], name: "Store Finder", desc: "Find your nearest Warhammer store.", url: "https://www.warhammer.com/store-finder" },
      { logo: "world.png", size: [166, 12], name: "Warhammer World", desc: "Visit the home of Warhammer.", url: "https://warhammerworld.warhammer-community.com/" } ] }
  ];
  const exploreCard = c => `<li><a class="gn-card" ${c.url ? `href="${c.url}" target="_blank" rel="noopener"` : 'href="#" data-action="tbc"'}>
      <span class="gn-card__logo"><img src="assets/nav/${c.logo}" alt="${c.name}" width="${c.size[0]}" height="${c.size[1]}"></span>
      <span class="gn-card__desc">${c.desc}${c.url ? '<span class="sr-only"> (opens in a new tab)</span>' : ""}</span></a></li>`;
  // Games Workshop's developer page on each store, listing every official app
  const APP_PAGES = { ios: "https://apps.apple.com/gb/developer/games-workshop-limited/id1518657692", android: "https://play.google.com/store/apps/developer?id=Games+Workshop+Limited" };
  const appsGroup = () => { const d = device(); return `<section class="gn__group"><h3>Warhammer Apps</h3><div class="gn-apps"><p class="gn-card__desc">Rules, army building, painting guides and audiobooks.</p>
      <div class="store-badges">${(d === "desktop" ? ["ios", "android"] : [d]).map(st => `<a class="store-badge" href="${APP_PAGES[st]}" target="_blank" rel="noopener" aria-label="${STORES[st].name}: see all Warhammer apps (opens in a new tab)">${badgeInner(st)}</a>`).join("")}</div></div></section>`; };
  // Shared by the global navigation and the signed-out landing page
  const exploreGroups = () => `<div class="gn__groups">${EXPLORE.map(g => `<section class="gn__group gn__group--${g.items.length}"><h3>${g.title}</h3><ul>${g.items.map(exploreCard).join("")}</ul></section>`).join("")}${appsGroup()}</div>`;
  // Which account link to mark as current
  const navActive = () => { const { path } = parse(); return path === "" ? "hub" : path.startsWith("account/") ? path.split("/")[1] : null; };

  function header() {
    const l = locale();
    return `
    <header class="gh" role="banner">
      <div class="wrap gh__in">
        <button class="gh__menu" data-action="toggle-nav" aria-expanded="false" aria-controls="gn" aria-label="Menu">${ico("menu")}${ico("close")}</button>
        <a class="gh__brand" href="#/"><img src="assets/warhammer-logo-white.png" alt="Warhammer"><span>My Warhammer</span></a>
        ${pin("G1")}
        <div class="gh__right">
          ${!S.signedIn ? "" : hasPlus()
            ? `<a class="gh__plus" href="#/account/subscriptions" title="Manage your subscription in My Subscriptions">${ico("star", "ico--sm")}Warhammer+ subscriber</a>`
            : `<a class="gh__upgrade" href="#/account/subscriptions">Upgrade to Warhammer+</a>`}
          <button class="gh__link gh__lang" data-action="toggle-menu" data-menu="dd-lang" aria-expanded="false" aria-controls="dd-lang" aria-label="Please select your country. Current: ${esc(l.region)} - ${esc(l.lang)}">${ico("globe", "ico--sm")}<span>${localeShort(l)}</span>${ico("chevDown", "ico--sm")}</button>
          <div class="dd dd--lang" id="dd-lang" hidden><p class="t-label faint" style="padding:8px 12px 4px">Please select your country</p><ul class="locales locales--list">${localeItems()}</ul></div>
          ${pin("G2")}
          ${S.signedIn ? "" : `<a class="bw-btn bw-btn--sm gh__signin" href="#/sign-in">Sign in</a>`}
        </div>
      </div>
      <div class="gn" id="gn" hidden>
        <nav class="gn__acct" aria-label="My Warhammer account">
          ${S.signedIn ? `<div class="gn__user"><span class="avatar">${esc(initials())}</span><span style="min-width:0"><strong>${esc(S.user.first)} ${esc(S.user.last)}</strong><small>${esc(S.user.email)}</small></span></div>
          <ul class="menu-list">${NAV.map(n => navItem(n, navActive(), "menu-item")).join("")}</ul>`
          : `<div class="gn__signin"><h2 class="t-heading">Your account</h2><p class="muted">Sign in to see your details, subscriptions and library.</p>
            <a class="bw-btn bw-btn--primary bw-btn--block" href="#/sign-in">Sign in</a><a class="bw-btn bw-btn--outline bw-btn--block" href="#/sign-in?mode=create">Create an account</a></div>
          <ul class="menu-list">${NAV.filter(n => n.id === "contact").map(n => navItem(n, null, "menu-item")).join("")}</ul>`}
        </nav>
        <nav class="gn__explore" aria-labelledby="gn-h">
          <h2 class="t-title" id="gn-h">Explore Warhammer</h2>
          ${exploreGroups()}
          <span class="bw-note note-inline"><b>G1</b><span>Final list, descriptions, logo files and URLs TBC.</span></span>
        </nav>
      </div>
    </header>`;
  }

  /* ---------------- Footer ---------------- */
  const footer = () => `
    <footer class="gf" role="contentinfo">
      <div class="wrap">
        <ul class="gf__links">
          <li>${ext(URLS.privacy, "Privacy Policy")}</li>
          <li>${ext(URLS.cookie, "Cookie Notice")}</li>
          <li><button type="button" data-action="open-cookies">Cookie Preferences</button></li>
          <li>${ext(URLS.terms, "Terms and Conditions")}</li>
        </ul>
        <p class="gf__copy">© Copyright Games Workshop Limited 2027. Any use of website content to train generative artificial intelligence (AI) technologies is expressly prohibited.</p>
      </div>
    </footer>`;

  /* ---------------- Layouts ---------------- */
  const fullPage = body => `<a class="skip" href="#main">Skip to content</a>${header()}<main id="main" tabindex="-1" class="hub">${flashHtml()}${body}</main>${footer()}${rewardPrompt()}`;

  function accountPage({ active, crumbs, title, intro, body, hideHead }) {
    const activeLabel = (NAV.find(n => n.id === active) || {}).label || "";
    const crumbHtml = `<nav aria-label="Breadcrumb"><ol class="crumbs${hideHead ? " crumbs--panel" : ""}"><li><a href="#/">My Account</a></li>${crumbs.map((c, i) => i === crumbs.length - 1 ? `<li><span aria-current="page">${c[0]}</span></li>` : `<li><a href="${c[1]}">${c[0]}</a></li>`).join("")}</ol></nav>`;
    return `<a class="skip" href="#main">Skip to content</a>${header()}
    <div class="wrap acct">
      <aside class="lhn" id="lhn">
        <button class="bw-btn bw-btn--outline lhn__toggle" data-action="toggle-lhn" aria-expanded="false" aria-controls="lhn-nav"><span class="row">${ico("grid")}<span>${activeLabel ? `<span class="sr-only">My Account: </span><strong>${activeLabel}</strong>` : "<strong>My Account</strong>"}</span></span>${ico("chevDown")}</button>
        <nav class="lhn__nav" id="lhn-nav" aria-label="My Account">
          <p class="t-label lhn__title">My Account ${pin("L1")}</p>
          <ul class="lhn__list">${NAV.map(n => navItem(n, active, "lhn__item")).join("")}</ul>
        </nav>
      </aside>
      <main id="main" tabindex="-1">
        ${crumbHtml}
        ${hideHead ? `<h1 class="sr-only">${title}</h1>` : `<div class="page-head"><h1 class="t-title">${title}</h1>${intro ? `<p>${intro}</p>` : ""}</div>`}
        ${flashHtml()}
        ${body}
      </main>
    </div>${footer()}${rewardPrompt()}`;
  }

  function flashHtml() {
    if (!flash) return "";
    const f = flash; flash = null;
    return `<div class="wrap" style="padding-top:16px;padding-bottom:0;${f.inline ? "padding:0;margin-bottom:24px" : ""}">${alertBox(f.type, f.title, f.msg, true)}</div>`;
  }
  const alertBox = (type, title, msg, dismiss) => `<div class="alert alert--${type}" role="${type === "error" ? "alert" : "status"}">${ico(type === "success" ? "checkCircle" : type === "error" ? "alert" : "info")}<div>${title ? `<strong>${title}</strong>` : ""}${msg || ""}</div>${dismiss ? `<button class="alert__close" data-action="dismiss" aria-label="Dismiss">${ico("close", "ico--sm")}</button>` : ""}</div>`;

  /* =======================================================================
     HUB 1 – Signed out
     ======================================================================= */
  function hubSignedOut() {
    return fullPage(`
    <section class="hub-hero">
      <div class="wrap">
        <div>
          <p class="t-label faint">My Warhammer ${pin("01")}</p>
          <h1 class="t-display">One account for your whole Warhammer hobby</h1>
          <p class="lead">Sign in once to manage your details, read your digital Codexes and Battletomes, redeem codes and manage Warhammer+ – then take the same account across every Warhammer app and site.</p>
          <div class="row">
            <a class="bw-btn bw-btn--primary" href="#/sign-in">${ico("user", "ico--sm")}Sign in</a>
            <a class="bw-btn bw-btn--outline" href="#/sign-in?mode=create">Create an account</a>
            ${pin("02")}
          </div>
        </div>
        ${ph("Hero image 4:3 · Warhammer ecosystem")}
      </div>
    </section>

    <section class="wrap hub-sec" aria-labelledby="why-h">
      <div class="sec-head"><div><h2 id="why-h" class="t-heading">What you can do with your account</h2><p>Everything sits behind a single Warhammer sign-in.</p></div></div>
      <div class="grid grid-4">
        ${[["book", "Your digital library", "Read the Codexes and Battletomes you own, on any device."],
           ["star", "Warhammer+", "Manage your subscription, rewards and payment details."],
           ["gift", "Redeem codes", "Unlock content from books, gift vouchers and promotions."],
           ["box", "Orders", "Track and review your Warhammer.com orders."]]
          .map(([i, t, d]) => `<div class="benefit card"><span class="ico-box">${ico(i)}</span><h3 class="t-heading">${t}</h3><p>${d}</p></div>`).join("")}
      </div>
    </section>

    <section class="wrap hub-sec" aria-labelledby="eco-h">
      <div class="sec-head"><div><h2 id="eco-h" class="t-title">Explore the world of Warhammer ${pin("03")}</h2><p>One sign-in works across the stores, apps, shows and stories below.</p></div></div>
      <div class="explore-page">${exploreGroups()}</div>
    </section>

    <section class="wrap hub-sec">
      <div class="band">
        <div><h2 class="t-title">Let's continue the fight</h2><p>Sign in with your Warhammer account, or create one in under a minute.</p></div>
        <div class="row"><a class="bw-btn bw-btn--primary" href="#/sign-in">Sign in</a><a class="bw-btn bw-btn--outline" href="#/sign-in?mode=create">Create an account</a></div>
      </div>
      ${notes([
        ["01", "Hub 1 (signed out). Full-width, no left-hand navigation. Primary focus is sign in."],
        ["02", "Both CTAs hand off to the Games Workshop single sign-on (SSO), replicated on the next screen."],
        ["03", "Signposts to ~12 Warhammer properties. Final list, imagery and copy to be defined."],
        ["G1–G2", "Global nav: properties menu (TBC) and region / language selector (26 locales)."]
      ])}
    </section>`);
  }
  const propTile = (p, compact) => {
    const attrs = p.url !== "#" ? `href="${p.url}" target="_blank" rel="noopener"` : `href="#" data-action="tbc"`;
    return `<a class="tile" ${attrs}>${ph("Image 16:9")}<div class="tile__body"><h3 class="t-heading">${p.name}</h3>${compact ? "" : `<p>${p.desc}</p>`}<span class="tile__cta">Visit${p.url !== "#" ? '<span class="ext" aria-hidden="true"></span>' : ""}</span></div></a>`;
  };

  /* =======================================================================
     SSO replica
     ======================================================================= */
  function signIn(q) {
    const create = q.get("mode") === "create";
    return `
    <main id="main" class="sso" tabindex="-1">
      <div class="sso__card">
        <div class="sso__brand"><img src="assets/warhammer-logo-white.png" alt="Warhammer"><span class="t-label">Warhammer account</span></div>
        <div class="sso__body">
          <h1 class="t-title">${create ? "Create your account" : "Sign in"}</h1>
          <p>${create ? "One account for My Warhammer, Warhammer+ and the Warhammer apps." : "Use your Warhammer account to continue to My Warhammer."}</p>
          <form class="stack" data-form="signin" novalidate>
            ${create ? `<div class="fields"><div class="bw-field"><label for="sso-first">First name</label><input class="bw-input" id="sso-first" autocomplete="given-name"></div><div class="bw-field"><label for="sso-last">Last name</label><input class="bw-input" id="sso-last" autocomplete="family-name"></div></div>` : ""}
            <div class="bw-field"><label for="sso-email">Email address</label><input class="bw-input" id="sso-email" type="email" autocomplete="username" placeholder="name@example.com"></div>
            <div class="bw-field"><label for="sso-pw">Password</label><div class="pw-wrap"><input class="bw-input" id="sso-pw" type="password" autocomplete="${create ? "new-password" : "current-password"}"><button type="button" class="bw-btn bw-btn--ghost bw-btn--sm" data-action="toggle-pw">Show</button></div>
              ${create ? "<small>At least 8 characters, with a number and a symbol.</small>" : `<small><a href="#" data-action="tbc">Forgotten your password?</a></small>`}</div>
            ${create ? `<label class="check"><input type="checkbox" id="sso-news"> Send me the Warhammer newsletter</label>` : `<label class="check"><input type="checkbox" checked> Keep me signed in</label>`}
            <button class="bw-btn bw-btn--primary bw-btn--block" type="submit" id="sso-submit">${create ? "Create account" : "Sign in"}</button>
            <small class="muted sso-proto-hint">Prototype: no details needed, just select ${create ? "Create account" : "Sign in"}.</small>
          </form>
          <div class="or">or</div>
          <a class="bw-btn bw-btn--outline bw-btn--block" href="#/sign-in${create ? "" : "?mode=create"}">${create ? "I already have an account" : "Create an account"}</a>
          <div class="sso__meta"><a href="#/">← Back to My Warhammer</a>${ext(URLS.privacy, "Privacy")}${ext(URLS.terms, "Terms")}</div>
          <div class="bw-note note-inline" style="margin-top:24px"><b>S1</b><span>Replica of the Games Workshop single sign-on, shown only to place it in the flow. Owned by the SSO team: out of scope. No details needed: Sign in continues straight to Hub 2. Account pages in the prototype panel's Jump to list open without signing in.</span></div>
        </div>
      </div>
    </main>`;
  }

  /* =======================================================================
     HUB 2 – Signed in
     ======================================================================= */
  // Editorial space for campaign messaging, at the top and bottom of the signed-in home page. Placeholder content.
  const EDITORIAL = { title: "Starting 2027 in style", text: "New releases, returning classics and more.", cta: "Shop now", url: "https://www.warhammer.com/en-GB/home" };
  const editorial = (pos, size) => `<section class="editorial editorial--${pos}" aria-label="Featured">
      <span class="editorial__ph" aria-hidden="true">Editorial image · ${size}</span>
      <div class="wrap"><h2 class="t-title">${EDITORIAL.title}</h2><p>${EDITORIAL.text}</p>${ext(EDITORIAL.url, EDITORIAL.cta, "bw-btn bw-btn--primary")}</div>
    </section>`;
  function hubSignedIn() {
    const sub = hasPlus();
    const ownedCount = S.owned.length;
    const pn = PLANS[S.plan].name;
    const subLine = !S.subscribed ? "Not subscribed to Warhammer+"
      : S.lapsed ? `${pn} has ended`
      : S.cancelled ? `${pn} ends on ${nextBilling()}`
      : S.provider !== "web" ? `${pn} · billed through ${PROVIDERS[S.provider].name}`
      : `${pn} · renews ${nextBilling()}`;
    const acctTiles = [
      ["user", "My Details", "Name, phone, addresses and password.", "#/account/details"],
      ["star", "My Subscriptions", S.subscribed ? subLine : "Discover what Warhammer+ includes.", "#/account/subscriptions"],
      ["book", "My Library", `${ownedCount} book${ownedCount === 1 ? "" : "s"} unlocked to read.`, "#/account/library"],
      ["gift", "Redeem a Code", "Codex, Battletome, gift and promo codes.", "#/account/redeem"]
    ];
    const feature = sub
      ? `<a class="tile tile--feature" href="#/account/subscriptions">
           <div class="tile__body"><span class="tag tag--accent">${ico("star", "ico--sm")}Subscriber exclusive</span><h2 class="t-title">Claim your Year 6 subscriber rewards</h2><p>Choose your subscriber-only miniature and get the Warhammer Yearbook as part of your annual rewards.</p><span class="tile__cta">View your rewards ${ico("arrowRight", "ico--sm")}</span></div>
           ${ph("Image · subscriber rewards")}
         </a>`
      : `<a class="tile tile--feature" href="#/account/subscriptions">
           <div class="tile__body"><span class="tag">Warhammer+</span><h2 class="t-title">Get more Warhammer with Warhammer+</h2><p>Animated series, Warhammer TV, the Vault, the full rules in the apps and exclusive subscriber miniatures.</p><span class="tile__cta">See what's included ${ico("arrowRight", "ico--sm")}</span></div>
           ${ph("Image · Warhammer+ promo")}
         </a>`;
    const plusTiles = [["tv", "Warhammer TV", "Painting tutorials, battle reports and animation."], ["archive", "Warhammer Vault", "Back catalogue of books and White Dwarf."], ["phoneApp", "The Apps", "Full rules and army builders for 40,000 & Age of Sigmar."]];
    return fullPage(`
    ${editorial("top", "top banner")}
    <section class="welcome">
      <div class="wrap">
        <span class="avatar avatar--lg">${esc(initials())}</span>
        <div><p class="t-label faint">My Warhammer ${pin("01")}</p><h1 class="t-title">Welcome back, ${esc(S.user.first)}</h1><p class="muted" style="margin-top:4px">${sub && !S.cancelled ? ico("star", "ico--sm") + " " : ""}${subLine}</p></div>
      </div>
    </section>

    <section class="wrap hub-sec" aria-labelledby="acct-h">
      <div class="sec-head"><h2 id="acct-h" class="t-heading">Your account ${pin("02")}</h2></div>
      <div class="grid grid-4">
        ${acctTiles.map(([i, t, d, h]) => `<a class="tile tile--acct" href="${h}"><span class="ico-box">${ico(i)}</span><div class="tile__body"><h3 class="t-heading">${t}</h3><p>${d}</p></div></a>`).join("")}
      </div>
      <div class="row" style="margin-top:16px">${ext(URLS.orders, "Order history", "bw-btn bw-btn--ghost")}${ext(URLS.contact, "Contact us", "bw-btn bw-btn--ghost")}</div>
    </section>

    <section class="wrap hub-sec" aria-label="Warhammer+">${feature} ${pin("03")}</section>

    <section class="wrap hub-sec" aria-labelledby="plus-h">
      <div class="sec-head"><div><h2 id="plus-h" class="t-heading">${sub ? "Included with your Warhammer+ subscription" : "Unlock with Warhammer+"}</h2><p>${sub ? "Jump straight back in." : "Subscribe to Warhammer+ to get access to all of these."}</p></div></div>
      <div class="grid grid-3">
        ${plusTiles.map(([i, t, d]) => `<a class="tile" href="${sub ? "#" : "#/account/subscriptions"}" ${sub ? 'data-action="tbc"' : ""}>
          ${ph("Image 16:9")}${sub ? "" : `<span class="tag tag--line tile__lock">${ico("lock", "ico--sm")}Warhammer+</span>`}
          <div class="tile__body"><h3 class="t-heading">${t}</h3><p>${d}</p><span class="tile__cta">${sub ? "Open" : "Find out more"} ${ico("arrowRight", "ico--sm")}</span></div></a>`).join("")}
      </div>
    </section>

    <section class="wrap hub-sec" aria-labelledby="eco2-h">
      <div class="sec-head"><div><h2 id="eco2-h" class="t-heading">Explore Warhammer ${pin("04")}</h2><p>Your account works across all of these.</p></div></div>
      <div class="grid grid-4">${PROPERTIES.slice(0, 8).map(p => propTile(p, true)).join("")}</div>
      ${notes([
        ["01", "Hub 2 (signed in). Full-width, no left-hand navigation; the avatar menu (G3) gives access to every section."],
        ["02", "Shortcut tiles to each My Warhammer section. Tile content and order to be defined."],
        ["03", "Varies by Warhammer+ status. Toggle 'Warhammer+' in the prototype panel to compare."],
        ["04", "Ecosystem signposts. Personalisation rules TBC (e.g. by owned books or apps used)."]
      ])}
    </section>
    ${editorial("bottom", "bottom banner")}`);
  }

  /* =======================================================================
     MY DETAILS
     ======================================================================= */
  const PHONE_CODES = [["+44", "🇬🇧", "United Kingdom"], ["+1", "🇺🇸", "United States / Canada"], ["+61", "🇦🇺", "Australia"], ["+33", "🇫🇷", "France"], ["+49", "🇩🇪", "Germany"], ["+34", "🇪🇸", "Spain"], ["+39", "🇮🇹", "Italy"], ["+81", "🇯🇵", "Japan"], ["+82", "🇰🇷", "South Korea"]];
  function details() {
    const u = S.user;
    const addr = [...S.addresses].sort((x, y) => (y.def ? 1 : 0) - (x.def ? 1 : 0)).map(a => `
      <li class="addr-row">
        ${a.def ? '<p class="addr-row__label">Default address</p>' : ""}
        <p class="addr-row__name">${esc(a.name)}</p>
        <address><strong>${esc(a.line1)}</strong><span>${[a.line2, a.city, a.county, a.postcode, a.country].filter(Boolean).map(esc).join(", ")}</span></address>
        <div class="addr-row__acts">
          <button class="addr-link" data-action="edit-address" data-id="${a.id}">Edit<span class="sr-only"> address: ${esc(a.line1)}</span></button>
          <button class="addr-link" data-action="remove-address" data-id="${a.id}">Remove<span class="sr-only"> address: ${esc(a.line1)}</span></button>
          ${a.def ? "" : `<button class="addr-link" data-action="default-address" data-id="${a.id}">Make default address<span class="sr-only">: ${esc(a.line1)}</span></button>`}
        </div>
      </li>`).join("");
    return accountPage({
      active: "details", crumbs: [["My Details"]], title: "My Details",
      intro: "Keep your personal details, sign-in and addresses up to date.",
      body: `
      <div class="two-col two-col--single">
        <div class="stack-lg">
          <section class="card" aria-labelledby="pd-h">
            <div class="card__head"><div><h2 id="pd-h" class="t-heading">Personal details ${pin("01")}</h2></div></div>
            <form data-form="personal" novalidate>
              <div id="pd-msg"></div>
              <div class="fields" style="margin-top:0">
                ${field("pd-first", "First name", u.first, { ac: "given-name", req: true })}
                ${field("pd-last", "Last name", u.last, { ac: "family-name", req: true })}
                <div class="bw-field pd-phone-field"><label for="pd-phone">Phone number <span class="muted" style="font-weight:400">(optional)</span></label>
                  <div class="row" style="flex-wrap:nowrap;gap:8px">
                    <select class="bw-input pd-code" id="pd-code" aria-label="Country code">${PHONE_CODES.map(([c, f, n]) => `<option value="${c}" aria-label="${n} ${c}"${c === u.phoneCode ? " selected" : ""}>${f}&nbsp;${c}</option>`).join("")}</select>
                    <input class="bw-input" id="pd-phone" type="tel" autocomplete="tel-national" value="${esc(u.phone)}" aria-describedby="pd-phone-help">
                  </div>
                  <small id="pd-phone-help">Used only for delivery updates and account security.</small></div>
              </div>
              <div class="card__foot card__foot--start"><button class="bw-btn bw-btn--primary" type="submit" id="pd-save" disabled>Save changes</button></div>
            </form>
          </section>

          <section class="card" aria-labelledby="si-h">
            <div class="card__head"><div><h2 id="si-h" class="t-heading">Sign-in details ${pin("02")}</h2><p>Used to sign in to My Warhammer and all Warhammer apps.</p></div></div>
            <div class="stack">
              <div class="bw-field"><span class="bw-field__label" id="em-l">Email address</span>
                <div class="readonly-row" aria-labelledby="em-l">${ico("lock", "ico--sm")}<span>${esc(u.email)}</span></div>
                <small>Need to change your email? Please ${ext(URLS.contact, "contact Customer Services")}.</small></div>
              <div class="divider" style="margin:8px 0"></div>
              <div class="pw-row">
                <div><span class="bw-field__label" style="font:600 13px/18px var(--font-sans)">Password</span><p class="muted t-small" style="margin-top:4px">We'll email you a secure link to set a new password.</p></div>
                <button class="bw-btn bw-btn--outline" data-action="change-password">${ico("mail", "ico--sm")}Change password</button>
              </div>
              <div id="pw-msg"></div>
            </div>
          </section>

          <section class="card" aria-labelledby="ad-h">
            <div class="card__head"><div><h2 id="ad-h" class="t-heading">Saved addresses ${pin("03")}</h2><p>Used for delivery and billing at checkout.</p></div></div>
            <div id="ad-msg"></div>
            ${S.addresses.length ? `<ul class="addr-list">${addr}</ul>` : `<p class="muted addr-empty">You haven't saved any addresses yet.</p>`}
            <div class="addr-foot"><button class="bw-btn bw-btn--primary" data-action="add-address">Add address</button></div>
          </section>


        </div>

        <div class="stack-lg">
        <section class="card" aria-labelledby="nl-h">
          <h2 id="nl-h" class="t-heading">Warhammer Newsletter ${pin("05")}</h2>
          <p class="muted" style="margin:8px 0 12px">Sign up to the Warhammer Newsletter for the latest news, promotions, hobby tips and more.</p>
          <div class="nl-actions">${ext(URLS.newsletter, `${ico("mail", "ico--sm")}Subscribe`, "bw-btn bw-btn--secondary")}</div>
          <div class="nl-prefs">
            <h3 class="nl-prefs__h">Already subscribed?</h3>
            <p class="muted t-small">Choose which emails you get, or unsubscribe.</p>
            ${ext(URLS.newsletterPrefs, "Manage preferences", "bw-btn bw-btn--secondary")}
          </div>
          <p class="t-small muted nl-privacy">Check out our ${ext(URLS.privacy, "privacy notice")} for details on how we'll use your information, and how we keep your data safe from marauding Orks.</p>
        </section>
        </div>
        <section class="card danger-zone" aria-labelledby="del-h">
          <div class="card__head"><div><h2 id="del-h" class="t-heading">Delete account ${pin("04")}</h2><p>Permanently delete your Warhammer account and the data linked to it. This can't be undone.</p></div></div>
          <button class="bw-btn bw-btn--danger" data-action="delete-account">${ico("trash", "ico--sm")}Delete my account</button>
        </section>
      </div>
      ${notes([
        ["01", "First / last name and phone are editable. Inline validation; success message on save."],
        ["02", "Email is read-only. Password change triggers an SSO email; the reset journey itself is out of scope."],
        ["03", "List with dividers, default address first and labelled. Add and edit happen in a modal so the customer stays in this section; Edit, Remove and Make default are on each row. Starts with none saved. For presentations only: clicking a text field in Add a new address fills in a sample address, for the first two addresses. To be switched off for usability testing (DEMO_ADDRESS_FILL in app.js)."],
        ["04", "Destructive. Needs explicit confirmation in a modal before deletion."],
        ["05", "Subscribe hands off to the external email sign-up (new tab), as on the live site. Manage preferences links out to the preference centre (URL to be confirmed). Subscription status can't be shown here."]
      ])}`
    });
  }
  function field(id, label, value, o = {}) {
    return `<div class="bw-field ${o.span ? "span-2" : ""}"><label for="${id}">${label}${o.opt ? ' <span class="muted" style="font-weight:400">(optional)</span>' : ""}</label>
      <input class="bw-input" id="${id}" name="${id}" value="${esc(value || "")}" ${o.ac ? `autocomplete="${o.ac}"` : ""} ${o.req ? 'required aria-required="true"' : ""} ${o.type ? `type="${o.type}"` : ""} ${o.num ? 'inputmode="numeric"' : ""} ${o.ph ? `placeholder="${o.ph}"` : ""}>
      <small class="bw-field__error" id="${id}-err" hidden></small></div>`;
  }

  // Used by the address modal and by billing address on Payment details
  function addressFields(a) {
    return `${field("ad-name", "Full name", a.name, { span: true, ac: "name", req: true })}
      <div class="bw-field span-2"><label for="ad-country">Country</label><select class="bw-input" id="ad-country" autocomplete="country-name">${["United Kingdom", "Ireland", "United States", "Canada", "Australia", "New Zealand", "France", "Germany", "Spain", "Italy"].map(c => `<option${c === a.country ? " selected" : ""}>${c}</option>`).join("")}</select></div>
      ${field("ad-line1", "Address line 1", a.line1, { span: true, ac: "address-line1", req: true })}
      ${field("ad-line2", "Address line 2", a.line2, { span: true, ac: "address-line2", opt: true })}
      ${field("ad-city", "Town / city", a.city, { ac: "address-level2", req: true })}
      ${field("ad-county", "County", a.county, { ac: "address-level1", opt: true })}
      ${field("ad-postcode", "Postcode", a.postcode, { ac: "postal-code", req: true })}`;
  }
  function addressModal(id) {
    const a = S.addresses.find(x => x.id === id) || { name: S.user.first + " " + S.user.last, country: "United Kingdom", def: S.addresses.length === 0 };
    const editing = !!id;
    const only = !S.addresses.some(x => x.id !== id); // the only address is always the default
    openModal(`
      <form data-form="address" data-id="${id || ""}" novalidate>
        <div class="modal__head"><div><h2 class="t-title" id="m-title">${editing ? "Edit address" : "Add a new address"}</h2></div><button type="button" class="icon-btn" data-action="close-modal" aria-label="Close">${ico("close")}</button></div>
        <div class="modal__body"><div class="fields">
          ${addressFields(a)}
          <div class="span-2"><label class="check${only ? " check--locked" : ""}"><input type="checkbox" id="ad-def" ${only ? 'checked disabled aria-describedby="ad-def-hint"' : a.def ? "checked" : ""}> Make this my default address</label>${only ? '<p class="check-hint" id="ad-def-hint">Your only address is always your default.</p>' : ""}</div>
        </div></div>
        <div class="modal__foot">${editing ? `<button type="button" class="bw-btn bw-btn--danger addr-remove" data-action="remove-address" data-id="${id}">${ico("trash", "ico--sm")}Remove address</button>` : ""}<button type="button" class="bw-btn bw-btn--outline" data-action="close-modal">Cancel</button><button class="bw-btn bw-btn--primary" type="submit">${editing ? "Save address" : "Add address"}</button></div>
      </form>`, "lg");
  }

  // Presentation aid (see DEMO_ADDRESS_FILL): fill once per form, and never over anything already typed.
  function demoFillAddress(form) {
    const next = DEMO_ADDRESSES.find(d => !S.addresses.some(a => a.line1 === d.line1 && a.postcode === d.postcode));
    const ids = ["line1", "line2", "city", "county", "postcode"];
    if (!DEMO_ADDRESS_FILL || !next || form.dataset.id || form.dataset.filled || ids.some(k => $("#ad-" + k).value.trim())) return;
    form.dataset.filled = "1";
    ids.forEach(k => { $("#ad-" + k).value = next[k]; });
    if (!$("#ad-name").value.trim()) $("#ad-name").value = next.name;
    $("#ad-country").value = next.country;
    ["ad-name", "ad-line1", "ad-city", "ad-postcode"].forEach(id => setErr(id, ""));
  }

  // Presentation aid: called on submit. Fills only what's empty, so anything typed wrongly still shows its error.
  function demoComplete() {
    if (!DEMO_ADDRESS_FILL) return;
    const put = (id, v) => { const i = $("#" + id); if (i && !i.value.trim()) i.value = v; };
    if ($("#sub-code") && $("#sub-code").value.trim() && !codeForm().dataset.code) actions["apply-sub-code"]();
    if ($("#pay-addr") && !$("#pay-addr").hidden) {
      const fresh = DEMO_ADDRESSES.find(d => !S.addresses.some(a => a.line1 === d.line1 && a.postcode === d.postcode)), a = fresh || DEMO_ADDRESSES[0];
      if (!fresh && !$("#ad-line1").value.trim()) $("#pay-save").checked = false; // don't save a duplicate
      ["name", "line1", "city", "postcode"].forEach(k => put("ad-" + k, a[k]));
    }
    if ($("#pc-num") && !($("#sub-card") && $("#sub-card").hidden)) {
      const c = DEMO_CARDS.find(x => x.num.slice(-4) !== S.pay.last4) || DEMO_CARDS[0];
      put("pc-num", c.num); put("pc-exp", c.exp); put("pc-name", c.name);
      put("pc-cvv", cardBrand(digits($("#pc-num").value)) === "American Express" ? "1234" : c.cvv);
      showBrand();
    }
    if ($("#up-terms")) { $("#up-terms").checked = true; $("#up-terms-err").hidden = true; }
  }
  function demoFillCard(form) {
    const next = DEMO_CARDS.find(c => c.num.slice(-4) !== S.pay.last4), ids = ["name", "num", "exp", "cvv"];
    if (!DEMO_ADDRESS_FILL || !next || form.dataset.cardFilled || ids.some(k => $("#pc-" + k).value.trim())) return;
    form.dataset.cardFilled = "1";
    ids.forEach(k => { $("#pc-" + k).value = next[k]; setErr("pc-" + k, ""); });
    showBrand();
  }

  /* =======================================================================
     MY LIBRARY
     ======================================================================= */
  function library() {
    return accountPage({
      active: "library", crumbs: [["My Library"]], title: "My Library",
      intro: "Read the Codexes and Battletomes you own, or find the ones you don't in the Warhammer store.",
      body: `
      <section class="card card--wash lib-redeem">
        <div class="row row--between"><div><h2 class="t-heading">Got a code in a printed Codex or Battletome?</h2><p class="muted t-small" style="margin-top:4px">Redeem it to unlock the digital edition in your library.</p></div><button class="bw-btn bw-btn--secondary" data-action="lib-redeem">${ico("gift", "ico--sm")}Redeem a code</button></div>
      </section>
      <section class="lib-tools" aria-labelledby="lib-q-h">
        <h2 class="lib-q-h" id="lib-q-h"><label for="lib-q">Search the library</label> ${pin("01")}</h2>
        <div class="search">${ico("search")}<input class="bw-input" id="lib-q" type="search" placeholder="Search by title" value="${esc(lib.q)}" autocomplete="off"><button class="bw-btn bw-btn--ghost clear" data-action="lib-clear" aria-label="Clear search" ${lib.q ? "" : "hidden"}>${ico("close", "ico--sm")}</button></div>
      </section>
      <p class="sr-only" aria-live="polite" id="lib-live"></p>
      <div id="lib-results">${libraryResults()}</div>
      ${notes([
        ["01", "Search matches any part of the title as you type (case-insensitive)."],
        ["02", "Desktop: Sort dropdown on the Available tab; the Unlocked table sorts by its Title heading. Mobile: sort lives in the Filter & sort sheet and applies to both tabs. Live site shows no release dates: order follows the live default and the year comes from the store URL."],
        ["03", "Filter by game, under the tabs. On mobile, 'Filter & sort' opens a bottom sheet (sort + game, Clear and Apply); the button shows how many are active. Search and game filters apply to both tabs, and the tab counts update to match."],
        ["04", "Tabs split 'Unlocked' (books the customer owns, shown as a sortable table: click a column heading to sort, again to reverse) from 'Available to purchase' (link to the matching Warhammer store page in a new tab). Arrow keys move between tabs. On mobile, unlocked books show as cards."],
        ["05", "Redeem a code opens a modal. CODEX2026 or BATTLETOME26 unlock a book: it's added to Unlocked and highlighted. Errors: empty or malformed code, unknown code, already redeemed (USED1234), expired (EXPIRED01), already owned, and gift/promo codes (sent to Redeem a Code)."],
        ["06", "Empty library (toggle 'Library: Empty' in prototype settings): no tabs. The redeem prompt stays as normal, followed by every book available to purchase. Tabs appear once a book is unlocked."]
      ])}`
    });
  }
  // Game counts for the tab in view (Unlocked or Available to purchase), respecting the search.
  function libGameCounts() {
    const q = lib.q.trim().toLowerCase();
    const ownTab = lib.tab === "owned" && S.owned.length;
    const pool = BOOKS.filter(b => (ownTab ? S.owned.includes(b.id) : !S.owned.includes(b.id)) && (!q || b.title.toLowerCase().includes(q)));
    const n40 = pool.filter(b => b.system === S40).length;
    return { all: pool.length, "40k": n40, aos: pool.length - n40 };
  }
  function libraryResults() {
    const q = lib.q.trim().toLowerCase();
    let list = BOOKS.filter(b => (lib.sys === "all" || b.sysShort === lib.sys) && (!q || b.title.toLowerCase().includes(q)));
    const sorters = {
      "title-asc": (a, b) => a.title.localeCompare(b.title), "title-desc": (a, b) => b.title.localeCompare(a.title),
      "date-desc": (a, b) => a.rank - b.rank, "date-asc": (a, b) => b.rank - a.rank
    };
    list.sort(sorters[lib.sort]);
    const owned = list.filter(b => S.owned.includes(b.id));
    const rest = list.filter(b => !S.owned.includes(b.id));
    const live = $("#lib-live"); if (live) live.textContent = `${owned.length} owned and ${rest.length} available books match`;
    const gc = libGameCounts();
    const chips = [["all", "All", "All", gc.all], ["40k", S40, "40,000", gc["40k"]], ["aos", SAOS, "Age of Sigmar", gc.aos]].map(([v, l, sh, c]) => `<button class="chip" data-action="lib-sys" data-v="${v}" aria-pressed="${lib.sys === v}"><span class="chip__l">${l}</span><span class="chip__s">${sh}</span> <span class="count">${c}</span></button>`).join("");
    const noneMsg = `<div class="empty">${ico("search", "ico--lg")}<h2 class="t-heading" style="margin-top:8px">No books match ${q ? `“${esc(lib.q)}”` : "these filters"}</h2><p>Try a different spelling, or clear your search and filters.</p><button class="bw-btn bw-btn--outline" data-action="lib-reset">Clear search and filters</button></div>`;
    const noneOwned = !S.owned.length;
    const isOwn = lib.tab === "owned" && !noneOwned;
    const activeN = (lib.sys !== "all" ? 1 : 0) + (lib.sort !== "title-asc" ? 1 : 0);
    const items = isOwn ? owned : rest;
    const shown = isOwn ? items : items.slice(0, lib.limit);
    const tab = (id, label, n) => `<button class="lib-tab" role="tab" id="tab-${id}" data-action="lib-tab" data-v="${id}" aria-selected="${lib.tab === id}" aria-controls="lib-panel" tabindex="${lib.tab === id ? 0 : -1}">${label} <span class="lib-tab__n">(${n})</span></button>`;
    const sortSel = `<div class="sort"><label for="lib-sort">Sort by ${pin("02")}</label>
          <select class="bw-input" id="lib-sort">
            ${[["title-asc", "Title A–Z"], ["title-desc", "Title Z–A"], ["date-desc", "Release date: newest"], ["date-asc", "Release date: oldest"]].map(([v, l]) => `<option value="${v}"${lib.sort === v ? " selected" : ""}>${l}</option>`).join("")}
          </select></div>`;
    const emptyMsg = isOwn
      ? `<p class="muted">You don't own any books that match. ${q || lib.sys !== "all" ? "" : `<a href="#/account/redeem">Redeem a code</a> to add one.`}</p>`
      : `<p class="muted">You own every book that matches. Nice.</p>`;
    return `
      ${noneOwned
        ? `<h2 class="lib-avail-h" id="lib-avail-h">Available to purchase <span class="lib-tab__n">(${rest.length})</span>${pin("04")}</h2>`
        : `<div class="lib-tabs" role="tablist" aria-label="Library">${tab("owned", "Unlocked", owned.length)}${tab("store", "Available to purchase", rest.length)}${pin("04")}</div>`}
      <section class="lib-group" id="lib-panel" ${noneOwned ? 'aria-labelledby="lib-avail-h"' : `role="tabpanel" aria-labelledby="tab-${lib.tab}"`}>
        <div class="lib-filters">
          <button class="lib-filter-btn" data-action="lib-sheet" aria-haspopup="dialog">${ico("sliders", "ico--sm")}Filter &amp; sort${activeN ? `<span class="lib-filter-btn__n" aria-label="${activeN} active">${activeN}</span>` : ""}</button>
          ${activeN ? `<button class="lib-clear" data-action="lib-clear-filters">Clear<span class="sr-only"> filters and sort</span></button>` : ""}
          <div class="chips" id="lib-chips" role="group" aria-label="Filter by game">${chips}${pin("03")}</div>
          ${isOwn ? "" : sortSel}
        </div>
        ${!owned.length && !rest.length ? noneMsg : !items.length ? emptyMsg : isOwn ? ownedTable(items) : `<div class="store-cards">${shown.map(storeCard).join("")}</div>`}
        ${items.length > shown.length ? `<div class="row" style="justify-content:center;margin-top:32px;flex-direction:column;gap:8px"><span class="t-small muted">Showing ${shown.length} of ${items.length}</span><button class="bw-btn bw-btn--outline" data-action="lib-more">Show more books</button></div>` : ""}
      </section>`;
  }
  function ownedTable(items) {
    const tdir = lib.sort === "title-asc" ? "ascending" : lib.sort === "title-desc" ? "descending" : "none";
    const coverTitle = b => b.title.replace(/^(Codex Supplement|Codex|Battletome|Order Battletome|Destruction Battletome|Chaos Battletome|Death Battletome): /, "");
    return `<div class="lib-table-wrap"><table class="lib-table">
      <caption class="sr-only">Books you have unlocked. The Title heading sorts the table.</caption>
      <thead><tr><th scope="col" class="lt-cover"><span class="sr-only">Cover</span></th>
        <th scope="col" aria-sort="${tdir}"><button class="th-sort" data-action="lib-tsort">Title<span class="th-sort__ico" aria-hidden="true">${tdir === "ascending" ? "↑" : tdir === "descending" ? "↓" : "↕"}</span></button></th>
        <th scope="col" class="lt-hide-sm">Game</th><th scope="col" class="lt-hide-sm">Edition</th><th scope="col" class="lt-act"><span class="sr-only">Action</span></th></tr></thead>
      <tbody>${items.map(b => `<tr class="${lib.justAdded === b.id ? "is-new" : ""}" id="row-${b.id}">
        <td class="lt-cover">${b.cover ? `<img src="${b.cover}" alt="" loading="lazy" decoding="async">` : `<span class="lt-ph">${esc(coverTitle(b))}</span>`}</td>
        <td class="lt-title"><a href="#/account/library/read/${b.id}">${esc(b.title)}</a>${lib.justAdded === b.id ? ' <span class="tag tag--accent lt-new">New</span>' : ""}<span class="lt-meta"><span>${b.system}</span><span><span class="sr-only">, </span>${b.edition}</span></span></td>
        <td class="lt-hide-sm">${b.system}</td><td class="lt-hide-sm">${b.edition}</td>
        <td class="lt-act"><a class="bw-btn bw-btn--sm bw-btn--secondary" href="#/account/library/read/${b.id}" aria-label="View ${esc(b.title)}">${ico("book", "ico--sm")}View</a></td>
      </tr>`).join("")}</tbody></table></div>`;
  }
  /* Mobile Filter & sort sheet */
  const SORTS = [["title-asc", "Title A–Z"], ["title-desc", "Title Z–A"], ["date-desc", "Release date: newest"], ["date-asc", "Release date: oldest"]];
  function libSheet() {
    const gc = libGameCounts();
    const games = [["all", "All games", gc.all], ["40k", S40, gc["40k"]], ["aos", SAOS, gc.aos]];
    const radio = (name, v, label, on, count) => `<label class="fs-opt"><input type="radio" name="${name}" value="${v}" ${on ? "checked" : ""}><span>${label}</span>${count != null ? `<span class="fs-opt__n">${count}</span>` : ""}</label>`;
    openModal(`
      <form data-form="libsheet" novalidate class="fs">
        <div class="modal__head"><h2 class="t-title" id="m-title">Filter &amp; sort</h2><button type="button" class="icon-btn" data-action="close-modal" aria-label="Close">${ico("close")}</button></div>
        <div class="modal__body">
          <fieldset class="fs-group"><legend>Sort by</legend>${SORTS.map(([v, l]) => radio("fs-sort", v, l, lib.sort === v)).join("")}</fieldset>
          <fieldset class="fs-group"><legend>Game</legend>${games.map(([v, l, c]) => radio("fs-sys", v, l, lib.sys === v, c)).join("")}</fieldset>
        </div>
        <div class="modal__foot fs-foot"><button type="button" class="bw-btn bw-btn--outline" data-action="lib-sheet-clear" id="fs-clear"></button><button type="submit" class="bw-btn bw-btn--primary">Apply</button></div>
      </form>`, "sheet");
    libSheetCount();
  }
  function libSheetCount() {
    const sort = ($("input[name=fs-sort]:checked") || {}).value, sys = ($("input[name=fs-sys]:checked") || {}).value;
    const n = (sort && sort !== "title-asc" ? 1 : 0) + (sys && sys !== "all" ? 1 : 0);
    const b = $("#fs-clear"); if (b) { b.textContent = n ? `Clear (${n})` : "Clear"; b.disabled = !n; }
  }
  /* Redeem a code from the library */
  const demoCodes = (target, codes) => codes.map(c => `<button type="button" class="demo-code" data-action="fill-code" data-target="${target}" data-code="${c}">${c}</button>`).join(" ");
  function libRedeemModal() {
    openModal(`
      <form data-form="libredeem" novalidate>
        <div class="modal__head"><div><h2 class="t-title" id="m-title">Redeem a code</h2><p class="muted t-small" style="margin-top:4px">Enter the code printed in your Codex or Battletome to unlock the digital edition.</p></div><button type="button" class="icon-btn" data-action="close-modal" aria-label="Close">${ico("close")}</button></div>
        <div class="modal__body"><div id="lr-msg"></div>
          <div class="bw-field"><label for="lr-code">Your code ${pin("05")}</label>
            <div class="redeem-box"><input class="bw-input" id="lr-code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXXXXXX" aria-describedby="lr-err lr-help"><button class="bw-btn bw-btn--primary" type="submit" id="lr-btn">Redeem</button></div>
            <small class="bw-field__error" id="lr-err" hidden></small>
            <small id="lr-help" class="demo-codes">Prototype, tap to fill: ${demoCodes("lr-code", ["CODEX2026", "BATTLETOME26"])} unlock a book · ${demoCodes("lr-code", ["USED1234", "EXPIRED01", "WHPLUSGIFT"])} show errors</small></div></div>
      </form>`);
  }
  function libRedeemSuccess(b) {
    const dlg = $("#modal .modal__dlg"); if (!dlg) return;
    dlg.innerHTML = `
      <div class="modal__head"><span></span><button type="button" class="icon-btn" data-action="lib-redeem-done" aria-label="Close">${ico("close")}</button></div>
      <div class="modal__body lr-success" role="status" aria-live="polite">
        <span class="tick">${ico("check", "ico--lg")}</span>
        <h2 class="t-title" id="m-title">Added to your library</h2>
        <div class="lr-book">${b.cover ? `<img src="${b.cover}" alt="">` : ""}<div><strong>${esc(b.title)}</strong><span class="muted t-small">${b.system} · ${b.edition}</span></div></div>
        <p class="muted">You can read the digital edition now on any device signed in to your Warhammer account.</p>
      </div>
      <div class="modal__foot"><a class="bw-btn bw-btn--secondary" href="#/account/library/read/${b.id}" aria-label="View ${esc(b.title)}">${ico("book", "ico--sm")}View</a><button type="button" class="bw-btn bw-btn--primary" data-action="lib-redeem-done">Done</button></div>`;
    dlg.querySelector(".modal__foot [data-action=lib-redeem-done]").focus();
  }
  function storeCard(b) {
    const href = b.url || URLS.storeSearch(b.title);
    return `<a class="store-card" href="${href}" target="_blank" rel="noopener">
      <div class="store-card__cover">${b.cover ? `<img src="${b.cover}" alt="" loading="lazy" decoding="async">` : ""}</div>
      <div class="store-card__body"><strong class="store-card__title">${esc(b.title)}</strong>
        <span class="store-card__meta"><span>${b.system}</span><span><span class="sr-only">, </span>${b.edition}</span></span>
        <span class="store-card__btn">Buy online<span class="sr-only"> (opens Warhammer store in a new tab)</span></span></div>
    </a>`;
  }
  function bookCard(b) {
    const owned = S.owned.includes(b.id);
    const href = owned ? `#/account/library/read/${b.id}` : (b.url || URLS.storeSearch(b.title));
    const coverTitle = b.title.replace(/^(Codex Supplement|Codex|Battletome|Order Battletome|Destruction Battletome|Chaos Battletome|Death Battletome): /, "");
    return `<a class="book ${owned ? "book--owned" : ""}" href="${href}" ${owned ? "" : 'target="_blank" rel="noopener"'}>
      ${b.cover
        ? `<div class="book__cover book__cover--img"><img src="${b.cover}" alt="" loading="lazy" decoding="async" onerror="this.parentNode.classList.add('is-broken')"><span class="cv-title">${esc(coverTitle)}</span></div>`
        : `<div class="bw-ph book__cover"><span class="sys">${b.sysShort === "40k" ? "40,000" : "Age of Sigmar"}</span><span class="cv-title">${esc(coverTitle)}</span><span>Cover 3:4</span></div>`}
      ${owned ? `<span class="tag tag--success book__badge">${ico("check", "ico--sm")}Owned</span>` : ""}
      <div class="book__meta"><span class="t-label">${b.system} · ${b.edition}</span><strong>${esc(b.title)}</strong><small>Released ${b.year}</small>
        <span class="book__cta">${owned ? `${ico("book", "ico--sm")}Read now` : `Buy in store<span class="ext" aria-hidden="true"></span><span class="sr-only"> (opens Warhammer store in a new tab)</span>`}</span></div>
    </a>`;
  }
  function reader(id) {
    const b = BOOKS.find(x => x.id === id);
    if (!b) return notFound();
    return accountPage({
      active: "library", crumbs: [["My Library", "#/account/library"], [esc(b.title)]], title: esc(b.title),
      intro: `${b.system} · ${b.edition}`,
      body: `${ph("Existing digital Codex / Battletome reader opens here", "", "reader")}
        <div class="row" style="margin-top:24px"><a class="bw-btn bw-btn--outline" href="#/account/library">${ico("chevLeft", "ico--sm")}Back to My Library</a></div>
        ${notes([["01", "Owned titles hand off to the existing digital reader. Open question: same tab, new tab, or in-app viewer?"]])}`
    });
  }

  /* =======================================================================
     REDEEM A CODE
     ======================================================================= */
  const CODES = {
    CODEX2026: { type: "book", book: "codex-adeptus-custodes-11th-edition" },
    BATTLETOME26: { type: "book", book: "death-battletome-nighthaunt-4th-edition" },
    WHPLUSGIFT: { type: "plus" },
    PROMO10: { type: "promo" },
    USGIFT01: { type: "currency" },
    USED1234: { type: "error", msg: "This code has already been redeemed. Each code can only be used once." },
    EXPIRED01: { type: "error", msg: "This code expired on 31 October 2026 and can no longer be redeemed." },
    MAXED10: { type: "error", msg: "You've reached the maximum number of redemptions for this promotional code." },
    ERROR500: { type: "error", title: "Nurglings in the system", msg: "Something went wrong on our side. Please try again in a moment." }
  };
  function redeemCode(raw) {
    const code = raw.toUpperCase().replace(/[\s-]/g, "");
    if (!code) return { ok: false, field: "Enter your code to continue." };
    if (code.length < 6 || !/^[A-Z0-9]+$/.test(code)) return { ok: false, field: "Codes are at least 6 letters and numbers. Check for typos and try again." };
    const c = CODES[code];
    if (!c) return { ok: false, title: "We don't recognise that code", msg: "Check the code matches the one printed on your card or in your book (letters and numbers only). If it still doesn't work, contact Customer Services." };
    if (c.type === "error") return { ok: false, title: c.title || "This code can't be used", msg: c.msg };
    if (c.type !== "book" && S.subscribed && !S.lapsed && S.provider !== "web")
      return { ok: false, title: "This code can't be added to your subscription", msg: `Your subscription is billed through ${PROVIDERS[S.provider].name}, so gift vouchers and promo codes can't be applied to it here.`, cta: { label: "Go to My Subscriptions", href: "#/account/subscriptions" } };
    if (c.type === "currency") return { ok: false, title: "This voucher is for a different region", msg: "The voucher's currency doesn't match your account's region. Check your region, or contact Customer Services for help." };
    if (c.type === "promo" && (!S.subscribed || S.lapsed)) return { ok: false, title: "You need an active Warhammer+ subscription", msg: "Promo codes are applied to an existing Warhammer+ subscription.", cta: { label: "Subscribe now", href: "#/account/subscriptions/subscribe" } };
    if (c.type === "book") {
      const b = BOOKS.find(x => x.id === c.book);
      if (S.owned.includes(b.id)) return { ok: false, title: "You already own this book", msg: `${b.title} is already in your library.` };
      S.owned.push(b.id); save();
      return { ok: true, kind: "book", book: b, title: `${b.title} has been added to your library`, msg: "You can read the digital edition now on any device signed in to your Warhammer account." };
    }
    if (c.type === "plus") {
      S.subscribed = true; S.cancelled = false; S.lapsed = false; S.plan = "annual"; save();
      return { ok: true, kind: "plus", title: "12 months of Warhammer+ added", msg: "Your gift voucher has been applied. Your Warhammer+ subscription now runs until 18 December 2027." };
    }
    return { ok: true, kind: "promo", title: "Promo code applied", msg: "10% off your next Warhammer+ renewal has been added to your account." };
  }
  const ctaHtml = c => !c ? "" : `<div style="margin-top:8px">${c.ext ? ext(c.href, c.label, "link") : `<a class="link" href="${c.href}">${c.label}</a>`}</div>`;
  function redeem() {
    const r = ui.redeem;
    let result = "";
    if (r && r.ok) {
      result = `<div class="card success-hero" role="status" aria-live="polite">
        <span class="tick">${ico("check", "ico--lg")}</span><h2 class="t-title">${esc(r.title)}</h2><p>${esc(r.msg)}</p>
        <div class="row">${r.kind === "book" ? `<a class="bw-btn bw-btn--primary" href="#/account/library/read/${r.book.id}">${ico("book", "ico--sm")}Read now</a><a class="bw-btn bw-btn--outline" href="#/account/library">Go to My Library</a>`
          : `<a class="bw-btn bw-btn--primary" href="#/account/subscriptions">View my subscription</a>`}
          <button class="bw-btn bw-btn--ghost" data-action="redeem-another">Redeem another code</button></div></div>`;
    }
    return accountPage({
      active: "redeem", crumbs: [["Redeem a Code"]], title: "Redeem a Code",
      intro: "Redeem a code from your Codex or Battletome, a Warhammer+ gift voucher or a promotional code.",
      body: `<div class="two-col two-col--single redeem-page"><div class="stack-lg">
        ${r && r.ok ? result : `
        <section class="card">
          <form data-form="redeem" novalidate>
            ${r && !r.ok && r.title ? `<div style="margin-bottom:16px">${alertBox("error", esc(r.title), `<span>${esc(r.msg)}</span>${ctaHtml(r.cta)}`)}</div>` : ""}
            <div class="bw-field"><label for="rc-code">Your code ${pin("01")}</label>
              <div class="redeem-box"><input class="bw-input" id="rc-code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXXXXXX" value="${esc(r ? r.value : "")}" aria-describedby="rc-err" ${r && !r.ok ? 'aria-invalid="true"' : ""}>
              <button class="bw-btn bw-btn--primary" type="submit" id="rc-btn">Redeem code</button></div>
              <small class="bw-field__error" id="rc-err" ${r && r.field ? "" : "hidden"}>${r && r.field ? ico("alert", "ico--sm") + esc(r.field) : ""}</small></div>
          </form>
        </section>`}
        <section class="card" aria-labelledby="ct-h">
          <div class="card__head"><div><h2 id="ct-h" class="t-heading">What can I redeem?</h2></div></div>
          <div class="code-types">
            <div class="code-type"><strong>Codexes & Battletomes</strong><p>The code inside a printed book unlocks its digital edition in My Library.</p></div>
            <div class="code-type"><strong>Warhammer+ gift vouchers</strong><p>Received Warhammer+ as a gift? Redeem your voucher here.</p><p class="code-type__link">${ext(URLS.plusGift, "Give Warhammer+ as a gift")}</p></div>
            <div class="code-type"><strong>Promotional codes</strong><p>Special offers and promotional items from Games Workshop.</p></div>
          </div>
          <div class="alert alert--info" style="margin-top:16px">${ico("info")}<div>Codex and Battletome codes included in Army Box Sets become redeemable when the individual book is released.</div></div>
        </section>
        <section class="card" aria-labelledby="rh-h">
          <div class="card__head"><div><h2 id="rh-h" class="t-heading">Having trouble with a code?</h2><p>If your code isn't working when it should be, our Customer Services team can help.</p></div></div>
          ${ext(URLS.contact, "Contact Customer Services", "bw-btn bw-btn--secondary")}
        </section>
      </div></div>
      ${notes([
        ["01", "Demo codes: CODEX2026 / BATTLETOME26 (book), WHPLUSGIFT (Warhammer+ gift), PROMO10 (promo, needs a subscription), USGIFT01 (wrong currency), USED1234 (already used), EXPIRED01 (expired), MAXED10 (max redemptions), ERROR500 (system error). Gift and promo codes are refused for App Store / Google Play subscribers. Anything else is not recognised; under 6 characters shows a format error."],
        ["02", "Errors explain what went wrong and what to do next; success tells the customer what was unlocked and where to find it."]
      ])}`
    });
  }

  /* =======================================================================
     MY SUBSCRIPTIONS
     ======================================================================= */
  function subscriptions() {
    if (!S.subscribed) return subsSell();
    const plan = PLANS[S.plan], prov = PROVIDERS[S.provider], web = S.provider === "web";
    const status = subStatus(), isPlus = true;
    const label = { active: "Active", cancelled: "Cancelled", lapsed: "Expired" }[status];
    // Manage menu, in groups separated by dividers. [label, href, action, external]
    let groups = [];
    if (status !== "lapsed") groups = web ? [
      [["Update payment information", "#/account/subscriptions/payment"], ["View payment history", "#/account/subscriptions/history"]],
      [["Redeem Warhammer+ gift voucher", null, "open-voucher"]],
      ...(S.plan !== "annual" && status === "active" ? [[["Switch to annual", "#/account/subscriptions/upgrade"]]] : []),
      ...(status === "active" ? [[["Cancel subscription", "#/account/subscriptions/cancel", null, false, true]]] : [])
    ] : [[[`Find out more about ${prov.device} subscriptions`, prov.help, null, true]]];
    const itemHtml = ([l, h, a, x, danger]) => x ? `<a class="menu-item" href="${h}" target="_blank" rel="noopener"><span>${l}</span><span class="ext" aria-hidden="true"></span><span class="sr-only"> (opens in a new tab)</span></a>`
      : h ? `<a class="menu-item${danger ? " menu-item--danger" : ""}" href="${h}"><span>${l}</span></a>` : `<button class="menu-item" data-action="${a}"><span>${l}</span></button>`;
    const amount = plan.price.split(" ")[0];
    const summary = status === "lapsed" ? "Ended on 20 November 2026"
      : status === "cancelled" ? `Access ends on ${nextBilling()}`
      : web ? `Next payment: ${amount} on ${nextBilling()} from ${esc(payLabel())}` : `Renewal managed by ${prov.name}`;

    let banner = "";
    if (status === "lapsed") banner = alertBox("info", "Your subscription is no longer active", `<span>Resubscribe to get Warhammer+ back, including Warhammer TV, the Vault and your subscriber rewards.</span><div class="row" style="margin-top:12px"><a class="bw-btn bw-btn--primary bw-btn--sm" href="#/account/subscriptions/subscribe">Resubscribe now</a></div>`);
    else if (status === "cancelled" && web) banner = alertBox("info", "Your subscription has been cancelled", `<span>You'll keep access until ${nextBilling()}. You can resubscribe at any time before then without losing your rewards progress.</span>`);
    else if (!web) banner = alertBox("info", `Billed through ${prov.name}`, `<span>${status === "cancelled" ? "Cancelled. " : ""}You can manage your subscription, payment details and cancellation on your ${prov.device} device. Gift vouchers and promo codes can't be applied to it here.</span>`);

    let upsell = "";
    if (status === "active" && S.plan === "monthly" && web) upsell = `
      <section class="card card--tint row row--between" aria-label="Switch to annual">
        <div><p class="rw-hero__eyebrow">Best value</p><h2 class="t-heading" style="margin-top:4px">Switch to annual: 12 months for the price of 9</h2><p class="muted t-small" style="margin-top:4px">£61.99 a year, and you'll be able to order your subscriber-only miniature.</p></div>
        <a class="bw-btn bw-btn--primary" href="#/account/subscriptions/upgrade">Switch to annual</a>
      </section>`;

    return accountPage({
      active: "subscriptions", crumbs: [["My Subscriptions"]], title: "My Subscriptions", hideHead: true,
      body: `<div class="stack-lg">
      ${banner}
      <section class="plan-top" aria-labelledby="plan-h">
        <p class="plan-top__status plan-top__status--${status}"><span class="sr-only">Status: </span>${label}</p>
        <h2 id="plan-h" class="plan-top__name">${plan.name} ${pin("01")}</h2>
        <p class="plan-top__summary">${summary}</p>
        ${groups.length ? `<div class="plan-top__acts">
          <div class="plan-top__manage">
            <button class="bw-btn bw-btn--secondary plan-top__btn" data-action="toggle-menu" data-menu="dd-manage" data-noscrim data-sheet="Manage subscription" aria-expanded="false" aria-controls="dd-manage">Manage<span class="sr-only"> subscription</span>${ico("chevDown", "ico--sm")}</button>
            <nav class="dd dd--manage" id="dd-manage" aria-label="Manage subscription" hidden>${groups.map(g => `<ul class="menu-list">${g.map(a => `<li>${itemHtml(a)}</li>`).join("")}</ul>`).join("")}</nav>
          </div>
          ${status === "cancelled" && web ? `<button class="bw-btn bw-btn--primary" data-action="resubscribe">Resubscribe</button>` : ""}${pin("02")}
        </div>` : ""}
      </section>
      ${upsell}
      ${isPlus ? rewardsSection(status) : ""}
      ${isPlus && status !== "lapsed" ? `
      <section aria-labelledby="inc-h">
        <div class="sec-head"><h2 id="inc-h" class="t-heading">Included in your subscription ${pin("04")}</h2>${ext(URLS.plus, "Go to Warhammer+", "bw-btn bw-btn--ghost")}</div>
        ${includedCards()}
      </section>` : ""}
      ${notes([
        ["01", "Covers every live state: plan (Warhammer+ Monthly or Annual) and status (active, cancelled, expired). Use the prototype panel to switch."],
        ["02", "Web billing (via Recurly) only for now. Apple App Store and Google Play billing are hidden from the prototype."],
        ["04", "Included in your subscription: Warhammer TV and the Vault link out. App cards show store badges: on desktop each badge opens an overlay with a QR code for that store; on mobile only the store for the phone's operating system is shown and links straight to the store listing, which offers Open if the app is already installed. Use 'Device' in the prototype panel to preview iPhone or Android. QR images are generated by api.qrserver.com for the prototype."],
        ["03", "Rewards: current year plus previous years. Three states, set with 'Rewards' in the prototype panel: Not yet (monthly: progress towards 12 consecutive months, with a switch-to-annual link for web subscribers; annual: claimable 28 days after subscribing), Eligible (claim the miniature in a modal, live: /gift) and Claimed (shows the selection; it can't be changed once made). Eligibility rule and dates are placeholders to confirm."]
      ])}</div>`
    });
  }
  const REWARD_YEARS = [
    ["Year 5", ["Aeldari Spiritseer ‘Infinity's Lament’", "Soulblight Necromancer ‘The Summons’"]],
    ["Year 4", ["Marshal Ashfield and Squire Udo", "Inquisitor Ostromandeus"]],
    ["Year 3", ["Kasrkin Sergeant Mortens", "Karlina Von Carstein"]],
    ["Year 2", ["Azrakh the Annihilator"]]
  ];
  // Placeholder names until the Year 6 miniatures are confirmed
  const optionText = i => `<span><strong class="r-opt">Option ${"AB"[i]}</strong>[${"AB"[i]} Model Name]</span>`;
  const YEAR6_OPTIONS = ["Year 6 miniature – option A", "Year 6 miniature – option B"];
  const rewardsOk = () => S.rewards !== "notyet";
  // Placeholder dates. Monthly: 12 consecutive months. Annual: 28 days after subscribing.
  const UNLOCKS = {
    monthly: { done: 4, of: 12, unit: "consecutive months", date: "12 August 2027", since: "August 2026", rule: "Rewards unlock after 12 consecutive months of membership. We'll email you as soon as you become eligible so you can place your order." },
    annual: { done: 10, of: 28, unit: "days", date: "8 January 2027", since: "December 2026", rule: "As an annual subscriber, you can claim your chosen miniature 28 days after subscribing. We'll email you as soon as you become eligible so you can place your order." }
  };
  // Someone who has just subscribed in the prototype starts from zero
  const FRESH = { monthly: { done: 0, date: "20 December 2027" }, annual: { done: 0, date: "15 January 2027" } };
  const unlock = () => ({ ...(UNLOCKS[S.plan] || UNLOCKS.monthly), ...(S.fresh ? FRESH[S.plan] : {}) });
  const APPS = {
    w40k: { name: "Warhammer 40,000: The App", ios: "https://apps.apple.com/us/app/warhammer-40-000-the-app/id6443503982", android: "https://play.google.com/store/apps/details?id=com.gamesworkshop.w40k&hl=en_GB" },
    aos: { name: "Warhammer Age of Sigmar: The App", ios: "https://apps.apple.com/us/app/warhammer-age-of-sigmar/id6467856784", android: "https://play.google.com/store/apps/details?id=com.gamesworkshop.aos4&hl=en_GB" }
  };
  const STORES = { ios: { name: "App Store", the: "the App Store", pre: "Download on the", phone: "iPhone" }, android: { name: "Google Play", the: "Google Play", pre: "Get it on", phone: "Android phone" } };
  const APPLE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M13 3.5c.73-.83 1.94-1.46 2.94-1.5.13 1.17-.34 2.35-1.04 3.19-.69.85-1.83 1.51-2.95 1.42-.15-1.15.41-2.35 1.05-3.11z"/></svg>';
  const PLAY_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#00d7fe" d="M3.6 1.6 13.5 12 3.6 22.4c-.37-.2-.6-.6-.6-1.1V2.7c0-.5.23-.9.6-1.1z"/><path fill="#ffce00" d="m16.9 8.6 3.6 2.1c.9.5.9 2.1 0 2.6l-3.6 2.1L13.5 12z"/><path fill="#ff3a44" d="M13.5 12 3.6 22.4c.3.15.7.15 1.1-.05l12.2-6.95z"/><path fill="#00f076" d="M3.6 1.6c.3-.15.7-.15 1.1.05l12.2 6.95L13.5 12z"/></svg>';
  const device = () => S.device === "ios" || S.device === "android" || S.device === "desktop" ? S.device : /iPhone|iPad|iPod/i.test(navigator.userAgent) ? "ios" : /Android/i.test(navigator.userAgent) ? "android" : "desktop";
  const badgeInner = st => `${st === "ios" ? APPLE_SVG : PLAY_SVG}<span><small>${STORES[st].pre}</small><strong>${STORES[st].name}</strong></span>`;
  function storeBadges(appId) {
    const app = APPS[appId], d = device();
    if (d === "desktop") return `<div class="store-badges">${["ios", "android"].map(st => `<button type="button" class="store-badge" data-action="app-qr" data-app="${appId}" data-store="${st}" aria-label="${STORES[st].name}: get ${esc(app.name)}" aria-haspopup="dialog">${badgeInner(st)}</button>`).join("")}</div>`;
    return `<div class="store-badges"><a class="store-badge" href="${app[d]}" target="_blank" rel="noopener" aria-label="${STORES[d].name}: get ${esc(app.name)} (opens the store)">${badgeInner(d)}</a></div>`;
  }
  function includedCards() {
    const cards = [
      { wide: true, tag: "Included with Warhammer+", t: "Warhammer TV", d: "An ever-growing collection of original Warhammer series and cinematic animated shows.", act: ext(URLS.wtv, `Watch Warhammer TV`, "inc-card__link") },
      { tag: "Included with Warhammer+", t: "15% off Warhammer merch", d: "Get a new 15% discount code every month to use at Merch.Warhammer.com.", act: ext(URLS.merch, `Shop Warhammer merch`, "inc-card__link") },
      { tag: "Included with Warhammer+", t: "Warhammer Vault", d: "An archive of digital lore, out-of-print campaign books and over 500 issues of White Dwarf.", act: ext(URLS.vault, `Enter the Vault`, "inc-card__link") },
      { tag: "Full access included with Warhammer+", t: "Warhammer 40,000: The App", d: "Use Battle Forge to build armies for the latest edition and access the core rules in the palm of your hand.", act: storeBadges("w40k") },
      { tag: "Full access included with Warhammer+", t: "Warhammer Age of Sigmar: The App", d: "Build armies with Storm Forge, explore a huge archive and unlock extra rules and warscrolls with Battletome codes.", act: storeBadges("aos") }
    ];
    return `<div class="inc-grid">${cards.map(c => `<article class="inc-card${c.wide ? " inc-card--wide" : ""}"><p class="inc-card__tag">${c.tag}</p><h3 class="inc-card__title">${c.t}</h3><p class="inc-card__desc">${c.d}</p><div class="inc-card__act">${c.act}</div></article>`).join("")}</div>`;
  }
  function appQrModal(appId, st) {
    const app = APPS[appId], store = STORES[st], url = app[st];
    openModal(`
      <div class="modal__head"><h2 class="t-title" id="m-title">Get ${esc(app.name)}</h2><button type="button" class="icon-btn" data-action="close-modal" aria-label="Close">${ico("close")}</button></div>
      <div class="modal__body qr-modal">
        <img class="qr-modal__code" src="https://api.qrserver.com/v1/create-qr-code/?size=440x440&margin=0&data=${encodeURIComponent(url)}" width="220" height="220" alt="QR code linking to ${esc(app.name)} on ${store.name}">
        <p>Scan with your ${store.phone}'s camera to open ${esc(app.name)} on ${store.the}.</p>
        <p class="t-small muted">${ext(url, `Or view it on ${store.the}`)}</p>
      </div>`, "sm");
  }
  function rewardsSection(status) {
    const notYet = status === "active" && !rewardsOk();
    let copy, cta;
    if (status !== "active") {
      copy = "Subscriber rewards are only available with an active Warhammer+ subscription.";
      cta = `<span class="tag">No longer available</span>`;
    } else if (notYet) {
      const u = unlock();
      copy = u.rule;
      cta = `
      <div class="rw-progress" role="group" aria-label="Rewards eligibility">
        <div class="rw-progress__bar" role="progressbar" aria-valuemin="0" aria-valuemax="${u.of}" aria-valuenow="${u.done}" aria-label="${S.plan === "annual" ? "Days since subscribing" : "Consecutive months of membership"}"><span style="width:${Math.round(u.done / u.of * 100)}%"></span></div>
        <p>${u.done ? `You've been a subscriber for <strong>${u.done} of ${u.of} ${u.unit}</strong>` : "Your subscription has just started"} · You can claim from <strong>${u.date}</strong></p>
      </div>
      ${S.plan !== "annual" && S.provider === "web" ? `<p class="rw-early"><a href="#/account/subscriptions/upgrade">Switch to annual</a> to unlock after 28 days</p>` : ""}`;
    } else if (S.rewardChoice) {
      copy = "You've claimed this year's Warhammer+ subscriber-only rewards. We'll email you when they're on their way.";
      cta = `
      <div class="rw-claimed">
        <p class="rw-claimed__h">${ico("checkCircle")} Your Year 6 rewards</p>
        <ul><li>${esc(S.rewardChoice)}</li><li>Warhammer Yearbook 2026</li></ul>
      </div>`;
    } else {
      copy = "Congratulations, you're eligible to claim this year's Warhammer+ subscriber-only rewards: the Warhammer Yearbook 2026 and your choice of miniature.";
      cta = `<button class="bw-btn bw-btn--primary" data-action="open-gift">Claim your reward</button>`;
    }
    return `
      <section aria-labelledby="rw-h" id="rewards">
        <div class="rw-hero">
          <div class="rw-hero__img"><img src="assets/rewards-year6.webp" alt="Year 6 rewards: two subscriber-only miniatures and the Warhammer Yearbook 2026" loading="lazy"></div>
          <div class="rw-hero__body">
            <p class="rw-hero__eyebrow">Year 6${notYet ? " · Not yet available" : status === "active" && S.rewardChoice ? " · Claimed" : ""}</p>
            <h2 id="rw-h" class="rw-hero__title">${status === "active" && !notYet && !S.rewardChoice ? "Claim your reward" : "Subscriber rewards"} ${pin("03")}</h2>
            <p class="rw-hero__copy">${copy}</p>
            <div class="rw-hero__cta">${cta}</div>
          </div>
        </div>
        <details class="card" style="margin-top:16px"><summary class="t-heading" style="cursor:pointer">Previous years' rewards</summary>
          <table class="table" style="margin-top:12px"><thead><tr><th scope="col">Year</th><th scope="col">Rewards</th><th scope="col" class="num">Status</th></tr></thead>
          <tbody>${REWARD_YEARS.map(([y, items]) => `<tr><td><strong>${y}</strong></td><td>${items.map(esc).join("<br>")}</td><td class="num"><span class="tag">No longer available</span></td></tr>`).join("")}</tbody></table>
        </details>
      </section>`;
  }
  function giftModal() {
    if (S.rewardChoice && rewardsOk() && subStatus() === "active") { location.hash = "#/account/subscriptions"; return; }
    if (!rewardsOk() || subStatus() !== "active") {
      openModal(`
        <div class="modal__head"><h2 class="t-title" id="m-title">Your rewards aren't ready yet</h2><button class="icon-btn" data-action="close-modal" aria-label="Close">${ico("close")}</button></div>
        <div class="modal__body"><p>${S.plan === "annual" ? "As an annual subscriber, you can claim your chosen miniature 28 days after subscribing." : "Subscriber-only miniatures and the Warhammer Yearbook unlock after 12 consecutive months of membership."} You can claim yours from ${unlock().date}.</p></div>
        <div class="modal__foot"><button class="bw-btn bw-btn--outline" data-action="close-modal">Not right now</button>${S.provider === "web" ? `<a class="bw-btn bw-btn--primary" href="#/account/subscriptions/upgrade">Switch to annual</a>` : ext(URLS.plus, "Find out more", "bw-btn bw-btn--primary")}</div>`, "sm");
      return;
    }
    openModal(`
      <div>
        <div class="modal__head"><div><p class="t-label faint">Warhammer+ subscriber-only</p><h2 class="t-title" id="m-title" style="margin-top:4px">Claim your Year 6 rewards</h2></div><button type="button" class="icon-btn" data-action="close-modal" aria-label="Close">${ico("close")}</button></div>
        <div class="modal__body stack">
          <p class="muted">Your rewards include the Warhammer Yearbook 2026 and one subscriber-only miniature. Choose your miniature – the other can be bought on Warhammer.com.</p>
          <div class="reward-pick reward-pick--two" role="radiogroup" aria-label="Subscriber-only miniature">
            ${YEAR6_OPTIONS.map((t, i) => `<label class="reward">${ph("Image 1:1")}<div class="r-foot"><input type="radio" name="gift" value="${esc(t)}" ${(S.rewardChoice ? S.rewardChoice === t : i === 0) ? "checked" : ""}>${optionText(i)}</div></label>`).join("")}
          </div>
          <div class="bw-note note-inline"><b>R1</b><span>Year 6 miniature names TBC. Live journey: /gift, reached from the site-wide "Claim your subscriber rewards" prompt.</span></div>
        </div>
        <div class="modal__foot reward-foot"><button type="button" class="bw-btn bw-btn--outline" data-action="close-modal">Cancel</button>${ext(URLS.reward, "Redeem on Warhammer.com", "bw-btn bw-btn--primary")}</div>
      </div>`, "lg");
  }
  function rewardPrompt() {
    if (!S.signedIn || !hasPlus() || subStatus() !== "active" || !rewardsOk() || S.rewardChoice || S.rewardPromptOff) return "";
    return `<aside class="reward-prompt" aria-label="Subscriber rewards">
      ${ph("Image")}
      <div><strong class="t-heading" style="display:block">Claim your subscriber rewards</strong>
        <div class="row" style="margin-top:8px;gap:4px"><button class="bw-btn bw-btn--primary bw-btn--sm" data-action="open-gift">Confirm your selection</button><button class="bw-btn bw-btn--ghost bw-btn--sm" data-action="reward-later">Not right now</button></div></div>
      <button class="icon-btn x" data-action="reward-later" aria-label="Dismiss">${ico("close", "ico--sm")}</button>
    </aside>`;
  }
  const plusBenefits = () => [
    ["tv", "Warhammer TV", "Original animations and hobby shows from the Warhammer team, with new episodes every week."],
    ["phoneApp", "Premium app access", "Search rules and build armies in Warhammer 40,000: The App and Warhammer Age of Sigmar: The App."],
    ["archive", "Warhammer Vault", "An archive of Warhammer lore, from classic books to back issues of White Dwarf."],
    ["gift", "Subscriber-only rewards", "Exclusive miniatures and a Warhammer Yearbook, with free shipping."],
    ["ticket", "Save on merch", "A 15% discount code for Merch.Warhammer.com every month. Terms and conditions apply."],
    ["sparkle", "Giveaways and offers", "Subscriber-only competitions, plus exclusive discounts from our licensed partners."]
  ];
  function subsSell() {
    return accountPage({
      active: "subscriptions", crumbs: [["My Subscriptions"]], title: "My Subscriptions", hideHead: true,
      body: `<div class="stack-lg">
      <section class="card tile--feature tile" style="padding:0">
        <div class="tile__body"><span class="tag">Warhammer+ ${pin("01")}</span><h2 class="t-title">More Warhammer. More often.</h2>
          <p>Watch exclusive animated series and hobby shows, read decades of rules and magazines, build armies with the full rules in the apps, and get subscriber-only miniatures.</p>
          <div class="row" style="margin-top:8px"><a class="bw-btn bw-btn--primary" href="#/account/subscriptions/subscribe">Subscribe to Warhammer+</a><a class="bw-btn bw-btn--ghost" href="#/account/redeem">I have a gift voucher</a></div></div>
        ${ph("Image · Warhammer+ hero")}
      </section>
      <section aria-labelledby="pr-h"><h2 id="pr-h" class="t-heading" style="margin-bottom:16px">Choose how you pay</h2>
        <div class="grid grid-2">
          <div class="card plan-card">
            <p class="rw-hero__eyebrow plan-card__label plan-card__label--empty" aria-hidden="true">&nbsp;</p>
            <h3 class="plan-card__name">Monthly plan</h3>
            <p class="plan-card__price">£6.99 <span>/ month</span></p>
            <p class="plan-card__note">Billed monthly · Cancel any time</p>
            <ul class="plan-card__list"><li>${ico("check", "ico--sm")}<span>Everything in Warhammer+</span></li><li>${ico("check", "ico--sm")}<span>Claim your subscriber-only miniature after <strong>12 consecutive months</strong></span></li></ul>
            <a class="bw-btn bw-btn--outline" href="#/account/subscriptions/subscribe?plan=monthly">Subscribe monthly</a>
          </div>
          <div class="card plan-card plan-card--best">
            <p class="rw-hero__eyebrow plan-card__label">Most popular · Best value</p>
            <h3 class="plan-card__name">Annual plan</h3>
            <p class="plan-card__price">£61.99 <span>/ year</span></p>
            <p class="plan-card__note">Equivalent to £5.17 a month. <strong>Save £21.89 a year</strong></p>
            <ul class="plan-card__list"><li>${ico("check", "ico--sm")}<span>Everything in Warhammer+</span></li><li>${ico("check", "ico--sm")}<span>Claim your subscriber-only miniature after just <strong>28 days</strong></span></li></ul>
            <a class="bw-btn bw-btn--primary" href="#/account/subscriptions/subscribe?plan=annual">Subscribe annually</a>
          </div>
        </div>
      </section>
      <section aria-labelledby="b-h"><h2 id="b-h" class="t-heading" style="margin-bottom:16px">What's included ${pin("02")}</h2>
        <div class="grid grid-3 benefits">${plusBenefits().map(([i, t, d]) => `<div class="benefit card"><span class="ico-box">${ico(i)}</span><div><h3 class="t-heading">${t}</h3><p>${d}</p></div></div>`).join("")}</div>
        <div class="row inc-acts" style="margin-top:24px"><a class="bw-btn bw-btn--primary" href="#/account/subscriptions/subscribe">Subscribe to Warhammer+</a>${ext(URLS.plus, "Learn more about Warhammer+", "bw-btn bw-btn--outline")}</div></section>
      ${notes([["01", "Not subscribed. Sells the benefits; the subscribe CTAs go to the first-time subscribe page."], ["02", "Benefit copy and pricing are placeholders. Pricing may need to be localised per region."]])}</div>`
    });
  }
  // Card helpers. Any made-up number of the right length is accepted, so nobody needs to use a real card.
  const digits = v => v.replace(/\D/g, "");
  const cardBrand = n => /^4/.test(n) ? "Visa" : /^(5[1-5]|2[2-7])/.test(n) ? "Mastercard" : /^3[47]/.test(n) ? "American Express" : "";
  const fmtCard = v => { const n = digits(v), ax = cardBrand(n) === "American Express"; return (ax ? [n.slice(0, 4), n.slice(4, 10), n.slice(10, 15)] : n.slice(0, 16).match(/.{1,4}/g) || []).filter(Boolean).join(" "); };
  const fmtExp = v => { let n = digits(v); if (/^[2-9]/.test(n)) n = "0" + n; if (n.length === 6) n = n.slice(0, 2) + n.slice(4); n = n.slice(0, 4); return n.length > 2 ? n.slice(0, 2) + "/" + n.slice(2) : n; };
  function showBrand() { $("#pc-brand").textContent = cardBrand(digits($("#pc-num").value)); }
  function formatInput(el, fmt) { // keeps the cursor in place when editing mid-number
    const before = digits(el.value.slice(0, el.selectionStart)).length, atEnd = el.selectionStart === el.value.length;
    el.value = fmt(el.value);
    if (atEnd) return;
    let pos = 0, seen = 0;
    while (seen < before && pos < el.value.length) if (/\d/.test(el.value[pos++])) seen++;
    el.setSelectionRange(pos, pos);
  }
  // Back to My Subscriptions, with the confirmation at the top
  function paymentUpdated() {
    const msg = subStatus() === "cancelled" ? "We've saved your new payment method." : `We'll use your ${payLabel()} ${S.pay.brand === "PayPal" ? "account " : ""}from your next payment on ${nextBilling()}.`;
    flash = { type: "success", title: "Payment details updated", msg: `<span>${msg}</span>`, inline: true };
    location.hash = "#/account/subscriptions";
  }
  // Shared by Payment details and the subscribe page
  function cardFields() {
    return `<div class="fields pay-fields">
              <div class="span-2 pay-num">${field("pc-num", "Card number", "", { ac: "off", req: true, num: true, ph: "0000 0000 0000 0000" })}<span class="pay-num__brand" id="pc-brand" aria-live="polite"></span></div>
              ${field("pc-exp", "Expiry date", "", { ac: "off", req: true, num: true, ph: "MM/YY" })}
              ${field("pc-cvv", "Security code", "", { ac: "off", req: true, num: true, ph: "CVV" })}
              ${field("pc-name", "Name on card", "", { span: true, ac: "off", req: true })}
            </div>`;
  }
  function billingFields(hideLegend) {
    const saved = S.addresses.slice().sort((x, y) => !!y.def - !!x.def); // default first, and selected
    return `<fieldset class="pay-bill"><legend class="${hideLegend ? "sr-only" : "pay-addr__h"}">Billing address</legend>
              ${saved.map((a, i) => `<label class="pay-opt"><input type="radio" name="pay-bill" value="${a.id}" ${i ? "" : "checked"}><span>${a.def ? '<span class="pay-opt__label">Default address</span>' : ""}<strong>${esc(a.name)}</strong><span class="pay-opt__addr">${[a.line1, a.line2, a.city, a.county, a.postcode, a.country].filter(Boolean).map(esc).join(", ")}</span></span></label>`).join("")}
              ${saved.length ? `<label class="pay-opt"><input type="radio" name="pay-bill" value="new"><span><strong>Add a new address</strong></span></label>` : ""}
              <div id="pay-addr" class="pay-addr" ${saved.length ? "hidden" : ""}><div class="fields">${addressFields({ country: "United Kingdom" })}
                <label class="check span-2"><input type="checkbox" id="pay-save" checked> Save to my addresses</label></div></div>
            </fieldset>`;
  }
  const val = id => $("#" + id).value.trim();
  function cardErrors() {
    const num = digits(val("pc-num")), ax = cardBrand(num) === "American Express", exp = val("pc-exp"), [mm, yy] = exp.split("/");
    const expOk = /^\d\d\/\d\d$/.test(exp) && +mm >= 1 && +mm <= 12, past = expOk && new Date(2000 + +yy, +mm, 1) <= new Date();
    return {
      "pc-num": !num ? "Enter your card number." : num.length === (ax ? 15 : 16) ? "" : "Check your card number. It looks too short.",
      "pc-exp": !exp ? "Enter the expiry date." : !expOk ? "Enter the date as MM/YY." : past ? "This card has expired." : "",
      "pc-cvv": digits(val("pc-cvv")).length === (ax ? 4 : 3) ? "" : `Enter the ${ax ? 4 : 3}-digit code.`,
      "pc-name": val("pc-name") ? "" : "Enter the name on your card."
    };
  }
  const billingErrors = () => $("#pay-addr").hidden ? {} : {
    "ad-name": val("ad-name") ? "" : "Enter your full name.", "ad-line1": val("ad-line1") ? "" : "Enter the first line of your address.",
    "ad-city": val("ad-city") ? "" : "Enter a town or city.", "ad-postcode": val("ad-postcode") ? "" : "Enter a postcode."
  };
  const readCard = () => { const num = digits(val("pc-num")), [mm, yy] = val("pc-exp").split("/"); return { brand: cardBrand(num) || "Card", last4: num.slice(-4), exp: `${mm}/20${yy}` }; };
  const readNewAddress = () => $("#pay-addr").hidden || !$("#pay-save").checked ? null
    : { id: Date.now(), name: val("ad-name"), line1: val("ad-line1"), line2: val("ad-line2"), city: val("ad-city"), county: val("ad-county"), postcode: val("ad-postcode").toUpperCase(), country: $("#ad-country").value, def: !S.addresses.length };
  const showErrors = errs => { Object.entries(errs).forEach(([id, msg]) => setErr(id, msg)); };

  /* First-time subscribe page. Starts with nothing filled in; every "subscribe" prompt links here. */
  const SUB_PLANS = {
    monthly: { price: 6.99, per: "month", renews: "20 January 2027", date: "2026-12-20", every: "every month", reward: "On the monthly plan, you can claim your rewards after <strong>12 consecutive months</strong>. We'll email you as soon as you become eligible so you can place your order." },
    annual: { price: 61.99, per: "year", renews: "18 December 2027", date: "2026-12-18", every: "every year", reward: "On the annual plan, you can claim your rewards just <strong>28 days</strong> after subscribing. We'll email you as soon as you become eligible so you can place your order." }
  };
  // Gift voucher and promo code box, shared by the subscribe and switch to annual pages
  const CODE_TITLE = 'Gift voucher or promo code <span class="muted" style="font-weight:400">(optional)</span>';
  const codeBox = () => `<div class="bw-field sub-code">
            <label for="sub-code">Enter your code</label>
            <div class="row"><input class="bw-input" id="sub-code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="XXXXXXXX" aria-describedby="sub-code-err"><button type="button" class="bw-btn bw-btn--outline" id="sub-code-btn" data-action="apply-sub-code">Apply</button></div>
            <small class="bw-field__error" id="sub-code-err" role="alert" hidden></small>
            <p id="sub-code-ok" class="sub-code__ok" role="status" hidden></p>
            <small class="demo-codes" id="sub-code-demo">Prototype, tap to fill: ${demoCodes("sub-code", ["WHPLUSGIFT", "PROMO10"])} work · ${demoCodes("sub-code", ["USED1234", "EXPIRED01"])} show errors</small></div>`;
  const codeForm = () => $("#sub-code").closest("form");
  // Year 6 rewards summary, shared by the subscribe and switch to annual pages
  const rewardBlock = text => `<div class="sub-reward"><img src="assets/rewards-year6.webp" alt="Year 6 rewards: two subscriber-only miniatures and the Warhammer Yearbook 2026"><div><h3>Includes Year 6 subscriber rewards</h3><p>The Warhammer Yearbook 2026 and your choice of subscriber-only miniature. <span id="sub-reward">${text}</span></p></div></div>`;
  function subsSubscribe(q) {
    if (S.subscribed && !S.lapsed) {
      if (!ui.subDone) return subscriptions();
      const p = SUB_PLANS[S.plan];
      return accountPage({
        active: "subscriptions", crumbs: [["My Subscriptions", "#/account/subscriptions"], ["Subscribe"]], title: "You're subscribed",
        body: `<div class="card success-hero" role="status"><span class="tick">${ico("check", "ico--lg")}</span><h2 class="t-title">Welcome to Warhammer+</h2>
          <p>${ui.subDone.code === "gift" ? "Your gift voucher covers your first 12 months, so there's nothing to pay today." : `We've taken a payment of ${money(ui.subDone.paid)} from your ${esc(S.pay.brand === "PayPal" ? "PayPal account" : payLabel())}.`}</p>
          <p>Your ${S.plan} subscription will renew on ${p.renews}.</p>
          <p>${ui.subDone.code === "gift" ? "A confirmation" : "A receipt"} is on its way to ${esc(maskEmail(S.user.email))}.</p>
          <div class="row"><a class="bw-btn bw-btn--primary" href="#/account/subscriptions">View my subscription</a></div></div>`
      });
    }
    const plan = q.get("plan") === "monthly" ? "monthly" : "annual";
    const step = (n, h, body, intro) => `<section class="card step"><span class="step__n" aria-hidden="true">${n}</span><div class="step__body"><h2 class="t-heading">${h}</h2>${intro ? `<p class="muted t-small" style="margin-top:4px">${intro}</p>` : ""}<div class="sub-step">${body}</div></div></section>`;
    const planOpt = (id, name, note, label) => `<label class="pay-opt sub-plan"><input type="radio" name="sub-plan" value="${id}" ${id === plan ? "checked" : ""}><span><span class="sub-plan__top"><strong>${name}</strong>${label ? `<span class="rw-hero__eyebrow sub-plan__label">${label}</span>` : ""}</span><span class="sub-plan__price">${money(SUB_PLANS[id].price)} <small>/ ${SUB_PLANS[id].per}</small></span><span class="pay-opt__addr">${note}</span></span></label>`;
    return accountPage({
      active: "subscriptions", crumbs: [["My Subscriptions", "#/account/subscriptions"], ["Subscribe"]], title: "Subscribe to Warhammer+", intro: "More Warhammer. More often.",
      body: `<form data-form="subscribe" class="stack-lg" style="max-width:820px" novalidate>
        ${step(1, "Choose your plan", `<div class="sub-plans" role="radiogroup" aria-label="Plan">${planOpt("monthly", "Monthly plan", "Billed monthly · Cancel any time")}${planOpt("annual", "Annual plan", "Equivalent to £5.17 a month<br>Save £21.89 a year", "Best value")}</div>
          ${rewardBlock(SUB_PLANS[plan].reward)}`)}
        ${step(2, CODE_TITLE, codeBox())}
        ${step(3, "Payment", `<p id="sub-later" class="muted t-small" style="margin:0 0 16px" hidden>Nothing to pay today. We'll only use this when your subscription renews on ${SUB_PLANS.annual.renews}.</p><div class="sub-pay" role="radiogroup" aria-label="Payment method">
            <label class="pay-opt"><input type="radio" name="sub-pay" value="card" checked><span><strong>Credit or debit card</strong></span></label>
            <label class="pay-opt"><input type="radio" name="sub-pay" value="paypal"><span><strong>PayPal</strong></span></label></div>
          <div id="sub-card" class="sub-card">${cardFields()}</div>
          <p id="sub-paypal" class="muted t-small sub-card" hidden>You'll be asked to confirm with PayPal after you subscribe.</p>`, "Your payment details are handled securely by our payment provider.")}
        ${step(4, "Billing address", billingFields(true))}
        ${step(5, "Summary", `<div id="sub-summary" aria-live="polite">${subSummary(plan)}</div>
          <label class="check"><input type="checkbox" id="up-terms" aria-describedby="up-terms-err"> <span>I have read and agree to the ${ext(URLS.terms, "terms and conditions")}</span></label>
          <small class="bw-field__error" id="up-terms-err" hidden style="margin-top:6px">${ico("alert", "ico--sm")}Please agree to the terms and conditions to continue.</small>
          <div class="row" style="margin-top:24px"><button class="bw-btn bw-btn--primary" type="submit" id="sub-btn">Subscribe and pay ${money(SUB_PLANS[plan].price)}</button><a class="bw-btn bw-btn--outline" href="#/account/subscriptions">Cancel</a></div>`)}
      </form>`
    });
  }
  // code: "gift" (12 months, annual plan only), "promo" (10% off) or nothing
  const subDue = (plan, code) => code === "gift" ? 0 : Math.round(SUB_PLANS[plan].price * (code === "promo" ? 90 : 100)) / 100;
  const subBtn = (plan, code) => code === "gift" ? "Subscribe" : `Subscribe and pay ${money(subDue(plan, code))}`;
  function subSummary(plan, code) {
    const p = SUB_PLANS[plan];
    return `<dl class="kv" style="margin:0 0 16px"><dt>Plan</dt><dd>${PLANS[plan].name}</dd>${code === "gift" ? "<dt>Gift voucher</dt><dd>12 months of Warhammer+</dd>" : code ? "<dt>Promo code</dt><dd>10% off your first payment</dd>" : ""}<dt>Due today</dt><dd><strong>${money(subDue(plan, code))}</strong></dd><dt>Renews</dt><dd>${p.renews}, then automatically ${p.every} at ${money(p.price)}</dd></dl>`;
  }
  function setSubCode(code) {
    const f = codeForm(), ok = $("#sub-code-ok");
    if (code) f.dataset.code = code; else delete f.dataset.code;
    setErr("sub-code", "");
    $("#sub-code").readOnly = !!code; $("#sub-code-btn").textContent = code ? "Remove" : "Apply"; $("#sub-code-demo").hidden = !!code;
    ok.hidden = !code;
    ok.innerHTML = ico("checkCircle", "ico--sm") + (code === "gift" ? "Gift voucher applied: 12 months of Warhammer+ on the annual plan." : "Promo code applied: 10% off your first payment.");
    if (f.dataset.form === "subscribe") updateSubscribe(); else updateTotals("annual", code);
  }
  function updateSubscribe() { // in place, so nothing already typed is lost
    const f = $("form[data-form=subscribe]"), plan = f.querySelector("[name=sub-plan]:checked").value, card = f.querySelector("[name=sub-pay]:checked").value === "card", code = f.dataset.code;
    $("#sub-reward").innerHTML = SUB_PLANS[plan].reward;
    $("#sub-card").hidden = !card; $("#sub-paypal").hidden = card;
    updateTotals(plan, code);
  }
  function updateTotals(plan, code) {
    $("#sub-summary").innerHTML = subSummary(plan, code);
    $("#sub-later").hidden = code !== "gift";
    $("#sub-btn").textContent = code === "gift" && $("form[data-form=upgrade]") ? "Switch to annual" : subBtn(plan, code);
  }
  function subsPayment() {
    if (!S.subscribed) return subsSell();
    if (S.provider !== "web" || S.lapsed) return subscriptions();
    const paypal = S.pay.brand === "PayPal";
    const logo = { Visa: "VISA", Mastercard: "MC", "American Express": "AMEX", PayPal: "PP" }[S.pay.brand] || "CARD";
    return accountPage({
      active: "subscriptions", crumbs: [["My Subscriptions", "#/account/subscriptions"], ["Payment details"]], title: "Payment details",
      intro: "The card or PayPal account we'll use for your Warhammer+ payments.",
      body: `<div class="stack-lg" style="max-width:760px">
        <section class="card"><div class="card__head"><div><h2 class="t-heading">Current payment method ${pin("01")}</h2></div></div>
          <div class="row">${ph(logo, "width:56px;height:36px;padding:0;align-items:center;justify-content:center")}<div><strong>${esc(payLabel())}</strong><p class="t-small muted">${paypal ? esc(maskEmail(S.user.email)) : `Expires ${esc(S.pay.exp)}`}</p></div></div></section>
        <section class="card"><div class="card__head"><div><h2 class="t-heading">Replace with a new card</h2><p>Your card details are handled securely by our payment provider.</p></div></div>
          <form data-form="payment" class="stack" novalidate>
            ${cardFields()}
            ${billingFields()}
            <div class="row"><button class="bw-btn bw-btn--primary" type="submit">Use this card</button></div>
          </form>
          ${paypal ? "" : `<div class="or">or</div>
          <button class="bw-btn paypal" data-action="paypal">Pay with PayPal</button>`}
        </section>
        <a class="bw-btn bw-btn--outline" style="align-self:flex-start" href="#/account/subscriptions">${ico("chevLeft", "ico--sm")}Back to My Subscriptions</a>
        ${notes([["01", "Today this screen can error (“Nurglings in the system”). Error state still needs designing. Card fields are hosted by the payment provider."]])}
      </div>`
    });
  }
  function subsHistory() {
    if (!S.subscribed) return subsSell();
    if (S.provider !== "web" || S.lapsed) return subscriptions();
    return accountPage({
      active: "subscriptions", crumbs: [["My Subscriptions", "#/account/subscriptions"], ["Payment history"]], title: "Payment history",
      intro: "Your Warhammer+ payments over the last 12 months.",
      body: `<section class="card" style="padding:8px 16px">
        <table class="table"><caption class="sr-only">Warhammer+ payments</caption>
          <thead><tr><th scope="col">Date</th><th scope="col">Description</th><th scope="col">Status</th><th scope="col" class="num">Total</th></tr></thead>
          <tbody>${S.payments.map(p => `<tr><td>${fmtDate(p.date)}</td><td>${esc(p.desc)}</td><td>${p.status === "Paid" ? '<span class="tag tag--success">Paid</span>' : `<span class="tag">${esc(p.status)}</span>`}</td><td class="num"><strong>${money(p.amount)}</strong></td></tr>`).join("")}</tbody>
        </table></section>
        <div class="row" style="margin-top:24px"><a class="bw-btn bw-btn--outline" href="#/account/subscriptions">${ico("chevLeft", "ico--sm")}Back to My Subscriptions</a></div>
        ${notes([["01", "Open question: do we offer invoice / receipt downloads here?"]])}`
    });
  }
  function subsCancel() {
    if (!S.subscribed) return subsSell();
    if (S.provider !== "web" || S.lapsed) return subscriptions();
    if (ui.cancelDone) {
      return accountPage({
        active: "subscriptions", crumbs: [["My Subscriptions", "#/account/subscriptions"], ["Cancel subscription"]], title: "Subscription cancelled",
        body: `<div class="card success-hero" role="status"><span class="tick">${ico("check", "ico--lg")}</span><h2 class="t-title">We're sorry to see you go</h2>
          <p>Your Warhammer+ subscription has been cancelled. You'll keep full access until ${nextBilling()} and won't be charged again. We've emailed a confirmation to ${esc(maskEmail(S.user.email))}.</p>
          <div class="row"><a class="bw-btn bw-btn--primary" href="#/account/subscriptions">Back to My Subscriptions</a><a class="bw-btn bw-btn--ghost" href="#/">Go to My Account</a></div></div>`
      });
    }
    return accountPage({
      active: "subscriptions", crumbs: [["My Subscriptions", "#/account/subscriptions"], ["Cancel subscription"]], title: "Cancel your subscription?",
      intro: "Before you go, here's what you'll lose when your current period ends.",
      body: `<div class="card" style="max-width:760px">
        <ul class="lose-list">
          ${[["gift", "Ability to claim your Year 6 subscriber rewards"], ["tv", "Access to Warhammer TV, animated series and hobby shows"], ["archive", "Access to the Warhammer Vault digital archive"], ["phoneApp", "Full rules in Warhammer 40,000: The App and Age of Sigmar: The App"]].map(([i, t]) => `<li>${ico(i)}<span>${t}</span></li>`).join("")}
        </ul>
        <div class="alert alert--info" style="margin-top:24px">${ico("info")}<div>If you cancel, you'll keep access until <strong style="display:inline">${nextBilling()}</strong> and won't be charged again.</div></div>
        <div class="card__foot" style="justify-content:space-between">
          <button class="bw-btn bw-btn--danger" data-action="confirm-cancel">Cancel my subscription</button>
          <a class="bw-btn bw-btn--primary" href="#/account/subscriptions">Keep my subscription</a>
        </div>
        ${notes([["01", "Retention step mirrors the current flow. 'Keep' is the primary action; cancel is clearly labelled, not hidden."]])}
      </div>`
    });
  }
  function subsUpgrade() {
    if (!S.subscribed) return subsSell();
    if (S.provider !== "web" || S.lapsed) return subscriptions();
    if (ui.upgradeDone || S.plan === "annual") {
      const done = ui.upgradeDone || { paid: SUB_PLANS.annual.price };
      return accountPage({
        active: "subscriptions", crumbs: [["My Subscriptions", "#/account/subscriptions"], ["Switch to annual"]], title: "You're on Warhammer+ Annual",
        body: `<div class="card success-hero" role="status"><span class="tick">${ico("check", "ico--lg")}</span><h2 class="t-title">Welcome to Warhammer+ Annual</h2>
          <p>Your subscription has been upgraded. ${done.code === "gift" ? "Your gift voucher covers your first 12 months, so there's nothing to pay today." : `We've taken a payment of ${money(done.paid)}.`}</p>
          <p>Your annual subscription will renew on 18 December 2027.</p>
          <p>${done.code === "gift" ? "A confirmation" : "A receipt"} is on its way to ${esc(maskEmail(S.user.email))}.</p>
          <div class="row"><a class="bw-btn bw-btn--primary" href="#/account/subscriptions">View my subscription</a></div></div>`
      });
    }
    return accountPage({
      active: "subscriptions", crumbs: [["My Subscriptions", "#/account/subscriptions"], ["Switch to annual"]], title: "Switch to Warhammer+ Annual",
      intro: "12 months for the price of 9, plus your choice of subscriber-only miniature.",
      body: `<form data-form="upgrade" class="stack-lg" style="max-width:820px" novalidate>
        <section class="card"><div class="compare">
          <div class="row"><div><p class="t-label faint">Current</p><strong>${PLANS[S.plan].name}</strong><p class="t-small muted">${PLANS[S.plan].price}</p></div></div>
          ${ico("arrowRight")}
          <div class="row"><div><p class="t-label faint">New</p><strong>Warhammer+ Annual</strong><p class="t-small muted">£61.99 a year</p></div></div>
        </div>
          ${rewardBlock(SUB_PLANS.annual.reward.replace("after subscribing", "after switching"))}</section>

        <section class="card step"><span class="step__n">1</span><div class="step__body"><h2 class="t-heading">${CODE_TITLE}</h2><div class="sub-step">${codeBox()}</div></div></section>

        <section class="card step"><span class="step__n">2</span><div class="step__body">
          <h2 class="t-heading">Payment</h2>
          <p id="sub-later" class="muted t-small" style="margin:8px 0 0" hidden>Nothing to pay today. We'll only use this when your subscription renews on ${SUB_PLANS.annual.renews}.</p>
          <div class="stack" style="margin-top:12px">
            <label class="check"><input type="radio" name="pay" checked> <span>${ico("card", "ico--sm")} ${esc(payLabel())}</span></label>
            <label class="check"><input type="radio" name="pay"> <span>Use a different card or PayPal</span></label>
          </div></div></section>

        <section class="card step"><span class="step__n">3</span><div class="step__body">
          <h2 class="t-heading">Billing address</h2>
          <div class="sub-step">${billingFields(true)}</div></div></section>

        <section class="card step"><span class="step__n">4</span><div class="step__body">
          <h2 class="t-heading">Summary</h2>
          <div id="sub-summary" aria-live="polite" style="margin-top:12px">${subSummary("annual")}</div>
          <label class="check"><input type="checkbox" id="up-terms"> <span>I have read and agree to the ${ext(URLS.terms, "terms and conditions")}</span></label>
          <small class="bw-field__error" id="up-terms-err" hidden style="margin-top:6px">${ico("alert", "ico--sm")}Please agree to the terms and conditions to continue.</small>
          <div class="row" style="margin-top:24px"><button class="bw-btn bw-btn--primary" type="submit" id="sub-btn">${subBtn("annual")}</button><a class="bw-btn bw-btn--outline" href="#/account/subscriptions">Cancel</a></div>
        </div></section>
        ${notes([["01", "Ordered as numbered steps. The miniature is chosen when claiming the reward, not here. Uses saved address and payment by default so the form is much shorter."]])}
      </form>`
    });
  }

  function notFound() {
    return accountPage({ active: "", crumbs: [["Page not found"]], title: "Page not found", body: `<p>That page doesn't exist. <a href="#/">Go to My Account</a></p>` });
  }

  /* ---------------- Modals ---------------- */
  let lastFocus = null;
  // Stop the page scrolling behind a modal. Hiding the scrollbar widens the page, so reserve its width (--sbw) to avoid a sideways shift.
  function lockScroll(on) {
    const root = document.documentElement, locked = root.classList.contains("is-locked");
    if (on === locked) return;
    if (on) root.style.setProperty("--sbw", (window.innerWidth - root.clientWidth) + "px");
    root.classList.toggle("is-locked", on);
    if (!on) root.style.removeProperty("--sbw");
  }
  function openModal(html, size = "") {
    closeModal(true);
    lastFocus = document.activeElement;
    const root = document.createElement("div");
    root.className = "modal"; root.id = "modal";
    root.innerHTML = `<div class="modal__dlg ${size ? "modal__dlg--" + size : ""}" role="dialog" aria-modal="true" aria-labelledby="m-title">${html}</div>`;
    document.body.appendChild(root);
    lockScroll(true);
    const f = root.querySelector("input:not([type=hidden]),select,button:not(.icon-btn),textarea") || root.querySelector("button");
    f && f.focus();
  }
  function closeModal(silent) {
    const m = $("#modal"); if (!m) return;
    m.remove(); lockScroll(false);
    if (!silent && lastFocus && document.body.contains(lastFocus)) lastFocus.focus();
  }
  function langModal() {
    openModal(`
      <div class="modal__head"><div><h2 class="t-title" id="m-title">Please select your country</h2><p class="muted t-small" style="margin-top:4px">This sets your language, currency and the stores we show you.</p></div><button class="icon-btn" data-action="close-modal" aria-label="Close">${ico("close")}</button></div>
      <div class="modal__body"><ul class="locales locales--list">${localeItems()}</ul></div>`, "lg");
  }
  function cookieModal() {
    const c = S.cookies;
    const row = (k, t, d, always) => `<details class="consent__row"><summary>${ico("chevRight", "ico--sm chev")}<span>${t}</span>
      <span class="sw">${always ? '<span class="tag tag--accent">Always active</span>' : `<label class="switch" onclick="event.stopPropagation()"><input type="checkbox" data-cookie="${k}" ${c[k] ? "checked" : ""} aria-label="${t}"><span></span></label>`}</span></summary><p>${d}</p></details>`;
    openModal(`
      <div class="modal__head"><div><p class="t-label faint">Cookie preferences</p><h2 class="t-title" id="m-title" style="margin-top:4px">Your privacy</h2></div><button class="icon-btn" data-action="close-modal" aria-label="Close">${ico("close")}</button></div>
      <div class="modal__body stack">
        <p class="muted t-small">Cookies are small files that websites store on your browser. They remember your device and preferences so the site works the way you expect. Choose which types you allow below. Blocking some cookies may change how the site works for you. ${ext(URLS.cookie, "Read our Cookie Notice")}</p>
        <h3 class="t-heading">Manage consent preferences</h3>
        <div class="consent">
          ${row("nec", "Strictly necessary cookies", "Needed for the site to work, for example keeping you signed in. They can't be switched off.", true)}
          ${row("perf", "Performance cookies", "Help us understand how the site is used so we can improve it. The information is aggregated and anonymous.")}
          ${row("func", "Functional cookies", "Remember your choices, such as your region and language, to give you a more personal experience.")}
          ${row("target", "Targeting cookies", "Set by our advertising partners to show you relevant Warhammer adverts on other sites.")}
        </div>
      </div>
      <div class="modal__foot"><button class="bw-btn bw-btn--outline" data-action="cookies-reject">Reject all</button><button class="bw-btn bw-btn--primary" data-action="cookies-save">Save settings</button></div>`);
  }
  function addrMsg(title) { const b = $("#ad-msg"); if (b) b.innerHTML = `<div style="margin-bottom:16px">${alertBox("success", title, "", true)}</div>`; }
  function deleteModal() {
    openModal(`
      <form data-form="delete" novalidate>
        <div class="modal__head"><div><h2 class="t-title" id="m-title">Delete your account?</h2></div><button type="button" class="icon-btn" data-action="close-modal" aria-label="Close">${ico("close")}</button></div>
        <div class="modal__body stack">
          <p>This will permanently delete the Warhammer account for <strong>${esc(S.user.email)}</strong>. This can't be undone.</p>
          <ul class="lose-list">
            <li>${ico("book")}<span>You'll lose access to the ${S.owned.length} digital books in your library.</span></li>
            ${S.subscribed && subStatus() === "active" ? `<li>${ico("star")}<span>Your Warhammer+ subscription will be cancelled and any remaining time lost.</span></li>` : ""}
            <li>${ico("phoneApp")}<span>You'll be signed out of all Warhammer apps and sites.</span></li>
            <li>${ico("box")}<span>Order records we must keep by law will be retained as set out in our Privacy Policy.</span></li>
          </ul>
          <label class="check"><input type="checkbox" id="del-ok"> I understand that deleting my account is permanent.</label>
          <small class="bw-field__error" id="del-err" hidden>${ico("alert", "ico--sm")}Please confirm you understand before deleting your account.</small>
        </div>
        <div class="modal__foot"><button type="button" class="bw-btn bw-btn--outline" data-action="close-modal">Keep my account</button><button class="bw-btn bw-btn--danger-fill" type="submit">Delete account</button></div>
      </form>`, "sm");
  }
  function voucherModal() {
    openModal(`
      <form data-form="voucher" novalidate>
        <div class="modal__head"><div><h2 class="t-title" id="m-title">Redeem a gift voucher or promo code</h2><p class="muted t-small" style="margin-top:4px">We'll apply it to your Warhammer+ subscription.</p></div><button type="button" class="icon-btn" data-action="close-modal" aria-label="Close">${ico("close")}</button></div>
        <div class="modal__body"><div id="v-msg"></div>
          <div class="bw-field"><label for="v-code">Your code</label><div class="redeem-box"><input class="bw-input" id="v-code" autocomplete="off" placeholder="XXXXXXXX"><button class="bw-btn bw-btn--primary" type="submit">Apply code</button></div>
          <small class="bw-field__error" id="v-err" hidden></small><small class="demo-codes">Prototype, tap to fill: ${demoCodes("v-code", ["WHPLUSGIFT", "PROMO10", "MAXED10", "ERROR500"])}</small></div></div>
      </form>`);
  }
  function confirmModal({ title, body, confirm, danger, onConfirm }) {
    openModal(`
      <div class="modal__head"><h2 class="t-title" id="m-title">${title}</h2><button class="icon-btn" data-action="close-modal" aria-label="Close">${ico("close")}</button></div>
      <div class="modal__body"><p>${body}</p></div>
      <div class="modal__foot"><button class="bw-btn bw-btn--outline" data-action="close-modal">Cancel</button><button class="bw-btn ${danger ? "bw-btn--danger-fill" : "bw-btn--primary"}" id="m-confirm">${confirm}</button></div>`, "sm");
    $("#m-confirm").addEventListener("click", () => { closeModal(); onConfirm(); });
  }

  /* ---------------- Toast ---------------- */
  function toast(msg, type = "success") {
    let t = $("#toasts");
    if (!t) { t = document.createElement("div"); t.id = "toasts"; t.className = "toasts"; t.setAttribute("aria-live", "polite"); document.body.appendChild(t); }
    const el = document.createElement("div");
    el.className = "toast" + (type === "error" ? " toast--error" : "");
    el.innerHTML = ico(type === "error" ? "alert" : "checkCircle") + `<span>${msg}</span>`;
    t.appendChild(el);
    setTimeout(() => el.remove(), 4200);
  }

  /* ---------------- Prototype control panel ---------------- */
  // Team notes are hidden for now. Set to true to bring back the Show / Hide option; the notes themselves are untouched.
  const TEAM_NOTES_OPTION = false;
  function protoPanel() {
    let p = $("#proto");
    const open = p && !$("#proto-panel").hidden;
    if (!p) { p = document.createElement("div"); p.id = "proto"; p.className = "proto"; document.body.appendChild(p); }
    const cur = key => key === "status" ? subStatus() : key === "library" ? (S.owned.length ? "books" : "empty") : key === "rewards" ? (S.rewards === "notyet" ? "notyet" : S.rewardChoice ? "claimed" : "eligible") : String(S[key]);
    const seg = (key, opts) => `<span class="proto__seg">${opts.map(([v, l]) => `<button data-action="proto-set" data-key="${key}" data-v="${v}" aria-pressed="${cur(key) === String(v)}">${l}</button>`).join("")}</span>`;
    p.innerHTML = `
      <button class="proto__btn" data-action="proto-toggle" aria-expanded="${open}" aria-controls="proto-panel" aria-label="Prototype settings" title="Prototype settings">${ico("cog")}</button>
      <div class="proto__panel" id="proto-panel" ${open ? "" : "hidden"}>
        <h3>State</h3>
        <div class="proto__row"><span>Customer</span>${seg("signedIn", [[false, "Signed out"], [true, "Signed in"]])}</div>
        <div class="proto__row"><span>Warhammer+</span>${seg("subscribed", [[true, "Subscriber"], [false, "None"]])}</div>
        <div class="proto__row"><span>Plan</span>${seg("plan", [["monthly", "Monthly"], ["annual", "Annual"]])}</div>
        <div class="proto__row"><span>Rewards</span>${seg("rewards", [["notyet", "Not yet"], ["eligible", "Eligible"], ["claimed", "Claimed"]])}</div>
        <div class="proto__row"><span>Status</span>${seg("status", [["active", "Active"], ["cancelled", "Cancelled"], ["lapsed", "Expired"]])}</div>
        <div class="proto__row"><span>Library</span>${seg("library", [["empty", "Empty"], ["books", "Has books"]])}</div>
        <div class="proto__row"><span>Device</span>${seg("device", [["auto", "Auto"], ["ios", "iPhone"], ["android", "Android"], ["desktop", "Desktop"]])}</div>
        ${TEAM_NOTES_OPTION ? `<div class="proto__row"><span>Team notes</span>${seg("notes", [[true, "Show"], [false, "Hide"]])}</div>` : ""}
        <h3>Jump to</h3>
        <div class="proto__links">
          <a href="#/">Hub (current state)</a><a href="#/sign-in">Single sign-on</a><a href="#/account/details">My Details</a>
          <a href="#/account/subscriptions">My Subscriptions</a><a href="#/account/subscriptions/subscribe" data-action="proto-subscribe">· Subscribe (first time)</a><a href="#/account/subscriptions/upgrade">· Switch to annual</a><a href="#/account/subscriptions/payment">· Payment details</a>
          <a href="#/account/subscriptions/history">· Payment history</a><a href="#/account/subscriptions/cancel">· Cancel</a>
          <a href="#/account/library">My Library</a><a href="#/account/redeem">Redeem a Code</a>
        </div>
        <h3>Demo codes</h3>
        <p><code>CODEX2026</code> <code>BATTLETOME26</code> book · <code>WHPLUSGIFT</code> WH+ · <code>PROMO10</code> promo · <code>USED1234</code> <code>EXPIRED01</code> <code>MAXED10</code> <code>USGIFT01</code> <code>ERROR500</code> errors</p>
        <button class="proto__reset" data-action="proto-reset">Reset prototype data</button>
      </div>`;
  }

  /* ---------------- Router ---------------- */
  function parse() {
    const h = location.hash.replace(/^#\/?/, "");
    const [path, qs] = h.split("?");
    return { path: path.replace(/\/$/, ""), q: new URLSearchParams(qs || "") };
  }
  function render() {
    const { path, q } = parse(); navScrim(false); setNav(false, true);
    // Prototype: account pages open directly; arriving signed out just signs the persona in.
    if (path.startsWith("account") && !S.signedIn) { S.signedIn = true; save(); }
    if (path !== lastPath) { ui.subDone = null; ui.upgradeDone = false; ui.cancelDone = false; if (path !== "account/redeem") ui.redeem = null; }
    const routes = {
      "": () => S.signedIn ? hubSignedIn() : hubSignedOut(),
      "sign-in": () => signIn(q),
      "account/details": details,
      "account/subscriptions": subscriptions,
      "account/subscriptions/payment": subsPayment,
      "account/subscriptions/subscribe": () => subsSubscribe(q),
      "account/subscriptions/upgrade": subsUpgrade,
      "account/subscriptions/history": subsHistory,
      "account/subscriptions/cancel": subsCancel,
      "account/library": library,
      "account/redeem": redeem
    };
    let html;
    if (routes[path]) html = routes[path]();
    else if (path.startsWith("account/library/read/")) html = reader(path.split("/").pop());
    else html = notFound();
    closeModal(true);
    $("#app").innerHTML = html;
    document.body.classList.toggle("show-notes", TEAM_NOTES_OPTION && !!S.notes);
    const titles = { "": S.signedIn ? "My Account" : "My Warhammer", "sign-in": "Sign in", "account/details": "My Details", "account/subscriptions": "My Subscriptions", "account/library": "My Library", "account/redeem": "Redeem a Code" };
    document.title = (titles[path] || (document.querySelector("h1") || {}).textContent || "My Warhammer") + " | My Warhammer";
    document.documentElement.lang = S.locale.split("_")[0];
    if (path !== lastPath) { window.scrollTo(0, 0); const m = $("#main"); if (m && lastPath !== null) m.focus({ preventScroll: true }); }
    lastPath = path;
    protoPanel();
  }
  const rerender = () => { const y = window.scrollY; lastPath = parse().path; render(); window.scrollTo(0, y); };

  /* ---------------- Menus ---------------- */
  const scrimEl = Object.assign(document.createElement("div"), { className: "nav-scrim", hidden: true });
  document.body.append(scrimEl);
  function navScrim(on) { scrimEl.hidden = !on; }
  // Global navigation: covers the page below the header. The rest of the page is inert while it is open.
  // Opening and closing is animated with GSAP. Without it, or with reduced motion on, the panel just appears.
  const navOpen = () => !!$("#gn") && $("[data-action=toggle-nav]").getAttribute("aria-expanded") === "true";
  let navTl = null;
  function navTimeline(gn, done) {
    const mobile = window.matchMedia("(max-width:640px)").matches;
    // The panel drops down from under the header as one piece, then the content settles into place.
    return gsap.timeline({ defaults: { ease: "power3.out", duration: .5, force3D: true }, onReverseComplete: done })
      .fromTo(gn, { clipPath: "inset(0% 0% 100% 0%)" }, { clipPath: "inset(0% 0% 0% 0%)", duration: .6, ease: "power3.inOut" }, 0)
      .from($$(".gn__user,.gn__signin,.gn__acct li", gn), { y: -12, autoAlpha: 0, stagger: .02 }, .22)
      .from($("#gn-h"), { y: -12, autoAlpha: 0 }, .26)
      .from($$(".gn__group", gn), { y: mobile ? -16 : -24, autoAlpha: 0, stagger: .07 }, .3);
  }
  function setNav(on, instant) {
    const gn = $("#gn"), btn = $("[data-action=toggle-nav]"); if (!gn) return;
    const animate = !instant && window.gsap && !window.matchMedia("(prefers-reduced-motion:reduce)").matches;
    const finish = () => { if (navTl) { navTl.revert(); navTl = null; } gn.hidden = true; lockScroll(false); };
    if (on === navOpen()) { if (!on && navTl && !animate) finish(); return; }
    if (on) closeMenus();
    btn.setAttribute("aria-expanded", String(on));
    $$("#app > *").forEach(x => { if (!x.matches(".gh")) x.inert = on; });
    if (on) { const fresh = gn.hidden; gn.hidden = false; if (fresh) gn.scrollTop = 0; lockScroll(true); }
    if (!animate) { if (!on) finish(); return; }
    gsap.fromTo($$(".ico", btn), { rotation: on ? -90 : 90, scale: .6 }, { rotation: 0, scale: 1, duration: .4, ease: "back.out(2)", overwrite: true });
    if (on) { if (!navTl) navTl = navTimeline(gn, finish); navTl.timeScale(1).play(); }
    else if (navTl) navTl.timeScale(2).reverse(); else finish();
  }
  function closeMenus(except) {
    $$("[data-action=toggle-menu]").forEach(b => { if (b.dataset.menu !== except) { b.setAttribute("aria-expanded", "false"); const d = $("#" + b.dataset.menu); d && (d.hidden = true); } });
    if (!except) navScrim(false);
  }

  /* ---------------- Field validation helpers ---------------- */
  function setErr(id, msg) {
    const input = $("#" + id), err = $("#" + id + "-err");
    if (input) input.setAttribute("aria-invalid", msg ? "true" : "false");
    if (input && msg) input.setAttribute("aria-describedby", id + "-err"); else if (input) input.removeAttribute("aria-describedby");
    if (err) { err.hidden = !msg; err.innerHTML = msg ? ico("alert", "ico--sm") + msg : ""; }
    return !msg;
  }

  /* ---------------- Actions ---------------- */
  const actions = {
    "toggle-nav"() { setNav(!navOpen()); },
    "toggle-menu"(el) {
      setNav(false, true);
      // On mobile, menus marked data-sheet open as a drawer from the bottom instead of a dropdown
      if (el.dataset.sheet && window.matchMedia("(max-width:640px)").matches) {
        el.focus();
        openModal(`<div class="modal__head"><h2 class="t-title" id="m-title">${el.dataset.sheet}</h2><button class="icon-btn" data-action="close-modal" aria-label="Close">${ico("close")}</button></div>
          <div class="modal__body menu-sheet">${$("#" + el.dataset.menu).innerHTML}</div>`, "menu");
        $("#modal .menu-item").focus(); return;
      }
      const id = el.dataset.menu, d = $("#" + id), open = el.getAttribute("aria-expanded") === "true";
      closeMenus(id); el.setAttribute("aria-expanded", String(!open)); d.hidden = open;
      navScrim(!open && !("noscrim" in el.dataset));
      if (!open) { const f = d.querySelector('[aria-current="true"]') || d.querySelector("a,button"); f && f.focus(); if (f && d.querySelector(".locales")) f.scrollIntoView({ block: "center" }); }
    },
    "toggle-lhn"(el) { const l = $("#lhn"); const o = l.classList.toggle("lhn--open"); el.setAttribute("aria-expanded", String(o)); },
    "open-lang"() { closeMenus(); langModal(); },
    "set-locale"(el) { S.locale = el.dataset.code; save(); closeModal(); rerender(); const l = locale(); toast(`Region set to ${esc(l.region)} – ${esc(l.lang)}`); },
    "open-cookies"() { cookieModal(); },
    "cookies-reject"() { S.cookies = { perf: false, func: false, target: false }; save(); closeModal(); toast("Only strictly necessary cookies will be used"); },
    "cookies-save"() { $$("[data-cookie]").forEach(i => S.cookies[i.dataset.cookie] = i.checked); save(); closeModal(); toast("Your cookie preferences have been saved"); },
    "close-modal"() { closeModal(); },
    "dismiss"(el) { el.closest(".alert").remove(); },
    "tbc"(el, e) { e.preventDefault(); toast("Destination to be defined", "error"); },
    "sign-out"() {
      S.signedIn = false; save(); closeMenus(); setNav(false);
      flash = { type: "success", title: "You've signed out", msg: "<span>See you soon. Sign in again any time to pick up where you left off.</span>" };
      location.hash === "#/" ? rerender() : (location.hash = "#/");
    },
    "toggle-pw"(el) { const i = $("#sso-pw"); const show = i.type === "password"; i.type = show ? "text" : "password"; el.textContent = show ? "Hide" : "Show"; },
    "reset-personal"(el, e) { e.preventDefault(); rerender(); },
    "change-password"(el) {
      el.disabled = true; el.innerHTML = '<span class="spinner"></span>Sending…';
      setTimeout(() => {
        $("#pw-msg").innerHTML = alertBox("success", "Check your inbox", `<span>We've sent a link to <strong style="display:inline">${esc(maskEmail(S.user.email))}</strong> to set a new password. It expires in 24 hours. Didn't get it? Check your spam folder or <button class="link" data-action="change-password-resend">send it again</button>.</span>`, true);
        el.disabled = false; el.innerHTML = ico("mail", "ico--sm") + "Change password";
      }, 900);
    },
    "change-password-resend"() { toast("We've sent the email again"); },
    "add-address"() { addressModal(null); },
    "default-address"(el) { const id = Number(el.dataset.id); S.addresses.forEach(x => x.def = x.id === id); save(); rerender(); addrMsg("Your default address has been updated"); },
    "edit-address"(el) { addressModal(Number(el.dataset.id)); },
    "remove-address"(el) {
      const a = S.addresses.find(x => x.id === Number(el.dataset.id));
      confirmModal({ title: "Remove this address?", body: `${esc(a.line1)}, ${esc(a.city)} ${esc(a.postcode)} will be removed from your saved addresses.`, confirm: "Remove address", danger: true,
        onConfirm() { S.addresses = S.addresses.filter(x => x !== a); if (a.def && S.addresses[0]) S.addresses[0].def = true; save(); rerender(); addrMsg("Your address has been removed"); } });
    },
    "delete-account"() { deleteModal(); },
    "lib-sys"(el) { lib.sys = el.dataset.v; lib.limit = 24; $("#lib-results").innerHTML = libraryResults(); $(`[data-action=lib-sys][data-v=${lib.sys}]`)?.focus(); },
    "lib-sheet"() { libSheet(); },
    "lib-clear-filters"() { Object.assign(lib, { sys: "all", sort: "title-asc", limit: 24 }); $("#lib-results").innerHTML = libraryResults(); const fb = $(".lib-filter-btn"); (fb && fb.offsetParent ? fb : $("[data-action=lib-sys][data-v=all]"))?.focus(); toast("Filters and sort cleared"); },
    "lib-sheet-clear"() { const a = $("input[name=fs-sort][value=title-asc]"), b = $("input[name=fs-sys][value=all]"); if (a) a.checked = true; if (b) b.checked = true; libSheetCount(); $("button[type=submit]", $("#modal"))?.focus(); },
    "lib-tsort"() { lib.sort = lib.sort === "title-asc" ? "title-desc" : "title-asc"; $("#lib-results").innerHTML = libraryResults(); $("[data-action=lib-tsort]")?.focus(); },
    "lib-redeem"() { libRedeemModal(); },
    "fill-code"(el) { const i = $("#" + el.dataset.target); if (!i) return; i.value = el.dataset.code; i.removeAttribute("aria-invalid"); const e = i.closest(".bw-field")?.querySelector(".bw-field__error"); if (e) e.hidden = true; i.focus(); },
    "lib-redeem-done"() { closeModal(true); const row = lib.justAdded && $(`#row-${lib.justAdded}`); if (row) { row.scrollIntoView({ block: "center", behavior: "smooth" }); row.querySelector("a")?.focus({ preventScroll: true }); } },
    "lib-tab"(el) { lib.tab = el.dataset.v; lib.limit = 24; $("#lib-results").innerHTML = libraryResults(); const t = $(`#tab-${lib.tab}`); if (t) { t.focus(); t.scrollIntoView({ block: "nearest", inline: "nearest" }); } },
    "lib-more"() { lib.limit += 24; $("#lib-results").innerHTML = libraryResults(); },
    "lib-clear"() { lib.q = ""; const i = $("#lib-q"); i.value = ""; i.focus(); $("[data-action=lib-clear]").hidden = true; $("#lib-results").innerHTML = libraryResults(); },
    "lib-reset"() { Object.assign(lib, { q: "", sys: "all", limit: 24 }); rerender(); },
    "redeem-another"() { ui.redeem = null; rerender(); setTimeout(() => $("#rc-code") && $("#rc-code").focus()); },
    "open-voucher"() { const m = $("[data-menu=dd-manage]"); closeMenus(); if (m) m.focus(); voucherModal(); },
    "open-gift"() { giftModal(); },
    "app-qr"(el) { appQrModal(el.dataset.app, el.dataset.store); },
    "reward-later"() { S.rewardPromptOff = true; save(); const p = $(".reward-prompt"); p && p.remove(); },
    "newsletter"(el) { S.newsletter = el.dataset.v === "1"; save(); rerender(); toast(S.newsletter ? "You're now subscribed to the Warhammer Newsletter" : "You've unsubscribed from the Warhammer Newsletter"); },
    "confirm-cancel"() { S.cancelled = true; save(); ui.cancelDone = true; lastPath = parse().path; render(); },
    "resubscribe"() { S.cancelled = false; S.lapsed = false; save(); rerender(); toast("Welcome back! Your Warhammer+ subscription will continue"); },
    "paypal"() { S.pay = { brand: "PayPal" }; save(); paymentUpdated(); },
    "apply-sub-code"() {
      const f = codeForm(), i = $("#sub-code");
      if (f.dataset.code) { i.value = ""; setSubCode(""); i.focus(); return; } // Remove
      const v = i.value.toUpperCase().replace(/[\s-]/g, ""), c = CODES[v];
      const err = !v ? "Enter a code first." : !c ? "We don't recognise that code. Check it and try again." : c.type === "error" ? c.msg
        : c.type === "currency" ? "This voucher is for a different region." : c.type === "book" ? 'This code unlocks a book. <a href="#/account/redeem">Redeem it here</a> instead.' : "";
      if (err) { setErr("sub-code", err); i.focus(); return; }
      const annual = f.querySelector("[name=sub-plan][value=annual]");
      if (c.type === "plus" && annual) annual.checked = true; // vouchers are for 12 months
      i.value = v; setSubCode(c.type === "plus" ? "gift" : "promo");
    },
    // Jump to link: shows the page as someone without a subscription
    "proto-subscribe"() { Object.assign(S, { signedIn: true, subscribed: false, cancelled: false, lapsed: false }); save(); if (parse().path === "account/subscriptions/subscribe") rerender(); else location.hash = "#/account/subscriptions/subscribe"; },
    "proto-toggle"(el) { const p = $("#proto-panel"); p.hidden = !p.hidden; el.setAttribute("aria-expanded", String(!p.hidden)); },
    "proto-set"(el) {
      const k = el.dataset.key; let v = el.dataset.v;
      v = v === "true" ? true : v === "false" ? false : v;
      if (k === "status") { S.cancelled = v === "cancelled"; S.lapsed = v === "lapsed"; }
      else if (k === "rewards") { S.rewards = v === "notyet" ? "notyet" : "eligible"; S.rewardChoice = v === "claimed" ? (S.rewardChoice || YEAR6_OPTIONS[0]) : null; }
      else if (k === "library") { S.owned = v === "empty" ? [] : DEFAULT_OWNED.slice(); Object.assign(lib, { tab: "owned", justAdded: null, sys: "all", sort: "title-asc", q: "" }); }
      else S[k] = v;
      if (k === "subscribed") { if (S.fresh) { S.fresh = false; S.payments = defaults().payments; } if (!v) { S.cancelled = false; S.lapsed = false; } }
      save();
      if (k === "signedIn" && !v && parse().path.startsWith("account")) { location.hash = "#/"; return; }
      rerender();
    },
    "proto-reset"() { localStorage.removeItem(KEY); S = defaults(); Object.assign(lib, { q: "", sys: "all", sort: "title-asc", tab: "owned", limit: 24, justAdded: null }); ui.redeem = null; location.hash = "#/"; rerender(); toast("Prototype reset"); }
  };

  /* ---------------- Forms ---------------- */
  const forms = {
    signin(f) {
      const create = !!$("#sso-first");
      const email = $("#sso-email").value.trim();
      // Prototype: sign-in is illustrative only, so any (or no) details are accepted.
      const btn = $("#sso-submit"); btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>Signing in…';
      setTimeout(() => {
        S.signedIn = true;
        if (create) { const fn = $("#sso-first").value.trim(), ln = $("#sso-last").value.trim(); if (fn) S.user.first = fn; if (ln) S.user.last = ln; if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) S.user.email = email; S.subscribed = false; S.owned = []; }
        save();
        const next = parse().q.get("next");
        flash = create ? { type: "success", title: "Welcome to Warhammer", msg: "<span>Your account has been created.</span>" } : null;
        location.hash = next ? "#/" + next : "#/";
      }, 900);
    },
    personal(f) {
      const first = $("#pd-first").value.trim(), last = $("#pd-last").value.trim(), phone = $("#pd-phone").value.trim();
      let ok = setErr("pd-first", first ? "" : "Enter your first name.");
      ok = setErr("pd-last", last ? "" : "Enter your last name.") && ok;
      const phoneOk = !phone || /^[0-9 ()+-]{7,20}$/.test(phone);
      $("#pd-phone").setAttribute("aria-invalid", String(!phoneOk));
      if (!phoneOk) ok = false;
      const box = $("#pd-msg");
      if (!ok) { box.innerHTML = `<div style="margin-bottom:16px">${alertBox("error", "Please check the highlighted fields", phoneOk ? "" : "<span>Phone numbers can only contain numbers, spaces and + ( ) -.</span>")}</div>`; f.querySelector("[aria-invalid=true]").focus(); return; }
      Object.assign(S.user, { first, last, phone, phoneCode: $("#pd-code").value }); save();
      rerender();
      $("#pd-msg").innerHTML = `<div style="margin-bottom:16px">${alertBox("success", "Your details have been updated", "", true)}</div>`;
    },
    address(f) {
      const req = ["ad-name", "ad-line1", "ad-city", "ad-postcode"], labels = { "ad-name": "full name", "ad-line1": "the first line of your address", "ad-city": "a town or city", "ad-postcode": "a postcode" };
      let ok = true;
      req.forEach(id => { ok = setErr(id, $("#" + id).value.trim() ? "" : `Enter ${labels[id]}.`) && ok; });
      if (!ok) { f.querySelector("[aria-invalid=true]").focus(); return; }
      const id = Number(f.dataset.id) || null;
      const data = { name: $("#ad-name").value.trim(), line1: $("#ad-line1").value.trim(), line2: $("#ad-line2").value.trim(), city: $("#ad-city").value.trim(), county: $("#ad-county").value.trim(), postcode: $("#ad-postcode").value.trim().toUpperCase(), country: $("#ad-country").value, def: $("#ad-def").checked };
      if (data.def) S.addresses.forEach(a => a.def = false);
      if (id) Object.assign(S.addresses.find(a => a.id === id), data);
      else S.addresses.push(Object.assign({ id: Date.now() }, data));
      // Unticking the current default hands it to another address; a lone address keeps it.
      if (!S.addresses.some(a => a.def)) (S.addresses.find(a => a.id !== id) || S.addresses[0]).def = true;
      save(); closeModal(); rerender(); addrMsg(id ? "Your address has been updated" : "Your address has been added");
    },
    delete(f) {
      if (!$("#del-ok").checked) { $("#del-err").hidden = false; $("#del-ok").focus(); return; }
      S.signedIn = false; save(); closeModal();
      flash = { type: "info", title: "Your account deletion request has been received", msg: `<span>We've emailed ${esc(maskEmail(S.user.email))} to confirm. Your account will be deleted within 30 days.</span>` };
      location.hash = "#/";
    },
    redeem(f) {
      const value = $("#rc-code").value, btn = $("#rc-btn");
      btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>Checking…';
      setTimeout(() => { const r = redeemCode(value); r.value = value; ui.redeem = r; rerender(); if (!r.ok) $("#rc-code").focus(); else toast(esc(r.title)); }, 700);
    },
    libsheet(f) {
      lib.sort = ($("input[name=fs-sort]:checked") || {}).value || "title-asc";
      lib.sys = ($("input[name=fs-sys]:checked") || {}).value || "all";
      lib.limit = 24; closeModal(); $("#lib-results").innerHTML = libraryResults();
    },
    libredeem(f) {
      const input = $("#lr-code"), err = $("#lr-err"), msg = $("#lr-msg"), btn = $("#lr-btn");
      const value = input.value, code = value.toUpperCase().replace(/[\s-]/g, ""), c = CODES[code];
      const fail = (r) => {
        btn.disabled = false; btn.textContent = "Redeem";
        if (r.field) { err.hidden = false; err.innerHTML = ico("alert", "ico--sm") + esc(r.field); msg.innerHTML = ""; }
        else { err.hidden = true; msg.innerHTML = `<div style="margin-bottom:16px">${alertBox("error", esc(r.title), `<span>${esc(r.msg)}</span>${ctaHtml(r.cta)}`)}</div>`; }
        input.setAttribute("aria-invalid", "true"); input.focus();
      };
      btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>Checking…';
      setTimeout(() => {
        if (c && c.type !== "book" && c.type !== "error")
          return fail({ title: "This isn't a Codex or Battletome code", msg: "Gift vouchers and promo codes are redeemed on the Redeem a Code page.", cta: { label: "Go to Redeem a Code", href: "#/account/redeem" } });
        const r = redeemCode(value);
        if (!r.ok) return fail(r);
        Object.assign(lib, { tab: "owned", q: "", sys: "all", justAdded: r.book.id });
        const y = window.scrollY, dlg = $("#modal"); dlg && dlg.remove(); rerender(); dlg && document.body.appendChild(dlg); lockScroll(!!dlg); window.scrollTo(0, y);
        libRedeemSuccess(r.book);
      }, 700);
    },
    voucher(f) {
      const value = $("#v-code").value, r = redeemCode(value);
      const err = $("#v-err");
      if (!r.ok) {
        if (r.field) { err.hidden = false; err.innerHTML = ico("alert", "ico--sm") + esc(r.field); $("#v-msg").innerHTML = ""; }
        else { err.hidden = true; $("#v-msg").innerHTML = `<div style="margin-bottom:16px">${alertBox("error", esc(r.title), `<span>${esc(r.msg)}</span>${ctaHtml(r.cta)}`)}</div>`; }
        $("#v-code").setAttribute("aria-invalid", "true"); $("#v-code").focus(); return;
      }
      closeModal(); rerender(); toast(esc(r.title));
    },
    upgrade(f) {
      demoComplete();
      if ($("#sub-code").value.trim() && !f.dataset.code) {
        if ($("#sub-code").getAttribute("aria-invalid") !== "true") setErr("sub-code", "Select Apply to use this code, or clear the box to continue.");
        $("#sub-code").focus(); return;
      }
      $$("[aria-invalid=true]", f).forEach(i => setErr(i.id, ""));
      showErrors(billingErrors());
      const terms = $("#up-terms").checked; $("#up-terms-err").hidden = terms;
      const bad = f.querySelector("[aria-invalid=true]") || (terms ? null : $("#up-terms")); if (bad) { bad.focus(); return; }
      const newAddr = readNewAddress(), code = f.dataset.code, paid = subDue("annual", code);
      const btn = f.querySelector("[type=submit]"); btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>Processing…';
      setTimeout(() => {
        if (!f.isConnected) return; // customer left the page
        if (newAddr) S.addresses.push(newAddr);
        S.plan = "annual"; S.payments.unshift({ date: "2026-12-18", desc: "Warhammer+ Annual", amount: paid, status: code === "gift" ? "Gift voucher" : "Paid" }); save();
        ui.upgradeDone = { paid, code }; lastPath = parse().path; render();
      }, 1000);
    },
    payment(f) {
      demoComplete();
      showErrors({ ...cardErrors(), ...billingErrors() });
      const bad = f.querySelector("[aria-invalid=true]"); if (bad) { bad.focus(); return; }
      const newAddr = readNewAddress(), pay = readCard();
      const btn = f.querySelector("[type=submit]"); btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>Saving…';
      setTimeout(() => {
        if (!f.isConnected) return; // customer left the page
        if (newAddr) S.addresses.push(newAddr);
        S.pay = pay; save();
        paymentUpdated();
      }, 800);
    },
    subscribe(f) {
      demoComplete();
      const card = f.querySelector("[name=sub-pay]:checked").value === "card", plan = f.querySelector("[name=sub-plan]:checked").value;
      const codeErr = DEMO_ADDRESS_FILL && $("#sub-code").getAttribute("aria-invalid") === "true" && $("#sub-code").value.trim();
      $$("[aria-invalid=true]", f).forEach(i => { if (!codeErr || i.id !== "sub-code") setErr(i.id, ""); });
      showErrors({ ...billingErrors(), ...(card ? cardErrors() : {}) });
      if (!codeErr) setErr("sub-code", $("#sub-code").value.trim() && !f.dataset.code ? "Select Apply to use this code, or clear the box to continue." : "");
      const terms = $("#up-terms").checked; $("#up-terms-err").hidden = terms;
      const bad = f.querySelector("[aria-invalid=true]") || (terms ? null : $("#up-terms")); if (bad) { bad.focus(); return; }
      const newAddr = readNewAddress(), pay = card ? readCard() : { brand: "PayPal" }, code = f.dataset.code, paid = subDue(plan, code);
      const btn = $("#sub-btn"); btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>Processing…';
      setTimeout(() => {
        if (!f.isConnected) return;
        const record = { date: SUB_PLANS[plan].date, desc: PLANS[plan].name, amount: paid, status: code === "gift" ? "Gift voucher" : "Paid" };
        if (newAddr) S.addresses.push(newAddr);
        Object.assign(S, { payments: S.lapsed ? [record, ...S.payments] : [record], subscribed: true, lapsed: false, cancelled: false, plan, pay, rewards: "notyet", rewardChoice: null, fresh: true });
        save(); ui.subDone = { paid, code }; lastPath = parse().path; render();
        window.scrollTo(0, 0); $("#main").focus({ preventScroll: true });
      }, 1000);
    }
  };

  /* ---------------- Event wiring ---------------- */
  document.addEventListener("click", e => {
    const a = e.target.closest("[data-action]");
    if (a && actions[a.dataset.action]) { if (a.tagName === "A" || a.type === "reset") e.preventDefault(); actions[a.dataset.action](a, e); return; }
    if (!e.target.closest(".dd") && !e.target.closest("[data-action=toggle-menu]")) closeMenus();
    if (e.target.id === "modal") closeModal();
    if (e.target.closest(".gh a[href]")) setNav(false);
  });
  // Close the prototype panel after using a Jump to link
  document.addEventListener("click", e => {
    if (!e.target.closest(".proto__links a")) return;
    $("#proto-panel").hidden = true;
    $(".proto__btn").setAttribute("aria-expanded", "false");
  });
  document.addEventListener("click", e => {
    const form = e.target.closest("form[data-form=address]");
    if (form && e.target.matches("input.bw-input")) demoFillAddress(form);
    const pay = e.target.closest("form[data-form=payment],form[data-form=subscribe],form[data-form=upgrade]");
    // Presentation aid: clicking the empty code box fills in the sample gift voucher
    if (pay && DEMO_ADDRESS_FILL && e.target.id === "sub-code" && !e.target.value) { e.target.value = "WHPLUSGIFT"; setErr("sub-code", ""); }
    if (pay && e.target.matches("input[id^=pc-]")) demoFillCard(pay);
    if (pay && e.target.matches("input[id^=ad-]")) demoFillAddress(pay);
  });
  document.addEventListener("submit", e => {
    const f = e.target.closest("[data-form]");
    if (f && forms[f.dataset.form]) { e.preventDefault(); forms[f.dataset.form](f, e); }
  });
  const personalDirty = () => {
    const btn = $("#pd-save"); if (!btn) return;
    const u = S.user;
    btn.disabled = $("#pd-first").value.trim() === u.first && $("#pd-last").value.trim() === u.last && $("#pd-phone").value.trim() === (u.phone || "") && $("#pd-code").value === (u.phoneCode || "+44");
  };
  document.addEventListener("input", e => {
    if (e.target.closest("form[data-form=personal]")) personalDirty();
    if (e.target.id === "pc-num") { formatInput(e.target, fmtCard); showBrand(); }
    if (e.target.id === "pc-exp") formatInput(e.target, fmtExp);
    if (e.target.id === "pc-cvv") formatInput(e.target, v => digits(v).slice(0, 4));
    if (e.target.id === "lib-q") { lib.q = e.target.value; lib.limit = 24; $("[data-action=lib-clear]").hidden = !lib.q; $("#lib-results").innerHTML = libraryResults(); }
    if (e.target.matches("[aria-invalid=true]") && e.target.value.trim()) setErr(e.target.id, "");
    if (e.target.id === "up-terms" || e.target.id === "del-ok") { const er = $("#" + e.target.id.replace("-ok", "") + (e.target.id === "del-ok" ? "-err" : "-err")); er && (er.hidden = true); }
  });
  document.addEventListener("change", e => {
    if (e.target.closest("form[data-form=personal]")) personalDirty();
    if (e.target.name === "sub-plan" && e.target.value === "monthly" && $("form[data-form=subscribe]").dataset.code === "gift") {
      $("#sub-code").value = ""; setSubCode(""); setErr("sub-code", "We've removed your gift voucher because it only covers the annual plan.");
    }
    if (e.target.name === "sub-plan" || e.target.name === "sub-pay") updateSubscribe();
    if (e.target.name === "pay-bill") $("#pay-addr").hidden = e.target.value !== "new";
    if (e.target.name === "fs-sort" || e.target.name === "fs-sys") libSheetCount();
    if (e.target.id === "lib-sort") { lib.sort = e.target.value; $("#lib-results").innerHTML = libraryResults(); $("#lib-sort")?.focus(); }
    if (e.target.id === "up-terms" && e.target.checked) $("#up-terms-err").hidden = true;
    if (e.target.id === "del-ok" && e.target.checked) $("#del-err").hidden = true;
  });
  document.addEventListener("keydown", e => {
    // Enter in the promo code box applies the code rather than submitting the whole form
    if (e.key === "Enter" && e.target.id === "sub-code") { e.preventDefault(); actions["apply-sub-code"](); return; }
    if (e.key === "Escape") {
      if ($("#modal")) { closeModal(); return; }
      if (navOpen()) { setNav(false); $("[data-action=toggle-nav]").focus(); return; }
      const openBtn = $('[data-action=toggle-menu][aria-expanded="true"]');
      closeMenus(); if (openBtn) openBtn.focus();
    }
    if ((e.key === "ArrowDown" || e.key === "ArrowUp") && e.target.closest && e.target.closest(".locales")) {
      e.preventDefault();
      const items = $$(".locale", e.target.closest(".locales")), i = items.indexOf(e.target);
      const n = items[Math.max(0, Math.min(items.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))]; n && n.focus();
    }
    if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && e.target.classList && e.target.classList.contains("lib-tab")) {
      e.preventDefault();
      const other = $$(".lib-tab").find(t => t !== e.target); other && other.click();
    }
    if (e.key === "Tab" && $("#modal")) {   // simple focus trap
      const f = $$("#modal a[href],#modal button:not([disabled]),#modal input,#modal select,#modal summary").filter(x => x.offsetParent !== null);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });
  window.addEventListener("hashchange", () => { closeModal(true); render(); });
  render();
})();
