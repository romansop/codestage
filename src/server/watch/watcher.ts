// File watching (A-16): the demo file, referenced files, the envFile, and .git/HEAD for diff blocks.
import { watch, type FSWatcher } from 'chokidar';

export class DocWatcher {
  private watcher: FSWatcher | null = null;
  private watched = new Set<string>();
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly onChange: (paths: string[]) => void,
    private readonly debounceMs = 100,
  ) {}

  private pending = new Set<string>();

  /** Sets the files to watch. Adds new ones and removes the ones no longer needed. */
  update(paths: Iterable<string>): void {
    const next = new Set(paths);
    if (!this.watcher) {
      this.watcher = watch([...next], {
        ignoreInitial: true,
        awaitWriteFinish: { stabilityThreshold: 40, pollInterval: 20 },
      });
      this.watcher.on('all', (_event, path) => this.fire(path));
      this.watcher.on('error', () => {
        // A removed folder or a permission problem must not stop the server.
      });
      this.watched = next;
      return;
    }
    const add = [...next].filter((p) => !this.watched.has(p));
    const remove = [...this.watched].filter((p) => !next.has(p));
    if (add.length) this.watcher.add(add);
    if (remove.length) this.watcher.unwatch(remove);
    this.watched = next;
  }

  private fire(path: string): void {
    this.pending.add(path);
    if (this.timer) clearTimeout(this.timer);
    // Wait for further changes: an editor often writes a file in more than one step.
    this.timer = setTimeout(() => {
      this.timer = null;
      const paths = [...this.pending];
      this.pending.clear();
      this.onChange(paths);
    }, this.debounceMs);
  }

  async close(): Promise<void> {
    if (this.timer) clearTimeout(this.timer);
    await this.watcher?.close();
  }
}
