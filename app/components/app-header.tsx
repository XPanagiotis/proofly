"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useWallet } from "../lib/wallet/context";
import { ThemeToggle } from "./theme-toggle";
import { Mark } from "./ui";
import { WalletButton } from "./wallet-button";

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
  // The theme switch goes with it: on a phone there is no room for it next to the wallet button.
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
          <ThemeToggle />
          <WalletButton />
        </span>
      </header>
      <nav className="app-nav under-head" aria-label="App">
        {links}
        <ThemeToggle />
      </nav>
    </>
  );
}
