import Link from "next/link";

export default function NotFound() {
  return (
    <div className="grid min-h-screen place-items-center px-5">
      <div className="panel max-w-md p-8 text-center">
        <h1 className="display text-3xl">Page not found</h1>
        <p className="mt-3 text-sm text-muted">This route is not part of the current LEO workspace.</p>
        <Link href="/" className="mt-5 inline-block text-sm text-accent">
          Back to LEO
        </Link>
      </div>
    </div>
  );
}
