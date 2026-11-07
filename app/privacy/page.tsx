import type { Metadata } from "next";
import Link from "next/link";
import {
  DATA_CONTROLLER,
  LEGAL_UPDATED,
  SUPPORT_EMAIL,
  SUPPORT_HREF,
} from "../lib/site";

export const metadata: Metadata = {
  title: "Privacy Policy · Proofly",
  description: "What Proofly stores, why, and how content is removed.",
};

export default function PrivacyPage() {
  return (
    <article className="legal">
      <h1>Privacy Policy</h1>
      <p className="legal-date">Last updated: {LEGAL_UPDATED}</p>

      <p>
        Proofly has no accounts, names or passwords: your wallet address is your
        identity. This page lists what we keep, why, and how to have it removed.
      </p>

      <h2>Data controller</h2>
      <p>
        The data controller is {DATA_CONTROLLER}, reachable at{" "}
        <a href={SUPPORT_HREF} className="linkish">
          {SUPPORT_EMAIL}
        </a>
        .
      </p>

      <h2>What we store on our server</h2>
      <ul>
        <li>
          <b>Wallet addresses</b> of people who claim a credential, write a
          review or host an event, with the session and the time.
        </li>
        <li>
          <b>Review texts, their salts and review photos.</b> A salt is a random
          value that lets anyone recompute a review&rsquo;s fingerprint. Text
          and salt are public on the review, and photos are stored in a publicly
          readable bucket. Photo files must carry no camera or location
          metadata: the app strips it and the server refuses files that have it.
        </li>
        <li>
          <b>Descriptions and photos</b> of events and sessions, written by
          their hosts.
        </li>
        <li>
          <b>IP addresses</b>, for rate limits: stored with each claim attempt
          and with each Sign in request. Sign in records are deleted once they
          have expired, the next time anyone signs in. Claim records have no
          automatic deletion: they stay until you ask us to erase them.
        </li>
        <li>
          <b>Claim records:</b> the transaction signature and whether we topped
          up the wallet with devnet SOL.
        </li>
      </ul>

      <h2>What is on the blockchain</h2>
      <p>
        Solana devnet is public, and anyone can read it. It holds your wallet
        address, your credentials, each review&rsquo;s rating and its
        fingerprint, and the names of events and hosts.{" "}
        <b>Nobody can delete this, including us.</b> The review text and photos
        are not on-chain.
      </p>

      <h2>Cookies and browser storage</h2>
      <ul>
        <li>
          <code>proofly_auth</code>: set when you Sign in with your wallet, to
          show our server which wallet it is talking to. It is strictly
          necessary, not readable by page scripts, and expires after 8 hours.
        </li>
        <li>
          <code>proofly_admin</code>: only for moderators, expires after 1 hour.
        </li>
        <li>
          Your browser also keeps your theme, your last wallet, the authors you
          hid, and a review or photos waiting to upload. These stay on your
          device.
        </li>
      </ul>
      <p>We use no analytics, no advertising and no tracking cookies.</p>

      <h2>Why we use this data</h2>
      <p>
        To run the service you ask for, to show and verify reviews, and to
        protect it from abuse, which is our legitimate interest. We do not sell
        your data. We do not collect regulated data such as identity documents,
        health data or card details, and we ask that you do not put any in your
        content.
      </p>

      <h2>Who else handles it</h2>
      <ul>
        <li>
          Vercel hosts the app and receives requests, including your IP address.
        </li>
        <li>Supabase stores the database and the photos.</li>
        <li>
          Helius and Solana&rsquo;s public RPC (Remote Procedure Call) servers
          relay requests to the blockchain.
        </li>
        <li>Your wallet app handles your connection and signatures.</li>
      </ul>
      <p>
        These providers may process data outside your country. We share data
        with authorities only when the law requires it.
      </p>

      <h2>How content is removed</h2>
      <ul>
        <li>
          <b>Withdraw:</b> the author can withdraw a review, which closes its
          on-chain account. The review stops being shown. Its text, salt and
          photos stay on our server, unseen, until the author asks us to erase
          them.
        </li>
        <li>
          <b>Moderation:</b> when a moderator removes a review, its text, salt
          and photos are deleted from our server, and copies in caches expire
          within about 5 minutes. A removed description or photo is deleted the
          same way. The on-chain record stays, and the page says that the
          content was removed.
        </li>
        <li>
          <b>Your request:</b> write to{" "}
          <a href={SUPPORT_HREF} className="linkish">
            {SUPPORT_EMAIL}
          </a>{" "}
          from any address, with your wallet address. We may ask you to sign a
          message to prove that the wallet is yours. We then erase what we hold
          about that wallet, except what the law requires us to keep.
        </li>
      </ul>

      <h2>Your rights</h2>
      <p>
        Depending on where you live, you may have the right to access, correct,
        erase or restrict your data, to object, and to complain to your data
        protection authority. Write to us to use any of these rights. What is on
        the blockchain cannot be changed or erased.
      </p>

      <h2>Children</h2>
      <p>
        Proofly is not for anyone under 18, and we do not knowingly collect
        their data. If you believe a minor has used Proofly, write to us and we
        will erase what we hold.
      </p>

      <h2>Changes and contact</h2>
      <p>
        If we change this policy, we update this page and its date. See also the{" "}
        <Link href="/terms" className="linkish">
          Terms of Use
        </Link>
        . Questions:{" "}
        <a href={SUPPORT_HREF} className="linkish">
          {SUPPORT_EMAIL}
        </a>
        .
      </p>
    </article>
  );
}
