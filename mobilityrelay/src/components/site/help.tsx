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
      ['How do I make the text bigger?', 'Use the “Text size” button at the top of every page, or your browser’s zoom (hold Ctrl, or Command on a Mac, and press +).'],
      ['Is there a phone number?', 'MobilityRelay is a student project and does not have a staffed phone line. For help with a specific donation or request, contact the organization handling it; their contact details are on the organizations page and in your messages.'],
      ['In an emergency', 'Call 911. MobilityRelay cannot provide urgent or medical help.'],
    ],
  },
];

const QA_ES: { group: string; items: [string, React.ReactNode][] }[] = [
  {
    group: 'Si necesita equipo',
    items: [
      ['¿Cómo encuentro un andador o una silla de ruedas?', <>Vaya a <Link className="link" href="/find">Buscar equipo</Link>. Elija el tipo de equipo y su ciudad. Todo lo que aparece fue revisado por una organización local.</>],
      ['¿Y si no aparece nada?', <>Aun así puede pedirlo. Una organización guarda su solicitud y se la asigna cuando llega equipo adecuado. Use <Link className="link" href="/account/requests/new">Pedir equipo</Link>.</>],
      ['¿Cuesta algo?', 'MobilityRelay no cobra nada. Cada organización tiene sus propias reglas; la mayoría regala o presta el equipo.'],
      ['¿Qué información piden?', 'Solo detalles prácticos: el tipo de equipo, cuánto peso debe soportar, el tamaño del asiento para sillas de ruedas, la puerta más angosta de su casa, su ciudad y si necesita entrega. Nunca pedimos diagnósticos ni historial médico.'],
      ['¿Alguien puede llenar el formulario por mí?', 'Sí. Un familiar, un cuidador o un trabajador social puede ayudarle, o el coordinador de la organización puede registrar la solicitud por teléfono con su permiso.'],
      ['¿Qué pasa después de pedirlo?', 'La organización revisa su solicitud y luego busca equipo que le sirva. Cuando se aparta algo para usted, recibe un mensaje con los detalles para recogerlo o la entrega. Puede seguir cada paso en la página “Mis solicitudes”.'],
      ['¿Puedo parar y terminar después?', 'Sí. Los formularios de solicitud y de donación guardan sus respuestas en este dispositivo mientras avanza. Vuelva a la misma página para continuar.'],
    ],
  },
  {
    group: 'Si quiere donar',
    items: [
      ['¿Qué puedo donar?', 'Sillas de ruedas manuales, sillas de transporte, andadores, andadores con asiento, patinetes para rodilla y sillas para ducha que funcionen. No se aceptan sillas eléctricas, scooters ni camas de hospital.'],
      ['¿Dónde encuentro el límite de peso?', 'Busque una etiqueta en el marco, muchas veces debajo del asiento o en una pata, o en el manual o el sitio web del fabricante. El personal lo revisa otra vez en la inspección. Por favor no adivine.'],
      ['¿Se mostrará mi dirección?', 'No. Su nombre, dirección y teléfono nunca se muestran al público. Solo el personal de la organización ve los detalles para recoger.'],
    ],
  },
  {
    group: 'Uso de este sitio web',
    items: [
      ['¿Cómo agrando la letra?', 'Use el botón “Tamaño de letra” en la parte de arriba de cada página, o el zoom de su navegador (mantenga Ctrl, o Command en una Mac, y pulse +).'],
      ['¿Hay un número de teléfono?', 'MobilityRelay es un proyecto estudiantil y no tiene una línea telefónica con personal. Para ayuda con una donación o solicitud, comuníquese con la organización que la atiende; sus datos están en la página de organizaciones y en sus mensajes.'],
      ['En una emergencia', 'Llame al 911. MobilityRelay no puede dar ayuda urgente ni médica.'],
    ],
  },
];

export function HelpBody() {
  const t = useT();
  const { lang } = useLang();
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">{t('help.title')}</h1>
      <p className="mt-3 text-xl text-ink-2">{t('help.lead')}</p>
      {lang === 'es' && <p className="mt-3 border-l-4 border-info pl-3 text-base text-ink-2">Traducción preparada con ayuda de IA; pendiente de revisión por una persona hablante nativa.</p>}
      <div className="mt-8 flex flex-wrap items-center gap-3 border-y border-line py-4">
        <p className="text-lg text-ink">{lang === 'es' ? '¿Necesita letra más grande o más contraste?' : 'Need larger text or more contrast?'}</p>
        <DisplaySettings />
      </div>
      {(lang === 'es' ? QA_ES : QA_EN).map((g) => (
        <section key={g.group} className="mt-10" aria-labelledby={`h-${g.group}`}>
          <h2 id={`h-${g.group}`} className="text-2xl font-bold text-ink">
            {g.group}
          </h2>
          <div className="mt-4 border-t border-line">
            {g.items.map(([q, a]) => (
              <details key={q} className="group border-b border-line">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 py-2 text-lg font-bold text-ink">
                  {q}
                  <span aria-hidden className="text-2xl text-accent group-open:rotate-45 motion-safe:transition-transform">+</span>
                </summary>
                <div className="pb-4 text-lg leading-relaxed text-ink-2">{a}</div>
              </details>
            ))}
          </div>
        </section>
      ))}
      <section className="mt-12 border-l-4 border-accent pl-5">
        <h2 className="text-xl font-bold text-ink">{lang === 'es' ? '¿Todavía necesita ayuda?' : 'Still stuck?'}</h2>
        <p className="mt-2 text-lg text-ink-2">
          {lang === 'es' ? (
            <>Vea la <Link className="link" href="/contact">página de contacto</Link> para saber a quién escribir sobre una donación, una solicitud o este sitio web.</>
          ) : (
            <>See the <Link className="link" href="/contact">contact page</Link> for who to reach about a donation, a request, or this website.</>
          )}
        </p>
      </section>
    </div>
  );
}
