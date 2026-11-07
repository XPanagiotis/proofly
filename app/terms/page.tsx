import type { Metadata } from "next";
import Link from "next/link";
import { LEGAL_UPDATED, SUPPORT_EMAIL, SUPPORT_HREF } from "../lib/site";

export const metadata: Metadata = {
  title: "Terms of Use · Proofly",
  description:
    "The rules for using Proofly and for the content you publish on it.",
};

export default function TermsPage() {
  return (
    <article className="legal">
      <h1>Terms of Use</h1>
      <p className="legal-date">Last updated: {LEGAL_UPDATED}</p>

      <p>
        Proofly lets event hosts issue participation credentials on Solana
        devnet. A credential unlocks one review per session. By using Proofly,
        connecting a wallet, claiming a credential or publishing content, you
        agree to these terms. If you do not agree, do not use Proofly.
      </p>

      <h2>Who can use Proofly</h2>
      <p>
        You must be at least 18 years old. You are responsible for your wallet
        and its keys: we never hold them and cannot recover them.
      </p>

      <h2>Devnet only</h2>
      <p>
        Proofly runs on Solana devnet, a test network. Devnet SOL and Proofly
        credentials have no monetary value and cannot be bought or sold through
        Proofly. Proofly offers no financial services. Devnet data may be reset
        by its operators.
      </p>

      <h2>What a review proves</h2>
      <p>
        A verified review proves provenance: the wallet held a credential for
        that session and the text matches the fingerprint on-chain. It does not
        prove that what the review says is true. Reviews are the opinions of
        their authors, and event details come from their hosts, not from us.
      </p>

      <h2>Content rules</h2>
      <p>
        These rules apply to everything you publish: review text and photos,
        event and session names, descriptions and photos. You must not publish
        content that:
      </p>
      <ul>
        <li>is illegal, or promotes or depicts illegal activity;</li>
        <li>
          facilitates the sale of illegal drugs, or of alcohol, tobacco or other
          age-restricted products to minors;
        </li>
        <li>sexualizes or exploits children in any way;</li>
        <li>is pornographic or sexually explicit, or promotes prostitution;</li>
        <li>
          is hate speech, or harasses, threatens or incites violence against a
          person or group;
        </li>
        <li>shows gratuitous violence, or promotes self-harm or suicide;</li>
        <li>makes false or misleading health claims;</li>
        <li>
          interferes with elections or government, such as false voting
          information;
        </li>
        <li>
          infringes the copyright, trademark or other rights of others,
          including photos you have no right to share;
        </li>
        <li>
          impersonates a person or organization, claims a false affiliation or
          endorsement, uses deepfakes, or creates confusion with another brand;
        </li>
        <li>
          misleads or defrauds people, including about what a page or event is,
          or asks them to change their security settings;
        </li>
        <li>
          exposes private information about someone else without their
          permission;
        </li>
        <li>
          contains malware, links to it, spam, or attempts to gain unauthorized
          access to devices, networks or services.
        </li>
      </ul>

      <h2>Reporting content</h2>
      <p>
        Every review has a Report button that opens an email to us with the
        review&rsquo;s address. To report anything else, write to{" "}
        <a href={SUPPORT_HREF} className="linkish">
          {SUPPORT_EMAIL}
        </a>{" "}
        and say what you are reporting and why.
      </p>

      <h2>Hiding an author</h2>
      <p>
        Hide this author, on any review, hides that wallet&rsquo;s reviews from you
        on this device. Show hidden authors, on the same list, lets you see them
        again and undo it. It does not remove anything for other people, and the
        ratings still count.
      </p>

      <h2>Moderation</h2>
      <p>
        We review reports and may remove any text, description or photo that
        breaks these rules, with or without a report. A removed review shows
        that it was removed and why. We can remove the content we store, but not
        what is on the blockchain: the author, the credential, the rating and
        the fingerprint stay on-chain, and the rating keeps counting.
      </p>

      <h2>Your own content and disputes</h2>
      <p>
        You can withdraw your own review at any time with the Withdraw button;
        it stops being shown, and you may write a new one for that session. If
        you think we removed something wrongly, or a review about your event
        breaks these rules, write to us and we will look at it again and tell
        you the outcome.
      </p>

      <h2>License to your content</h2>
      <p>
        Your content stays yours. You allow us to store and show it on Proofly,
        for anyone to read and verify, for as long as it is published.
      </p>

      <h2>On-chain actions</h2>
      <p>
        Transactions you sign are public and cannot be reversed by us. Check
        what your wallet asks you to sign.
      </p>

      <h2>No warranty</h2>
      <p>
        Proofly is an early product, provided &ldquo;as is&rdquo;, without
        warranties, and may change or stop at any time. To the extent the law
        allows, we are not liable for indirect or consequential loss, or for
        loss caused by content other people publish.
      </p>

      <h2>Changes and contact</h2>
      <p>
        If we change these terms, we update this page and its date. Our{" "}
        <Link href="/privacy" className="linkish">
          Privacy Policy
        </Link>{" "}
        explains what we store. Questions:{" "}
        <a href={SUPPORT_HREF} className="linkish">
          {SUPPORT_EMAIL}
        </a>
        .
      </p>
    </article>
  );
}
