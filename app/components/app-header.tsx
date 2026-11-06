"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useWallet } from "../lib/wallet/context";
import { WalletButton } from "./wallet-button";

/** The Proofly mark (docs/brand.md, Logo). */
function Mark() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <rect
        x="2"
        y="2"
        width="28"
        height="28"
        rx="8"
        fill="none"
        stroke="#9A7CFF"
        strokeWidth="1.8"
      />
      <path
        d="M11 23V9h6.2a4.4 4.4 0 0 1 0 8.8H11"
        fill="none"
        stroke="#F3F2F8"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="22.5" cy="22.5" r="2.6" fill="#43E5D2" />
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
    {
      href: "/claim",
      label: "Claim",
      current: pathname === "/claim" || pathname.startsWith("/c/"),
    },
  ];
  nav.push({
    href: "/issue",
    label: "Dashboard",
    current: pathname.startsWith("/issue"),
  });
  if (me)
    nav.push({
      href: `/u/${me}`,
      label: "Profile",
      current: pathname === `/u/${me}`,
    });

  const links = nav.map((n) => (
    <Link
      key={n.href}
      href={n.href}
      aria-current={n.current ? "page" : undefined}
    >
      {n.label}
    </Link>
  ));

  // The menu sits in the header row from tablet up and in its own row on a phone (only one shows).
  return (
    <>
      <header className="app-head">
        <Link href="/" className="app-logo" aria-label="Proofly, home">
          <Mark />
          proofly
        </Link>
        <nav className="app-nav in-head" aria-label="App">
          {links}
        </nav>
        <span className="wallet-area">
          <span className="pill-net">devnet</span>
          <WalletButton />
        </span>
      </header>
      <nav className="app-nav under-head" aria-label="App">
        {links}
      </nav>
    </>
  );
}
