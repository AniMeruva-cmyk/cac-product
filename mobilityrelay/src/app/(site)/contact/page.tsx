import type { Metadata } from 'next';
import Link from 'next/link';
import { Prose } from '@/components/site/prose';
import { Bilingual } from '@/components/site/bilingual';

export const metadata: Metadata = { title: 'Contact' };

export default function Contact() {
  return (
    <Bilingual
      en={
        <Prose title="Contact" lead="MobilityRelay is a student project. Here is how to reach the right people.">
          <h2>About a donation or request</h2>
          <p>Contact the organization handling it. If you have an account, use the message thread on <Link href="/account/requests">My requests</Link>. Organizations’ public addresses and websites are on the <Link href="/organizations">organizations page</Link>.</p>
          <h2>Organizations</h2>
          <p>To run your program on MobilityRelay, <Link href="/org/register">register your organization</Link> and apply for verification from its settings page.</p>
          <h2>About the project, accessibility or privacy</h2>
          <p>Reach the developer through the project’s GitHub profile: <a href="https://github.com/AniMeruva-cmyk" rel="noreferrer" target="_blank">github.com/AniMeruva-cmyk</a>.</p>
          <p><strong>In an emergency, call 911.</strong> MobilityRelay cannot provide urgent or medical help.</p>
        </Prose>
      }
      es={
        <Prose title="Contacto" lead="MobilityRelay es un proyecto estudiantil. Así puede comunicarse con las personas indicadas.">
          <h2>Sobre una donación o una solicitud</h2>
          <p>Comuníquese con la organización que la atiende. Si tiene una cuenta, use los mensajes en <Link href="/account/requests">Mis solicitudes</Link>. Las direcciones públicas y los sitios web de las organizaciones están en la <Link href="/organizations">página de organizaciones</Link>.</p>
          <h2>Organizaciones</h2>
          <p>Para usar MobilityRelay en su programa, <Link href="/org/register">registre su organización</Link> y pida la verificación desde su página de configuración.</p>
          <h2>Sobre el proyecto, la accesibilidad o la privacidad</h2>
          <p>Comuníquese con quien desarrolla el proyecto a través de su perfil de GitHub (en inglés): <a href="https://github.com/AniMeruva-cmyk" rel="noreferrer" target="_blank">github.com/AniMeruva-cmyk</a>.</p>
          <p><strong>En una emergencia, llame al 911.</strong> MobilityRelay no puede dar ayuda urgente ni médica.</p>
        </Prose>
      }
    />
  );
}
