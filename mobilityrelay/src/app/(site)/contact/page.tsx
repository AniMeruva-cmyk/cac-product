import type { Metadata } from 'next';
import Link from 'next/link';
import { Prose } from '@/components/site/prose';

export const metadata: Metadata = { title: 'Contact' };

export default function Contact() {
  return (
    <Prose title="Contact" lead="MobilityRelay is a student project. Here is how to reach the right people.">
      <h2>About a donation or request</h2>
      <p>Contact the organization handling it. If you have an account, use the message thread on <Link href="/account/requests">My requests</Link>; organizations’ public addresses and websites are on the <Link href="/organizations">organizations page</Link>.</p>
      <h2>Organizations</h2>
      <p>To run your program on MobilityRelay, <Link href="/org/register">register your organization</Link> and apply for verification from its settings page.</p>
      <h2>About the project, accessibility or privacy</h2>
      <p>Reach the developer through the project’s GitHub profile: <a href="https://github.com/AniMeruva-cmyk" rel="noreferrer" target="_blank">github.com/AniMeruva-cmyk</a>.</p>
      <p><strong>In an emergency, call 911.</strong> MobilityRelay cannot provide urgent or medical help.</p>
    </Prose>
  );
}
