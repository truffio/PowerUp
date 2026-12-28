import { useUi } from '../../contract/uiState';

/**
 * Attributes for something the tutorial can point at: spread `{...guide('cash')}` onto the element.
 * The pointed-at element also gets `data-highlight="true"`, which theme.css outlines.
 */
export function useGuide(): (id: string) => { 'data-guide': string; 'data-highlight': 'true' | undefined } {
  const highlight = useUi((ui) => ui.highlight);
  return (id) => ({ 'data-guide': id, 'data-highlight': highlight === id ? 'true' : undefined });
}
