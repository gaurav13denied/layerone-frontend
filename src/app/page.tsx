import Link from "next/link";
import { Icon, Logo } from "@/components/icons";
import { LeadForm } from "@/components/lead-form";
import { ThemeToggle } from "@/components/theme-toggle";

const AREAS = [
  { icon: "orders", title: "Orders & CRM", text: "Clients, orders and parcels in one place, with markers for printed, sent, delivered, billed and paid." },
  { icon: "chat", title: "WhatsApp to order", text: "Tag a client's WhatsApp list and it becomes a draft order. Approve it with one tap." },
  { icon: "bag", title: "Online orders", text: "Amazon, Flipkart and website orders in one list, shipped from shelf stock the plan keeps topped up." },
  { icon: "plan", title: "Weekly printer plan", text: "Every open order split across your printers by due date and real capacity." },
  { icon: "printer", title: "Live printing & harvest", text: "Finished plates are counted from live printer data. Confirm good pieces at the plate." },
  { icon: "spool", title: "Filament", text: "Stock in kg, a buy list before you run short, and waste tracked from failed prints." },
  { icon: "truck", title: "Stock & delivery", text: "See what is printed and ready to ship, then follow each parcel to the client's door." },
  { icon: "bill", title: "GST billing", text: "A bill per parcel from one price list, sent on WhatsApp. Paid and unpaid at a glance." },
  { icon: "chart", title: "Reports", text: "Printer use, on-time delivery, money owed and filament spend, without a spreadsheet." },
];

const BEFORE_AFTER = [
  ["Orders arrive on WhatsApp and get retyped into sheets", "A tagged message becomes a draft order"],
  ["Nobody is sure which printer should print what", "A weekly plan per printer, built from due dates"],
  ["Plates finish and sit uncleared", "Each finish is a reminder with the next job"],
  ["Printed counts are guessed or written on paper", "Counted from the printer, confirmed at harvest"],
  ["Filament runs out mid-job", "A buy list before stock runs short"],
  ["Bills are made late, and nobody knows who owes", "A bill on delivery, paid markers on every order"],
];

const STEPS = [
  { n: "01", title: "Order comes in", text: "Typed in, read from WhatsApp, or pulled from Amazon, Flipkart and your website." },
  { n: "02", title: "The plan fills your printers", text: "Once a week the app splits all work across printers by due date and capacity." },
  { n: "03", title: "Print, harvest, ship", text: "Live printer data counts plates. Pack a parcel from printed stock in one tap." },
  { n: "04", title: "Bill and get paid", text: "The bill is made on delivery and sent on WhatsApp. Payments close the loop." },
];

const FAQ = [
  ["Which printers does it work with?", "Bambu Lab printers connect through your Bambu account. Klipper and Prusa printers are supported through Moonraker and PrusaLink, and any other printer can be tracked with manual Started / Finished taps."],
  ["Does the app control my printers?", "No. LayerOne only reads printer status. It never starts, stops or changes a print."],
  ["Do my clients need to install anything?", "No. Clients keep using WhatsApp. They get order confirmations, tracking links and bills as normal messages you send with one tap."],
  ["Can my team have different access?", "Yes. Add your team and give each person a role: manager, operator, packer or accountant. Everyone sees only the areas they work in."],
  ["I only have one location. Is this too much?", "A one-site farm never sees location filters. You only get the parts you switch on."],
];

function Check() {
  return (
    <span className="grid place-items-center w-5 h-5 rounded-full bg-pri/15 text-pri flex-none mt-0.5">
      <Icon name="check" size={13} strokeWidth={2.6} />
    </span>
  );
}

/** A static picture of the Home dashboard for the hero. */
function DashboardPreview() {
  const tiles = [
    ["Orders", "4", "open orders", "urg"],
    ["Weekly plan", "86%", "of capacity used", ""],
    ["Printing", "5/8", "printers printing", "att"],
    ["Billing", "₹64,200", "owed to you", ""],
  ];
  const printers = [
    ["P1S-1", "Desk Dragon White ×8", 74, "pri"],
    ["A1-3", "Phone Holder ×6", 88, "pri"],
    ["X1C-1", "Desk Dragon Black ×8", 47, "pri"],
    ["P1S-2", "Stopped at 62%", 62, "urg"],
  ] as const;
  return (
    <div aria-hidden="true" className="relative rounded-xl border border-line bg-bg shadow-[var(--shadow-lg)] overflow-hidden">
      <div className="flex items-center gap-2 px-4 h-10 border-b border-line bg-s1">
        <i className="w-2.5 h-2.5 rounded-full bg-s3" />
        <i className="w-2.5 h-2.5 rounded-full bg-s3" />
        <i className="w-2.5 h-2.5 rounded-full bg-s3" />
        <span className="ml-3 font-mono text-[11px] text-dim">app.layerone.in · Printhaus 3D</span>
      </div>
      <div className="p-5 sm:p-6 flex flex-col gap-5">
        <div>
          <div className="lbl">Good morning, Anil</div>
          <div className="text-2xl font-bold mt-1">3 urgent, 7 need attention</div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {tiles.map(([nm, n, l, lv]) => (
            <div key={nm} className="relative card !rounded-2xl p-3.5 overflow-hidden">
              {lv && <i className={`absolute inset-x-0 top-0 h-[3px] ${lv === "urg" ? "bg-urg" : "bg-att"}`} />}
              <div className="text-[12.5px] font-semibold">{nm}</div>
              <div className="text-2xl font-bold mt-3 tabular-nums">{n}</div>
              <div className="text-[11.5px] text-mut">{l}</div>
            </div>
          ))}
        </div>
        <div className="card !rounded-2xl p-4 flex flex-col gap-3">
          <div className="lbl">Printers, live</div>
          {printers.map(([name, job, pct, tone]) => (
            <div key={name} className="grid grid-cols-[64px_1fr_40px] items-center gap-3 text-[13px]">
              <span className="font-mono text-mut">{name}</span>
              <div>
                <div className="truncate">{job}</div>
                <div className="bar mt-1.5"><i style={{ width: `${pct}%`, background: tone === "urg" ? "var(--color-urg)" : undefined }} /></div>
              </div>
              <span className="text-right tabular-nums text-mut">{pct}%</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function Landing() {
  return (
    <div className="bg-page">
      {/* nav */}
      <header className="sticky top-0 z-40 border-b border-line/60 bg-page/80 backdrop-blur-xl">
        <div className="mx-auto max-w-6xl px-5 h-16 flex items-center gap-6">
          <Link href="/" aria-label="LayerOne home"><Logo /></Link>
          <nav className="hidden md:flex items-center gap-6 ml-6 text-sm text-mut">
            <a href="#features" className="hover:text-fg">Features</a>
            <a href="#how" className="hover:text-fg">How it works</a>
            <a href="#pricing" className="hover:text-fg">Pricing</a>
            <a href="#faq" className="hover:text-fg">FAQ</a>
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle />
            <Link href="/login" className="btn btn-ghost btn-sm">Log in</Link>
            <Link href="/signup" className="btn btn-pri btn-sm hidden sm:inline-flex">Start free trial</Link>
          </div>
        </div>
      </header>

      <main>
        {/* hero */}
        <section className="relative overflow-hidden">
          <div className="absolute inset-0 glow" />
          <div className="absolute inset-0 grid-lines" />
          <div className="relative mx-auto max-w-6xl px-5 pt-16 sm:pt-24 pb-20 grid lg:grid-cols-[1.05fr_1fr] gap-12 lg:gap-14 items-center">
            <div className="rise">
              <span className="pill pill-pri"><span className="dot dot-ok pulse-dot" />Built by a print farm, for print farms</span>
              <h1 className="font-extrabold tracking-tight text-[42px] leading-[1.04] sm:text-6xl mt-5 text-balance">
                Run your whole print farm from <span className="text-grad">one screen</span>.
              </h1>
              <p className="text-lg text-mut mt-5 max-w-xl leading-relaxed">
                From WhatsApp order to paid bill. LayerOne plans every printer, counts every plate,
                tracks every parcel and sends the GST bill, so nothing gets retyped or forgotten.
              </p>
              <div className="flex flex-wrap gap-3 mt-8">
                <Link href="/signup" className="btn btn-pri btn-lg">Start free trial <Icon name="arrow" size={18} /></Link>
                <a href="#demo" className="btn btn-ghost btn-lg">Book a demo</a>
              </div>
              <ul className="flex flex-wrap gap-x-6 gap-y-2 mt-7 text-sm text-mut">
                <li className="flex gap-2"><Check />14-day free trial</li>
                <li className="flex gap-2"><Check />No card needed</li>
                <li className="flex gap-2"><Check />Works on your phone</li>
              </ul>
            </div>
            <div className="rise [animation-delay:120ms]">
              <DashboardPreview />
            </div>
          </div>
        </section>

        {/* integrations strip */}
        <section className="border-y border-line bg-bg">
          <div className="mx-auto max-w-6xl px-5 py-6 flex flex-wrap items-center justify-center gap-x-10 gap-y-3 text-sm text-dim">
            <span className="lbl">Connects with</span>
            {["Bambu Lab", "Klipper", "WhatsApp", "Shiprocket", "Amazon", "Flipkart", "Shopify", "Google Calendar"].map((x) => (
              <span key={x} className="font-medium text-mut">{x}</span>
            ))}
          </div>
        </section>

        {/* before / after */}
        <section className="mx-auto max-w-6xl px-5 py-20 sm:py-24">
          <div className="max-w-2xl">
            <div className="lbl text-pri">The problem</div>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight mt-3 text-balance">
              A print farm runs on WhatsApp, sheets and memory. Until it doesn&apos;t.
            </h2>
          </div>
          <div className="card mt-10 overflow-hidden">
            <div className="hidden sm:grid grid-cols-2 border-b border-line">
              <div className="lbl px-6 py-3.5">Today</div>
              <div className="lbl px-6 py-3.5 border-l border-line text-pri">With LayerOne</div>
            </div>
            {BEFORE_AFTER.map(([a, b]) => (
              <div key={a} className="grid sm:grid-cols-2 border-b border-line last:border-0">
                <div className="px-6 pt-4 pb-1 sm:py-4 text-mut">{a}</div>
                <div className="px-6 pt-1 pb-4 sm:py-4 sm:border-l border-line flex gap-3"><Check />{b}</div>
              </div>
            ))}
          </div>
        </section>

        {/* features */}
        <section id="features" className="bg-bg border-y border-line">
          <div className="mx-auto max-w-6xl px-5 py-20 sm:py-24">
            <div className="max-w-2xl">
              <div className="lbl text-pri">Everything in one app</div>
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight mt-3 text-balance">
                Every part of the farm, connected. Type a fact once.
              </h2>
              <p className="text-mut mt-4 text-lg">
                Switch on only the parts you need. A fact entered in one place is reused everywhere else.
              </p>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-10">
              {AREAS.map((a) => (
                <div key={a.title} className="card p-6 transition-colors hover:border-pri2/60">
                  <span className="grid place-items-center w-11 h-11 rounded-xl bg-pri/12 text-pri">
                    <Icon name={a.icon} size={22} />
                  </span>
                  <h3 className="font-bold text-lg mt-4">{a.title}</h3>
                  <p className="text-mut mt-1.5 leading-relaxed">{a.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* how it works */}
        <section id="how" className="mx-auto max-w-6xl px-5 py-20 sm:py-24">
          <div className="max-w-2xl">
            <div className="lbl text-pri">How it works</div>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight mt-3">
              One order, end to end.
            </h2>
          </div>
          <ol className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-10">
            {STEPS.map((s) => (
              <li key={s.n} className="card p-6">
                <div className="font-mono text-pri text-sm">{s.n}</div>
                <h3 className="font-bold text-lg mt-3">{s.title}</h3>
                <p className="text-mut mt-1.5 leading-relaxed">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* pricing */}
        <section id="pricing" className="bg-bg border-y border-line">
          <div className="mx-auto max-w-6xl px-5 py-20 sm:py-24 grid lg:grid-cols-2 gap-10 items-center">
            <div>
              <div className="lbl text-pri">Pricing</div>
              <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight mt-3 text-balance">
                Pay per printer. Nothing else to count.
              </h2>
              <p className="text-mut mt-4 text-lg max-w-md">
                One simple price that grows with your farm. Your whole team is included.
              </p>
            </div>
            <div className="card p-7 sm:p-8 relative overflow-hidden">
              <div className="absolute inset-x-0 top-0 h-[3px] bg-pri" />
              <div className="flex items-end gap-2">
                <span className="text-5xl font-bold tabular-nums">₹150</span>
                <span className="text-mut pb-1.5">per printer / month</span>
              </div>
              <p className="text-sm text-mut mt-2">₹1,499 monthly minimum</p>
              <ul className="flex flex-col gap-3 mt-6">
                {["Every module included", "Unlimited team members and roles", "WhatsApp messages and GST bills", "Guided setup with Excel import"].map((x) => (
                  <li key={x} className="flex gap-3"><Check />{x}</li>
                ))}
              </ul>
              <Link href="/signup" className="btn btn-pri btn-lg w-full mt-7">Start 14-day free trial</Link>
            </div>
          </div>
        </section>

        {/* faq */}
        <section id="faq" className="mx-auto max-w-3xl px-5 py-20 sm:py-24">
          <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-center">Questions farms ask</h2>
          <div className="mt-10 flex flex-col gap-3">
            {FAQ.map(([q, a]) => (
              <details key={q} className="card group px-6 py-1 open:pb-4">
                <summary className="flex items-center justify-between gap-4 py-4 cursor-pointer list-none font-semibold [&::-webkit-details-marker]:hidden">
                  {q}
                  <span className="text-mut transition-transform group-open:rotate-90"><Icon name="chev" size={18} /></span>
                </summary>
                <p className="text-mut leading-relaxed">{a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* demo form */}
        <section id="demo" className="relative overflow-hidden border-t border-line">
          <div className="absolute inset-0 glow opacity-70" />
          <div className="relative mx-auto max-w-6xl px-5 py-20 sm:py-24 grid lg:grid-cols-2 gap-10 items-center">
            <div>
              <h2 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-balance">
                See it running on a farm like yours.
              </h2>
              <p className="text-mut mt-4 text-lg max-w-md">
                A 20-minute call. We&apos;ll walk through a week on an example farm and answer your questions.
              </p>
              <p className="mt-6 text-mut">
                Rather try it yourself?{" "}
                <Link href="/signup" className="text-pri font-semibold hover:underline">Start the free trial</Link>
              </p>
            </div>
            <LeadForm />
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-bg">
        <div className="mx-auto max-w-6xl px-5 py-10 flex flex-wrap items-center gap-6 text-sm text-mut">
          <Logo size={26} />
          <span>The tracker for 3D print farms.</span>
          <div className="ml-auto flex gap-6">
            <Link href="/login" className="hover:text-fg">Log in</Link>
            <Link href="/signup" className="hover:text-fg">Start free trial</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
