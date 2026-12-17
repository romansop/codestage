// Highlighted lines with line numbers and emphasis (EL-CODE-4, EL-CODE-5).
import type { CSSProperties } from 'react';
import type { CodeLine, Token } from '../../shared/model';

function tokenStyle(t: Token): CSSProperties | undefined {
  if (!t.l && !t.d && !t.f) return undefined;
  const s: Record<string, string> = {};
  if (t.l) s['--l'] = t.l;
  if (t.d) s['--d'] = t.d;
  if (t.f) {
    if (t.f & 1) s.fontStyle = 'italic';
    if (t.f & 2) s.fontWeight = 'bold';
    if (t.f & 4) s.textDecoration = 'underline';
  }
  return s as CSSProperties;
}

export function Tokens({ tokens }: { tokens: Token[] }) {
  return (
    <>
      {tokens.map((t, i) => (
        <span key={i} style={tokenStyle(t)}>
          {t.c}
        </span>
      ))}
    </>
  );
}

export function CodeLines({ lines, numbers = true }: { lines: CodeLine[]; numbers?: boolean }) {
  const dim = lines.some((l) => l.emphasis);
  const width = String(lines[lines.length - 1]?.n ?? 1).length;
  return (
    <pre className={`cs-code${dim ? ' cs-code-dim' : ''}`} style={{ ['--ln-width' as string]: `${width}ch` }}>
      <code>
        {lines.map((l) => (
          <span key={l.n} className={`cs-line${l.emphasis ? ' cs-em' : ''}`} data-line={l.n}>
            {numbers ? (
              <span className="cs-ln" aria-hidden>
                {l.n}
              </span>
            ) : null}
            <span className="cs-lc">
              <Tokens tokens={l.tokens} />
              {'\n'}
            </span>
          </span>
        ))}
      </code>
    </pre>
  );
}
