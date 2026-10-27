import type { Metadata } from 'next';
import Link from 'next/link';
import { Prose } from '@/components/site/prose';
import { Bilingual, UnreviewedNote } from '@/components/site/bilingual';

export const metadata: Metadata = { title: 'Privacy' };

export default function Privacy() {
  return (
    <Bilingual
      en={
        <Prose title="Privacy notice" lead="We collect the minimum needed to move equipment from a donor to a person who needs it, and we never sell data." updated="October 2026">
          <h2>What we collect</h2>
          <ul>
            <li><strong>Account:</strong> email address, an optional display name and home area, and, if you turn it on, a two-step verification setting.</li>
            <li><strong>Donations:</strong> the item’s description, measurements, condition, photos, and a pickup address that only the receiving organization’s staff can see.</li>
            <li><strong>Requests:</strong> initials or a nickname, equipment requirements (weight, seat size, doorway width), general town, travel limits, and practical notes. We ask you not to share diagnoses or medical history, and the form warns if you try.</li>
            <li><strong>Messages</strong> between you and an organization about a request.</li>
          </ul>
          <h2>Who can see it</h2>
          <ul>
            <li>The public sees only inspected listings from verified organizations, with locations rounded to about a mile, and never donor or requester identities.</li>
            <li>Photos are private until an item is inspected and listed. Before that, only you and the receiving organization can see them. Location and camera details are removed from photos before upload.</li>
            <li>Staff of the organization you chose see what is needed to inspect, match and hand off. Database rules (row-level security) stop other organizations and other users from seeing it.</li>
            <li>The optional AI assistant (Claude, by Anthropic) receives only the text you type into it, on our server, to suggest form fields or search filters. It is not sent your account details.</li>
          </ul>
          <h2>How long we keep it</h2>
          <ul>
            <li>Photos of items that were withdrawn or not accepted are deleted on a regular schedule set by the people who run the service (we recommend 90 days).</li>
            <li>Records an organization needs for its audit trail (what was handed to whom, by pseudonym) are kept by that organization.</li>
          </ul>
          <h2>Your choices</h2>
          <ul>
            <li>Edit or withdraw a pending donation; cancel a request at any time.</li>
            <li>Choose which notifications you get in <Link href="/account/settings">settings</Link>.</li>
            <li>Delete your account from settings. Your personal profile is removed; records organizations need for their audit trail are kept without your identity.</li>
          </ul>
          <h2>Location</h2>
          <p>The site does not use your device’s location. Search works by town name.</p>
          <h2>Children</h2>
          <p>Accounts are for adults. A parent, guardian or caseworker can request equipment on a young person’s behalf.</p>
        </Prose>
      }
      es={
        <Prose title="Aviso de privacidad" lead="Recopilamos lo mínimo necesario para llevar el equipo de un donante a una persona que lo necesita, y nunca vendemos datos." updated="octubre de 2026" updatedLabel="Última actualización:">
          <UnreviewedNote />
          <h2>Qué recopilamos</h2>
          <ul>
            <li><strong>Cuenta:</strong> correo electrónico, un nombre para mostrar y una zona opcionales y, si la activa, la configuración de verificación en dos pasos.</li>
            <li><strong>Donaciones:</strong> descripción, medidas, estado y fotos del artículo, y una dirección para recogerlo que solo ve el personal de la organización que lo recibe.</li>
            <li><strong>Solicitudes:</strong> iniciales o un apodo, requisitos del equipo (peso, tamaño del asiento, ancho de la puerta), la ciudad en general, la distancia que puede recorrer y notas prácticas. Le pedimos que no comparta diagnósticos ni historia médica; el formulario le avisa si lo intenta.</li>
            <li><strong>Mensajes</strong> entre usted y una organización sobre una solicitud.</li>
          </ul>
          <h2>Quién puede verlo</h2>
          <ul>
            <li>El público solo ve equipo inspeccionado de organizaciones verificadas, con ubicaciones redondeadas a aproximadamente una milla, y nunca la identidad de donantes ni solicitantes.</li>
            <li>Las fotos son privadas hasta que el artículo se inspecciona y se publica. Antes de eso, solo las ven usted y la organización que lo recibe. Los datos de ubicación y de la cámara se quitan de las fotos antes de subirlas.</li>
            <li>El personal de la organización que usted eligió ve lo necesario para inspeccionar, asignar y entregar. Las reglas de la base de datos (seguridad por filas) impiden que otras organizaciones u otros usuarios lo vean.</li>
            <li>El asistente opcional de inteligencia artificial (Claude, de Anthropic) solo recibe el texto que usted escribe en él, en nuestro servidor, para sugerir campos del formulario o filtros de búsqueda. No recibe los datos de su cuenta.</li>
          </ul>
          <h2>Cuánto tiempo lo guardamos</h2>
          <ul>
            <li>Las fotos de artículos retirados o no aceptados se eliminan según un calendario que fijan las personas que administran el servicio (recomendamos 90 días).</li>
            <li>Los registros que una organización necesita para su historial (qué se entregó y a quién, con seudónimo) los conserva esa organización.</li>
          </ul>
          <h2>Sus opciones</h2>
          <ul>
            <li>Editar o retirar una donación pendiente; cancelar una solicitud en cualquier momento.</li>
            <li>Elegir qué notificaciones recibe en la <Link href="/account/settings">configuración</Link>.</li>
            <li>Eliminar su cuenta desde la configuración. Se borra su perfil personal; los registros que las organizaciones necesitan para su historial se conservan sin su identidad.</li>
          </ul>
          <h2>Ubicación</h2>
          <p>El sitio no usa la ubicación de su dispositivo. La búsqueda funciona por nombre de ciudad.</p>
          <h2>Menores de edad</h2>
          <p>Las cuentas son para adultos. Un padre, madre, tutor o trabajador social puede pedir equipo en nombre de una persona joven.</p>
        </Prose>
      }
    />
  );
}
