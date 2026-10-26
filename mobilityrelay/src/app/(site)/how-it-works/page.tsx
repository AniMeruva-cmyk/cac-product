import type { Metadata } from 'next';
import Link from 'next/link';
import { Prose } from '@/components/site/prose';

export const metadata: Metadata = { title: 'How it works' };

export default function HowItWorks() {
  return (
    <Prose title="How it works" lead="Four roles, one workflow, and a person in charge at every step that matters.">
      <h2>1. Donors list equipment</h2>
      <p>A donor <Link href="/donate">describes the item</Link>, its measurements and condition, and adds photos. It goes to one verified organization and stays private until staff inspect it.</p>
      <h2>2. Organizations inspect</h2>
      <p>Staff check the item and record a pass or fail. Only approved, available items can be matched or appear in <Link href="/find">public search</Link>, and only with an approximate location.</p>
      <h2>3. People request what they need</h2>
      <p>A requester (or a caseworker on their behalf) states the practical requirements: equipment types, weight to support, seat width and depth, the narrowest doorway, whether it must fold, how far they can travel or whether delivery is needed. Staff verify each request before it can be matched.</p>
      <h2>4. The optimizer proposes matches</h2>
      <p>For every compatible pair the engine computes a score from urgency, days waiting, distance, fit and stated preferences. The Hungarian algorithm then picks the combination that matches the most people and, among those, the best total score. Incompatible pairs are excluded outright; weights cannot override safety rules. <Link href="/methodology">Read the method.</Link></p>
      <h2>5. A coordinator decides</h2>
      <p>Each proposed match comes with a reason (“closest compatible item; urgent; waited 21 days”). The coordinator approves, rejects with a reason, or vetoes a pairing and re-runs. Approval sets the item aside; a reservation holds it for pickup; handoff completes it. Everything is written to an audit log.</p>
      <h2>Privacy by design</h2>
      <p>Donor and requester contact details are never public. Public locations are rounded to about a mile. Messages between a requester and an organization are visible only to them. See the <Link href="/privacy">privacy notice</Link>.</p>
      <p><Link href="/demo">Try the whole workflow in the interactive demo</Link>, which uses fictional data and never touches the live database.</p>
    </Prose>
  );
}
