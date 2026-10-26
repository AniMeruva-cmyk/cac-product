import type { Metadata } from 'next';
import { Prose } from '@/components/site/prose';

export const metadata: Metadata = { title: 'Accessibility' };

export default function Accessibility() {
  return (
    <Prose title="Accessibility" lead="People who need mobility equipment, and the people helping them, must be able to use this site. We aim for WCAG 2.2 AA." updated="October 2026">
      <h2>What we do</h2>
      <ul>
        <li>Every page works with a keyboard alone, with a visible focus indicator and a “skip to content” link.</li>
        <li>Forms have visible labels, inline error messages linked to their fields, and never rely on color alone.</li>
        <li>Text contrast meets AA in light and dark themes; text resizes to 200% without loss.</li>
        <li>Maps are supplemental: every map has the same information in a list beside it.</li>
        <li>Charts have text summaries; animations respect “reduce motion”.</li>
        <li>Automated axe checks run against key pages in our test suite.</li>
      </ul>
      <h2>Known limitations</h2>
      <ul>
        <li>Map pins themselves are not fully navigable by screen reader; use the list view.</li>
        <li>The site has not yet been audited by an external accessibility specialist or tested with a broad group of assistive-technology users.</li>
      </ul>
      <h2>Report a problem</h2>
      <p>If something is hard to use, please tell us through the contact page. Describe the page and what you were trying to do.</p>
    </Prose>
  );
}
