// Infrastructure verification only. This is not a Keel component or public API.
const resources = { listeners: 0, timers: 0, instances: 0 };
let lateCommits = 0;

export const probeDiagnostics = () => ({ ...resources, lateCommits });

export class HarnessProbe extends HTMLElement {
  #state = 'detached';
  #value = 0;
  #timer = null;
  #generation = 0;
  #listener = event => {
    if (event.target.closest('[data-probe="increment"]')) this.#send('INCREMENT');
    if (event.target.closest('[data-probe="delay"]')) this.#send('DELAY');
  };

  connectedCallback() { this.#send('CONNECT'); }
  disconnectedCallback() { this.#send('DISCONNECT'); }

  #cancelTimer() {
    if (this.#timer !== null) {
      clearTimeout(this.#timer);
      this.#timer = null;
      resources.timers--;
    }
  }

  #send(type, generation = this.#generation) {
    if (type === 'CONNECT' && this.#state === 'detached') {
      this.#state = 'idle';
      this.#value = this.seed ?? 0;
      this.#generation++;
      this.addEventListener('click', this.#listener);
      resources.listeners++;
      resources.instances++;
      this.dataset.uiReady = 'true';
      this.#render();
      return;
    }
    if (type === 'DISCONNECT' && this.#state !== 'detached') {
      this.#cancelTimer();
      this.removeEventListener('click', this.#listener);
      resources.listeners--;
      resources.instances--;
      this.#generation++;
      this.#state = 'detached';
      return;
    }
    if (type === 'COMPLETE' && (generation !== this.#generation || this.#state !== 'waiting')) {
      lateCommits++;
      return;
    }
    if (this.#state === 'detached') return;
    if (type === 'INCREMENT') {
      this.#value++;
      this.#render();
    } else if (type === 'DELAY' && this.#state === 'idle') {
      this.#state = 'waiting';
      const attempt = this.#generation;
      resources.timers++;
      this.#timer = setTimeout(() => {
        this.#timer = null;
        resources.timers--;
        this.#send('COMPLETE', attempt);
      }, 50);
    } else if (type === 'COMPLETE') {
      this.#state = 'idle';
      this.#value++;
      this.#render();
    }
  }

  #render() {
    this.querySelector('output').textContent = String(this.#value);
    this.dispatchEvent(new CustomEvent('probe-value', {
      bubbles: true,
      detail: { value: this.#value },
    }));
  }
}

customElements.define('harness-probe', HarnessProbe);
