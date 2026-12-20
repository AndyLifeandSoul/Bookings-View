import type { HelpArticle } from "./types";

/** Your venue and Bookings: the settings that decide what can be booked. */
export const VENUE_ARTICLES: HelpArticle[] = [
  {
    slug: "venue-profile",
    title: "Venue profile",
    group: "Your venue",
    summary: "Your name, contact details, logo, colour and photo on the booking page and emails.",
    audience: "managers",
    intro: "This is who you are to guests. Everything here shows on your booking page and in every email guests get, so it's worth five minutes to get right.",
    before: ["Your logo as a PNG or JPG (not an SVG), under 2MB.", "A wide photo of the venue for the top of the booking page, under 5MB."],
    sections: [
      {
        heading: "Contact details",
        steps: [
          { text: "Open **Settings**, then the **Venue profile** tile." },
          {
            text: "Under **Contact details**, fill in the venue name, address, phone and email. The email is where guests' replies go, so use one someone checks. Leave Phone blank if you don't take calls.",
            image: "profile-contact",
          },
          { text: "Press **Save profile** at the bottom." },
        ],
      },
      {
        heading: "Look and feel",
        steps: [
          { text: "Under **Look and feel**, type a **Tagline**: one line under your name, like \"Neighbourhood kitchen and cocktail bar\"." },
          { text: "Press **Choose File** next to **Logo** and pick your logo. Pick your brand colour: it's used for buttons on the booking page and headings in emails." },
          { text: "Choose a **Header photo**. Drag the preview to move the photo, and use **Zoom** and **Darken** until your name reads clearly over it. Check it both **On a computer** and **On a phone**.", image: "profile-look" },
          { text: "The **Preview** on the right shows your booking page as guests will see it. When it looks right, press **Save profile**." },
        ],
      },
      {
        heading: "Reviews",
        steps: [
          { text: "Find your Google review link: search your venue on Google, press **Write a review**, and copy the address from your browser (or from Google Business Profile, **Ask for reviews**)." },
          { text: "Paste it into **Google review link** and press **Save profile**. The thank-you email the day after a visit now asks guests to leave you a review." },
        ],
      },
    ],
    questions: [
      { q: "My logo won't upload.", a: "It must be a PNG, JPG, WEBP or GIF under 2MB. SVG files aren't accepted for safety: open it and export it as a PNG." },
      { q: "The photo is too dark or my name is hard to read.", a: "Use the Darken slider under the header photo, and drag the preview so a plain area sits behind your name." },
      { q: "Where do guest replies go?", a: "To the Email under Contact details, and onto the booking in Book Me In under Messages." },
    ],
    related: ["booking-page", "emails"],
  },
  {
    slug: "hours",
    title: "Hours and closures",
    group: "Your venue",
    summary: "Your weekly hours, and the days that are different: holidays, closures, private hire.",
    audience: "managers",
    intro: "Booking times come from your opening hours. Set your normal week once, then add special dates for anything different. Special dates always win over the normal week.",
    sections: [
      {
        heading: "Your normal week",
        steps: [
          { text: "Open **Settings**, then **Hours and closures**." },
          {
            text: "Under **Every week**, set each day to **Open**, **Closed** or **Private hire only**, and type the opening and closing times. A closing time after midnight is fine: type 02:00.",
            image: "hours-week",
          },
          { text: "Press **Save weekly hours**." },
        ],
        example: "Monday Closed. Tuesday to Thursday Open 12:00 to 23:00. Friday and Saturday Open 12:00 to 02:00. Sunday Private hire only.",
      },
      {
        heading: "Adding a special date",
        steps: [
          { text: "Under **Add a special date**, press **Choose a date** for the first day. For a run of days, also pick the last day (it says **Same day** until you do).", image: "hours-special" },
          {
            text: "Under **What happens**, pick one:",
          },
          { text: "**Closed**: no bookings at all that day." },
          { text: "**Different hours**: type the opening and closing times for that day." },
          { text: "**Private hire only**: only private hire booking types can be booked." },
          { text: "**No arrivals for part of the day**: you stay open, but no one can arrive between the times you set (bookings already sat can stay)." },
          { text: "Add a **Note for staff** if it helps (\"Band setting up\"), and press **Add special date**." },
        ],
        example: "Christmas Eve: Different hours, 12:00 to 16:00. Christmas Day and Boxing Day: Closed, 25 to 26 December. A Friday with a band: No arrivals from 19:00 to 20:00.",
      },
      {
        heading: "Christmas hours for several venues",
        body: ["If you run more than one venue, Settings, Venues, **Special dates for several venues** sets them all at once from a spreadsheet."],
      },
    ],
    questions: [
      { q: "A day shows no times on the booking page.", a: "Check it isn't Closed in Every week or a special date. Then check the booking type itself is open that day: Settings, Booking types, When people can book." },
      { q: "I added a special date by mistake.", a: "It's listed under Special dates: press Remove next to it." },
      { q: "We're open until 2am. Does Saturday's booking at 1am count as Saturday?", a: "Yes. Opening hours that run past midnight belong to the day they started." },
    ],
    related: ["booking-types", "tables"],
  },
  {
    slug: "tables",
    title: "Tables and floor plan",
    group: "Your venue",
    summary: "Areas, tables, pushing tables together, closing an area, and the floor plan.",
    audience: "managers",
    intro: "Book Me In only offers a time when a table that fits is free, so your tables need to match the room. Do this once, then only when the room changes.",
    sections: [
      {
        heading: "1. Areas",
        steps: [
          { text: "Open **Settings**, then **Tables and floor plan**." },
          { text: "Under **Areas**, type a name in **New area name** (Downstairs, Terrace, Booths) and press **Add area**. Make one for each part of the room.", image: "tables-areas" },
          { text: "Drag the areas into order. Tables in the first area are filled first, so put the area you want full first at the top." },
        ],
      },
      {
        heading: "2. Tables",
        steps: [
          { text: "Under **Tables**, press **Add table** for each one. Type its name (T1, Booth 3), the area, and the fewest and most it seats.", image: "tables-grid" },
          { text: "Untick **Active** for a table you've taken out, rather than deleting it: its past bookings stay correct." },
          { text: "Drag the handle on the left to put tables in order, then press **Save tables**." },
        ],
        example: "T1 Downstairs, 1 to 2. T2 Downstairs, 2 to 4. Booth 1 Downstairs, 4 to 6.",
      },
      {
        heading: "3. Pushing tables together",
        body: ["A combination is a set of tables you push together for one bigger booking. A big group is only ever sat on a combination you've made, so make one for each grouping you'd really use."],
        steps: [
          { text: "Under **Table combinations**, tick the tables that go together.", image: "tables-combos" },
          { text: "Press **Create combination**. It's listed with how many it seats." },
        ],
        example: "T1 + T2 for a party of 6, and T1 + T2 + T3 for 10. Both can exist at the same time.",
      },
      {
        heading: "4. Closing an area for a while",
        steps: [
          { text: "Under **Area closures**, pick the **Area**, the **Start date** and **End date**, and add a note." },
          { text: "Press **Close area**. Its tables aren't offered for those dates; other areas carry on as normal." },
        ],
      },
      {
        heading: "5. The floor plan",
        steps: [
          { text: "Open the **Floor plan** tab at the top." },
          { text: "Pick an area, tap a table in the list below to put it on the plan, and drag it to where it is in the room.", image: "floorplan-edit" },
          { text: "Press **Save floor plan**. Staff see it live on Floor during service." },
        ],
      },
    ],
    questions: [
      { q: "Big groups can't book online.", a: "There's no single table or combination big enough. Make a combination that seats them, or raise the most a table seats." },
      { q: "A table is being offered that we don't use any more.", a: "Untick Active for that table and press Save tables." },
    ],
    related: ["floor-and-door", "booking-types"],
  },
  {
    slug: "booking-types",
    title: "Booking types",
    group: "Bookings",
    summary: "What guests can book, and every rule for each: group sizes, times, tables, payment, extras.",
    audience: "managers",
    intro:
      "A booking type is one thing guests can book: a table for food, a drinks table, bottomless brunch, a Christmas party, a class. Each has its own rules. Start from a ready-made preset and change what you need.",
    sections: [
      {
        heading: "1. Make a booking type",
        steps: [
          { text: "Open **Settings**, then **Booking types**, and press **New booking type**." },
          { text: "Under **What are people booking?**, pick the closest: Food table, Drinks table, Bottomless brunch, Christmas party, Class or event, Area hire, Private hire, or Something else. Sensible settings are filled in for you.", image: "bt-presets" },
          { text: "Work down the page section by section (below), then press **Save changes**." },
        ],
      },
      {
        heading: "2. Read the summary as you go",
        steps: [
          { text: "The links along the top jump to each section.", image: "bt-sections" },
          { text: "The panel on the right, **What customers will get**, says in plain words what a guest will be offered. If something's wrong, it says so under **Before saving**.", image: "bt-summary" },
        ],
      },
      {
        heading: "3. The basics",
        steps: [
          { text: "**Name**: what guests see, like \"Table for food\"." },
          { text: "**Short description**: one line on the booking page, like \"Our full menu, 2 hours\"." },
          { text: "**Show on the booking page**: untick to keep it for staff only." },
          { text: "**This is private hire**: lets it be booked on Private hire only days. **Over 18s only**: guests confirm their age when booking." },
        ],
      },
      {
        heading: "4. Who and how long",
        steps: [
          { text: "**Smallest group** and **Largest group**: the party sizes that can book online." },
          { text: "Pick **Tables** (it sits people at tables) or **Places per session** (a class or event with a set number of places)." },
          { text: "**Shortest stay** and **Longest stay**: how long the table is theirs. Tick **They keep the table until closing time** for late bars." },
          { text: "**+ Add a rule for bigger groups** gives big parties longer: for example, groups of 6 or more stay at least 2 hours." },
        ],
      },
      {
        heading: "5. When people can book",
        steps: [
          { text: "Tick the days it runs, or use **Every day**, **Weekdays** or **Fri to Sun**." },
          { text: "Set **First arrival** and **Last arrival** for each day. Leave them blank to take bookings across that day's opening hours. **Open for bookings** sets how far ahead guests can book, like up to 60 days." },
          { text: "**Minimum notice**: how close to the time people can still book. **Stop taking bookings**: a hard cut-off days before (bottomless brunch often closes 2 days before)." },
          { text: "Tick **Offer a waitlist when it's full** to let guests leave their details for a cancellation." },
        ],
      },
      {
        heading: "6. Where they sit",
        steps: [
          { text: "Tick the areas it can use and put them in **Fill order**." },
          { text: "Choose **Just enough tables for the group** (normal), **A whole area** (area hire) or **The whole venue** (private hire)." },
        ],
      },
      {
        heading: "7. Payment",
        steps: [
          { text: "**Nothing up front**, **Card guarantee** (card details taken, a no-show fee only charged if they don't come), **A set amount per booking**, or **An amount per guest**." },
          { text: "For a pre-order, choose **Choose from a menu when booking, pay on the day** or **Choose from a menu and pay in full when booking**, then pick the **Menu** and how many items each guest picks." },
          { text: "Card payments need your payment account set up first: see Payments." },
        ],
        example: "Bottomless brunch: 2 to 12 guests, exactly 90 minutes, Saturday and Sunday 11:00 to 15:00, £35 per guest paid when booking, stop taking bookings 2 days before.",
      },
      {
        heading: "8. Extras and Advanced",
        steps: [
          { text: "**Extras**: tick the extras guests can add to this booking type (made in Settings, Extras)." },
          { text: "**Advanced** holds the rest: start times every 15 or 30 minutes, whether online bookings confirm straight away or come in as enquiries for big groups, special dates for just this type, and its colour on the diary." },
        ],
      },
      {
        heading: "9. Check what guests will see",
        steps: [
          { text: "Press **Save changes**, then scroll to **What guests see**. Pick a date and a number of guests and press **Show times**: these are exactly the times your booking page will offer." },
        ],
      },
    ],
    questions: [
      { q: "My booking type isn't on the booking page.", a: "Check Show on the booking page is ticked, it runs on the day chosen (When people can book), and your venue is live (Settings, Booking rules)." },
      { q: "No times are offered on a day it should run.", a: "Use What guests see at the bottom of the booking type to test it. Usually it's the Minimum notice, Stop taking bookings, every table being full, or your opening hours that day." },
      { q: "The order on the booking page is wrong.", a: "On the Booking types list, drag them into the order you want." },
    ],
    related: ["booking-rules", "menus", "extras"],
  },
  {
    slug: "booking-rules",
    title: "Booking rules",
    group: "Bookings",
    summary: "Rules for the whole venue: pausing online booking, cancellations, busy times, references.",
    audience: "managers",
    intro: "These apply to every booking type at the venue. Rules for one kind of booking, like party sizes or deposits, are on that booking type.",
    sections: [
      {
        heading: "Pausing online booking",
        steps: [
          { text: "Open **Settings**, then **Booking rules**." },
          { text: "Untick **Take bookings online** and press **Save booking rules**. Your booking page shows your phone and email instead. Staff can still add bookings in the diary.", image: "rules-online" },
          { text: "Tick it again when you're ready to take bookings online again." },
        ],
        example: "Closed for a week's refit: untick on the Sunday night, tick again the day before you reopen.",
      },
      {
        heading: "Free cancellation",
        steps: [
          { text: "Type how many hours before the booking guests can cancel for free in **Free cancellation up to**.", image: "rules-cancel" },
          { text: "Guests who cancel online before then get their deposit back automatically. After it, the deposit is kept. Your terms on the booking page say the same." },
        ],
        example: "48 hours: a guest cancelling on Thursday evening for Saturday night gets their deposit back. On Friday evening they don't.",
      },
      {
        heading: "Busy times",
        steps: [
          { text: "Under **Busy times**, set **Most bookings arriving together** and **Most guests arriving together** in any 30 minutes, across every booking type. Leave blank for no limit.", image: "rules-busy" },
          { text: "When a time is full, the booking page offers the next time with room." },
        ],
        example: "A small kitchen: at most 6 bookings or 20 guests arriving in any 30 minutes.",
      },
      {
        heading: "Booking references",
        steps: [{ text: "**Reference start** is the 2 to 8 letters at the front of every booking reference, like FOX in FOX-1042. Press **Save booking rules**." }],
      },
    ],
    questions: [
      { q: "There's no Take bookings online box.", a: "Your venue hasn't been switched live yet. Finish the checklist on Settings and press Ask us to go live." },
      { q: "Can a guest cancel after the free cancellation time?", a: "They can still cancel online, but the deposit isn't refunded. Staff can always refund from the booking if you choose to." },
    ],
    related: ["booking-types", "payments"],
  },
  {
    slug: "payments",
    title: "Payments",
    group: "Bookings",
    summary: "How deposits, pre-orders and payment links reach your bank.",
    audience: "owners",
    intro: "Guests pay on your payment provider's secure page and the money goes straight into your own account. Book Me In never holds it.",
    sections: [
      {
        heading: "Getting set up",
        body: ["We connect your payment account for you, so your account keys are never typed into Book Me In by anyone at your venue."],
        steps: [
          { text: "Open **Settings**, then **Payments**." },
          { text: "If it says Not set up yet, press **Ask us to set up payments**. We'll be in touch, usually the same day.", image: "payments-status" },
          { text: "When it's done, the page says **Card payments are set up**, with your registered company name and the date it was connected. We run a £1 test payment (refunded) to prove it works." },
        ],
      },
      {
        heading: "What guests pay and when",
        body: [
          "- Deposits and pay-in-full booking types: when they book online.",
          "- Card guarantees: card details when they book, a no-show fee only if they don't come.",
          "- Payment links: whenever staff press Request a payment on a booking.",
          "- Refunds: automatically when a guest cancels inside your free cancellation time.",
        ],
      },
    ],
    questions: [
      { q: "Our company name on the payment page is wrong.", a: "It must match your payment contract exactly. On the Payments page press Ask us to change it." },
      { q: "Where do I see what's been paid?", a: "Reports, Payments lists every payment and refund, and Payments CSV downloads it." },
    ],
    related: ["booking-rules", "booking-details", "reports"],
  },
];
