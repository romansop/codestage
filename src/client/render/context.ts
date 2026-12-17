import { createContext, useContext } from 'react';

export interface SlideContextValue {
  /** Steps that are visible. */
  step: number;
  /** slide: steps hide content. scroll, preview, notes: all steps show. */
  mode: 'slide' | 'scroll' | 'preview' | 'notes';
  slide: number;
}

export const SlideContext = createContext<SlideContextValue>({ step: 0, mode: 'slide', slide: 1 });

export function useSlide(): SlideContextValue {
  return useContext(SlideContext);
}
