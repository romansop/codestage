// Classification of large output in a Web Worker, so that the page stays responsive (A-12, OUT-8).
import { classify, parseJsonLines, stripAnsi } from '../../shared/classify';

self.onmessage = (e: MessageEvent<{ id: number; text: string }>) => {
  const { id, text } = e.data;
  const kind = classify(text);
  let value: unknown = null;
  if (kind === 'json' || kind === 'table') value = JSON.parse(stripAnsi(text).trim());
  if (kind === 'log') value = parseJsonLines(text);
  (self as unknown as Worker).postMessage({ id, kind, value });
};
