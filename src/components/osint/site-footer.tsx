import { Link } from "@tanstack/react-router";

import { LogoMark } from "./brand";

const footerLink =
  "text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring rounded";

export function SiteFooter() {
  return (
    <footer className="mt-24 px-3 pb-6 sm:px-6 print-hide">
      <div className="glass mx-auto flex max-w-6xl flex-col gap-6 p-6 md:flex-row md:items-center md:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <LogoMark className="size-8" />
            <span className="font-semibold">N1LUX OSINT</span>
          </div>
          <p className="mt-3 text-sm text-muted-foreground">For educational/demo purposes only.</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Every result is built-in sample data. No real lookups are made.
          </p>
        </div>
        <div className="flex flex-col items-start gap-4 md:items-end">
          <nav className="flex flex-wrap gap-x-5 gap-y-2" aria-label="Footer">
            <Link to="/" className={footerLink}>
              Home
            </Link>
            <Link to="/about" className={footerLink}>
              About
            </Link>
            <Link to="/disclaimer" className={footerLink}>
              Disclaimer
            </Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}
