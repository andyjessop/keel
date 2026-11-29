/**
 * React side of route resolution: render the committed route's page only
 * when its resolution is ready.
 */
import type { ComponentType, ReactElement, ReactNode } from "react";
import { useSelector } from "react-redux";

import type { FailureReason, Resolver } from "./resolve.ts";

export interface RouteViewProps<State> {
  readonly resolver: Resolver<State>;
  /** One page per route name, as in the app's `pages.ts`. */
  readonly pages: Readonly<Record<string, ComponentType>>;
  /** Shown while the route is pending or redirecting. */
  readonly pending: ReactNode;
  /** Shown when a requirement failed. */
  readonly failed: ComponentType<{ reason: FailureReason; message: string }>;
}

export const RouteView = <State,>({
  resolver,
  pages,
  pending,
  failed,
}: RouteViewProps<State>): ReactElement => {
  const Failed = failed;
  const resolution = useSelector(resolver.select);
  const name = useSelector(resolver.selectRouteName);
  const Page = name === null ? undefined : pages[name];
  if (resolution.status === "failed") {
    return <Failed reason={resolution.reason} message={resolution.message} />;
  }
  if (resolution.status === "ready" && Page !== undefined) {
    return <Page />;
  }
  return <>{pending}</>;
};
