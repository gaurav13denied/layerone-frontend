import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const jbMono = JetBrains_Mono({ variable: "--font-jb-mono", subsets: ["latin"], weight: ["400", "500"] });

export const metadata: Metadata = {
  title: {
    default: "LayerOne – The tracker for 3D print farms",
    template: "%s · LayerOne",
  },
  description:
    "Orders, weekly printer plan, live printing, filament, delivery and GST bills for 3D print farms, in one app built by a print farm.",
  openGraph: {
    title: "LayerOne – The tracker for 3D print farms",
    description:
      "From WhatsApp order to paid bill: plan every printer, count every plate, ship and bill with one tap.",
    type: "website",
  },
};

/** Runs before first paint so the saved theme never flashes (light unless the person chose dark). */
const themeScript = `try{var t=localStorage.getItem("layerone.theme")||"light";document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${inter.variable} ${jbMono.variable} h-full antialiased`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
