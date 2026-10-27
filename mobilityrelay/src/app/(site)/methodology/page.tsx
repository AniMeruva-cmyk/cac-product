import type { Metadata } from 'next';
import { EnglishOnlyNote } from '@/components/site/bilingual';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Methodology' };

export default function MethodologyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <EnglishOnlyNote />
      <p className="text-sm font-bold uppercase tracking-wide text-accent">Methodology</p>
      <h1 className="mt-2 text-3xl font-extrabold leading-tight tracking-tight">How MobilityRelay allocates equipment, and what it cannot do</h1>
      <nav aria-label="On this page" className="mt-6 rounded-md border border-line bg-surface p-4 text-sm">
        <p className="mb-2 font-bold">On this page</p>
        <ol className="grid list-decimal gap-1 pl-5 text-ink-2 sm:grid-cols-2">
          {[
            ['problem', 'The social problem'],
            ['algorithm', 'The algorithm'],
            ['constraints', 'Compatibility constraints'],
            ['objective', 'Optimization objective'],
            ['baseline', 'Baseline comparison'],
            ['simulation', 'Simulation methodology'],
            ['limitations', 'Known limitations'],
            ['ethics', 'Ethical considerations'],
            ['status', 'Built today vs. proposed'],
            ['pilot', 'Future community pilot'],
          ].map(([id, t]) => (
            <li key={id}>
              <a href={`#${id}`} className="hover:text-ink hover:underline">
                {t}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <article className="prose-mr">
        <h2 id="problem">The social problem</h2>
        <p>
          Durable medical equipment such as wheelchairs, walkers, rollators, knee scooters and shower chairs is expensive, and many people need it only for a few weeks or months. Equipment-reuse organizations (sometimes called loan closets) collect donated items, inspect and clean them, and lend or give them to people who need them.
        </p>
        <p>
          The hard part is allocation. A manual wheelchair that is two inches too narrow, or a walker rated for less than the person’s weight, is not a usable match. Most exchanges use a first-come listing: whoever asks first gets the item. That is simple and feels fair, but it can let an early requester take the only item that fits someone later in line, even when the early requester could have used a different item.
        </p>

        <h2 id="algorithm">The algorithm</h2>
        <p>
          MobilityRelay models allocation as a <strong>minimum-cost assignment problem</strong> and solves it with the <strong>Hungarian algorithm</strong> (Kuhn–Munkres), which finds the best one-to-one pairing of rows and columns in a cost table.
        </p>
        <ol>
          <li>Rows are approved, available equipment; columns are active, verified requests.</li>
          <li>Each cell holds the cost of that pairing, or a neutral 0 if the pair breaks a hard requirement.</li>
          <li>The table is padded with zero-cost “dummy” rows or columns so it is square. A request paired with a dummy is simply unmatched.</li>
          <li>The solver returns the assignment with the lowest total cost. Pairs on infeasible cells are discarded.</li>
        </ol>
        <p>
          The running time is O(n³) where n is the larger of the two pool sizes. In measured runs, a 300-item × 400-request pool solves in well under a second in a browser (see the benchmark in the Evidence lab, which times your own device). The solver is checked against brute-force search on hundreds of random problems in the automated tests.
        </p>

        <h2 id="constraints">Compatibility constraints</h2>
        <p>A pairing is allowed only if every rule holds. These are hard rules, not preferences:</p>
        <ul>
          <li>The item has passed staff inspection and is approved, and it is currently available (not reserved, handed off, unavailable or withdrawn).</li>
          <li>The request is active and has been verified by a coordinator.</li>
          <li>The item’s type is one the request accepts.</li>
          <li>The item’s weight capacity is at least the weight it must support.</li>
          <li>For wheelchairs and transport chairs, both seat widths are known and differ by no more than 1 inch.</li>
          <li>A coordinator has not rejected this exact pairing.</li>
        </ul>
        <p>These rules express logistical fit. They are not a determination of medical suitability.</p>

        <h2 id="objective">Optimization objective</h2>
        <p>For an allowed pair the cost is:</p>
        <p>
          <code>cost = −(F + 120 × urgency + 2 × daysWaiting) + miles + 4 × |seatWidthDifference|</code>
        </p>
        <p>
          Here <code>F</code> is the fill reward, 100,000 in the original prototype. Because a lower total cost is better, the solver prefers, in order: (1) filling as many requests as possible, (2) urgent and longer-waiting requests, and (3) shorter trips and closer seat fit. Urgency is 1 (routine), 2 (soon) or 3 (urgent).
        </p>
        <p>
          <strong>Change in the current engine (v2).</strong> The original constant 100,000 guarantees that “fill more requests” wins only while the other terms stay small. For very large pools or very long waits that guarantee can fail. The current engine computes the smallest fill reward that provably keeps filling-more as the first priority for the specific problem (it never goes below 100,000) and sorts records by ID so the result never depends on the order data was loaded. On the published experiment both versions give identical results; the original is preserved as “legacy mode” and the automated tests check the two against each other.
        </p>
        <p>
          <strong>These weights are policy choices.</strong> One urgency level is worth 60 days of waiting; one mile is worth a quarter-inch of seat fit. An organization could reasonably choose different values. Mathematical optimality means “best according to these stated rules,” not “objectively fair” or “medically appropriate.”
        </p>

        <h2 id="baseline">Baseline comparison</h2>
        <p>
          The baseline is a strong version of first-come, first-served: requests are served in arrival order (longest waiting first), and each takes the <em>nearest</em> compatible item still free, using the same seat-fit tie-breaker. It never looks ahead. Both methods always run on exactly the same input, in the Compare page, in the dashboard, and in every simulated scenario.
        </p>

        <h2 id="simulation">Simulation methodology</h2>
        <p>
          The Evidence lab generates waiting lists with a seeded pseudo-random number generator (mulberry32), so every scenario can be reproduced exactly from its seed. Equipment types, seat widths, weight capacities, request needs, body-weight requirements, urgency and waiting time are drawn from fixed distributions chosen to resemble a small regional exchange; towns are 12 communities around Charlotte, North Carolina, and distance is straight-line between town centers.
        </p>
        <p>
          The original README reported 200 scenarios with 24 items and 32 requests (seeds 2026–2225). That experiment is reproduced exactly in the Evidence lab: on average first-come filled 20.60 requests and MobilityRelay 21.05; urgent requests filled rose from 64.8% to 91.8%; average miles per match fell from 13.5 to 12.2; MobilityRelay filled more requests in 77 scenarios, tied in 123 and never filled fewer. These are simulated results, not verified real-world impact.
        </p>

        <h2 id="limitations">Known limitations</h2>
        <ul>
          <li>Simulated data only. The distributions are assumptions; real exchanges may differ substantially.</li>
          <li>Distance is straight-line between town centers (or entered coordinates), not drive time, transit access or who can travel.</li>
          <li>Seat width and weight capacity are the only physical fit checks. Real fitting involves more (seat depth, height, folding needs, home access).</li>
          <li>Urgency is a coordinator’s coarse judgment on a 1–3 scale.</li>
          <li>The optimizer can make one person wait longer so that more people are served overall. Coordinators can see this in the Impact Explorer and override it, with a recorded reason.</li>
          <li>The engine reruns on demand; it does not yet plan ahead for donations that are about to arrive.</li>
        </ul>

        <h2 id="ethics">Ethical considerations</h2>
        <ul>
          <li><strong>Human decisions stay human.</strong> Equipment is never auto-approved; assignments are never auto-shipped. Every proposal needs a coordinator’s approval, and overrides require a reason.</li>
          <li><strong>Transparency.</strong> Weights, constraints and the scoring of every proposal are visible. The audit trail records who did what and when.</li>
          <li><strong>Data minimization.</strong> Requests store initials or a pseudonym, logistical requirements and a town. Forms reject full names, emails, phone numbers and common medical terms. The demo uses synthetic people only.</li>
          <li><strong>No compliance claims.</strong> MobilityRelay has not had a HIPAA or other formal privacy assessment. It should not store patient records without proper privacy and legal review.</li>
        </ul>

        <h2 id="status">What is built today vs. proposed</h2>
        <p><strong>Built and working now:</strong></p>
        <ul>
          <li>Inventory with inspection, approval and availability workflow; recipient requests with verification and prioritization.</li>
          <li>Matching engine (Hungarian algorithm) with hard constraints, explanations, vetoes, a what-if simulator and the Assignment Impact Explorer.</li>
          <li>Handoff workflow (proposed → approved → reserved → handed off → completed) with expiration, cancellation and an audit trail; one item can never be held for two people.</li>
          <li>First-come comparison on identical data; seeded Evidence lab with CSV export and live benchmark.</li>
          <li>Demo mode with a fictional organization, persistent in the browser, with reset.</li>
          <li>Hosted workspace code: Supabase Postgres schema with row-level security, server-side functions enforcing every transition, and coordinator sign-in. Whether a hosted instance is live is stated on the sign-in page.</li>
        </ul>
        <p><strong>Proposed, not built:</strong> drive-time distances, donor and recipient notifications, integration with existing inventory systems, configurable weights per organization, and multi-day planning.</p>

        <h2 id="pilot">Future community pilot</h2>
        <p>
          The next step is to interview equipment-reuse organizations in the Charlotte region, test the workflow with coordinators using their real (de-identified) inventory, and measure whether the simulated benefits appear in practice. Until such a pilot exists, every impact figure in MobilityRelay is labeled as simulated.
        </p>
        <p>
          <Link href="/evidence" className="font-medium text-accent hover:underline">
            Reproduce the experiments yourself in the Evidence lab
          </Link>
          .
        </p>
      </article>
    </div>
  );
}
