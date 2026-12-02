# Rendering the resolution

`src/app.tsx` decides what to draw from the resolver. Pages render only when their route is `ready`, so a page can assume its required data is present. This is `keel:apps/notes/apps/web/src/app.tsx`, minus imports:

```tsx
const titles: Record<FailureReason, string> = {
  "not-found": "Not found",
  forbidden: "No access",
  unavailable: "Unavailable",
  error: "Something went wrong",
};

// "Try again" restarts what the route needs. Offer it only when the failure says nothing about the thing itself.
const RetryAction: FC = () => {
  const dispatch = useAppDispatch();
  return <Button variant="outline" onClick={() => dispatch(api.util.resetApiState())}>Try again</Button>;
};

const FailedPanel: FC<{ reason: FailureReason; message: string }> = ({ reason, message }) => (
  <Empty
    role="alert"
    title={titles[reason]}
    description={message}
    action={
      reason === "error" || reason === "unavailable"
        ? <><RetryAction /> <a href={router.href("notes")}>Your notes</a></>
        : <a href={router.href("notes")}>Your notes</a>
    }
  />
);

export const App: FC = () => (
  <RouteView resolver={resolver} pages={pages} pending={<Empty title="Loading" />} failed={FailedPanel} />
);
```

`RouteView` comes from `@keel/core/react`. It renders the committed route's page when the resolution is `ready`, `failed` (a component, given `reason` and `message`) when it failed, and `pending` otherwise, including while a redirect is under way.

## The failed panel

Show the message as the body, a title that fits the reason, and the recovery that fits it: a link back to the main list always, and "Try again" when the reason is `error` or `unavailable`, since a missing or forbidden resource won't change. Build it from the design system's `Empty` as a standalone panel (`../keel-components/placement.md`). Never show a code or the reason string itself.

## Layouts that stay mounted

An app shell, or a layout shared by a route and its children, wraps `RouteView` in `app.tsx` so it stays mounted while only the inner page swaps. Never wrap the page in the layout again inside the page.
