import type { Metadata } from 'next';
import Link from 'next/link';
import { Prose } from '@/components/site/prose';
import { Bilingual } from '@/components/site/bilingual';

export const metadata: Metadata = { title: 'Accessibility' };

export default function Accessibility() {
  return (
    <Bilingual
      en={
        <Prose title="Accessibility" lead="People who need mobility equipment, and the people helping them, must be able to use this site. We aim for WCAG 2.2 AA. We have not yet been audited, so we cannot claim full conformance." updated="October 2026">
          <h2>What we do</h2>
          <ul>
            <li>Large text (about 18 px for body text), large buttons and touch targets, and a choice of text size, contrast and theme under “Display”.</li>
            <li>Keyboard access with a visible focus indicator and a “skip to content” link.</li>
            <li>Forms have visible labels, error messages linked to their fields with a summary at the top, and never rely on color alone.</li>
            <li>Maps are supplemental: every map has the same information in a list. If the map cannot load, the page says so.</li>
            <li>Charts have text summaries; animations respect “reduce motion”.</li>
            <li>English and Spanish, with the page language set for screen readers.</li>
          </ul>
          <h2>How it is checked</h2>
          <ul>
            <li>Automated axe checks (WCAG 2.2 A and AA rules) run on more than 45 public, demo and signed-in pages in English and Spanish in our test suite, with no serious or critical issues found.</li>
            <li>Pages are checked for horizontal scrolling at 320 CSS pixels wide.</li>
          </ul>
          <h2>Known limitations</h2>
          <ul>
            <li>Automated checks find only some problems. No one has yet tested the site with VoiceOver, NVDA or other assistive technology, and no external accessibility audit has been done. A test plan is ready.</li>
            <li>Map pins are hidden from screen readers; use the list instead.</li>
            <li>Technical pages (methodology, evidence lab) and the coordinator demo are in English only.</li>
          </ul>
          <h2>Report a problem</h2>
          <p>If something is hard to use, please tell us through the <Link href="/contact">contact page</Link>. Describe the page and what you were trying to do.</p>
        </Prose>
      }
      es={
        <Prose title="Accesibilidad" lead="Las personas que necesitan equipo de movilidad, y quienes las ayudan, deben poder usar este sitio. Nuestro objetivo es cumplir con WCAG 2.2 AA. Todavía no hemos tenido una auditoría, así que no podemos afirmar que lo cumplimos por completo." updated="octubre de 2026" updatedLabel="Última actualización:">
          <h2>Qué hacemos</h2>
          <ul>
            <li>Letra grande (unos 18 px en el texto), botones y zonas táctiles grandes, y opciones de tamaño de letra, contraste y colores en “Pantalla”.</li>
            <li>Acceso con teclado, con un indicador de foco visible y un enlace para “saltar al contenido”.</li>
            <li>Los formularios tienen etiquetas visibles, mensajes de error unidos a cada campo con un resumen arriba, y nunca dependen solo del color.</li>
            <li>Los mapas son complementarios: cada mapa tiene la misma información en una lista. Si el mapa no carga, la página lo dice.</li>
            <li>Los gráficos tienen resúmenes en texto; las animaciones respetan la opción de “reducir movimiento”.</li>
            <li>Inglés y español, con el idioma de la página indicado para lectores de pantalla.</li>
          </ul>
          <h2>Cómo se revisa</h2>
          <ul>
            <li>Nuestras pruebas ejecutan revisiones automáticas axe (reglas WCAG 2.2 A y AA) en más de 45 páginas públicas, de demostración y de cuenta, en inglés y en español, sin encontrar problemas graves ni críticos.</li>
            <li>Se revisa que las páginas no necesiten desplazamiento horizontal con 320 píxeles CSS de ancho.</li>
          </ul>
          <h2>Limitaciones conocidas</h2>
          <ul>
            <li>Las revisiones automáticas solo encuentran algunos problemas. Nadie ha probado todavía el sitio con VoiceOver, NVDA u otra tecnología de apoyo, y no se ha hecho una auditoría externa. Hay un plan de pruebas listo.</li>
            <li>Los puntos del mapa están ocultos para los lectores de pantalla; use la lista.</li>
            <li>Las páginas técnicas (metodología, laboratorio de evidencia) y la demostración para coordinadores están solo en inglés.</li>
          </ul>
          <h2>Informar un problema</h2>
          <p>Si algo es difícil de usar, díganos a través de la <Link href="/contact">página de contacto</Link>. Describa la página y lo que intentaba hacer.</p>
        </Prose>
      }
    />
  );
}
