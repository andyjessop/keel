import { firefox, webkit } from '@playwright/test';
for (const [name, engine] of [['firefox', firefox], ['webkit', webkit]]) {
  for (const clock of [false, true]) {
    const b = await engine.launch(); const c = await b.newContext(); const p = await c.newPage();
    p.setDefaultTimeout(5000);
    p.on('pageerror', e => console.log(name, 'err', e.message));
    try {
      if (clock) { await p.clock.install({ time: new Date('2026-01-01T12:00:00Z') }); await p.clock.pauseAt(new Date('2026-01-01T12:00:01Z')); }
      await p.goto('http://127.0.0.1:43117/harness.html');
      console.log(name, clock, 'loaded');
      await p.evaluate(async () => { await import('/build/testing/foundation-probe.js'); });
      console.log(name, clock, 'imported');
      await p.evaluate(() => { const f = document.getElementById('fixture'); f.remove(); f.innerHTML = '<ui-test-probe><button type="button" data-ui-part="increment">I</button><output data-ui-part="output"></output></ui-test-probe>'; document.getElementById('after-fixture').before(f); });
      await p.evaluate(async () => { await Promise.resolve(); await Promise.resolve(); });
      console.log(name, clock, await p.evaluate(() => document.querySelector('ui-test-probe').outerHTML));
    } catch (e) { console.log(name, clock, 'FAILED', e.message.split('\n')[0]); }
    await b.close();
  }
}
