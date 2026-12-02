/**
 * Separator markup, ported from React Aria at aadf9e27c03df966bc8caa4ae1d8f06d894b2aa2.
 *
 * Sources:
 * - packages/react-aria/src/separator/useSeparator.ts (lines 39 to 55): the ARIA hook.
 * - packages/react-aria-components/src/Separator.tsx (lines 68 to 80): chooses the element.
 *
 * This is a pure function. It owns no element, no state and no listeners. The host
 * creates the element with the returned name and writes the returned attributes itself.
 * A separator has no interaction, so there is no machine and no attach function.
 */

export type SeparatorOrientation = 'horizontal' | 'vertical';

export type SeparatorElementType = 'hr' | 'div';

export interface SeparatorOptions {
  /**
   * `'horizontal'` when omitted (useSeparator.ts line 20). The hook only tests for `'vertical'`
   * (line 42), so any other value is treated as horizontal, as in the source.
   */
  orientation?: SeparatorOrientation;
  /** `'hr'` when omitted (Separator.tsx line 68). `'div'` is the other element a separator can use. */
  elementType?: SeparatorElementType;
  /**
   * Keel addition (brief SEPARATOR-003). A decorative separator is removed from the accessibility
   * tree with `role="none"`. React Aria has no decorative option.
   */
  decorative?: boolean;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  'aria-details'?: string;
}

export interface SeparatorMarkup {
  /** The element name to create. */
  element: SeparatorElementType;
  /** Attributes to write on that element. Absent keys are not written. */
  attributes: Record<string, string>;
}

const LABELLING_PROPS = ['aria-label', 'aria-labelledby', 'aria-describedby', 'aria-details'] as const;

/**
 * Returns the element and attributes for a separator.
 *
 * A horizontal `hr` needs no attributes, because an `hr` already has the separator role and a
 * horizontal orientation. Any other element needs `role="separator"`, and a vertical one also
 * needs `aria-orientation="vertical"`, because separator defaults to horizontal.
 *
 * A vertical `hr` cannot exist. Its implicit orientation is horizontal, so the element switches
 * to `div` (Separator.tsx lines 70 to 72). The hook alone does not do this switch.
 */
export function separatorMarkup(options: SeparatorOptions = {}): SeparatorMarkup {
  const requested = options.elementType ?? 'hr';
  if (requested !== 'hr' && requested !== 'div') {
    throw new TypeError(`elementType must be "hr" or "div", not ${String(requested)}`);
  }
  const vertical = options.orientation === 'vertical';
  const element: SeparatorElementType = requested === 'hr' && vertical ? 'div' : requested;
  const attributes: Record<string, string> = {};

  if (options.decorative) {
    // ARIA does not allow a name on a role that is removed from the tree, so the two are contradictory.
    for (const name of LABELLING_PROPS) {
      if (options[name] !== undefined) {
        throw new TypeError(`A decorative separator cannot also set ${name}`);
      }
    }
    attributes.role = 'none';
    return { element, attributes };
  }

  // useSeparator.ts lines 45 to 55.
  if (element !== 'hr') {
    attributes.role = 'separator';
    if (vertical) attributes['aria-orientation'] = 'vertical';
  }
  // useSeparator.ts line 38: labelable props pass through unchanged.
  for (const name of LABELLING_PROPS) {
    const value = options[name];
    if (value !== undefined) attributes[name] = value;
  }
  return { element, attributes };
}
