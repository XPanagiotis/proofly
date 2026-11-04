"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useWallet } from "../lib/wallet/context";
import { ThemeToggle } from "./theme-toggle";
import { WalletButton } from "./wallet-button";

/** The seal of the prototype: a rosette with a check mark. */
function Seal() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <path d="M12 2.5l2.3 1.7 2.8-.2.9 2.7 2.3 1.6-.9 2.7.9 2.7-2.3 1.6-.9 2.7-2.8-.2L12 21.5l-2.3-1.7-2.8.2-.9-2.7-2.3-1.6.9-2.7-.9-2.7 2.3-1.6.9-2.7 2.8.2z" />
      <path d="M8.3 12.2l2.5 2.4 4.9-5" />
    </svg>
  );
}

export function AppHeader() {
  const pathname = usePathname();
  const { wallet } = useWallet();
  const me = wallet?.account.address;
  const nav: { href: string; label: string; current: boolean }[] = [
    {
      href: "/",
      label: "Explore",
      current: pathname === "/" || pathname.startsWith("/e/"),
    },
  ];
  if (me)
    nav.push({
      href: `/u/${me}`,
      label: "Profile",
      current: pathname === `/u/${me}`,
    });

  return (
    <>
      <header className="app-head">
        <Link href="/" className="app-logo">
          <Seal />
          Proofly
        </Link>
        <span className="pill-net">devnet</span>
        <span className="wallet-area">
          <ThemeToggle />
          <WalletButton />
        </span>
      </header>
      <nav className="app-nav" aria-label="App">
        {nav.map((n) => (
          <Link
            key={n.href}
            href={n.href}
            aria-current={n.current ? "page" : undefined}
          >
            {n.label}
          </Link>
        ))}
      </nav>
    </>
  );
}
