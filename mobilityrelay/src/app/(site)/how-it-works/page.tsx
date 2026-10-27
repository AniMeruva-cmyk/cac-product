import type { Metadata } from 'next';
import Link from 'next/link';
import { Prose } from '@/components/site/prose';
import { Bilingual } from '@/components/site/bilingual';

export const metadata: Metadata = { title: 'How it works' };

export default function HowItWorks() {
  return (
    <Bilingual
      en={
        <Prose title="How it works" lead="Four roles, one workflow, and a person in charge at every step that matters.">
          <h2>1. Donors list equipment</h2>
          <p>A donor <Link href="/donate">describes the item</Link>, its measurements and condition, and adds photos. It goes to one verified organization and stays private until staff inspect it.</p>
          <h2>2. Organizations inspect</h2>
          <p>Staff check the item against a checklist and record a pass or fail. Only approved, available items can be matched or appear in <Link href="/find">public search</Link>, and only with an approximate location.</p>
          <h2>3. People request what they need</h2>
          <p>A requester (or a caseworker on their behalf) states the practical requirements: equipment types, weight to support, seat width and depth, the narrowest doorway, whether it must fold, how far they can travel or whether delivery is needed. Staff verify each request before it can be matched.</p>
          <h2>4. The software proposes matches</h2>
          <p>For every compatible pair the software computes a score from urgency, days waiting, distance, fit and stated preferences. The Hungarian algorithm then picks the combination that matches the most people and, among those, the best total score. Incompatible pairs are excluded outright; priority settings cannot override safety rules. <Link href="/methodology">Read the method.</Link></p>
          <h2>5. A coordinator decides</h2>
          <p>Each proposed match comes with an explanation: what was checked, what was not, and what to confirm before handoff. The coordinator approves, rejects with a reason, or chooses differently with a written reason. Approval sets the item aside; a reservation holds it for pickup; handoff completes it. Everything is written to an audit log.</p>
          <h2>Privacy by design</h2>
          <p>Donor and requester contact details are never public. Public locations are rounded to about a mile. Photos stay private until an item is listed. Messages between a requester and an organization are visible only to them. See the <Link href="/privacy">privacy notice</Link>.</p>
          <p><Link href="/demo">Try the whole workflow in the interactive demo</Link>, which uses fictional data and never touches the live database.</p>
        </Prose>
      }
      es={
        <Prose title="Cómo funciona" lead="Cuatro funciones, un solo proceso y una persona a cargo en cada paso importante.">
          <h2>1. Los donantes publican el equipo</h2>
          <p>El donante <Link href="/donate">describe el artículo</Link>, sus medidas y su estado, y agrega fotos. La donación va a una sola organización verificada y se mantiene privada hasta que el personal la inspecciona.</p>
          <h2>2. Las organizaciones inspeccionan</h2>
          <p>El personal revisa el artículo con una lista de control y anota si pasa o no. Solo el equipo aprobado y disponible puede asignarse o aparecer en la <Link href="/find">búsqueda pública</Link>, y siempre con una ubicación aproximada.</p>
          <h2>3. Las personas piden lo que necesitan</h2>
          <p>Quien hace la solicitud (o un trabajador social en su nombre) indica los requisitos prácticos: tipos de equipo, peso que debe soportar, ancho y profundidad del asiento, la puerta más angosta, si debe plegarse, qué distancia puede recorrer o si necesita entrega. El personal verifica cada solicitud antes de que pueda asignarse.</p>
          <h2>4. El programa propone asignaciones</h2>
          <p>Para cada pareja compatible, el programa calcula un puntaje según la urgencia, los días de espera, la distancia, el ajuste y las preferencias indicadas. Luego, el algoritmo húngaro elige la combinación que ayuda a más personas y, entre esas, la de mejor puntaje total. Las parejas incompatibles se descartan por completo; la configuración de prioridades no puede pasar por alto las reglas de seguridad. <Link href="/methodology">Lea el método (en inglés).</Link></p>
          <h2>5. Un coordinador decide</h2>
          <p>Cada asignación propuesta trae una explicación: qué se revisó, qué no se pudo revisar y qué confirmar antes de la entrega. El coordinador la aprueba, la rechaza con un motivo o elige otra opción explicando por qué. Al aprobarla, el artículo queda apartado; una reserva lo guarda para recogerlo; la entrega completa el proceso. Todo queda en un registro de auditoría.</p>
          <h2>Privacidad desde el diseño</h2>
          <p>Los datos de contacto de donantes y solicitantes nunca son públicos. Las ubicaciones públicas se redondean a aproximadamente una milla. Las fotos son privadas hasta que el artículo se publica. Los mensajes entre quien solicita y la organización solo los ven ellos. Lea el <Link href="/privacy">aviso de privacidad</Link>.</p>
          <p><Link href="/demo">Pruebe todo el proceso en la demostración interactiva</Link> (en inglés), que usa datos ficticios y nunca toca la base de datos real.</p>
        </Prose>
      }
    />
  );
}
