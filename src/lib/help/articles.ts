/**
 * The in-app guide (Help). One article per feature, in plain words, with
 * screenshots of the demo venue (public/help, made by scripts/help-shots.mjs).
 * Settings pages link here with "How this works" (their help slug).
 */
export interface HelpSection {
  heading: string;
  /** Paragraphs. A line starting "- " is a bullet. */
  body: string[];
  /** A screenshot in public/help, without the extension. */
  image?: string;
  caption?: string;
  /** A worked example, shown in a coloured box. */
  example?: string;
}

export interface HelpArticle {
  slug: string;
  title: string;
  group: string;
  summary: string;
  /** Who uses it, so staff can skip the owner-only articles. */
  audience?: "everyone" | "managers" | "owners";
  sections: HelpSection[];
  /** Where it lives in the app. */
  openHref?: string;
  openLabel?: string;
  /** Other articles to read next. */
  related?: string[];
  /** When the article was last checked against the app, YYYY-MM-DD. */
  updated?: string;
}

export const GUIDE_UPDATED = "2026-12-20";

export const HELP_GROUPS: { name: string; slug: string; blurb: string }[] = [
  { name: "Getting started", slug: "getting-started", blurb: "First steps, going live, getting help" },
  { name: "Running service", slug: "running-service", blurb: "Diary, bookings, enquiries, the door" },
  { name: "Your venue", slug: "your-venue", blurb: "Profile, hours, tables, floor plan" },
  { name: "Bookings", slug: "bookings", blurb: "Booking types, rules, payments" },
  { name: "Guests and selling", slug: "guests-and-selling", blurb: "Emails, menus, extras, offers, customers" },
  { name: "Getting bookings", slug: "getting-bookings", blurb: "Booking page, website, importing" },
  { name: "Your business", slug: "your-business", blurb: "Reports, team, venues" },
];

/** Who can use what an article describes. */
export function whoCanDo(a: HelpArticle): { role: string; can: boolean }[] {
  const level = a.audience ?? "everyone";
  return [
    { role: "Owner", can: true },
    { role: "Manager", can: level !== "owners" },
    { role: "Staff", can: level === "everyone" },
  ];
}

export const groupSlug = (name: string) => HELP_GROUPS.find((g) => g.name === name)?.slug ?? "";
export const sectionId = (heading: string) => heading.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

export const HELP_ARTICLES: HelpArticle[] = [
  {
    slug: "getting-started",
    related: ["support", "booking-types", "booking-rules"],
    title: "Getting started",
    group: "Getting started",
    summary: "From a new login to taking your first online booking.",
    audience: "owners",
    openHref: "/admin/settings",
    openLabel: "Open Settings",
    sections: [
      {
        heading: "The checklist",
        body: [
          "Open Settings. Until your venue is taking bookings, a checklist sits at the top showing what's left (1). Each line opens the page that sorts it, and so does each tile underneath (2).",
          "- Contact details: the email and address guests see.",
          "- Opening hours: booking times come from these.",
          "- Tables: so only free tables are offered.",
          "- Booking types: what guests can book.",
          "- Menus, if a booking type takes a pre-order.",
          "- Card payments, if anything you offer takes a deposit or payment.",
        ],
        image: "settings-home",
        caption: "Settings: the checklist (1), and every setting as a tile (2).",
      },
      {
        heading: "Going live",
        body: [
          "When the essentials are ticked, press Ask us to go live. We look over your setup and switch your booking page on, usually the same day. You'll get a reply in Help and support.",
          "Once you're live you can pause online booking yourself at any time from Booking rules, for a refit or a closure.",
        ],
      },
      {
        heading: "Where things are",
        body: [
          "The bar across the top is the same on every page. Diary is where service happens. Settings holds everything about how your venue works, grouped into Your venue, Bookings, Guests and selling, Getting bookings and Your business.",
          "Help, top right, is this guide plus chat and the contact form.",
        ],
      },
    ],
  },
  {
    slug: "support",
    related: ["getting-started"],
    title: "Getting help",
    group: "Getting started",
    summary: "Chat with us, send a request, and follow the reply.",
    openHref: "/support",
    openLabel: "Open Help and support",
    sections: [
      {
        heading: "Chat",
        body: [
          "Online chat is available Monday to Friday, 10:30am to 3:30pm. When we're online, Chat with us appears in the bottom right corner of every page with a green dot. Type your question there; replies appear in the same box.",
          "If you close it, we email you when we reply, and the box shows a count of new replies.",
        ],
      },
      {
        heading: "Requests",
        body: [
          "Start with the guide: search for what you're stuck on. If an article doesn't answer it, press No under Did this solve it? and you can send us a request. Say how urgent it is and we'll tell you when to expect a reply. A screenshot of the page you were on is attached for you if you want it.",
          "Email support is provided 7 days a week, 8am to 5pm. Our reply comes by email and appears under Your conversations.",
        ],
        example: "Subject: Brunch not showing on Saturdays. Tell us more: Since this morning guests can't pick Saturday for bottomless brunch. Other days are fine.",
      },
    ],
  },
  {
    slug: "diary",
    related: ["taking-bookings", "booking-details", "floor-and-door"],
    title: "The diary",
    group: "Running service",
    summary: "Every table and booking for the day, live.",
    openHref: "/admin/diary",
    openLabel: "Open the diary",
    sections: [
      {
        heading: "Reading it",
        body: [
          "Tables run down the side, grouped by area, and time runs across. Each booking is a block across the tables and time it has. A red line shows the time now, and shaded areas are times you're closed or not taking arrivals.",
          "Colours tell you where each booking is (2): booked, checked in or finished. Use 1 hr, 4 hrs or Full day to zoom (3).",
        ],
        image: "diary",
      },
      {
        heading: "Moving and changing bookings",
        body: [
          "Drag a booking to another table or time. Drop it on a table that's taken and you're asked whether to swap the two or share the table.",
          "Click a booking to open it: check guests in, change the details, take a payment or message the guest.",
        ],
      },
      {
        heading: "The day's notes and the toolbar",
        body: [
          "Shift notes at the top are for whoever's on, like live music tonight. They print on the run sheet.",
          "- New (1): add a booking, a walk-in or an enquiry.",
          "- Floor and Guest list: the room plan and the door list for the day.",
          "- Run sheet: a printable list of the day.",
          "- List view: the same day as a list.",
        ],
      },
    ],
  },
  {
    slug: "taking-bookings",
    related: ["diary", "enquiries", "booking-details"],
    title: "Taking bookings, walk-ins and enquiries",
    group: "Running service",
    summary: "Adding bookings by phone or at the door.",
    sections: [
      {
        heading: "A phone booking",
        body: [
          "In the diary press New, then Booking. Pick the booking type, the date, how many and the time, then the guest's details. Only free times are offered, and a table is picked for you (change it if you like).",
          "Guests with an email get the confirmation straight away.",
        ],
        image: "new-booking",
      },
      {
        heading: "A walk-in",
        body: ["New, then Walk-in, puts people on a table now without taking their details. Pick the table and how many. It shows in the diary like any booking, so the table isn't offered online."],
      },
      {
        heading: "An enquiry",
        body: [
          "For parties, private hire or anything needing a quote, use New, then Enquiry. It goes into Enquiries, where you can send a proposal with a deposit and confirm it when they're happy.",
        ],
      },
    ],
  },
  {
    slug: "booking-details",
    related: ["diary", "payments", "messages"],
    title: "A booking's page",
    group: "Running service",
    summary: "Changing a booking, payments, messages and history.",
    sections: [
      {
        heading: "Changing it",
        body: [
          "Open a booking from the diary or Bookings. Change what you need and press Save changes (1). If the date, time or party size changes, the tick box beside it emails the guest the new details. It's on by default.",
        ],
        image: "booking",
      },
      {
        heading: "Payments",
        body: [
          "Request a payment (2) sends the guest a secure link, for a deposit or a top-up. When they pay, the booking shows it straight away and the guest gets a receipt.",
          "Payments go straight to your own card payment account.",
        ],
        example: "A table of 8 adds a birthday cake on the day before: Request a payment for £25 and they pay from their phone.",
      },
      {
        heading: "History and messages",
        body: ["Everything that happens to a booking is listed at the bottom: who changed what and when, every email sent and every reply from the guest."],
      },
    ],
  },
  {
    slug: "enquiries",
    related: ["taking-bookings", "booking-types"],
    title: "Enquiries",
    group: "Running service",
    summary: "Bookings that need a person: big groups, parties and private hire.",
    openHref: "/admin/enquiries",
    openLabel: "Open Enquiries",
    sections: [
      {
        heading: "Where they come from",
        body: [
          "A booking becomes an enquiry when it's bigger than a booking type takes on its own, made too late to confirm automatically, or for a type that always enquires (like private hire). Staff can add one too.",
          "The guest is told you've got it and will be in touch.",
        ],
        image: "enquiries",
      },
      {
        heading: "Answering one",
        body: [
          "Open it to confirm it, decline it, or send a proposal: a price, what's included, and a deposit to secure it. Deposits can be split into stages, like 50% now and the rest a week before.",
          "Declining sends a polite email that makes clear nothing was booked.",
        ],
      },
    ],
  },
  {
    slug: "messages",
    related: ["booking-details", "emails"],
    title: "Messages",
    group: "Running service",
    summary: "Replies from guests, on the booking they're about.",
    openHref: "/admin/messages",
    openLabel: "Open Messages",
    sections: [
      {
        heading: "How replies arrive",
        body: [
          "When a guest replies to any email about their booking, it lands on that booking and in Messages, with a count in the top bar. Answer from the booking and they get it by email.",
        ],
      },
    ],
  },
  {
    slug: "floor-and-door",
    related: ["diary", "tables"],
    title: "Floor, guest list and run sheet",
    group: "Running service",
    summary: "The room, the door and the printout for service.",
    sections: [
      { heading: "Floor", body: ["The floor plan live: who's sat where, who's due next, and which tables are free. Lay out the plan in Settings, Tables and floor plan."], image: "floor" },
      { heading: "Guest list", body: ["Names for the door on a night, with how many each is bringing. Tick people off as they arrive."] },
      { heading: "Run sheet", body: ["A printable list of the day's bookings in time order, with tables, notes, pre-orders and allergies, and the shift notes on top."] },
    ],
  },
  {
    slug: "venue-profile",
    related: ["booking-page", "emails"],
    title: "Venue profile",
    group: "Your venue",
    summary: "Your contact details and how your booking page and emails look.",
    audience: "managers",
    sections: [
      {
        heading: "Contact details",
        body: ["Your venue's name, address, phone and email (1) show on your booking page and in every guest email. Guest replies come to the email address."],
        image: "venue-profile",
      },
      {
        heading: "Look and feel",
        body: [
          "Upload your logo and pick your colour (2), and they're used on your booking page and in emails. A wide header photo goes across the top of the booking page: drag to frame it and use the preview to check.",
          "The tagline is one line under your name, like Neighbourhood kitchen and cocktail bar.",
        ],
      },
      { heading: "Reviews", body: ["Add your Google review link and the thank-you email sent the day after a visit asks guests to leave a review."] },
    ],
  },
  {
    slug: "hours",
    related: ["booking-types", "tables"],
    title: "Hours and closures",
    group: "Your venue",
    summary: "When you're open, and the days that are different.",
    audience: "managers",
    sections: [
      {
        heading: "Every week",
        body: ["Set opening and closing times for each day (1). Booking times come from these. A day can also be private hire only, so only private hire booking types can be booked."],
        image: "hours",
      },
      {
        heading: "Special dates",
        body: [
          "For a day or a run of days that's different (2): closed, different hours, private hire only, or no arrivals for part of the day. Special dates win over the weekly hours.",
        ],
        example: "Christmas Eve 12:00 to 16:00. Boxing Day closed. A Friday with no arrivals 19:00 to 20:00 while a band sets up.",
      },
    ],
  },
  {
    slug: "tables",
    related: ["floor-and-door", "booking-types"],
    title: "Tables and floor plan",
    group: "Your venue",
    summary: "Your tables, areas, and the plan of the room.",
    audience: "managers",
    sections: [
      {
        heading: "Areas and tables",
        body: [
          "Group tables into areas (1), like Downstairs or Terrace, and drag them to set which fills first. Each table has a name and the fewest and most it seats. Floor plan is the second tab (2).",
          "Area closures shut a whole area for dates, like the terrace in a storm or a private function.",
        ],
        image: "tables",
      },
      {
        heading: "Pushing tables together",
        body: ["A combination is a set of tables you push together for one booking. Make one for each grouping you actually use. Big parties are only ever sat on combinations you've made."],
        example: "T1 + T2 seats 6, and T1 + T2 + T3 seats 10. Both can exist.",
      },
      { heading: "Floor plan", body: ["Drag tables to where they are in the room. Staff see this live during service on Floor."] },
    ],
  },
  {
    slug: "booking-types",
    related: ["booking-rules", "menus", "extras"],
    title: "Booking types",
    group: "Bookings",
    summary: "What guests can book, and the rules for each.",
    audience: "managers",
    sections: [
      {
        heading: "What a booking type is",
        body: [
          "Each thing guests can book is a booking type: a table for food, bottomless brunch, a party, private hire. New booking type starts from a ready-made preset you can change.",
          "The links across the top (1) jump to each part. The panel on the right (2) says, in plain words, what guests will get. Read it before you save.",
        ],
        image: "booking-type",
      },
      {
        heading: "The sections",
        body: [
          "- Basics: name, description, and whether it shows online.",
          "- Group and length: party sizes, how long they stay, and longer stays for bigger groups.",
          "- When: days and times it can be booked, and how far ahead.",
          "- Where they sit: which areas, or a whole area or venue.",
          "- Payment: nothing up front, a card guarantee, a deposit or a price per guest, and pre-orders.",
          "- Extras: which extras guests can add.",
          "- Advanced: start-time steps, cut-offs, special dates for this type and diary colour.",
        ],
        example: "Bottomless brunch: 2 to 12 guests, exactly 90 minutes, Saturdays and Sundays 11:00 to 15:00, £35 per guest paid when booking, closes 2 days before.",
      },
    ],
  },
  {
    slug: "booking-rules",
    related: ["booking-types", "payments"],
    title: "Booking rules",
    group: "Bookings",
    summary: "Rules for the whole venue: online booking, cancellations and busy times.",
    audience: "managers",
    sections: [
      {
        heading: "Online booking",
        body: ["Once we've switched your venue live, untick Take bookings online (1) to pause your booking page. Guests see your phone and email instead, and staff can still add bookings."],
        image: "booking-rules",
      },
      {
        heading: "Cancellations",
        body: ["Guests can cancel online. Before the free cancellation time (2) their deposit is refunded automatically; after it, the deposit is kept."],
        example: "48 hours: a guest cancelling on Thursday evening for Saturday night gets their deposit back. On Friday evening they don't.",
      },
      { heading: "Busy times", body: ["Limit how many bookings or guests can arrive in any 30 minutes (3), across every booking type, so the kitchen isn't swamped at 7pm."] },
      { heading: "Booking references", body: ["The letters at the start of every booking reference, like FOX-1042."] },
    ],
  },
  {
    slug: "payments",
    related: ["booking-rules", "booking-details"],
    title: "Payments",
    group: "Bookings",
    summary: "How deposits and pre-orders reach your account.",
    audience: "owners",
    sections: [
      {
        heading: "How it works",
        body: [
          "Guests pay on your payment provider's secure page and the money goes straight to your own account. Book Me In never holds it.",
          "We set up your payment account for you, so your account keys are never typed into the app. Settings, Payments shows whether you're set up, and has a button to ask us.",
        ],
        image: "payments",
      },
      { heading: "Refunds", body: ["Cancellations inside your free cancellation time are refunded automatically. Staff can refund from a booking's page too."] },
    ],
  },
  {
    slug: "emails",
    related: ["messages", "venue-profile"],
    title: "Emails and alerts",
    group: "Guests and selling",
    summary: "What your team is told about, and the emails guests get.",
    audience: "managers",
    sections: [
      {
        heading: "Alerts to your team",
        body: ["Choose which emails your team gets for online bookings (1): new bookings, enquiries, cancellations and a morning summary of the day. Send them to a different address if you like."],
        image: "emails",
      },
      {
        heading: "Emails to guests",
        body: [
          "Three emails can be put in your own words (2): the confirmation, the reminder and the thank-you after their visit. Change the subject, opening and closing and watch the preview.",
          "Booking details, payments, the manage booking button and calendar link are always included.",
        ],
        example: "Opening: Can't wait to see you, {name}! Parking is free after 6pm on Mill Street.",
      },
    ],
  },
  {
    slug: "menus",
    related: ["booking-types", "extras"],
    title: "Food and drink menus",
    group: "Guests and selling",
    summary: "Menus guests order from when a booking needs a pre-order.",
    audience: "managers",
    sections: [
      {
        heading: "How menus work",
        body: [
          "Build your dishes and drinks once, with prices and options like sauces or swaps. Then make a menu from them and link it to a booking type that takes a pre-order.",
          "Guests choose when they book, or from a link later, and it shows on the booking and the run sheet.",
        ],
        image: "menus",
        example: "Brunch menu: one main per guest, Eggs Royale or Full English, with a choice of toast.",
      },
    ],
  },
  {
    slug: "extras",
    related: ["menus", "offers"],
    title: "Extras",
    group: "Guests and selling",
    summary: "Add-ons guests can buy when they book.",
    audience: "managers",
    sections: [
      {
        heading: "Selling extras",
        body: ["Things guests can add, priced per booking or per guest, paid online with any deposit. Choose which booking types offer each one. They show on the booking and the run sheet."],
        image: "extras",
        example: "Prosecco on arrival, £6 per guest. Birthday cake, £25 per booking.",
      },
    ],
  },
  {
    slug: "offers",
    related: ["extras", "booking-page"],
    title: "Offer codes",
    group: "Guests and selling",
    summary: "Codes for money off what guests pay online.",
    audience: "managers",
    sections: [
      {
        heading: "Making a code",
        body: ["A code takes a percentage or an amount off. Limit the dates it works and how many times it can be used. Guests enter it on the booking page."],
        image: "offers",
        example: "BRUNCH10 for 10% off brunch in January, up to 50 uses.",
      },
    ],
  },
  {
    slug: "customers",
    related: ["reports", "emails"],
    title: "Customers",
    group: "Guests and selling",
    summary: "Every guest, their visits, and your marketing list.",
    audience: "managers",
    openHref: "/admin/customers",
    openLabel: "Open Customers",
    sections: [
      {
        heading: "Guest records",
        body: [
          "Every guest who has booked, matched up across bookings. Open one for their visits, no-shows and what they've spent, and add tags like VIP, allergies and notes. Staff see these on the booking.",
          "If a guest asks you to delete their data, an owner can erase them from the bottom of their page.",
        ],
        image: "customers",
      },
      { heading: "Marketing list", body: ["Marketing list (1) shows guests who said yes to marketing. Download CSV gives you a file for your email tool."] },
    ],
  },
  {
    slug: "booking-page",
    related: ["venue-profile", "reports"],
    title: "Booking page and website",
    group: "Getting bookings",
    summary: "Sharing your booking page and putting booking on your website.",
    audience: "managers",
    sections: [
      {
        heading: "Links to share",
        body: ["Your booking page has a link for each place you share it (1): Instagram, Facebook, Google, your newsletter and QR codes. Each is tagged, so Reports shows where bookings came from. There's also a link straight to each booking type."],
        image: "booking-page",
      },
      {
        heading: "On your website",
        body: ["Paste one line of code into your website (2) for a booking form in the page, or a Book a table button that opens it. Your web designer will know where it goes."],
      },
      { heading: "Analytics", body: ["Add your Google Analytics or Meta pixel ID and your booking page reports visits and bookings to your own accounts."] },
    ],
  },
  {
    slug: "import",
    related: ["getting-started", "emails"],
    title: "Importing bookings",
    group: "Getting bookings",
    summary: "Bringing your upcoming bookings across from your old system.",
    audience: "managers",
    sections: [
      {
        heading: "How to import",
        body: [
          "Export your upcoming bookings from your old system as a CSV file and upload it. Check the preview, then import. Past and cancelled bookings are left out, and importing the same file twice won't create doubles.",
          "Nobody is emailed by the import. When you're ready, send everyone a fresh confirmation from Book Me In so they have something to reply to.",
        ],
        image: "import",
      },
    ],
  },
  {
    slug: "reports",
    related: ["customers", "booking-page"],
    title: "Reports",
    group: "Your business",
    summary: "Covers, busy times, where bookings come from, and payments.",
    audience: "managers",
    openHref: "/admin/reports",
    openLabel: "Open Reports",
    sections: [
      {
        heading: "What's in it",
        body: [
          "Pick a period to see covers by day and by arrival time, booking types, extras, occasions, how far ahead people book and where bookings came from. Payments lists every payment and refund.",
        ],
        image: "reports",
      },
    ],
  },
  {
    slug: "team",
    related: ["venues"],
    title: "Team and logins",
    group: "Your business",
    summary: "Who can sign in and what they can do.",
    audience: "owners",
    openHref: "/admin/staff",
    openLabel: "Open Team and logins",
    sections: [
      {
        heading: "Roles",
        body: [
          "- Owners see and change everything, including payments, team and plan.",
          "- Managers run the venues you give them: diary, bookings and settings.",
          "- Staff logins are for one venue's diary. Shared devices ask for a name on every change, so the history shows who did it.",
        ],
        image: "team",
      },
      { heading: "Two-step sign-in", body: ["Owners and managers set up two-step sign-in with an authenticator app the first time they sign in."] },
    ],
  },
  {
    slug: "venues",
    related: ["team", "getting-started"],
    title: "Venues",
    group: "Your business",
    summary: "Adding venues and switching between them.",
    audience: "owners",
    sections: [
      {
        heading: "Adding a venue",
        body: ["Settings, Venues, Add venue. Give it a name and the basics, and the checklist takes you through the rest. Each venue has its own booking page, hours, tables and settings."],
        image: "venues",
      },
      { heading: "Several venues at once", body: ["Special dates for several venues sets Christmas hours or closures for many venues in one go, from a spreadsheet."] },
    ],
  },
];

export function helpArticle(slug: string): HelpArticle | undefined {
  return HELP_ARTICLES.find((a) => a.slug === slug);
}
