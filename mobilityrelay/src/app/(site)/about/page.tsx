import type { Metadata } from 'next';
import Link from 'next/link';
import { Prose } from '@/components/site/prose';
import { Bilingual } from '@/components/site/bilingual';

export const metadata: Metadata = { title: 'About' };

export default function About() {
  return (
    <Bilingual
      en={
        <Prose title="About MobilityRelay" lead="Usable wheelchairs, walkers and other mobility aids often sit unused while people leaving the hospital wait weeks for one. MobilityRelay helps local equipment-reuse programs close that gap.">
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
            <li>Distances are straight-line estimates between towns unless an organization connects a routing service. Travel limits are checked conservatively when distances are estimated.</li>
            <li>The Spanish translation has not yet been reviewed by a fluent speaker.</li>
            <li>No usability study with older adults has been run yet; a test plan is ready.</li>
          </ul>
          <h2>What it is not</h2>
          <p>MobilityRelay is not a medical service and does not decide whether equipment is medically appropriate. Talk to a clinician or therapist about what you need.</p>
        </Prose>
      }
      es={
        <Prose title="Acerca de MobilityRelay" lead="Muchas sillas de ruedas, andaderas y otras ayudas de movilidad en buen estado quedan sin usar mientras personas que salen del hospital esperan semanas por una. MobilityRelay ayuda a los programas locales de reutilización de equipo a cerrar esa brecha.">
          <h2>El problema</h2>
          <p>Los programas de reutilización funcionan con hojas de cálculo y llamadas. Cuando un coordinador tiene diez artículos donados y veinte solicitudes, decidir a mano quién recibe qué es lento, y el orden de llegada pocas veces es el que ayuda a más personas: una solicitud temprana puede llevarse el único artículo que le habría servido a otra persona.</p>
          <h2>Qué hace MobilityRelay</h2>
          <ul>
            <li>Los donantes publican equipo; una organización verificada lo inspecciona antes de ofrecerlo.</li>
            <li>Las personas que lo necesitan indican requisitos prácticos (peso, ancho del asiento, puerta, distancia), nunca historiales médicos.</li>
            <li>La organización usa un optimizador (el algoritmo húngaro) que encuentra el conjunto de asignaciones que ayuda a más personas, dando prioridad a la urgencia y a las esperas largas y buscando trayectos cortos, sin romper nunca una regla de seguridad o de ajuste.</li>
            <li>Un coordinador revisa cada asignación propuesta, con una explicación sencilla, y la aprueba o la cambia. El programa nunca toma la decisión final.</li>
          </ul>
          <h2>Quién lo hizo</h2>
          <p>MobilityRelay es un proyecto estudiantil para el Congressional App Challenge 2026. Se usaron herramientas de inteligencia artificial durante el desarrollo; vea la <Link href="/methodology">metodología</Link> (en inglés) y la declaración de uso de IA en la documentación del proyecto. Los resultados del <Link href="/evidence">laboratorio de evidencia</Link> (en inglés) se pueden reproducir en su navegador.</p>
          <h2>Qué es nuevo</h2>
          <p>El método de asignación, el algoritmo húngaro, es un clásico de 1955; MobilityRelay no lo inventó. Lo nuevo es aplicar la asignación de toda la lista a la vez al equipo de movilidad donado, con reglas de seguridad y de tamaño que nunca se pueden negociar, un manejo cuidadoso de las medidas que nadie anotó, una explicación para cada asignación, una forma de ver cuánto le costaría a los demás una decisión manual, políticas de prioridad que la organización puede examinar antes de cambiarlas, y todo el proceso desde la donación hasta la entrega.</p>
          <h2>Limitaciones actuales</h2>
          <ul>
            <li>Ninguna organización real lo ha probado todavía, así que no hay resultados reales. Todas las cifras de este sitio vienen de simulaciones con datos ficticios.</li>
            <li>Las distancias son estimaciones en línea recta entre ciudades, salvo que una organización conecte un servicio de rutas. Cuando la distancia es una estimación, los límites de viaje se revisan con un margen de seguridad.</li>
            <li>La traducción al español todavía no la ha revisado una persona con dominio del idioma.</li>
            <li>Todavía no se ha hecho un estudio de usabilidad con adultos mayores; hay un plan de pruebas listo.</li>
          </ul>
          <h2>Qué no es</h2>
          <p>MobilityRelay no es un servicio médico y no decide si un equipo es médicamente adecuado. Hable con un profesional de salud o terapeuta sobre lo que necesita.</p>
        </Prose>
      }
    />
  );
}
