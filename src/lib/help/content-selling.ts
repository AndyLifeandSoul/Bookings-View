import type { HelpArticle } from "./types";

/** Guests and selling, Getting bookings and Your business. */
export const SELLING_ARTICLES: HelpArticle[] = [
  {
    slug: "emails",
    title: "Emails and alerts",
    group: "Guests and selling",
    summary: "What your team is emailed about, and putting guest emails in your own words.",
    audience: "managers",
    intro: "Book Me In emails guests for you: a confirmation, a reminder, and a thank-you after their visit. It can also email your team when online bookings come in. This page decides both.",
    sections: [
      {
        heading: "Alerts to your team",
        steps: [
          { text: "Open **Settings**, then **Emails and alerts**." },
          { text: "Under **Alerts to your team**, type who should get them in **Send alerts to**, or leave it blank to use the venue's email.", image: "emails-alerts" },
          { text: "Tick what you want: **New bookings** (sent once paid, if the booking takes payment), **New enquiries**, **Cancellations**, and a **Morning summary** listing the day's bookings." },
          { text: "Press **Save alerts**. Alerts are only for online bookings: ones staff add in the diary don't send them." },
        ],
      },
      {
        heading: "Guest emails in your own words",
        body: [
          "Three emails can be reworded: **Booking confirmed** (as soon as a booking is confirmed or paid for), **Reminder** (about 24 hours before) and **Thank you** (the morning after, with your Google review link).",
          "The booking details, payments, the Manage booking button and the calendar link are always included, so you only write the words around them.",
        ],
        steps: [
          { text: "Find the email under **Emails to guests**. Each one shows **Standard wording** or **Your wording**.", image: "emails-copy" },
          { text: "Change the **Subject**, the opening, and the **Closing note**. You can drop in {name}, {venue}, {date}, {time}, {guests} or {ref} and they're filled in for each guest." },
          { text: "Check the **Preview** beside it, then press the save button under that email (for example **Save booking confirmed email**)." },
        ],
        example: "Closing note on the confirmation: \"Parking is free after 6pm on the High Street. Dogs are welcome on the terrace.\"",
      },
    ],
    questions: [
      { q: "A guest didn't get a reminder.", a: "Reminders only go to guests who booked more than 36 hours ahead. Someone who booked this morning for tonight already has their confirmation." },
      { q: "We're not getting alerts.", a: "Check the address in Send alerts to, the boxes are ticked, and your junk folder. Remember they're only for online bookings." },
      { q: "How do I go back to the standard wording?", a: "Clear the boxes for that email and save it." },
    ],
    related: ["messages", "venue-profile"],
  },
  {
    slug: "menus",
    title: "Food and drink menus",
    group: "Guests and selling",
    summary: "Menus guests order from when a booking needs a pre-order.",
    audience: "managers",
    intro: "A pre-order menu lets guests choose their food when they book (or from a link later), so the kitchen knows before they arrive. You build dishes once and use them on as many menus as you like.",
    sections: [
      {
        heading: "1. Categories",
        steps: [
          { text: "Open **Settings**, then **Food and drink menus**." },
          { text: "Under **Categories**, type a **New category name** (Starters, Mains, Desserts, Drinks) and press **Add category**. Drag them into the order they should appear." },
        ],
      },
      {
        heading: "2. Items",
        steps: [
          { text: "Under **Items**, press **Add item**. Give it a **Name**, a **Description**, the **Price (£)**, its **Category** and any **Dietary tags** (V, VG, GF)." },
          { text: "For choices like sauces or swaps, use **Item customisation**: add a step (for example \"Choose your toast\") with its options, then attach it to the items it applies to." },
        ],
      },
      {
        heading: "3. The menu",
        steps: [
          { text: "Under **Menus**, press **New menu**, name it (Bottomless brunch menu), choose which categories it shows, and press **Create menu**." },
          { text: "Open the menu to switch it **Active**, and check the **Customer preview**." },
          { text: "Link it to a booking type: Settings, Booking types, the booking type, **Payment**, pick a pre-order option and the **Menu**." },
        ],
        example: "Brunch: one main per guest, Eggs Royale or Full English, with a choice of toast. At least 1 and at most 1 item per guest.",
      },
    ],
    questions: [
      { q: "The menu isn't offered when guests book.", a: "Check the menu is Active and it's chosen on the booking type under Payment, with a pre-order option picked." },
      { q: "Can guests change their pre-order?", a: "Yes, from the link in their emails, until the booking type's Food choices close time." },
    ],
    related: ["booking-types", "extras"],
  },
  {
    slug: "extras",
    title: "Extras",
    group: "Guests and selling",
    summary: "Add-ons guests buy when they book: prosecco, a cake, balloons.",
    audience: "managers",
    intro: "Extras are things guests can add when they book. They pay for them online with any deposit, and they show on the booking and the run sheet so the team has them ready.",
    sections: [
      {
        heading: "Adding an extra",
        steps: [
          { text: "Open **Settings**, then **Extras**." },
          { text: "Under **Add an extra**, type the **Name** and a short **Description** guests will see.", image: "extras-add" },
          { text: "Type the **Price** and choose **per guest** or **per booking**." },
          { text: "Under **Offered with**, tick the booking types it goes with (tick none to offer it with every booking type), and under **When it's offered** pick the days, or a date range for seasonal ones." },
          { text: "Press **Add extra**." },
        ],
        example: "Prosecco on arrival, \"A glass each as you sit down\", £6 per guest, with Table booking, every day. Birthday cake, £25 per booking.",
      },
    ],
    questions: [
      { q: "Guests can't see the extra.", a: "Check it's offered with that booking type and on that day, and that card payments are set up (extras are paid online)." },
    ],
    related: ["menus", "offers"],
  },
  {
    slug: "offers",
    title: "Offer codes",
    group: "Guests and selling",
    summary: "Codes for money off what guests pay online.",
    audience: "managers",
    intro: "An offer code takes money off what's paid when booking: the deposit, a prepaid menu and extras. Share it in a post, a newsletter or with a partner.",
    sections: [
      {
        heading: "Making a code",
        steps: [
          { text: "Open **Settings**, then **Offer codes**." },
          { text: "Under **New offer code**, type the **Code** guests will enter (letters and numbers only, like XMAS10).", image: "offers-new" },
          { text: "Choose **% of what's paid online** or **pounds off**, and the amount." },
          { text: "Add a **Note for staff** (Instagram Christmas campaign), the **First booking date** and **Last booking date** it works for, and a **Use limit** if you want one." },
          { text: "Press **Create code**." },
        ],
        example: "BRUNCH10: 10% off, bookings 1 to 31 January, up to 50 uses.",
      },
    ],
    questions: [
      { q: "A guest says the code doesn't work.", a: "Check the booking date is between the first and last booking dates, it hasn't hit its use limit, and the booking takes a payment online (codes only take money off what's paid online)." },
    ],
    related: ["extras", "booking-page"],
  },
  {
    slug: "customers",
    title: "Customers",
    group: "Guests and selling",
    summary: "Every guest, their visits, tags and notes, and your marketing list.",
    audience: "managers",
    intro: "Every guest who has booked, matched up across all their bookings, so you can see regulars, no-shows and what they've spent.",
    sections: [
      {
        heading: "Finding a guest",
        steps: [
          { text: "Open **Customers** in the top bar." },
          { text: "Type a name, email or phone number in **Search**, or filter by **Venue**, **Marketing**, booking dates or **Birthday month**, and press **Filter**.", image: "customers-filters" },
          { text: "Click a name to open the guest." },
        ],
      },
      {
        heading: "On a guest's page",
        steps: [
          { text: "See their visits, how many are coming up, no-shows and what they've paid online." },
          { text: "Tick **Tags** like VIP, Regular or Allergies, and add **Private notes**. Press **Save guest details**. Staff see these on every booking for that guest." },
        ],
      },
      {
        heading: "Your marketing list",
        steps: [
          { text: "Press **Marketing list** to show only guests who said yes to marketing.", image: "customers-marketing" },
          { text: "Press **Download CSV** for a file you can import into your email tool." },
        ],
      },
      {
        heading: "If a guest asks you to delete their data",
        steps: [{ text: "Owners: open the guest and, at the bottom, press **Erase**. Their name, email and phone are removed from every booking. This can't be undone." }],
      },
    ],
    questions: [
      { q: "The same person is listed twice.", a: "Guests are matched when enough details agree (name, email, phone, birthday). If they used a different email and phone, they look like two people." },
    ],
    openHref: "/admin/customers",
    openLabel: "Open Customers",
    related: ["reports", "emails"],
  },
  {
    slug: "booking-page",
    title: "Booking page and website",
    group: "Getting bookings",
    summary: "Your booking page links, putting booking on your website, and analytics.",
    audience: "managers",
    intro: "Your booking page is where guests book. Share its link everywhere, and put it on your own website with one line of code.",
    sections: [
      {
        heading: "Links to share",
        steps: [
          { text: "Open **Settings**, then **Booking page and website**." },
          { text: "Under **Links to share** there's a link for each place you'll share it: Instagram bio, Facebook page, Google Business profile, your newsletter and QR codes. Press **Copy link** next to one.", image: "bp-links" },
          { text: "Paste it there. Each link is tagged, so Reports shows how many bookings came from each place." },
          { text: "Straight to one booking type: the links underneath open on that type, for a brunch post or a Christmas campaign." },
        ],
      },
      {
        heading: "On your website",
        steps: [
          { text: "Under **On your website**, press **Copy code** next to either a booking form in the page, or a Book a table button that opens it.", image: "bp-embed" },
          { text: "Paste it into your website where you want booking to appear, or send it to your web designer." },
        ],
      },
      {
        heading: "Analytics",
        steps: [{ text: "Under **Analytics**, add your **Google Analytics 4 ID** (G-XXXXXXX) and/or **Meta pixel ID** and press **Save analytics**. Visits and bookings report to your own accounts." }],
      },
    ],
    questions: [
      { q: "The booking page says you're not taking bookings.", a: "Online booking is paused (Settings, Booking rules) or your venue hasn't been switched live yet (finish the checklist on Settings)." },
    ],
    related: ["venue-profile", "reports"],
  },
  {
    slug: "import",
    title: "Importing bookings",
    group: "Getting bookings",
    summary: "Bringing your upcoming bookings across from another booking system.",
    audience: "managers",
    intro: "Moving from another system? Bring your upcoming bookings across so the diary is complete from day one.",
    before: ["An export of your upcoming bookings as a CSV file from your old system. It needs at least name, date, time, guests and booking type."],
    sections: [
      {
        heading: "Importing",
        steps: [
          { text: "Open **Settings**, then **Import bookings**, and press **Choose a CSV file**.", image: "import-start" },
          { text: "Check the preview. For each booking type in the file, choose which of your booking types it matches." },
          { text: "Rows marked **Don't import these** are past, cancelled or already imported. Rows marked **As enquiry** come in as enquiries." },
          { text: "Press **Import**. Importing the same file again won't create doubles." },
        ],
      },
      {
        heading: "Telling guests",
        steps: [{ text: "Nobody is emailed by the import. When you're ready, use **Email moved bookings a new confirmation** so guests have an email from you they can reply to." }],
      },
    ],
    questions: [{ q: "Some bookings need a table choosing.", a: "No free table fitted them. They're listed after the import: open each on the diary and pick a table." }],
    related: ["getting-started", "emails"],
  },
  {
    slug: "reports",
    title: "Reports",
    group: "Your business",
    summary: "Covers, busy times, where bookings come from, and every payment.",
    audience: "managers",
    intro: "Reports answers the questions you'd otherwise count by hand: how busy were we, when do people arrive, and which posts bring bookings.",
    sections: [
      {
        heading: "Reading the overview",
        steps: [
          { text: "Open **Reports** in the top bar. Pick the venue, or All venues, and a period: Last 7 days, Last 30 days, This month and so on." },
          { text: "**Where bookings came from** shows bookings from each shared link (Instagram, Google, QR codes). **Booking types** shows what sells." },
          { text: "**Covers by day** and **Covers by arrival time** show your busy days and times. **How far ahead people book** helps plan staffing." },
        ],
      },
      {
        heading: "Payments",
        steps: [{ text: "Open **Payments** at the top of Reports for every payment and refund, with dates and bookings. **Payments CSV** downloads it for your accountant." }],
      },
    ],
    openHref: "/admin/reports",
    openLabel: "Open Reports",
    related: ["customers", "booking-page"],
  },
  {
    slug: "team",
    title: "Team and logins",
    group: "Your business",
    summary: "Who can sign in, what they can do, and adding or removing logins.",
    audience: "owners",
    intro: "Give each person the least they need. Owners see everything, managers run the venues you give them, and staff logins use one venue's diary.",
    sections: [
      {
        heading: "Roles",
        body: [
          "- **Owner (every venue)**: everything, including payments, team, plan and erasing guest data.",
          "- **Manager (venues you choose)**: the diary, bookings, customers, reports and settings for their venues.",
          "- **Staff (one venue)**: the diary, enquiries, floor, guest list and messages for one venue. A shared bar login asks for the person's name on every change.",
        ],
      },
      {
        heading: "Adding a login",
        steps: [
          { text: "Open **Settings**, then **Team and logins**." },
          { text: "Under **New account**, type their **Name** and **Email**, pick the **Role**, and the venue (or venues they look after).", image: "team-new" },
          { text: "Press **Create account**. A password is shown once: pass it to them securely. Owners and managers set up two-step sign-in when they first sign in." },
        ],
      },
      {
        heading: "When someone leaves or forgets",
        steps: [
          { text: "**Reset password** gives them a new password (and signs them out everywhere)." },
          { text: "**Deactivate** stops a login working straight away. Their name stays on past bookings." },
          { text: "**Turn off two-step** if they've lost their phone; they set it up again next time." },
        ],
      },
    ],
    questions: [{ q: "Someone's locked out after too many tries.", a: "Press Unlock next to their login, or wait 15 minutes." }],
    openHref: "/admin/staff",
    openLabel: "Open Team and logins",
    related: ["venues"],
  },
  {
    slug: "venues",
    title: "Venues",
    group: "Your business",
    summary: "Adding a venue, switching between venues, and hours for several at once.",
    audience: "owners",
    sections: [
      {
        heading: "Adding a venue",
        steps: [
          { text: "Open **Settings**, then **Venues**, and press **Add venue**." },
          { text: "Type the **Venue name**: its booking page address is made from it. Add the address, phone, email, a **Booking reference code** and your registered **Company name**.", image: "venues-new" },
          { text: "Press **Add venue**. Settings opens on its checklist: work through it as in Getting started, then ask us to go live." },
        ],
      },
      {
        heading: "Switching venues",
        body: ["Settings and the diary show one venue at a time. Use the venue switcher at the top right to change. Settings remembers the last one you opened."],
      },
      {
        heading: "Hours for several venues",
        steps: [{ text: "Settings, Venues, **Special dates for several venues** sets Christmas hours or closures for many venues from one spreadsheet." }],
      },
    ],
    related: ["team", "getting-started"],
  },
];
