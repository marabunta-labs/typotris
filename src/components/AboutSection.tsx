import Link from "next/link";

/**
 * The text under the app: what Typotris is, how to use it and where its limits are.
 *
 * It is a server component so crawlers read it without running the app. It takes its
 * colours from the CSS variables the page sets on <body>, so it follows the theme.
 */

const pixel = { fontFamily: 'var(--font-pixel), "Courier New", monospace' };

const STEPS = [
  "Type up to 10 characters in the box, or pick one of the preset messages. Lowercase letters become capitals. Until you do, the page plays a few demo messages by itself.",
  "Press GO. The old picture clears away and your message starts to build, with the next pieces and a simulated score in the side panel.",
  "Choose how it is built and how it looks: the build mode, a vertical or horizontal layout, the reading direction or playback order, one of five block colours (Arcade, White, Neon, Amber, Paper) and the fall speed.",
  "Open DOWNLOAD to save a PNG still of the board or an animated GIF of the whole build.",
];

const USES = [
  "Animated Tetris message GIFs for chats, profiles and posts. The GIF is rebuilt offscreen with your colours and layout rather than screen-recorded, and a typical file is a few hundred kilobytes.",
  "A still PNG of the finished board, for example as a wallpaper or a card.",
  "Greetings, names, years and short exclamations in a retro Tetris look.",
  "Seeing how line clears can leave blocks hanging over gaps. The ▚ checkerboard preset is the showpiece: every block it leaves is fenced in by gaps on all four sides.",
];

const FAQ = [
  {
    q: "How do I make a Tetris text GIF?",
    a: "Type your message, press GO and let it build, then open DOWNLOAD and choose GIF · ANIMATED. The GIF follows the mode, layout and colours you have selected.",
  },
  {
    q: "Can I write whole sentences?",
    a: "Not in one go: each message is limited to 10 characters. Short words, names, years and exclamations work best.",
  },
  {
    q: "Why are the letters holes instead of blocks?",
    a: "That is the idea behind Typotris: the pieces fill everything around the letters, and the gaps they leave are the letters. The single-colour themes (White, Neon, Amber and Paper) make the holes read most cleanly, while Arcade keeps the seven classic piece colours.",
  },
  {
    q: "Is Typotris free? Do I need an account?",
    a: "It is free and needs no account or installation. It runs in the browser and adapts to phones and desktop screens.",
  },
  {
    q: "Is this an official Tetris product?",
    a: "No. Typotris is an independent project by Marabunta Labs and is not affiliated with or endorsed by the owners of Tetris.",
  },
];

const h2 = "text-[13px] leading-6 tracking-widest uppercase";
const h3 = "text-[11px] leading-5 tracking-wider uppercase";

export default function AboutSection() {
  return (
    <section
      id="about"
      aria-labelledby="about-title"
      className="w-full border-t"
      style={{ borderColor: "color-mix(in srgb, var(--accent) 13%, transparent)" }}
    >
      <div
        className="mx-auto w-full max-w-3xl space-y-12 px-4 py-12 font-sans text-[15px] leading-7"
        style={{ color: "color-mix(in srgb, var(--ink) 82%, transparent)" }}
      >
        <div className="space-y-4">
          <h2 id="about-title" className={h2} style={{ ...pixel, color: "var(--accent)" }}>
            What is Typotris?
          </h2>
          <p>
            Typotris is a free Tetris text generator that runs in your browser. Type a short
            message and a Tetris board builds it: pieces fall, lock into place and clear
            lines, and the gaps they leave behind spell out your letters. It is not a game
            you play. It is a small machine for making messages out of Tetris pieces and
            keeping the result as a picture or an animated GIF.
          </p>
        </div>

        <div className="space-y-4">
          <h2 className={h2} style={{ ...pixel, color: "var(--accent)" }}>
            How to make text out of Tetris pieces
          </h2>
          <ol className="list-decimal space-y-3 pl-6 marker:text-[var(--accent)]">
            {STEPS.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </div>

        <div className="space-y-4">
          <h2 className={h2} style={{ ...pixel, color: "var(--accent)" }}>
            Two ways to build the letters
          </h2>
          <div className="space-y-2">
            <h3 className={h3} style={{ ...pixel, color: "var(--ink)" }}>
              Line clears (default)
            </h3>
            <p>
              Every character is a precomputed list of piece drops. Three throwaway rows are
              completed at once by a vertical I piece and vanish, and the row that was kept
              drops into place with its gaps intact, hanging over empty space. Gravity alone
              can never leave a piece over a gap, so this is what makes the letters exact.
              Because every character is precomputed, the message draws instantly.
            </p>
          </div>
          <div className="space-y-2">
            <h3 className={h3} style={{ ...pixel, color: "var(--ink)" }}>
              Stencil
            </h3>
            <p>
              Pure gravity, with no line ever cleared. Letters carry one-cell nicks so that
              no block is left floating, like the lettering painted on crates. This mode is
              solved on the spot and can take a moment.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <h2 className={h2} style={{ ...pixel, color: "var(--accent)" }}>
            What you can use it for
          </h2>
          <ul className="list-disc space-y-3 pl-6 marker:text-[var(--accent)]">
            {USES.map((use) => (
              <li key={use}>{use}</li>
            ))}
          </ul>
        </div>

        <div className="space-y-4">
          <h2 className={h2} style={{ ...pixel, color: "var(--accent)" }}>
            Limits and privacy
          </h2>
          <p>
            A message can have up to 10 characters. The built-in pixel font draws A–Z, 0–9,
            spaces, the marks ! ? . - : and six ornaments (↑ ↓ ← → ▚ ♥). Other characters,
            such as accented letters, are drawn as blanks. The score is only a simulation:
            Typotris is a generator, not a playable game.
          </p>
          <p>
            Everything runs in your browser. Your message, the board and the PNG and GIF
            files you export are created on your device and are not uploaded. Read the{" "}
            <Link href="/privacy" className="underline underline-offset-4" style={{ color: "var(--accent)" }}>
              privacy policy
            </Link>{" "}
            to see how visits are measured.
          </p>
        </div>

        <div className="space-y-6">
          <h2 className={h2} style={{ ...pixel, color: "var(--accent)" }}>
            Frequently asked questions
          </h2>
          {FAQ.map(({ q, a }) => (
            <div key={q} className="space-y-2">
              <h3 className={h3} style={{ ...pixel, color: "var(--ink)" }}>
                {q}
              </h3>
              <p>{a}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
