import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { HeroBoard } from '@/components/site/hero-board';
import { EvidencePreview, ExampleComparison } from '@/components/site/evidence-preview';
import { LiveStats } from '@/components/site/live-stats';

export default function LandingPage() {
  return (
    <>
      <section className="border-b border-line">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:py-16">
          <div className="max-w-xl">
            <p className="mb-3 text-[13px] font-bold uppercase tracking-wide text-accent">Equipment-reuse coordination</p>
            <h1 className="text-[34px] font-extrabold leading-[1.1] tracking-tight text-ink sm:text-[42px]">Every donated wheelchair, matched to the person it fits.</h1>
            <p className="mt-5 text-[17px] leading-relaxed text-ink-2">
              MobilityRelay helps equipment-reuse organizations allocate inspected, approved wheelchairs, walkers and other mobility aids across their whole waiting list at once, so fewer good matches are lost to first-come, first-served.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link href="/demo" className="inline-flex h-11 items-center gap-2 rounded bg-accent px-5 text-[15px] font-medium text-accent-ink hover:bg-accent/90">
                Explore the interactive demo
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <Link href="/find" className="inline-flex h-11 items-center rounded border border-line bg-surface px-5 text-[15px] font-medium text-ink hover:bg-sunken">
                Find equipment
              </Link>
              <Link href="/donate" className="inline-flex h-11 items-center rounded border border-line bg-surface px-5 text-[15px] font-medium text-ink hover:bg-sunken">
                Donate
              </Link>
            </div>
            <p className="mt-5 text-[13px] text-ink-3">No sign-up for the demo: it runs on a fictional organization with synthetic data saved only in your browser, separate from the live service.</p>
          </div>
          <HeroBoard />
        </div>
      </section>
      <LiveStats />

      <section id="problem" className="border-b border-line">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-2">
          <div className="max-w-xl">
            <h2 className="text-2xl font-bold tracking-tight">The equipment exists. Matching is the bottleneck.</h2>
            <p className="mt-4 leading-relaxed text-ink-2">
              People leaving the hospital, recovering from surgery or waiting on insurance approval often need a wheelchair or walker they can’t afford, while usable equipment sits in closets and garages. Reuse organizations already collect, clean and give it away.
            </p>
            <p className="mt-3 leading-relaxed text-ink-2">
              Deciding which approved item goes to which person is harder than it looks. Seat width, weight capacity, urgency and distance all matter, and the queue changes every day. On a first-come listing board, an early request can take the only chair that fits someone later in line, even when the early requester could have used something else.
            </p>
          </div>
          <dl className="grid content-start gap-px overflow-hidden rounded-lg border border-line bg-line">
            <div className="bg-surface p-5">
              <dt className="text-[13px] font-bold text-ink-2">A listing board asks</dt>
              <dd className="mt-1 text-[17px] text-ink">Who asked first for something like this?</dd>
            </div>
            <div className="bg-surface p-5">
              <dt className="text-[13px] font-bold text-accent">MobilityRelay asks</dt>
              <dd className="mt-1 text-[17px] text-ink">Given everything we have and everyone waiting, which assignment helps the most people, puts urgent needs first and keeps trips short?</dd>
            </div>
            <div className="bg-surface p-5">
              <dt className="text-[13px] font-bold text-ink-2">People still decide</dt>
              <dd className="mt-1 text-[17px] text-ink">Only staff-inspected, approved equipment is matched, and a coordinator approves every assignment and handoff.</dd>
            </div>
          </dl>
        </div>
      </section>

      <section id="how" className="scroll-mt-20 border-b border-line">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="max-w-xl">
              <h2 className="text-2xl font-bold tracking-tight">How the matching works</h2>
              <p className="mt-4 leading-relaxed text-ink-2">
                MobilityRelay treats allocation as a single optimization problem instead of a queue. It builds a table scoring every approved item against every verified request, blocks any pair that breaks a hard requirement, and solves the whole table at once with the
                <strong className="text-ink"> Hungarian algorithm</strong>, a classic method that finds the best possible one-to-one assignment.
              </p>
              <ul className="mt-4 space-y-2 text-[15px] text-ink-2">
                <li><span className="font-medium text-ink">Hard requirements:</span> approved and available; an accepted type; weight capacity at least what the person needs; wheelchair seat width within 1 inch.</li>
                <li><span className="font-medium text-ink">First priority:</span> fill as many requests as possible.</li>
                <li><span className="font-medium text-ink">Then:</span> favor urgent and longer-waiting requests, then shorter trips and closer seat fit.</li>
                <li><span className="font-medium text-ink">Every proposal is explained</span>, and the Assignment Impact Explorer shows who else a manual choice would affect.</li>
              </ul>
              <Link href="/methodology" className="mt-5 inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline">
                Read the full methodology
                <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            </div>
            <div className="space-y-4">
              <div className="rounded-lg border border-line bg-surface p-5 shadow-card">
                <p className="text-[13px] font-bold text-ink-2">Score for an allowed pair (lower is better)</p>
                <p className="mt-2 break-words font-mono text-[14px] leading-relaxed text-ink">cost = −(100,000 + 120 × urgency + 2 × days waiting) + miles + 4 × |seat-width difference|</p>
                <p className="mt-2 text-[13px] text-ink-2">The fill reward dominates (the engine raises it automatically for very large pools), so filling one more request always outweighs every other term. The weights are policy choices made by people, shown openly.</p>
              </div>
              <ExampleComparison />
            </div>
          </div>

          <h3 className="mt-14 text-lg font-bold">Three steps for a coordinator</h3>
          <ol className="mt-4 grid gap-px overflow-hidden rounded-lg border border-line bg-line md:grid-cols-3">
            {[
              ['Approve', 'Staff inspect each donation and approve or reject it. Pending items are invisible to the matching engine.'],
              ['Match', 'One click optimizes the whole waiting list. Each proposal shows the requirements it meets and why it was chosen.'],
              ['Hand off', 'A coordinator approves the assignment, reserves the item for pickup, and records the handoff. Nothing ships automatically.'],
            ].map(([t, d], i) => (
              <li key={t} className="bg-surface p-5">
                <p className="font-mono text-[13px] text-accent">0{i + 1}</p>
                <p className="mt-1 font-bold text-ink">{t}</p>
                <p className="mt-1 text-[14px] text-ink-2">{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section id="evidence" className="scroll-mt-20 border-b border-line">
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="max-w-xl">
            <h2 className="text-2xl font-bold tracking-tight">Does it help? Measured in simulation.</h2>
            <p className="mt-4 leading-relaxed text-ink-2">
              We compare MobilityRelay against a deliberately strong baseline: requests served in arrival order, each taking the nearest compatible item still available. Both methods run on identical randomly generated waiting lists with more requests than items, as real waiting lists have.
            </p>
            <p className="mt-3 leading-relaxed text-ink-2">These are simulations, not results from a real organization. The Evidence lab lets anyone change the scenario size, urgency mix, scarcity and geography, rerun with any seed and export the raw results.</p>
            <Link href="/evidence" className="mt-5 inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline">
              Open the Evidence lab
              <ArrowRight className="h-3.5 w-3.5" aria-hidden />
            </Link>
          </div>
          <EvidencePreview />
        </div>
      </section>

      <section className="border-b border-line">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
          <h2 className="text-2xl font-bold tracking-tight">Built around people, not automation</h2>
          <div className="mt-6 grid gap-8 md:grid-cols-2">
            <p className="leading-relaxed text-ink-2">
              Mobility equipment affects safety. MobilityRelay organizes decisions; it does not make the ones that need trained judgment. A caseworker or clinician decides what a person needs; staff decide whether equipment is safe; coordinators approve every assignment. The software only finds assignments that meet those requirements and explains them.
            </p>
            <p className="leading-relaxed text-ink-2">
              The demo stores initials only and asks for no medical details. The priority weights encode policy choices and are shown openly so an organization can question them. Distances are straight-line estimates. The live service is ready for organizations but has not yet been piloted with one.
            </p>
          </div>
          <div className="mt-8">
            <Link href="/demo" className="inline-flex h-11 items-center gap-2 rounded bg-accent px-5 text-[15px] font-medium text-accent-ink hover:bg-accent/90">
              Explore the interactive demo
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
