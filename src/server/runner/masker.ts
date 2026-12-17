// Secret masking (SEC-7, A-14). A stream transform with a line buffer:
// a secret split across two chunks is still masked.

export const MASK = '••••••';

/** Built-in token formats. A group named "keep" stays visible. */
const BUILTIN: RegExp[] = [
  /AKIA[0-9A-Z]{16}/g, // AWS access key ID
  /(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36,}/g, // GitHub tokens
  /github_pat_[A-Za-z0-9_]{22,}/g,
  /glpat-[A-Za-z0-9_-]{20,}/g, // GitLab
  /xox[abposr]-[A-Za-z0-9-]{10,}/g, // Slack
  /sk-(?:proj-|ant-)?[A-Za-z0-9_-]{20,}/g, // API keys of the sk- form
  /eyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, // JSON Web Token
  /(?<keep>\b[Bb]earer\s+)[A-Za-z0-9._~+/=-]{8,}/g,
  /(?<keep>\b(?:password|passwd|pwd|secret|token|api[_-]?key)\s*[=:]\s*["']?)[^\s"',;]{6,}/gi,
];

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export class Masker {
  private readonly patterns: RegExp[];

  constructor(secretValues: string[] = [], custom: string[] = []) {
    const values = [...secretValues].sort((a, b) => b.length - a.length).map((v) => new RegExp(escapeRegExp(v), 'g'));
    const extra: RegExp[] = [];
    for (const c of custom) {
      try {
        extra.push(new RegExp(c, 'g'));
      } catch {
        // check reports invalid patterns
      }
    }
    this.patterns = [...values, ...BUILTIN, ...extra];
  }

  mask(text: string): string {
    let out = text;
    for (const re of this.patterns) {
      re.lastIndex = 0;
      out = out.replace(re, (...args) => {
        const groups = args[args.length - 1] as Record<string, string> | undefined;
        const keep = typeof groups === 'object' && groups ? groups.keep ?? '' : '';
        return keep + MASK;
      });
    }
    return out;
  }

  /** A line-buffered stream for one output stream. */
  stream(emit: (text: string) => void, idleMs = 100): MaskStream {
    return new MaskStream(this, emit, idleMs);
  }
}

export class MaskStream {
  private pending = '';
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly masker: Masker,
    private readonly emit: (text: string) => void,
    private readonly idleMs: number,
  ) {}

  write(text: string): void {
    const all = this.pending + text;
    const cut = all.lastIndexOf('\n');
    if (cut >= 0) {
      const complete = all.slice(0, cut + 1);
      this.pending = all.slice(cut + 1);
      this.emit(this.masker.mask(complete));
    } else {
      this.pending = all;
    }
    this.armTimer();
  }

  private armTimer(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.pending) {
      // An incomplete line goes out after a quiet time, so that prompts and progress text appear (A-14).
      this.timer = setTimeout(() => this.flush(), this.idleMs);
    }
  }

  flush(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.pending) {
      const p = this.pending;
      this.pending = '';
      this.emit(this.masker.mask(p));
    }
  }
}
