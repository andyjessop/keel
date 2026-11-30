/**
 * Test-support only: exposes shared services to tests/browser/foundation.spec.js
 * so their contracts are proved in real browsers. Not exported by the package.
 */
export { generateId, lifetime, owned, part } from '../internal/controller';
export { createScope } from '../internal/scope';
export { attachPress } from '../internal/press';
export { observeModality, currentModality } from '../internal/modality';
export { moveForKey, moveIndex, createTypeahead, directionOf, isApplePlatform, isControlModifier, isNonContiguousModifier } from '../internal/navigation';
export { scanCollection, applySelection, extendSelection, selectAll, clearSelection, selectionDetail } from '../internal/collection';
export { createListDelegate, itemRect } from '../internal/list-delegate';
export { observeSentinel } from '../internal/sentinel';
export { mergeTokens, projectFieldRelations, observeFormReset } from '../internal/field';
export { snapToStep, fraction, localeOf, numberParser } from '../internal/locale';
export { createAnnouncer } from '../internal/announce';
export { attachPosition, hideOutside, isTopmostModal, preventScroll, registerModal, resolvePlacement, restoreFocus, tabbables } from '../internal/overlay';
export { waitForAnimations } from '../internal/presence';
export { parseDateValue, toIso } from '../internal/date';
export { emit } from '../internal/events';
export { projectTokens } from '../internal/state';
