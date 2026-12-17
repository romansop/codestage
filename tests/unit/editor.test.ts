// "Open in editor" URLs (UI-15, CLI-3).
import { describe, expect, it } from 'vitest';
import { editorUrl } from '../../src/server/resolvers/context';

describe('editorUrl', () => {
  it('builds the URL of each editor', () => {
    expect(editorUrl('vscode', '/p/my app/a.py', 7)).toBe('vscode://file/p/my%20app/a.py:7');
    expect(editorUrl('cursor', '/p/a.py', 7)).toBe('cursor://file/p/a.py:7');
    expect(editorUrl('idea', '/p/a.py', 7)).toBe('idea://open?file=%2Fp%2Fa.py&line=7');
    expect(editorUrl('subl://open?url=file://{file}&line={line}', '/p/a.py', 7)).toBe('subl://open?url=file:///p/a.py&line=7');
  });
});
