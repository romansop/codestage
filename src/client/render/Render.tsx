// Renders a slide tree (hast) to React elements (A-15, D-3).
import { Fragment, jsx, jsxs } from 'react/jsx-runtime';
import { toJsxRuntime, type Components } from 'hast-util-to-jsx-runtime';
import type { Root } from 'hast';
import { BlockHost } from '../blocks/BlockHost';
import { RefChip } from '../components/Ref';
import { InlineImage } from '../blocks/Image';
import { Callout, Col, Columns, Invalid, Step, Tab, Tabs } from '../components/layout';

/** Maps each element name of the registry to its React component. A test checks that each entry has one. */
export const COMPONENT_MAP = {
  'cs-block': BlockHost,
  'cs-ref': RefChip,
  'cs-image': InlineImage,
  'cs-columns': Columns,
  'cs-col': Col,
  'cs-tabs': Tabs,
  'cs-tab': Tab,
  'cs-step': Step,
  'cs-callout': Callout,
  'cs-invalid': Invalid,
} as const;

export function RenderTree({ tree }: { tree: Root }) {
  return toJsxRuntime(tree, {
    Fragment,
    jsx,
    jsxs,
    passKeys: true,
    components: COMPONENT_MAP as unknown as Partial<Components>,
  });
}
