'use client';

import Link from 'next/link';
import { DisplaySettings } from '@/components/display-settings';
import { useLang, useT } from '@/lib/i18n';

const QA_EN: { group: string; items: [string, React.ReactNode][] }[] = [
  {
    group: 'If you need equipment',
    items: [
      ['How do I find a walker or wheelchair?', <>Go to <Link className="link" href="/find">Find equipment</Link>. Choose the kind of equipment and your town, then press “Show equipment”. Everything listed has been checked by a local organization.</>],
      ['What if nothing is listed?', <>You can still ask. An organization keeps your request and matches it when suitable equipment arrives. Use <Link className="link" href="/account/requests/new">Ask for equipment</Link>.</>],
      ['Does it cost anything?', 'MobilityRelay does not charge anything. Each organization sets its own rules; most give equipment free or lend it.'],
      ['What information do you ask for?', 'Only practical details: the kind of equipment, how much weight it must hold, seat size for wheelchairs, the narrowest doorway at home, your town, and whether you need delivery. We never ask for a diagnosis or medical history.'],
      ['Can someone fill in the form for me?', 'Yes. A family member, caregiver or caseworker can help you, or the organization’s coordinator can enter the request for you over the phone with your permission.'],
      ['What happens after I ask?', 'The organization checks your request, then looks for equipment that fits. When something is set aside for you, you get a message with pickup or delivery details. You can follow every step on the “My requests” page.'],
      ['Can I stop and finish later?', 'Yes. The request and donation forms save your answers on this device as you go. Come back to the same page to continue.'],
    ],
  },
  {
    group: 'If you want to donate',
    items: [
      ['What can I donate?', 'Manual wheelchairs, transport chairs, walkers, rollators, knee scooters and shower chairs that work. Power wheelchairs, scooters and hospital beds are not handled.'],
      ['Where do I find the weight limit?', 'Look for a sticker or label on the frame, often under the seat or on a leg, or in the owner’s manual or the maker’s website. Staff confirm it again during inspection. Please do not guess.'],
      ['Will my address be shown?', 'No. Your name, address and phone are never shown to the public. Only the organization’s staff see your pickup details.'],
    ],
  },
  {
    group: 'Using this website',
    items: [
      ['How do I make the text bigger?', 'Use the “Text size & display” button at the top of every page, or your browser’s zoom (hold Ctrl, or Command on a Mac, and press +).'],
      ['Is there a phone number?', 'MobilityRelay is a student project and does not have a staffed phone line. For help with a specific donation or request, contact the organization handling it; their contact details are on the organizations page and in your messages.'],
      ['In an emergency', 'Call 911. MobilityRelay cannot provide urgent or medical help.'],
    ],
  },
];

export function HelpBody() {
  const t = useT();
  const { lang } = useLang();
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="text-4xl font-extrabold tracking-tight text-ink">{t('help.title')}</h1>
      <p className="mt-3 text-xl text-ink-2">{t('help.lead')}</p>
      {lang === 'es' && <p className="mt-3 rounded-md bg-info-soft p-3 text-base text-info">Las respuestas detalladas de esta página todavía están solo en inglés.</p>}
      <div className="mt-6 flex flex-wrap items-center gap-3 rounded-md border border-line bg-surface p-4">
        <p className="text-lg text-ink">Need larger text or more contrast?</p>
        <DisplaySettings />
      </div>
      {QA_EN.map((g) => (
        <section key={g.group} className="mt-10" aria-labelledby={`h-${g.group}`}>
          <h2 id={`h-${g.group}`} className="text-2xl font-bold text-ink">
            {g.group}
          </h2>
          <div className="mt-4 space-y-3">
            {g.items.map(([q, a]) => (
              <details key={q} className="group rounded-md border border-line bg-surface">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 text-lg font-bold text-ink">
                  {q}
                  <span aria-hidden className="text-2xl text-accent group-open:rotate-45 motion-safe:transition-transform">+</span>
                </summary>
                <div className="border-t border-line px-4 py-3 text-lg leading-relaxed text-ink-2">{a}</div>
              </details>
            ))}
          </div>
        </section>
      ))}
      <section className="mt-10 rounded-md border border-line bg-sunken p-5">
        <h2 className="text-xl font-bold text-ink">Still stuck?</h2>
        <p className="mt-2 text-lg text-ink-2">
          See the <Link className="link" href="/contact">contact page</Link> for who to reach about a donation, a request, or this website.
        </p>
      </section>
    </div>
  );
}
