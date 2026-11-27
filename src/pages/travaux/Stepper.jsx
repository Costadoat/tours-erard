import { ETAPES, etapeIndex } from './utils';

/** Frise des étapes du projet. `compact` : version réduite pour la liste. */
export default function Stepper({ etape, compact = false }) {
  const current = etapeIndex(etape);
  const done = etape === 'termine';

  if (compact) {
    return (
      <div className="stepper-mini" title={ETAPES[current].label}>
        {ETAPES.map((e, i) => (
          <span key={e.code} className={`stepper-mini-seg ${i < current || done ? 'is-done' : ''} ${i === current && !done ? 'is-current' : ''}`} />
        ))}
      </div>
    );
  }

  return (
    <ol className="stepper">
      {ETAPES.map((e, i) => {
        const state = i < current || done ? 'done' : i === current ? 'current' : 'todo';
        return (
          <li key={e.code} className={`stepper-step stepper-step--${state}`}>
            <span className="stepper-dot">{state === 'done' ? '✓' : i + 1}</span>
            <span className="stepper-label">{e.court}</span>
          </li>
        );
      })}
    </ol>
  );
}
