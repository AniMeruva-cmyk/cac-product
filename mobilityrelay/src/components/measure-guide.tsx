/**
 * Simple measuring guide. The picture is decorative; the same instructions are
 * given as text, so nothing depends on seeing the image.
 */
export function MeasureGuide({ kind }: { kind: 'seat' | 'walker' | 'doorway' }) {
  if (kind === 'seat')
    return (
      <figure className="flex flex-wrap items-center gap-4 rounded-md border border-line bg-sunken p-4">
        <svg viewBox="0 0 160 110" width="160" height="110" aria-hidden className="shrink-0 text-ink">
          <rect x="30" y="40" width="80" height="12" rx="3" fill="currentColor" opacity="0.15" stroke="currentColor" />
          <rect x="100" y="10" width="10" height="42" rx="3" fill="currentColor" opacity="0.15" stroke="currentColor" />
          <circle cx="45" cy="80" r="22" fill="none" stroke="currentColor" strokeWidth="3" />
          <circle cx="105" cy="92" r="9" fill="none" stroke="currentColor" strokeWidth="3" />
          <path d="M30 32h70" stroke="rgb(var(--accent))" strokeWidth="3" markerEnd="url(#a)" markerStart="url(#a)" />
          <defs><marker id="a" viewBox="0 0 6 6" refX="3" refY="3" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L6 3L0 6z" fill="rgb(var(--accent))" /></marker></defs>
          <text x="40" y="26" fontSize="11" fill="currentColor">seat depth</text>
        </svg>
        <figcaption className="max-w-md text-base text-ink">
          <b>Seat width:</b> measure straight across the seat, from one side to the other, in inches.
          <br />
          <b>Seat depth:</b> measure from the front edge of the seat to the backrest.
          <br />
          <span className="text-ink-2">Not sure? Leave it blank. The organization will measure it.</span>
        </figcaption>
      </figure>
    );
  if (kind === 'walker')
    return (
      <p className="rounded-md border border-line bg-sunken p-4 text-base text-ink">
        <b>Handle height:</b> measure from the floor to the top of the handgrip at its lowest and highest settings. For the person using it, this is roughly the height of their wrist when standing with arms relaxed.
      </p>
    );
  return (
    <p className="rounded-md border border-line bg-sunken p-4 text-base text-ink">
      <b>Doorway width:</b> measure the narrowest door the equipment must pass through at home, from one side of the open door frame to the other.
    </p>
  );
}
