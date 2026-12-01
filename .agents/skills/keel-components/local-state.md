# What React may hold

## Interaction state only

React-local state is allowed only for interaction state that has no meaning outside the component doing the interacting:

- hover and focus
- pointer position, and intermediate drag pixels
- animation frame values
- continuously sampled scroll position

Inside the shared DS, a control can remember its private interaction phase, such as keyboard highlight or an in-flight clipboard write. See `../keel-ds-state-machines/SKILL.md`. In application code, put product decisions in the store: selected rows, expanded sections, open dialogs and which item they are for, active tabs, wizard steps, drafts, dirty flags, form values and validation, and the status of anything in flight. Filters, sorting, pagination and tabs that should be shareable go in the route query.

A quick test: if a store test, another component, or the user after a reload would care about the value, it isn't interaction state.

`useState`, `useReducer` and `useEffect` that own state or orchestrate behaviour don't belong in components. Don't move state into React to avoid dispatching or to "make it faster"; narrow subscriptions make store state fast (`render-performance.md`).

## Wrapping a third-party widget

The one other legitimate use of an effect is wrapping something outside React's control, such as a captcha, a map, an editor or a chart library. The effect mounts the widget and cleans it up, and anything the widget produces that matters is dispatched to the store:

```tsx
const CaptchaField: FC = () => {
  const siteKey = useAppSelector(selectCaptchaSiteKey);
  const resetEpoch = useAppSelector(selectCaptchaResetEpoch);
  const dispatch = useAppDispatch();
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!siteKey || !host.current) return undefined;
    const id = captcha.render(host.current, {
      sitekey: siteKey,
      callback: (token: string) => dispatch(captchaTokenSet(token)),
    });
    return () => captcha.remove(id);
  }, [siteKey, resetEpoch, dispatch]);

  return <div ref={host} />;
};
```

The store decides when the widget must reset (here, by bumping `resetEpoch`). The effect only follows.

## Browser preferences

Set the named pack on the document before first paint. The app can expose light, dark or auto and density as preferences. Choose one owner according to their lifetime. The Service Desk keeps its session settings in its own reducer. An app that persists a browser preference can use an app-prefixed storage key. Keep credentials out of localStorage.
