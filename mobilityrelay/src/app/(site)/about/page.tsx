import type { Metadata } from 'next';
import Link from 'next/link';
import { Prose } from '@/components/site/prose';

export const metadata: Metadata = { title: 'About' };

export default function About() {
  return (
    <Prose title="About MobilityRelay" lead="Thousands of usable wheelchairs, walkers and crutches sit unused in closets while people leaving the hospital wait weeks for one. MobilityRelay helps local equipment-reuse programs close that gap.">
      <h2>The problem</h2>
      <p>Reuse programs run on spreadsheets and phone calls. When a coordinator has ten donated items and twenty requests, deciding who gets what by hand is slow, and the order people asked in is rarely the order that helps the most people: an early request can take the only item that would have fit someone else.</p>
      <h2>What MobilityRelay does</h2>
      <ul>
        <li>Donors list equipment; a verified organization inspects it before anything is offered.</li>
        <li>People in need submit practical requirements (weight, seat width, doorway, travel limits), never medical records.</li>
        <li>The organization runs an optimizer (the Hungarian algorithm) that finds the set of matches that serves the most people, prioritizing urgency and long waits and keeping travel short, while never breaking a safety or fit rule.</li>
        <li>A coordinator reviews every proposed match, with a plain-language explanation, and approves or overrides it. The software never makes the final decision.</li>
      </ul>
      <h2>Who built it</h2>
      <p>MobilityRelay is a student project for the 2026 Congressional App Challenge. AI tools were used during development; see the <Link href="/methodology">methodology</Link> and the AI-use disclosure in the project documentation. The matching results shown in the <Link href="/evidence">evidence lab</Link> are reproducible in your browser.</p>
      <h2>What is new here</h2>
      <p>The matching method, the Hungarian algorithm, is a classic from 1955; MobilityRelay did not invent it. What is new is applying whole-list assignment to donated mobility equipment with safety and size rules that can never be traded away, careful handling of measurements nobody recorded, an explanation for every match, a way to see what a manual decision would cost everyone else, priority policies an organization can inspect before changing, and the complete workflow from donation to handoff.</p>
      <h2>Current limitations</h2>
      <ul>
        <li>No real organization has piloted it yet, so there are no real-world results. All numbers on this site come from simulations with fictional data.</li>
        <li>Distances are straight-line estimates between towns.</li>
        <li>The Spanish translation has not yet been reviewed by a fluent speaker.</li>
        <li>No usability study with older adults has been run yet; a test plan is ready.</li>
      </ul>
      <h2>What it is not</h2>
      <p>MobilityRelay is not a medical service and does not decide whether equipment is medically appropriate. Talk to a clinician or therapist about what you need.</p>
    </Prose>
  );
}
