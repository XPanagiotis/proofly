import Link from "next/link";
import { SUPPORT_HREF } from "../lib/site";

/** On every page, from the root layout. The dApp Store portal checks that these links are reachable. */
export function SiteFooter() {
  return (
    <footer className="site-foot">
      <nav aria-label="Legal and support">
        <Link href="/terms">Terms</Link>
        <Link href="/privacy">Privacy</Link>
        <a href={SUPPORT_HREF}>Support</a>
      </nav>
    </footer>
  );
}
