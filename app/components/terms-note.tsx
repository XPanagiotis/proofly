import Link from "next/link";

/** The content rules bind whoever publishes: the publisher policy asks users to agree to them. */
export function TermsNote({ action }: { action: string }) {
  return (
    <p className="muted small">
      By {action} you agree to the{" "}
      <Link href="/terms" className="linkish">
        Terms
      </Link>{" "}
      and confirm that your content follows their content rules.
    </p>
  );
}
