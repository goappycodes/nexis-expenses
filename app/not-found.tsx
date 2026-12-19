import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center px-6">
      <div>
        <p className="kicker">404</p>
        <h1 className="display mt-3 text-5xl">Not <span className="serif-em text-crimson">here</span>.</h1>
        <p className="mt-3 text-muted">That page doesn&apos;t exist, or you don&apos;t have access to it.</p>
        <Link href="/dashboard" className="btn btn-crimson mt-6">Back to overview →</Link>
      </div>
    </main>
  );
}
