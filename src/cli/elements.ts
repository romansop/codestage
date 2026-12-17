// codestage elements (CLI-6): the reference of all elements, from the registry (AGT-2).
import { ELEMENTS, elementJson, elementMarkdown, getElement, referenceJson, referenceMarkdown } from '../shared/registry';

export function runElements(name: string | undefined, flags: { json?: boolean }): number {
  if (name) {
    const el = getElement(name) ?? ELEMENTS.find((e) => e.name.toLowerCase() === name.toLowerCase());
    if (!el) {
      process.stderr.write(`codestage: unknown element "${name}". Elements: ${ELEMENTS.map((e) => e.name).join(', ')}\n`);
      return 1;
    }
    process.stdout.write(flags.json ? JSON.stringify(elementJson(el), null, 2) + '\n' : elementMarkdown(el) + '\n');
    return 0;
  }
  process.stdout.write(flags.json ? JSON.stringify(referenceJson(), null, 2) + '\n' : referenceMarkdown() + '\n');
  return 0;
}
