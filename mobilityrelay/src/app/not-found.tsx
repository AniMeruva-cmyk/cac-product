import Link from 'next/link';

export default function NotFound() {
  return (
    <main id="main" className="mx-auto max-w-md px-4 py-24 text-center">
      <h1 className="text-2xl font-bold">Page not found</h1>
      <p className="mt-2 text-ink-2">That page does not exist.</p>
      <Link href="/" className="mt-6 inline-block font-medium text-accent hover:underline">
        Back to MobilityRelay
      </Link>
    </main>
  );
}
