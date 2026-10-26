import type { Metadata } from 'next';
import Link from 'next/link';
import { Prose } from '@/components/site/prose';

export const metadata: Metadata = { title: 'Architecture' };

export default function Architecture() {
  return (
    <Prose title="Architecture" lead="How the pieces fit, and where each safety guarantee is enforced.">
      <h2>Overview</h2>
      <ul>
        <li><strong>Web app:</strong> Next.js (React, TypeScript) on Vercel. Public pages, account pages, the coordinator workspace (<code>/org</code>) and the isolated demo (<code>/demo</code>).</li>
        <li><strong>Database and auth:</strong> Supabase (PostgreSQL). Every table has row-level security; every write goes through a database function that re-checks permissions and validates input in one transaction.</li>
        <li><strong>Matching engine:</strong> a pure TypeScript library (compatibility rules, cost model, Hungarian algorithm, explanations). It runs in the coordinator’s browser on data the database already let them see, and the result is saved only when a coordinator approves it.</li>
        <li><strong>Maps:</strong> MapLibre with OpenStreetMap data (OpenFreeMap tiles); public coordinates are rounded in the database before they leave it.</li>
        <li><strong>AI (optional):</strong> server routes call Claude with a strict schema to fill forms or set search filters. Output is validated; numbers must appear in the user’s own text. Without an API key, a local parser does the same job.</li>
      </ul>
      <h2>Where guarantees live</h2>
      <ul>
        <li><strong>No double booking:</strong> unique database constraints on active handoffs per item and per request, plus row locks in the approval function.</li>
        <li><strong>No unsafe match:</strong> the approval function re-checks inspection status, type, capacity and seat width server-side, even if a browser is tampered with.</li>
        <li><strong>No fake verification:</strong> only accounts in the platform-administrator table can verify an organization.</li>
        <li><strong>Demo isolation:</strong> the demo stores fictional data in your browser only and contains no code path to the live database.</li>
      </ul>
      <p>Full details are in the technical architecture document in the repository. See also the <Link href="/methodology">matching methodology</Link>.</p>
    </Prose>
  );
}
