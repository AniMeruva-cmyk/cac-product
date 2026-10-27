import type { Metadata } from 'next';
import { Prose } from '@/components/site/prose';
import { Bilingual, UnreviewedNote } from '@/components/site/bilingual';

export const metadata: Metadata = { title: 'Terms of use' };

export default function Terms() {
  return (
    <Bilingual
      en={
        <Prose title="Terms of use" updated="October 2026">
          <h2>Not medical advice</h2>
          <p>MobilityRelay matches equipment using the measurements and requirements people provide. It does not assess medical need or suitability. A match is a suggestion that a coordinator reviews; the organization and the recipient confirm fit before use. Ask a clinician or therapist about what is right for you.</p>
          <h2>Donations</h2>
          <p>Describe items honestly. Organizations inspect donations and may decline them. Once handed to an organization, an item is theirs to allocate.</p>
          <h2>Organizations</h2>
          <p>Organizations are responsible for inspecting equipment, verifying requests, and conducting handoffs safely and lawfully. The software’s inspection checklist is a record-keeping aid, not a safety certification. Verification by MobilityRelay confirms the organization exists and runs a reuse program; it is not an endorsement of any specific item.</p>
          <h2>Acceptable use</h2>
          <p>Do not post false listings, sell equipment obtained here, harass anyone through messages, or try to access data that is not yours. We may suspend accounts that do.</p>
          <h2>No warranty</h2>
          <p>The service is provided as is by a student project, without guarantees of availability. Equipment is used at your own risk after the organization’s inspection.</p>
        </Prose>
      }
      es={
        <Prose title="Condiciones de uso" updated="octubre de 2026" updatedLabel="Última actualización:">
          <UnreviewedNote />
          <h2>No es consejo médico</h2>
          <p>MobilityRelay asigna equipo usando las medidas y los requisitos que indican las personas. No evalúa la necesidad médica ni si un equipo es adecuado. Una asignación es una sugerencia que revisa un coordinador; la organización y quien lo recibe confirman el ajuste antes de usarlo. Pregunte a un profesional de salud o terapeuta qué es lo adecuado para usted.</p>
          <h2>Donaciones</h2>
          <p>Describa los artículos con honestidad. Las organizaciones inspeccionan las donaciones y pueden no aceptarlas. Una vez entregado a una organización, el artículo queda a su cargo para asignarlo.</p>
          <h2>Organizaciones</h2>
          <p>Las organizaciones son responsables de inspeccionar el equipo, verificar las solicitudes y hacer las entregas de forma segura y legal. La lista de control de inspección del programa es una ayuda para llevar registros, no una certificación de seguridad. La verificación de MobilityRelay confirma que la organización existe y tiene un programa de reutilización; no respalda ningún artículo en particular.</p>
          <h2>Uso aceptable</h2>
          <p>No publique artículos falsos, no venda equipo obtenido aquí, no acose a nadie por mensajes y no intente ver datos que no son suyos. Podemos suspender las cuentas que lo hagan.</p>
          <h2>Sin garantía</h2>
          <p>El servicio se ofrece tal como está, como proyecto estudiantil, sin garantía de disponibilidad. El equipo se usa bajo su propio riesgo después de la inspección de la organización.</p>
        </Prose>
      }
    />
  );
}
