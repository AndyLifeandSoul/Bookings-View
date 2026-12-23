import type { HelpArticle } from "./types";

/** Getting started and Running service: what staff do every shift. */
export const SERVICE_ARTICLES: HelpArticle[] = [
  {
    slug: "getting-started",
    title: "Getting started",
    group: "Getting started",
    summary: "From your first sign-in to taking your first online booking.",
    audience: "owners",
    intro:
      "Book Me In runs your bookings: the diary your staff work from, the booking page guests use, and every email in between. This article takes you from an empty account to taking bookings online. Most venues are set up in an afternoon.",
    before: [
      "Your venue's address, phone number and the email address guests should reply to.",
      "Your opening hours, including any odd days coming up (Christmas, bank holidays).",
      "A list of your tables and how many each seats.",
      "Your logo, and a wide photo of the venue for the top of the booking page (optional, but it looks much better).",
    ],
    sections: [
      {
        heading: "1. Sign in and set up two-step sign-in",
        body: ["Owners and managers protect their login with a code from an app on their phone. You only do this once."],
        steps: [
          { text: "Sign in at diary.bookmein.now with the email and password we sent you." },
          { text: "You'll be asked to set up two-step sign-in. Install an authenticator app on your phone (Google Authenticator or Microsoft Authenticator both work) and scan the code on screen." },
          { text: "Type the 6-digit number the app shows and press **Turn on**. From now on you'll type a fresh number from the app each time you sign in on a new device." },
        ],
      },
      {
        heading: "2. Work through the checklist",
        body: ["Open **Settings** in the top bar. Until your venue is taking bookings, a checklist sits at the top of the page showing what's left to do."],
        steps: [
          { text: "Each line of the checklist is one job. An amber circle means it still needs doing, a green tick means it's done. Click any line to go straight to the page that sorts it.", image: "start-checklist" },
          { text: "Everything else lives in the tiles underneath, grouped into Your venue, Bookings, Guests and selling, Getting bookings and Your business. Each tile says how it's set up right now.", image: "start-tiles" },
          { text: "Do the essentials in this order: Venue profile, Hours and closures, Tables and floor plan, then Booking types. Each has its own article in this guide." },
        ],
      },
      {
        heading: "3. Go live",
        body: [
          "When every essential is ticked, an **Ask us to go live** button appears on the checklist. Press it and we check your setup over, then switch your booking page on, usually the same day. You'll get a reply in Help, Your requests.",
          "Once you're live you can pause online booking yourself at any time from Settings, Booking rules, for a refit or a closure.",
        ],
      },
      {
        heading: "4. Share your booking page",
        body: ["Settings, Booking page and website has your booking page link for Instagram, Facebook, Google and QR codes, and a line of code for your own website. See Booking page and website in this guide."],
      },
    ],
    questions: [
      { q: "I can't see the Ask us to go live button.", a: "It only appears once every essential on the checklist has a green tick. Look for an amber circle: that's the one still to do." },
      { q: "I didn't get the code for two-step sign-in.", a: "There's no text message: the code comes from the authenticator app on your phone. Open the app and use the 6-digit number under Book Me In." },
      { q: "I've lost my phone with the authenticator app on it.", a: "Send us a request from Help (or ask another owner to) and we'll turn two-step off for your login so you can set it up again on your new phone." },
    ],
    openHref: "/admin/settings",
    openLabel: "Open Settings",
    related: ["support", "venue-profile", "booking-types"],
  },
  {
    slug: "support",
    title: "Getting help",
    group: "Getting started",
    summary: "Find the answer in the guide, chat with us, or send a request.",
    intro: "Almost everything is answered in this guide. If it isn't, we're a message away.",
    sections: [
      {
        heading: "Search the guide first",
        steps: [
          { text: "Press **Help** in the top right of any page." },
          { text: "Type what you're stuck on in the search box, in your own words: \"move a booking\", \"Christmas hours\", \"refund\". Matching articles appear as you type." },
          { text: "Each article has the steps, close-up pictures of every button, and a section at the bottom called If something's not right with the usual problems." },
        ],
      },
      {
        heading: "Chat with us",
        body: [
          "Online chat is available Monday to Friday, 10:30am to 3:30pm. When we're online, a **Chat with us** button with a green dot appears in the bottom right corner of every page.",
        ],
        steps: [
          { text: "Press **Chat with us** in the bottom right corner." },
          { text: "Type your question and press the send arrow. Tell us which venue, and which booking if it's about one." },
          { text: "Our reply appears in the same box. If you close it, we'll email you when we reply, and the button shows a red number for new replies." },
        ],
      },
      {
        heading: "Send a request",
        body: ["Email support is provided 7 days a week, 8am to 5pm."],
        steps: [
          { text: "At the bottom of any article, under **Did this solve it?**, press **No**, then **Send us a request**. (If a search finds nothing, there's an **Ask us instead** link too.)" },
          { text: "Fill in What's wrong and the Details. Pick the venue and **How urgent** it is: Stopping us trading, Needs sorting today or No rush." },
          { text: "Leave **Send a screenshot of the page you were on** ticked: it shows us exactly what you saw. Press **Send to support**." },
          { text: "We tell you straight away when to expect a reply. Our reply comes by email and appears in Help, **Your requests**." },
        ],
      },
    ],
    questions: [
      { q: "I can't see the Chat with us button.", a: "It only shows when we're online, Monday to Friday 10:30am to 3:30pm. Outside those times send a request instead and we'll reply by email." },
      { q: "When will you reply to my request?", a: "Stopping us trading: within the hour while we're open (8am to 5pm), otherwise by 9am. Needs sorting today: by 5pm if you ask before 1pm, otherwise by noon the next day. No rush: by 5pm the next day." },
    ],
    related: ["getting-started"],
  },
  {
    slug: "diary",
    title: "The diary",
    group: "Running service",
    summary: "Every table and booking for the day, live: reading it, moving bookings, notes.",
    intro: "The diary is where service happens. It shows every table down the side and the time across the top, with each booking as a coloured block on the table it's sat at.",
    sections: [
      {
        heading: "Finding your way around",
        steps: [
          { text: "Open **Diary** in the top bar. If you run more than one venue, pick the venue first; the venue switcher at the top right changes it." },
          { text: "Use **Prev** and **Next** to move a day at a time, or click the date to pick any day from the calendar.", image: "diary-dates" },
          { text: "The panel on the left lists the day's bookings in time order, with how many guests and which table. The numbers show bookings and covers for the day." },
          { text: "Zoom with **1 hr**, **4 hrs** or **Full day** to see more or less of the evening at once.", image: "diary-zoom" },
        ],
      },
      {
        heading: "Reading a booking",
        steps: [
          {
            text: "Each block is one booking: the guest's name, how many, and the start time. The colour tells you where it's at: light green is booked, dark green is checked in, and finished bookings fade back.",
            image: "diary-booking",
          },
          { text: "Small icons on the block flag what to look out for: a pre-order, a message from the guest, an occasion like a birthday, or a payment." },
          { text: "The red line is the time now. Shaded areas are times you're closed or not taking arrivals." },
          { text: "Click a block to open the booking: check them in, change the details, take a payment or reply to the guest. See A booking's page." },
        ],
      },
      {
        heading: "Moving a booking",
        steps: [
          { text: "Drag the block to another table, or along the row to another time, and let go." },
          { text: "If you drop it on a table that's already taken, you're asked whether to **swap** the two bookings or **share** the table. Pick one, or cancel to put it back." },
          { text: "On a shared venue login you're asked for your name the first time, so the booking's history shows who moved it." },
        ],
      },
      {
        heading: "Shift notes and the toolbar",
        steps: [
          { text: "**Add note** puts a note at the top of the day for whoever's on shift, like \"Live music 7 to 9\" or \"Kitchen closes at 8\". Notes print on the run sheet." },
          {
            text: "The toolbar along the top: **Refresh** reloads the day (it also refreshes by itself every 45 seconds), **New** adds a booking, walk-in or enquiry, and **Floor**, **Guest list**, **Run sheet** and **List view** open the other views of the same day.",
            image: "diary-toolbar",
          },
        ],
      },
    ],
    questions: [
      { q: "A booking I know about isn't on the diary.", a: "Check the date at the top. Then check it isn't cancelled: search for the guest in Bookings or Customers. Enquiries that aren't confirmed yet are in Enquiries, not on the diary." },
      { q: "The diary looks out of date.", a: "Press Refresh. It also updates by itself every 45 seconds, so changes made on another device show up shortly." },
      { q: "I can't drop a booking on a table.", a: "The table may be too small for the party, or closed for that time (an area closure or a special date). Try a bigger table, or a combination of tables." },
      { q: "Why is part of the day shaded?", a: "You're closed then, or it's a time with no arrivals set on a special date. Bookings already there still show." },
    ],
    openHref: "/admin/diary",
    openLabel: "Open the diary",
    related: ["taking-bookings", "booking-details", "floor-and-door"],
  },
  {
    slug: "taking-bookings",
    title: "Taking bookings, walk-ins and enquiries",
    group: "Running service",
    summary: "Adding a phone booking, putting walk-ins on a table, and noting an enquiry.",
    intro: "Everything staff add starts from the **New** button on the diary. Online bookings arrive by themselves.",
    sections: [
      {
        heading: "A phone or in-person booking",
        steps: [
          { text: "On the diary press **New**, then **Booking**.", image: "new-menu" },
          { text: "Under **When**, pick the booking type (for example Table booking), the date, how many guests and the time. Only times that are free are offered." },
          { text: "Under **Guest**, type their name and either an email or a phone number (an email lets them get the confirmation)." },
          { text: "Under **Tables**, the best free table is suggested: press **Use this**, or tick different tables yourself." },
          { text: "Under **Finish**, leave **Email the guest a confirmation** ticked if they've given an email, check the summary line, and press **Add booking**.", image: "new-booking-finish" },
        ],
      },
      {
        heading: "A walk-in",
        body: ["A walk-in puts people on a table now without taking their details, so the table isn't offered online while they're sat there."],
        steps: [
          { text: "On the diary press **New**, then **Walk-in**." },
          { text: "Pick how many, the table (or tables) and the booking type, and press **Add walk-in**. It appears on the diary straight away." },
        ],
      },
      {
        heading: "An enquiry",
        body: ["For big groups, private hire, Christmas parties and anything you need to price or check first. It goes into Enquiries, not on the diary, until you confirm it."],
        steps: [
          { text: "On the diary press **New**, then **Enquiry** (or **Add enquiry** on the Enquiries page)." },
          { text: "Fill in the booking type, date, party size and the guest's name and contact details. **Taken by** is your name, and **Rough budget** and **Notes** help whoever picks it up." },
          { text: "Press **Add enquiry**. It appears in the New column on Enquiries. See Enquiries for what happens next." },
        ],
      },
    ],
    questions: [
      { q: "The time I want isn't offered.", a: "Every table that fits the party is taken then, or it's outside the booking type's hours, or it's too close to now for its notice period. Try another time, or a different booking type." },
      { q: "The guest has no email.", a: "A phone number is enough. They won't get a confirmation email, so read the booking back to them." },
      { q: "I added the booking on the wrong day.", a: "Open the booking, change the date and press Save changes. Leave the email tick-box on and they'll get the new details." },
    ],
    related: ["diary", "enquiries", "booking-details"],
  },
  {
    slug: "booking-details",
    title: "A booking's page",
    group: "Running service",
    summary: "Checking in, changing a booking, payments, cancelling, history and messages.",
    intro: "Click any booking on the diary (or in Bookings) to open its page. Everything about that one booking is here.",
    sections: [
      {
        heading: "On the night",
        steps: [
          { text: "**Check in** when they arrive: the block on the diary turns dark green.", image: "booking-checkin" },
          { text: "Running late? **+5 min**, **+10 min** and **+15 min** note it on the booking so the floor knows." },
          { text: "**No show** if they don't turn up. If the booking had a card guarantee, you can charge the no-show fee from the payments section." },
        ],
      },
      {
        heading: "Changing a booking",
        steps: [
          { text: "Under **Details**, change what you need: name, contact details, date, times, party size, occasion, allergies, the guest's requests or a staff note (the guest never sees staff notes)." },
          {
            text: "Press **Save changes**. If the date, time or party size changed, the tick-box beside it emails the guest the new details. It's on by default; untick it if you've already told them.",
            image: "booking-save",
          },
          { text: "To move tables, open **Tables** under Details and press **Change**, or drag the booking on the diary." },
        ],
      },
      {
        heading: "Taking a payment",
        steps: [
          { text: "Under **Payments**, type the amount, pick what it's for (Deposit, Balance / top-up or Full payment) and add a description the guest will see.", image: "booking-payment" },
          { text: "Press **Request a payment**. The guest gets an email with a secure link to pay." },
          { text: "When they pay, it shows here as paid straight away and the guest gets a receipt by email." },
        ],
        example: "A table of 8 adds a birthday cake the day before. Amount 25, Purpose Balance / top-up, Description \"Birthday cake\", then Request a payment.",
      },
      {
        heading: "Cancelling",
        steps: [
          { text: "Under **Cancel booking**, type a reason if you want it in the email (\"Kitchen closed for repairs\")." },
          { text: "Leave **Email the guest to say it's cancelled** ticked, and press **Cancel this booking**. The table frees up straight away." },
        ],
      },
      {
        heading: "History and messages",
        steps: [
          { text: "**History** lists every change: who made it and when." },
          { text: "**Messages** shows every email sent to the guest and every reply they've sent. Type in **Reply** and press **Send reply** to answer: it goes to their email." },
          { text: "**Resend confirmation** at the top sends their confirmation again if they can't find it." },
        ],
      },
    ],
    questions: [
      { q: "The guest says they didn't get the confirmation.", a: "Check the email address under Details, correct it if needed and press Save changes, then press Resend confirmation. Ask them to check their junk folder." },
      { q: "A payment shows as waiting even though they paid.", a: "It normally updates within a minute. If it's still waiting after 15 minutes, send us a request with the booking reference and we'll check it with the payment provider." },
      { q: "How do I refund?", a: "Cancellations before the free cancellation time are refunded automatically. For anything else, send us a request with the booking reference and amount." },
    ],
    related: ["diary", "payments", "messages"],
  },
  {
    slug: "enquiries",
    title: "Enquiries",
    group: "Running service",
    summary: "Big groups, parties and private hire: from first contact to a confirmed booking.",
    intro: "An enquiry is a booking that needs a person: a big group, private hire, a Christmas party, or one made too late to confirm automatically. Enquiries are tracked on their own board until they're confirmed or lost.",
    sections: [
      {
        heading: "Where enquiries come from",
        body: [
          "- A guest books online for more people than a booking type confirms by itself.",
          "- A booking type that always enquires, like private hire.",
          "- A guest books with less notice than the booking type needs.",
          "- Staff add one with New, then Enquiry.",
          "The guest is emailed to say you've got it and will be in touch.",
        ],
      },
      {
        heading: "Working through the board",
        steps: [
          { text: "Open **Enquiries** in the top bar. Columns show where each one is: **New**, **Contacted**, **Proposal sent**, then won or lost.", image: "enquiries-board" },
          { text: "Use **All**, **Mine** and **Follow-ups due** at the top to see only what you need." },
          { text: "Click an enquiry to open it, read the details, and move it on: contact the guest, then confirm, decline or send a proposal." },
        ],
      },
      {
        heading: "Sending a proposal",
        steps: [
          { text: "In the enquiry, set the price and what's included, and the deposit to secure it." },
          { text: "Split the deposit into stages if you like, such as 50% now and the rest a week before." },
          { text: "Send it. The guest gets an email with the proposal and a link to pay. When they pay the deposit, the booking confirms and appears on the diary." },
        ],
      },
      {
        heading: "Declining",
        body: ["Declining sends a polite email that makes it clear nothing was booked, so the guest doesn't turn up thinking they're confirmed."],
      },
    ],
    questions: [
      { q: "A guest booked online but it went to Enquiries.", a: "Their party was bigger than the booking type confirms by itself, or they booked with less notice than it needs. Both are set on the booking type, under Advanced." },
      { q: "How do I stop big groups becoming enquiries?", a: "Open the booking type in Settings, Booking types, open Advanced, and under Online bookings choose Confirm straight away, or raise the group size in Enquiry for groups bigger than." },
    ],
    openHref: "/admin/enquiries",
    openLabel: "Open Enquiries",
    related: ["taking-bookings", "booking-types"],
  },
  {
    slug: "messages",
    title: "Messages",
    group: "Running service",
    summary: "Replies from guests: unread ones flagged, all of them on the booking they're about.",
    intro: "Every email a guest gets from you can be replied to. Their reply lands on the booking it's about and in Messages, so nothing gets lost in an inbox.",
    sections: [
      {
        heading: "Reading and answering",
        steps: [
          { text: "A number next to **Messages** in the top bar shows how many replies are unread." },
          { text: "Open **Messages**. Unread replies are at the top in bold with a dot; below them is every reply from the last 60 days, newest first. **Replied** means someone has already answered it." },
          { text: "Click one to open the booking. Type your answer under **Messages**, in **Reply**, and press **Send reply**. It goes to the guest by email." },
          { text: "Opening a booking marks its replies read. Not the one dealing with it? Press **Mark as unread** next to Messages on the booking and it goes back to the top of Messages for whoever is." },
        ],
      },
      {
        heading: "Where else replies show",
        steps: [
          { text: "On the **Enquiries** board, a card with an unread reply has a coloured edge and an **unread** label." },
          { text: "In the **diary**, a booking with an unread reply has a speech bubble on it, and in the list down the side." },
        ],
      },
    ],
    questions: [
      { q: "Do replies also come to our email inbox?", a: "Yes. A copy goes to your venue's email address too, but answering from the booking keeps the whole conversation in one place." },
      { q: "A reply I saw has gone from the top of Messages.", a: "Someone opened the booking, which marks it read. It's still in the list below, without the dot. Press Mark as unread on the booking to flag it again." },
      { q: "A guest says they replied but nothing arrived.", a: "Check the booking's history for a line about an email that wasn't passed on (spam, an automatic reply, or more than 30 days after the booking). If there's nothing at all, contact us from Help." },
    ],
    openHref: "/admin/messages",
    openLabel: "Open Messages",
    related: ["booking-details", "emails"],
  },
  {
    slug: "floor-and-door",
    title: "Floor, guest list and run sheet",
    group: "Running service",
    summary: "The room live, the names on the door, and a printout for the shift.",
    sections: [
      {
        heading: "Floor",
        steps: [
          { text: "Open **Floor** from the diary toolbar (staff logins have it in the top bar). It shows your floor plan live: who's sat where, who's due next and which tables are free.", image: "floor-plan-live" },
          { text: "Switch between areas with the buttons at the top. Lay the plan out in Settings, Tables and floor plan." },
        ],
      },
      {
        heading: "Guest list",
        steps: [
          { text: "Open **Guest list** from the diary toolbar. It's the door list for one night." },
          { text: "To add someone, fill in **Name on the door**, how many **People**, **Arrive by** if they've a cut-off, and a note or phone number. Press **Add to the list**.", image: "guestlist-add" },
          { text: "On the night, use **Find** to search the list and tick people in as they arrive. The top line counts how many are in." },
        ],
      },
      {
        heading: "Run sheet",
        steps: [
          { text: "Open **Run sheet** from the diary toolbar. It lists the day's bookings in time order: name, guests, table, booking type, details, money and arrival." },
          { text: "Allergies and dietary needs are listed on their own at the bottom, and shift notes at the top." },
          { text: "Press **Print**. Use **Previous day** and **Next day** to print another day." },
        ],
      },
    ],
    questions: [{ q: "The floor plan is empty.", a: "Tables haven't been placed on the plan yet. A manager does that in Settings, Tables and floor plan, on the Floor plan tab." }],
    related: ["diary", "tables"],
  },
];
