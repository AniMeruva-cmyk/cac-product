import type { Metadata } from 'next';
import { Prose } from '@/components/site/prose';

export const metadata: Metadata = { title: 'Privacy' };

export default function Privacy() {
  return (
    <Prose title="Privacy notice" lead="We collect the minimum needed to move equipment from a donor to a person who needs it, and we never sell data." updated="October 2026">
      <h2>What we collect</h2>
      <ul>
        <li><strong>Account:</strong> email address and an optional display name and phone number.</li>
        <li><strong>Donations:</strong> the item’s description, measurements, condition, photos, and a pickup address that only the receiving organization’s staff can see.</li>
        <li><strong>Requests:</strong> initials or a nickname, equipment requirements (weight, seat size, doorway width), general town, travel limits, and practical notes. We ask you not to share diagnoses or medical history, and the form warns if you try.</li>
        <li><strong>Messages</strong> between you and an organization about a request.</li>
      </ul>
      <h2>Who can see it</h2>
      <ul>
        <li>The public sees only inspected listings from verified organizations, with locations rounded to about a mile, and never donor or requester identities.</li>
        <li>Staff of the organization you chose see what is needed to inspect, match and hand off. Database rules (row-level security) stop other organizations and other users from seeing it.</li>
        <li>The optional AI assistant (Claude, by Anthropic) receives only the text you type into it, server-side, to suggest form fields or search filters. It is not sent your account details.</li>
      </ul>
      <h2>Your choices</h2>
      <ul>
        <li>Edit or withdraw a pending donation; cancel a request at any time.</li>
        <li>Choose which notifications you get in settings.</li>
        <li>Delete your account from settings. Your personal profile is removed; records organizations need for their audit trail are kept without your identity.</li>
      </ul>
      <h2>Location</h2>
      <p>We never use your device location unless you choose to, and the search pages work by town name instead.</p>
      <h2>Children</h2>
      <p>Accounts are for adults. A parent, guardian or caseworker can request equipment on a young person’s behalf.</p>
    </Prose>
  );
}
