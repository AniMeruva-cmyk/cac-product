import type { Metadata } from 'next';
import Link from 'next/link';
import { Camera, ClipboardCheck, HandHeart, Truck } from 'lucide-react';

export const metadata: Metadata = { title: 'Donate equipment', description: 'Give a wheelchair, walker, rollator, cane or crutches a second life.' };

const STEPS = [
  { icon: HandHeart, t: 'Describe the item', d: 'Type, brand, measurements and condition. Photos help the organization prepare. Our listing assistant can fill the form from a sentence; you review every field.' },
  { icon: ClipboardCheck, t: 'An organization inspects it', d: 'Nothing is listed until staff confirm it is safe and works. Damaged items are declined, and you are told why.' },
  { icon: Camera, t: 'It becomes available', d: 'Approved equipment appears in search with an approximate location. Your name, address and phone are never shown.' },
  { icon: Truck, t: 'It reaches someone', d: 'The organization matches it with a compatible request and arranges the handoff. You get a notification when it is handed off.' },
];

export default function DonatePage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight text-ink">Donate mobility equipment</h1>
      <p className="mt-3 max-w-2xl text-lg text-ink-2">A walker in a garage can be someone’s way home from the hospital. MobilityRelay sends your donation to a verified local organization that inspects it and matches it to a person who can use it.</p>
      <ol className="mt-8 grid gap-4 sm:grid-cols-2">
        {STEPS.map((s, i) => (
          <li key={s.t} className="rounded-md border border-line bg-surface p-5">
            <s.icon className="h-6 w-6 text-accent" aria-hidden />
            <h2 className="mt-3 font-bold">{i + 1}. {s.t}</h2>
            <p className="mt-1 text-sm text-ink-2">{s.d}</p>
          </li>
        ))}
      </ol>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/account/donations/new" className="inline-flex h-11 items-center rounded bg-accent px-5 font-medium text-accent-ink hover:bg-accent/90">Start a donation</Link>
        <Link href="/demo/donor" className="inline-flex h-11 items-center rounded border border-line bg-surface px-5 font-medium text-ink hover:bg-sunken">Try it in the demo first</Link>
      </div>
      <section className="mt-10 rounded-md border border-line bg-sunken p-5 text-sm text-ink-2">
        <h2 className="font-bold text-ink">What we accept</h2>
        <p className="mt-1">Manual wheelchairs, transport chairs, walkers, rollators, canes and crutches in working condition. We do not handle power wheelchairs, scooters, hospital beds or anything that needs a prescription fitting. Organizations may set their own rules and can decline items after inspection.</p>
      </section>
    </div>
  );
}
