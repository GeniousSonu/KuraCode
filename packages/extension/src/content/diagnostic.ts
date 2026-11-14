/**
 * Content-Free Diagnostic Generator.
 *
 * Captures structural layout metadata for troubleshooting inline placements
 * WITHOUT EVER collecting page text, snippet contents, user data, or tokens.
 */
import { detectCodeBlockToolbar } from './toolbar-detector';
import { KNOWN_HOST_RULES } from '../shared/inline-settings';

export interface BlockDiagnostic {
  index: number;
  hasEmbeddedToolbar: boolean;
  hasSiblingToolbar: boolean;
  preDimensions: { width: number; height: number };
  codeElementPresent: boolean;
  nativeControlCount: number;
}

export interface PageDiagnostic {
  domain: string;
  totalBlocks: number;
  knownHostRuleMatched: boolean;
  blocks: BlockDiagnostic[];
  timestamp: number;
}

/**
 * Builds a privacy-preserving, content-free diagnostic of code block structures on the active page.
 */
export function buildPageDiagnostic(): PageDiagnostic {
  const pres = Array.from(document.querySelectorAll<HTMLElement>('pre'));
  const hostname = window.location.hostname;

  const blocks: BlockDiagnostic[] = pres.map((pre, index) => {
    const toolbar = detectCodeBlockToolbar(pre);
    const rect = pre.getBoundingClientRect();
    const nativeButtons = pre.querySelectorAll('button, [role="button"], a');

    return {
      index,
      hasEmbeddedToolbar: !!toolbar && toolbar.toolbar.contains(pre),
      hasSiblingToolbar: !!toolbar && !toolbar.toolbar.contains(pre),
      preDimensions: {
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      },
      codeElementPresent: !!pre.querySelector('code'),
      nativeControlCount: nativeButtons.length,
    };
  });

  return {
    domain: hostname,
    totalBlocks: pres.length,
    knownHostRuleMatched: !!KNOWN_HOST_RULES[hostname.toLowerCase()],
    blocks,
    timestamp: Date.now(),
  };
}
