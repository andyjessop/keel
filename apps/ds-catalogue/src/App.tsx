import { useReducer, useRef, useEffect, type ReactNode } from "react";
import { actions, inputs } from "./catalogue";
import { advanced, behaviours, display, layout, navigation } from "./patterns";
import manifest from "../../../packages/ds/package.json";
import { ReportScreen } from "./report-screen";
import { compositions } from "./composition-examples";

const groups = [
  { name: "Actions", entries: actions },
  { name: "Inputs", entries: inputs },
  { name: "Display", entries: display },
  { name: "Navigation", entries: navigation },
  { name: "Interactive", entries: behaviours },
  { name: "Layout", entries: layout },
  { name: "Data & charts", entries: advanced },
  { name: "Compositions", entries: compositions },
];
function componentModule(name: string) {
  if (name === "TextareaAutosize") return "@keel/ds/textarea";
  const path = name.replace(/([a-z0-9])([A-Z])/g, "$1-$2").replaceAll(" ", "-").toLowerCase();
  return "@keel/ds/" + path;
}
const slug = (name: string) => name.toLowerCase().replaceAll(" ", "-");
function readLocation() {
  const name = window.location.hash.slice(1);
  return name === "fab" ? "iconbutton" : name || "button";
}
const drawings: Record<string, ReactNode> = {
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="m16 16 4 4" />
    </>
  ),
  library: (
    <>
      <rect x="3" y="4" width="7" height="16" rx="1" />
      <path d="m13 5 5-1 3 15-5 1zM6 8h1" />
    </>
  ),
  eye: (
    <>
      <path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z" />
      <circle cx="12" cy="12" r="2.5" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
    </>
  ),
  moon: <path d="M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10Z" />,
  arrow: <path d="m9 6 6 6-6 6" />,
  menu: <path d="M3 6h18M3 12h18M3 18h18" />,
  code: <path d="m8 7-5 5 5 5m8-10 5 5-5 5m-3-14-2 18" />,
  Button: <rect x="2.5" y="6.5" width="19" height="11" rx="3" />,
  ButtonGroup: (
    <>
      <rect x="2" y="6.5" width="20" height="11" rx="2" />
      <path d="M12 7v10" />
    </>
  ),
  ToggleButton: (
    <>
      <rect x="2" y="7" width="20" height="10" rx="5" />
      <circle cx="15" cy="12" r="2" />
    </>
  ),
  IconButton: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 9v6m-3-3h6" />
    </>
  ),
  CopyButton: (
    <>
      <rect x="8" y="8" width="12" height="13" rx="2" />
      <path d="M15 5V3H4v13h1" />
    </>
  ),
  CopyableCode: <path d="m8 7-5 5 5 5m8-10 5 5-5 5" />,
  Inputs: (
    <>
      <rect x="2" y="6" width="20" height="12" rx="2" />
      <path d="M7 9v6" />
    </>
  ),
  Display: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 9h18" />
    </>
  ),
  Navigation: <path d="m3 12 17-8-7 17-2-8z" />,
  Interactive: <path d="m6 3 13 10-7 1-3 6z" />,
  Layout: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M10 4v16" />
    </>
  ),
  "Data & charts": <path d="M4 3v17h17M8 16v-4m5 4V7m5 9v-6" />,
};
function Glyph({ name, size = 16 }: { name: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {drawings[name]}
    </svg>
  );
}

type CatalogueState = {
  route: string;
  query: string;
  mobile: boolean;
  dark: boolean;
};
type CatalogueEvent =
  | { type: "navigate"; route: string }
  | { type: "search"; query: string }
  | { type: "open-menu" | "close-menu" }
  | { type: "preview-scheme"; dark: boolean };
function catalogueReducer(
  state: CatalogueState,
  event: CatalogueEvent,
): CatalogueState {
  switch (event.type) {
    case "navigate":
      return { ...state, route: event.route, mobile: false };
    case "search":
      return { ...state, query: event.query };
    case "open-menu":
      return { ...state, mobile: true };
    case "close-menu":
      return { ...state, mobile: false };
    case "preview-scheme":
      return { ...state, dark: event.dark };
  }
}
export default function App() {
  const [{ route, query, mobile, dark }, dispatch] = useReducer(
    catalogueReducer,
    undefined,
    () => ({
      route: readLocation(),
      query: "",
      mobile: false,
      dark: false,
    }),
  );
  const search = useRef<HTMLInputElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const componentNav = useRef<HTMLElement>(null);
  const narrowScreen = () => window.matchMedia("(max-width: 680px)").matches;
  const group = groups.find((g) =>
    g.entries.some((e) => slug(e.name) === route),
  );
  const page = group?.entries.find((e) => slug(e.name) === route);
  const filtered = groups
    .map((g) => ({
      ...g,
      entries: g.entries.filter((e) =>
        e.name.toLowerCase().includes(query.trim().toLowerCase()),
      ),
    }))
    .filter((g) => g.entries.length);
  useEffect(() => {
    const onHash = () => {
      dispatch({ type: "navigate", route: readLocation() });
      window.scrollTo(0, 0);
    };
    const keys = (event: KeyboardEvent) => {
      if (
        event.key === "/" &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !(
          event.target instanceof HTMLElement &&
          (event.target.isContentEditable ||
            event.target.closest("input,textarea,select"))
        )
      ) {
        event.preventDefault();
        if (narrowScreen()) dispatch({ type: "open-menu" });
        requestAnimationFrame(() => search.current?.focus());
      }
      if (event.key === "Escape") {
        dispatch({ type: "close-menu" });
        if (
          narrowScreen() &&
          componentNav.current
            ?.closest("aside")
            ?.contains(document.activeElement)
        )
          menuButton.current?.focus();
        else search.current?.blur();
      }
    };
    const media = window.matchMedia("(max-width: 680px)");
    const resetMenu = () => dispatch({ type: "close-menu" });
    media.addEventListener("change", resetMenu);
    window.addEventListener("hashchange", onHash);
    window.addEventListener("keydown", keys);
    return () => {
      media.removeEventListener("change", resetMenu);
      window.removeEventListener("hashchange", onHash);
      window.removeEventListener("keydown", keys);
    };
  }, []);
  useEffect(() => {
    const nav = componentNav.current;
    const link = nav?.querySelector('[aria-current="page"]');
    if (nav && link) {
      const current = link.getBoundingClientRect();
      const bounds = nav.getBoundingClientRect();
      if (current.top < bounds.top || current.bottom > bounds.bottom)
        nav.scrollTop += current.top - bounds.top - nav.clientHeight / 3;
    }
    document.title =
      (route === "reports" ? "Reports" : page?.name || "Component not found") + " · Keel Design System";
  }, [page, mobile, route]);
  return (
    <>
      <header className="topbar">
        <a className="brand" href="#button">
          <img width="34" height="34" src="/keel.svg" alt="" />
          <span>Keel</span>
        </a>
        <span className="brand-rule" />
        <span className="product">Design System</span>
        <span className="version">
          v{manifest.version}
        </span>
      </header>
      <div className="page-shell">
        <button
          className="mobile-toggle"
          ref={menuButton}
          aria-expanded={mobile}
          aria-controls="component-index"
          onClick={() =>
            dispatch({ type: mobile ? "close-menu" : "open-menu" })
          }
        >
          <Glyph name="menu" /> {mobile ? "Close components" : "Components"}
        </button>
        <aside
          className={"sidebar" + (mobile ? " expanded" : "")}
          id="component-index"
        >
          <div className="side-heading">
            <Glyph name="library" size={18} />
            <strong>Components</strong>
          </div>
          <div className="search">
            <Glyph name="search" />
            <input
              ref={search}
              type="search"
              aria-label="Find a component"
              placeholder="Find component…"
              value={query}
              onChange={(e) =>
                dispatch({ type: "search", query: e.target.value })
              }
            />
            <kbd>/</kbd>
          </div>
          <nav aria-label="Examples" className="nav-group report-nav">
              <a href="#reports" aria-current={route === "reports" ? "page" : undefined}
                onClick={() => dispatch({ type: "close-menu" })}>
                <Glyph name="Data & charts" />
                <span>Report workflow</span>
              </a>
              <a href="/pilot/">
                <Glyph name="Data & charts" />
                <span>Service desk pilot</span>
              </a>
          </nav>
          <nav
            ref={componentNav}
            className="nav-scroll"
            aria-label="Components"
          >
            {filtered.map((g) => (
              <div key={g.name} className="nav-group">
                <h2>{g.name}</h2>
                {g.entries.map((e) => (
                  <a
                    href={"#" + slug(e.name)}
                    aria-current={page === e ? "page" : undefined}
                    key={e.name}
                    onClick={() => dispatch({ type: "close-menu" })}
                  >
                    <Glyph name={drawings[e.name] ? e.name : g.name} />
                    <span>{e.name}</span>
                  </a>
                ))}
              </div>
            ))}
            {!filtered.length && <p>No matching components.</p>}
          </nav>
        </aside>
        <main key={route} id="content" inert={mobile || undefined}>
          {route === "reports" ? <ReportScreen /> : page && group ? (
            <>
              <div className="crumb">
                <Glyph name="library" size={15} /> Components{" "}
                <Glyph name="arrow" size={12} />
                <span>{group.name}</span>
              </div>
              <h1>{page.name}</h1>
              <p className="intro">{page.description}</p>
              <section className="preview" aria-label="Component preview">
                <div className="preview-tools">
                  <span>
                    <Glyph name="eye" />
                    Live preview
                  </span>
                  <div className="mode" aria-label="Preview colour scheme">
                    {[false, true].map((d) => (
                      <button
                        key={String(d)}
                        title={d ? "Dark preview" : "Light preview"}
                        aria-label={d ? "Dark preview" : "Light preview"}
                        aria-pressed={dark === d}
                        onClick={() =>
                          dispatch({ type: "preview-scheme", dark: d })
                        }
                      >
                        <Glyph name={d ? "moon" : "sun"} />
                      </button>
                    ))}
                  </div>
                </div>
                <div
                  className={"stage ui-theme" + (dark ? " dark" : "")}
                  data-ui-theme={dark ? "dark" : "light"}
                >
                  <div className="stage-inner">{page.preview}</div>
                </div>
                <div className="import">
                  <Glyph name="code" />
                  <code>
                    <em>import</em> {"{ " + (page.symbol ?? page.name) + " }"}{" "}
                    <em>from</em> <strong>'{componentModule(page.name)}'</strong>
                  </code>
                </div>
              </section>
              {page.sections.map((s) => (
                <section className="sample-section" key={s.title}>
                  <h2>{s.title}</h2>
                  <div className="samples">
                    {s.samples.map((item) => (
                      <article key={item.name} className="specimen">
                        <div className="sample-stage ui-theme">
                          {item.content}
                        </div>
                        <div className="sample-caption">
                          <h3>{item.name}</h3>
                          {item.note && <p>{item.note}</p>}
                        </div>
                      </article>
                    ))}
                  </div>
                </section>
              ))}
            </>
          ) : (
            <>
              <h1>Component not found</h1>
              <a href="#button">Open the Button page</a>
            </>
          )}
        </main>
      </div>
    </>
  );
}
