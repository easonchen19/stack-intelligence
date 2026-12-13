import Link from "next/link";
import { buttonStyles } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="container-page flex flex-1 flex-col justify-center py-24">
      <p className="eyebrow text-text-subtle">404</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight">This page does not exist.</h1>
      <p className="mt-3 max-w-md text-text-muted">
        The address may be mistyped, or the page may not be available yet.
      </p>
      <div className="mt-8">
        <Link href="/" className={buttonStyles({ variant: "secondary" })}>
          Back to home
        </Link>
      </div>
    </div>
  );
}
