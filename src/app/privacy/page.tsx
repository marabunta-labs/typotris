import type { Metadata } from "next";
import Link from "next/link";
import CookieSettingsButton from "@/components/CookieSettingsButton";
import { HUB_URL, SITE_NAME } from "@/lib/site";

const TITLE = "Privacy and cookie policy";
const DESCRIPTION =
  "How Typotris handles data: your messages and GIFs stay in your browser, Vercel Web Analytics is cookie-free, and Google Analytics only runs if you accept.";
const OG_ALT = "Typotris, a Tetris text generator: type a message and Tetris pieces fall to spell it out";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/privacy" },
  // A page-level openGraph replaces the layout's, file-based image included, so it is repeated.
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    url: "/privacy",
    locale: "en_US",
    images: [{ url: "/opengraph-image.png", width: 1200, height: 630, alt: OG_ALT }],
  },
};

const pixel = { fontFamily: 'var(--font-pixel), "Courier New", monospace' };
const accent = { color: "var(--accent)" };
const h2 = "mt-10 text-[12px] leading-6 tracking-widest uppercase";
const link = "underline underline-offset-4";

export default function PrivacyPage() {
  return (
    <>
      <header
        className="w-full border-b px-4 py-4"
        style={{ borderColor: "color-mix(in srgb, var(--accent) 13%, transparent)" }}
      >
        <div className="mx-auto flex max-w-3xl items-center justify-between text-[10px] tracking-widest">
          <Link href="/" className="font-bold" style={{ ...accent, ...pixel }}>
            TYPOTRIS
          </Link>
          <Link href="/" className={`${link} opacity-70 hover:opacity-100`}>
            ← BACK TO THE APP
          </Link>
        </div>
      </header>

      <main
        className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 font-sans text-[15px] leading-7"
        style={{ color: "color-mix(in srgb, var(--ink) 88%, transparent)" }}
      >
        <h1 className="text-[16px] leading-7 tracking-widest uppercase" style={{ ...accent, ...pixel }}>
          Privacy and cookie policy — Typotris
        </h1>
        <p className="mt-3 opacity-70">Last updated: 30 November 2026</p>

        <h2 className={h2} style={{ ...accent, ...pixel }}>1. Controller</h2>
        <p className="mt-3">
          Typotris is a Marabunta Labs project. Contact:{" "}
          <a href="mailto:rodolerio@gmail.com" className={link} style={accent}>
            rodolerio@gmail.com
          </a>
          .
        </p>

        <h2 className={h2} style={{ ...accent, ...pixel }}>2. What data is processed</h2>
        <p className="mt-3">
          Typotris needs no account and asks for no personal data. The messages you type, the
          Tetris boards and the PNG and GIF files you export are generated entirely in your
          browser: they are not sent to any server and we do not store them.
        </p>
        <p className="mt-3">
          Like any website, the pages are delivered by a hosting provider (Vercel), which
          handles technical data such as your IP address, browser type and the page requested
          in order to serve the site.
        </p>
        <p className="mt-3">
          <strong>Web analytics (only with your consent).</strong> If you click “Accept”, we use
          Google Analytics 4 to measure, in aggregate, how the site is used: pages visited,
          visit duration, device and browser type, and approximate location (country and
          city). Google Analytics 4 does not log or store IP addresses. It sets the{" "}
          <code>_ga</code> and <code>_ga_&lt;ID&gt;</code> cookies (up to 2 years). We do not use
          this data for advertising or to build personal profiles.
        </p>
        <p className="mt-3">
          <strong>Cookie-free analytics.</strong> This site also uses Vercel Web Analytics,
          which counts visits in aggregate without cookies or personal identifiers.
        </p>
        <p className="mt-3">
          Your choice about analytics cookies (accepted or rejected) is saved in your browser’s
          local storage so that we do not ask again. It is never sent anywhere.
        </p>

        <h2 className={h2} style={{ ...accent, ...pixel }}>3. Legal basis</h2>
        <p className="mt-3">
          Your consent (GDPR art. 6.1(a) and Spanish LSSI art. 22.2) for Google Analytics. You
          can withdraw it at any time with the “Manage cookies” button or by clearing your
          browser cookies. Rejecting does not limit your use of the site. Serving the site and
          the cookie-free Vercel Web Analytics rely on our legitimate interest in running the
          site securely and understanding its use in aggregate (GDPR art. 6.1(f)).
        </p>
        <p className="mt-4">
          <CookieSettingsButton className="cursor-pointer rounded border px-4 py-2 text-[11px] tracking-widest hover:opacity-80">
            Manage cookies
          </CookieSettingsButton>
        </p>

        <h2 className={h2} style={{ ...accent, ...pixel }}>4. Recipients and transfers</h2>
        <p className="mt-3">
          Google Ireland Limited provides Google Analytics and may transfer data to Google LLC
          (USA) under the EU-US Data Privacy Framework. Vercel Inc. hosts the site and provides
          Vercel Web Analytics, acting as our processor, and may process data in the United
          States.
        </p>

        <h2 className={h2} style={{ ...accent, ...pixel }}>5. Retention</h2>
        <p className="mt-3">
          Google Analytics data is kept for up to 14 months. We do not keep your messages or
          exported files. Your analytics choice stays in your browser until you clear it.
          Hosting logs and Vercel Web Analytics data are kept by Vercel under its own retention
          policies.
        </p>

        <h2 className={h2} style={{ ...accent, ...pixel }}>6. Your rights</h2>
        <p className="mt-3">
          You can exercise your rights of access, rectification, erasure, objection,
          restriction and portability by writing to{" "}
          <a href="mailto:rodolerio@gmail.com" className={link} style={accent}>
            rodolerio@gmail.com
          </a>
          . If you believe your data has not been handled properly, you can complain to the
          Spanish Data Protection Agency (
          <a href="https://www.aepd.es" className={link} style={accent} rel="noopener noreferrer">
            www.aepd.es
          </a>
          ).
        </p>

        <h2 className={h2} style={{ ...accent, ...pixel }}>7. Changes</h2>
        <p className="mt-3">If this policy changes, this page will be updated with a new date.</p>
      </main>

      <footer
        className="w-full border-t px-4 py-4"
        style={{ borderColor: "color-mix(in srgb, var(--accent) 13%, transparent)" }}
      >
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[9px] tracking-widest">
          <span className="opacity-50">MADE BY</span>
          <a href={HUB_URL} className={`${link} decoration-dotted`} style={accent}>
            MARABUNTA LABS
          </a>
          <span className="opacity-50">2026</span>
        </div>
      </footer>
    </>
  );
}
