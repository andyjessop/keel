/**
 * Live announcements (K17).
 *
 * Keel never injects a live region into the document body: the host supplies
 * a persistent, empty status part inside the component (`role="status"` or
 * `role="alert"` is projected by the controller), present before the first
 * announcement so assistive technology is already observing it. The announcer
 * replaces its text; an identical repeated message is cleared and rewritten in
 * the next animation frame so it is announced again.
 */
import { setText, type LifetimeControls } from './controller';

export interface Announcer {
    announce: (message: string) => void;
    clear: () => void;
}

export function createAnnouncer(life: LifetimeControls, region: HTMLElement, politeness: 'polite' | 'assertive' = 'polite'): Announcer {
    life.attr(region, 'role', politeness === 'assertive' ? 'alert' : 'status');
    life.attr(region, 'aria-live', politeness);
    life.attr(region, 'aria-atomic', 'true');
    let cancel: () => void = () => undefined;
    return {
        announce(message) {
            cancel();
            if (region.textContent === message && message) {
                setText(region, '');
                cancel = life.frame(() => setText(region, message));
                return;
            }
            setText(region, message);
        },
        clear() {
            cancel();
            setText(region, '');
        },
    };
}
