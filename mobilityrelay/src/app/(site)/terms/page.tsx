import type { Metadata } from 'next';
import { Prose } from '@/components/site/prose';

export const metadata: Metadata = { title: 'Terms of use' };

export default function Terms() {
  return (
    <Prose title="Terms of use" updated="October 2026">
      <h2>Not medical advice</h2>
      <p>MobilityRelay matches equipment using the measurements and requirements people provide. It does not assess medical need or suitability. A match is a suggestion that a coordinator reviews; the organization and the recipient confirm fit before use. Ask a clinician or therapist about what is right for you.</p>
      <h2>Donations</h2>
      <p>Describe items honestly. Organizations inspect donations and may decline them. Once handed to an organization, an item is theirs to allocate.</p>
      <h2>Organizations</h2>
      <p>Organizations are responsible for inspecting equipment, verifying requests, and conducting handoffs safely and lawfully. Verification by MobilityRelay confirms the organization exists and runs a reuse program; it is not an endorsement of any specific item.</p>
      <h2>Acceptable use</h2>
      <p>Do not post false listings, sell equipment obtained here, harass anyone through messages, or try to access data that is not yours. We may suspend accounts that do.</p>
      <h2>No warranty</h2>
      <p>The service is provided as is by a student project, without guarantees of availability. Equipment is used at your own risk after the organization’s inspection.</p>
    </Prose>
  );
}
