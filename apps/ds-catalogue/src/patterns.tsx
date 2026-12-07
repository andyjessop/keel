import { Highlight } from '@keel/ds/highlight';
import { GridColumn } from '@keel/ds/grid-column';
import { RevenueExample, SidebarExample } from './dashboard-examples';
import { FilteredTable, LookupExample, TeamSelection } from './state-examples';
import { useReducer, type ReactNode } from "react";
import { Accordion } from '@keel/ds/accordion';
import { Alert } from '@keel/ds/alert';
import { AppBar } from '@keel/ds/app-bar';
import { Avatar } from '@keel/ds/avatar';
import { AvatarGroup } from '@keel/ds/avatar-group';
import { Backdrop } from '@keel/ds/backdrop';
import { Badge } from '@keel/ds/badge';
import { BottomNavigation } from '@keel/ds/bottom-navigation';
import { Box } from '@keel/ds/box';
import { Breadcrumbs } from '@keel/ds/breadcrumbs';
import { Button } from '@keel/ds/button';
import { Card } from '@keel/ds/card';
import { Chip } from '@keel/ds/chip';
import { CircularProgress } from '@keel/ds/circular-progress';
import { Combobox } from '@keel/ds/combobox';
import { ConfirmDialog } from '@keel/ds/confirm-dialog';
import { Container } from '@keel/ds/container';
import { Dialog } from '@keel/ds/dialog';
import { Divider } from '@keel/ds/divider';
import { Drawer } from '@keel/ds/drawer';
import { Empty } from '@keel/ds/empty';
import { FloatingDialog } from '@keel/ds/floating-dialog';
import { Grid } from '@keel/ds/grid';
import { HoverCard } from '@keel/ds/hover-card';
import { Icon } from '@keel/ds/icon';
import { ImageList } from '@keel/ds/image-list';
import { Indicator } from '@keel/ds/indicator';
import { Instant } from '@keel/ds/instant';
import { Link } from '@keel/ds/link';
import { List } from '@keel/ds/list';
import { ListItem } from '@keel/ds/list-item';
import { Menu } from '@keel/ds/menu';
import { NumberFormatter } from '@keel/ds/number-formatter';
import { Pagination } from '@keel/ds/pagination';
import { Paper } from '@keel/ds/paper';
import { PermanentDrawer } from '@keel/ds/permanent-drawer';
import { Popover } from '@keel/ds/popover';
import { Progress } from '@keel/ds/progress';
import { Skeleton } from '@keel/ds/skeleton';
import { SpeedDial } from '@keel/ds/speed-dial';
import { Stack } from '@keel/ds/stack';
import { Stepper } from '@keel/ds/stepper';
import { Table } from '@keel/ds/table';
import { Tabs } from '@keel/ds/tabs';
import { TextField } from '@keel/ds/text-field';
import { Theme } from '@keel/ds/theme';
import type { ThemeStyle } from '@keel/ds/shared';
import { Timeline } from '@keel/ds/timeline';
import { ToastViewport } from '@keel/ds/toast-viewport';
import { Tooltip } from '@keel/ds/tooltip';
import { Tree as TreeComponent } from '@keel/ds/tree';
import { TreeItem } from '@keel/ds/tree-item';
import { Typography } from '@keel/ds/typography';
import { VisuallyHidden } from '@keel/ds/visually-hidden';
import { useToasts } from '@keel/ds/use-toasts';
import { BarChart as TableBarChart } from '@keel/ds/table-bar-chart';
import { DataTable } from '@keel/ds/data-table';
import { Masonry } from '@keel/ds/masonry';
import { TransferList } from '@keel/ds/transfer-list';
import { TreeView } from '@keel/ds/tree-view';
import { LineChart } from '@keel/ds/line-chart';
import { Sparkline } from '@keel/ds/sparkline';
import { BarChart } from '@keel/ds/bar-chart';
import { UPlot, type UPlotInstance } from '@keel/ds/uplot';
import {
  entry,
  section,
  sample,
  tones,
  titleCase,
} from "./catalogue";

function RemovableChip() {
  const [present, dispatch] = useReducer(
    (_present: boolean, event: "remove" | "restore") => event === "restore",
    true,
  );
  return present ? (
    <Chip
      onDelete={() => dispatch("remove")}
      deleteLabel="Remove design filter"
    >
      Design
    </Chip>
  ) : (
    <Button variant="ghost" onClick={() => dispatch("restore")}>
      Restore filter
    </Button>
  );
}
const statusText = {
  accent: "Featured",
  neutral: "Draft",
  info: "In review",
  success: "Published",
  warning: "Pending",
  danger: "Failed",
};
const alertText = {
  accent: "A new version is available.",
  neutral: "Your workspace is private.",
  info: "The review starts tomorrow.",
  success: "Your changes have been saved.",
  warning: "One field needs attention.",
  danger: "The upload failed.",
};
const check = (
  <path d="m5 12 4 4 10-10" fill="none" stroke="currentColor" strokeWidth="2" />
);
const paletteAvatar =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' fill='%23c8d6b0'/%3E%3Ccircle cx='32' cy='24' r='11' fill='%23507760'/%3E%3Ccircle cx='32' cy='60' r='24' fill='%23507760'/%3E%3C/svg%3E";
const chip = <Chip>Design</Chip>;
const avatarPeople = [
  { alt: "Alex Morgan", fallback: "AM", src: paletteAvatar },
  { alt: "Jordan Lee", fallback: "JL" },
  { alt: "Sam Wright", fallback: "SW" },
  { alt: "Imani Chen", fallback: "IC" },
];
function TeamAvatars({ count = 3 }: { count?: number }) {
  return (
    <AvatarGroup aria-label="Project team">
      {avatarPeople.slice(0, count).map((person) => (
        <Avatar key={person.alt} {...person} />
      ))}
    </AvatarGroup>
  );
}
const recent = new Date(Date.now() - 3_600_000).toISOString();
export const display = [
  entry("Highlight", "Show literal search matches within a label.", <p><Highlight text="Revenue by region and revenue by team" query="revenue"/></p>),

  entry("NumberFormatter", "Display a value using the locale and number format of the report.", <RevenueExample/>,
    section("Formats", sample("Percentage", <NumberFormatter value={0.247} locale="en-GB" options={{style:"percent",maximumFractionDigits:1}}/>),
      sample("Units", <NumberFormatter value={12000} locale="en-GB" suffix=" requests"/>))),
  entry("Indicator", "Attach a count or status dot to an existing element.",
    <Indicator count={12} label="12 unread messages"><Badge variant="light">Inbox</Badge></Indicator>,
    section("States", sample("Online", <Indicator label="Online" tone="success"><Badge variant="light">Sam</Badge></Indicator>),
      sample("Capped count", <Indicator count={125} max={99} label="125 unread messages"><Badge variant="light">Inbox</Badge></Indicator>))),

  entry(
    "Badge",
    "Label an item with a short status or category.",
    <Badge tone="success">Published</Badge>,
    section("Variants", ...(["filled", "light", "dot"] as const).map(variant => sample(titleCase(variant), <Badge variant={variant} tone="success">Published</Badge>))),
    section(
      "Tones",
      ...tones.map((t) =>
        sample(titleCase(t), <Badge tone={t}>{statusText[t]}</Badge>),
      ),
    ),
  ),
  entry(
    "Alert",
    "Call attention to a message and its severity.",
    <Alert tone="success">Your changes have been saved.</Alert>,
    section(
      "Tones",
      ...tones.map((t) =>
        sample(titleCase(t), <Alert tone={t}>{alertText[t]}</Alert>),
      ),
    ),
    section(
      "Variants",
      sample(
        "Wrapping text",
        <Alert tone="info">
          Your latest changes are ready for review. Check the draft before
          sharing it with your team.
        </Alert>,
      ),
      sample(
        "With action",
        <Alert action={<Link href="#button">View button</Link>}>
          The button is ready to preview.
        </Alert>,
      ),
    ),
  ),
  entry(
    "Avatar",
    "Represent a person with an image or their initials.",
    <Avatar src={paletteAvatar} alt="Alex Morgan" fallback="AM" />,
    section(
      "States",
      sample(
        "Image",
        <Avatar src={paletteAvatar} alt="Alex Morgan" fallback="AM" />,
      ),
      sample("Fallback", <Avatar alt="Alex Morgan" fallback="AM" />),
      sample("Grouped", <TeamAvatars />),
    ),
  ),
  entry(
    "AvatarGroup",
    "Overlap related avatars while keeping each person’s name available to assistive technology.",
    <TeamAvatars count={4} />,
    section(
      "Examples",
      sample("One person", <TeamAvatars count={1} />),
      sample("Team", <TeamAvatars />),
    ),
  ),
  entry(
    "Chip",
    "Display a compact label or a removable choice.",
    <RemovableChip />,
    section(
      "Variants",
      sample("Label", chip),
      sample("Removable", <RemovableChip />),
    ),
  ),
  entry(
    "Progress",
    "Show how much of a task has finished.",
    <Progress label="Upload" value={62} max={100} />,
    section(
      "States",
      ...([0, 55, 100, undefined] as const).map((v, i) =>
        sample(
          ["Empty", "In progress", "Complete", "Indeterminate"][i],
          <Progress label="Upload" value={v} max={100} />,
        ),
      ),
    ),
  ),
  entry(
    "CircularProgress",
    "Show progress in a ring when space is limited.",
    <CircularProgress label="Processing" value={65} />,
    section(
      "States",
      ...([0, 55, 100, undefined] as const).map((v, i) =>
        sample(
          ["Empty", "In progress", "Complete", "Indeterminate"][i],
          <CircularProgress label="Processing" value={v} />,
        ),
      ),
    ),
  ),
  entry(
    "Skeleton",
    "Reserve space for content while it loads.",
    <div className="loading-profile">
      <Skeleton shape="avatar" />
      <Stack>
        <Skeleton style={{ width: 136 }} />
        <Skeleton style={{ width: 92 }} />
      </Stack>
    </div>,
    section("Content", sample("Loading", <Skeleton visible><Button>Open profile</Button></Skeleton>),
      sample("Revealed", <Skeleton visible={false}><Button>Open profile</Button></Skeleton>)),
    section(
      "Shapes",
      ...(["text", "avatar", "image", "button", "block"] as const).map(
        (shape) => sample(titleCase(shape), <Skeleton shape={shape} />),
      ),
    ),
    section(
      "Motion",
      sample(
        "Pulse",
        <Skeleton animation="pulse" />,
        "Follows the system’s reduced-motion preference.",
      ),
      sample(
        "Static",
        <Skeleton animation="none" />,
        "Reserves space without animation.",
      ),
    ),
  ),
  entry(
    "Empty",
    "Explain why a collection has no items and offer a next step.",
    <Empty
      title="No saved components"
      description="Saved items appear here."
      action={<Link href="#button">Browse buttons</Link>}
    />,
    section(
      "Variants",
      sample("Title only", <Empty title="No results" icon={null} />),
    ),
  ),
  entry(
    "Icon",
    "Draw a scalable icon and optionally give it an accessible name.",
    <Icon label="Complete">{check}</Icon>,
    section(
      "Variants",
      sample("Named", <Icon label="Complete">{check}</Icon>),
      sample("Decorative", <Icon>{check}</Icon>),
    ),
  ),
  entry(
    "Instant",
    "Present a timestamp in local time or relative to the present.",
    <Instant value={recent} />,
    section(
      "Formats",
      ...(["auto", "relative", "absolute"] as const).map((mode) =>
        sample(titleCase(mode), <Instant value={recent} display={mode} />),
      ),
      sample("Expired deadline", <Instant value={recent} deadline />),
      sample(
        "Invalid value",
        <Instant value="invalid" invalidLabel="Unknown time" />,
      ),
    ),
  ),
];

const steps = ["Details", "Review", "Publish"];
const navLinks = (
  <>
    <Link href="#button">Button</Link>
    <Link href="#badge">Badge</Link>
  </>
);
function Pages({ initial = 1 }: { initial?: number }) {
  const [page, goTo] = useReducer(
    (_current: number, requested: number) =>
      Math.max(1, Math.min(8, requested)),
    initial,
  );
  return (
    <div
      className="pagination-demo"
      onClick={(e) => {
        const link = (e.target as Element).closest("a");
        if (link) {
          e.preventDefault();
          goTo(Number(link.hash.split("=")[1]));
        }
      }}
    >
      <Pagination page={page} count={8} href={(p) => "#page=" + p} />
    </div>
  );
}
const items = (
  <>
    <ListItem>Foundations</ListItem>
    <ListItem>Components</ListItem>
  </>
);
const tokens = ["Canvas", "Surface", "Ink"];
const blocks = tokens.map((t, i) => (
  <span className={"layout-block shade-" + i} key={t}>
    {t}
  </span>
));
export const layout = [
  entry(
    "Typography",
    "Set the hierarchy of headings, labels and body text.",
    <Typography variant="display">Field notes</Typography>,
    section(
      "Variants",
      ...(["display", "heading", "body", "label", "caption"] as const).map(
        (v) =>
          sample(
            titleCase(v),
            <Typography variant={v}>Field notes</Typography>,
          ),
      ),
    ),
  ),
  entry(
    "Theme",
    "Apply a colour scheme and density to a group of components.",
    <Theme className="theme-example">
      <Card>Workspace notes</Card>
    </Theme>,
    section(
      "Schemes",
      ...(["light", "dark", "auto"] as const).map((s) =>
        sample(
          titleCase(s),
          <Theme className="theme-example" scheme={s}>
            <Card>Sample surface</Card>
          </Theme>,
        ),
      ),
    ),
    section(
      "Density",
      ...(["compact", "comfortable", "spacious"] as const).map((d) =>
        sample(
          titleCase(d),
          <Theme className="theme-example" density={d}>
            <Button>Continue</Button>
          </Theme>,
        ),
      ),
    ),
  ),
  entry(
    "Box",
    "Wrap content in a general-purpose layout element.",
    <Box className="layout-block">Box content</Box>,
  ),
  entry(
    "Container",
    "Centre content within a maximum width.",
    <Container>
      <span className="layout-block">Container content</span>
    </Container>,
  ),
  entry(
    "Stack",
    "Arrange elements in a row or column with a consistent gap.",
    <Stack direction="row">{blocks}</Stack>,
    section(
      "Directions",
      ...(["row", "column"] as const).map((d) =>
        sample(titleCase(d), <Stack direction={d}>{blocks}</Stack>),
      ),
    ),
  ),
  entry(
    "Grid",
    "Lay out items in a responsive grid.",
    <Grid>{blocks}</Grid>,
    section("Responsive spans", sample("Report and summary",
      <Grid columns={3} style={{width:"100%"}}>
        <GridColumn span={{base:3,medium:2}}><Paper>Revenue by team</Paper></GridColumn>
        <GridColumn span={{base:3,medium:1}}><Paper>Total revenue</Paper></GridColumn>
      </Grid>)),

  ),
  entry(
    "Paper",
    "Place content on a distinct surface.",
    <Paper>Project notes</Paper>,
  ),
  entry(
    "Card",
    "Group content about a single subject.",
    <Card>
      <strong>Design review</strong>
      <p>Wednesday at 10.00</p>
    </Card>,
  ),
  entry(
    "AppBar",
    "Place the page title and navigation in a horizontal header.",
    <AppBar>
      <strong>Workspace</strong>
      <nav className="demo-row" aria-label="Workspace">
        {navLinks}
      </nav>
    </AppBar>,
  ),
  entry(
    "Divider",
    "Separate adjacent groups of content with a rule.",
    <div className="wide-example">
      Overview
      <Divider />
      Details
    </div>,
  ),
  entry(
    "List",
    "Group related items in an unordered list.",
    <List>{items}</List>,
  ),
  entry(
    "ListItem",
    "Place one item inside a design system list.",
    <List>
      <ListItem>Project notes</ListItem>
    </List>,
  ),
  entry(
    "Timeline",
    "Show events in the order they happened.",
    <Timeline>
      <li>Draft created</li>
      <li>Changes reviewed</li>
      <li>Published</li>
    </Timeline>,
  ),
  entry(
    "ImageList",
    "Arrange a set of images in a responsive list.",
    <ImageList style={{ "--ui-grid-item-min": "7rem" } as ThemeStyle}>
      {["var(--ui-chart-1)", "var(--ui-chart-2)", "var(--ui-chart-3)"].map((c, i) => (
        <li key={c}>
          <svg
            role="img"
            aria-label={"Colour study " + (i + 1)}
            viewBox="0 0 64 45"
          >
            <rect width="64" height="45" fill={c} />
            <circle cx={18 + i * 13} cy="23" r="13" fill="#ffffff66" />
          </svg>
        </li>
      ))}
    </ImageList>,
  ),
  entry(
    "Table",
    "Present rows and columns with native table semantics.",
    <Table striped columnDividers>
      <thead>
        <tr>
          <th>Component</th>
          <th data-numeric>Variants</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>Button</td>
          <td data-numeric>3</td>
        </tr>
        <tr>
          <td>Typography</td>
          <td data-numeric>5</td>
        </tr>
      </tbody>
    </Table>,
  ),
  entry(
    "VisuallyHidden",
    "Provide an accessible label for a control that only shows an icon.",
    <Button>
      <Icon>{check}</Icon>
      <VisuallyHidden>Confirm selection</VisuallyHidden>
    </Button>,
  ),
];
export const navigation = [
  entry("NavLink", "Build a sidebar with current destinations and expandable groups.", <SidebarExample/>),

  entry(
    "Link",
    "Navigate to a page or component using a standard link.",
    <Link href="#button">View Button →</Link>,
  ),
  entry(
    "Breadcrumbs",
    "Show the current page in its navigation hierarchy.",
    <Breadcrumbs>
      <li>
        <Link href="#button">Components</Link>
      </li>
      <li aria-current="page">Breadcrumbs</li>
    </Breadcrumbs>,
  ),
  entry(
    "BottomNavigation",
    "Provide a compact row of primary destinations.",
    <BottomNavigation>{navLinks}</BottomNavigation>,
  ),
  entry(
    "Pagination",
    "Move between pages of results.",
    <Pages />,
    section(
      "States",
      ...[1, 4, 8].map((p, i) =>
        sample(
          ["First page", "Middle page", "Last page"][i],
          <Pages initial={p} />,
        ),
      ),
    ),
  ),
  entry(
    "Stepper",
    "Show completed, current and upcoming stages in a sequence.",
    <Stepper steps={steps} current={1} />,
    section(
      "Stages",
      ...steps.map((s, i) =>
        sample(s, <Stepper steps={steps} current={i} />),
      ),
    ),
  ),
];
const treeOptions = ["Actions", "Inputs", "Layout"].map((label) => ({
  label,
  value: label,
}));
function Tree() {
  const [{ expanded, selected }, dispatch] = useReducer(
    (
      state: { expanded: string[]; selected: string | null },
      event:
        | { type: "select"; id: string }
        | { type: "expand"; id: string; expanded: boolean },
    ) => {
      if (event.type === "select") return { ...state, selected: event.id };
      const ids = state.expanded.filter((id) => id !== event.id);
      return { ...state, expanded: event.expanded ? [...ids, event.id] : ids };
    },
    { expanded: [], selected: null },
  );
  return (
    <TreeComponent
      label="Component folders"
      expandedIds={expanded}
      selectedId={selected}
      onSelectionChange={({ id }) => dispatch({ type: "select", id })}
      onExpandedChange={({ id, expanded }) =>
        dispatch({ type: "expand", id, expanded })
      }
    >
      <TreeItem id="forms" label="Form controls">
        <TreeItem id="text" label="Text field" />
        <TreeItem id="switch" label="Switch" />
      </TreeItem>
      <TreeItem id="draft" label="Drafts" disabled />
    </TreeComponent>
  );
}
function Modal({
  kind,
  pending = false,
  edge,
}: {
  kind: "Dialog" | "ConfirmDialog" | "Drawer" | "FloatingDialog";
  pending?: boolean;
  edge?: "start" | "end" | "top" | "bottom";
}) {
  const [open, dispatch] = useReducer(
    (_open: boolean, event: "open" | "dismiss") => event === "open",
    false,
  );
  const props = {
    open,
    onOpenChange: (next: boolean) => dispatch(next ? "open" : "dismiss"),
    title: "Edit draft",
    description: "Changes apply to this example.",
  };
  let body: ReactNode;
  if (kind === "ConfirmDialog")
    body = (
      <ConfirmDialog
        {...props}
        title="Discard this draft?"
        confirmLabel="Discard"
        confirmPending={pending}
        onConfirm={() => dispatch("dismiss")}
      />
    );
  else {
    const Component = ({ Dialog, Drawer, FloatingDialog })[kind];
    body = (
      <Component
        {...(kind === "Drawer" ? {edge} : {})}
        {...props}
        footer={<Button onClick={() => dispatch("dismiss")}>Done</Button>}
      >
        <TextField label="Draft name" defaultValue="Design notes" />
      </Component>
    );
  }
  return (
    <>
      <Button onClick={() => dispatch("open")}>
        Open {kind === "ConfirmDialog" ? "confirmation" : kind === "FloatingDialog" ? "floating dialog" : kind.toLowerCase()}
      </Button>
      {body}
    </>
  );
}
function Toast({
  kind = "success",
}: {
  kind?: "success" | "info" | "warning" | "error";
}) {
  const notifications = useToasts();
  const messages = {
    success: "Saved. Your changes are ready.",
    info: "Review requested.",
    warning: "The draft is incomplete.",
    error: "The upload failed.",
  };
  return (
    <>
      <Button
        variant="outline"
        onClick={() => notifications.push({ message: messages[kind], kind })}
      >
        Show {kind}
      </Button>
      <ToastViewport notifications={notifications} />
    </>
  );
}
function ActionMenu({ variant }: { variant?: "ghost" | "outline" }) {
  const [action, recordAction] = useReducer(
    (_last: string, chosen: string) => chosen,
    "",
  );
  return (
    <Stack>
      <Menu
        label="Draft actions"
        triggerVariant={variant}
        items={[
          { id: "Saved", label: "Save draft", group: "Draft" },
          { id: "Archived", label: "Archive", group: "Draft", disabled: true },
          { id: "Discarded", label: "Discard", group: "Removal", tone: "danger" },
        ]}
        onAction={recordAction}
      />
      <small className="menu-result" role="status">
        {action}
      </small>
    </Stack>
  );
}
const tabItems = [
  { value: "overview", label: "Overview", content: "Project overview" },
  { value: "activity", label: "Activity", content: "Recent activity" },
  { value: "archive", label: "Archive", content: "Archive", disabled: true },
];
const sides = ["top", "right", "bottom", "left"] as const;
const alignments = ["start", "center", "end"] as const;
const accordion = (
  <Accordion title="Release notes">
    Updated form controls and navigation.
  </Accordion>
);
export const behaviours = [
  entry(
    "Accordion",
    "Reveal or hide a related section using a native disclosure.",
    accordion,
    section(
      "States",
      sample("Collapsed", accordion),
      sample(
        "Expanded",
        <Accordion open title="Release notes">
          Updated form controls and navigation.
        </Accordion>,
      ),
    ),
  ),
  entry("MultiSelect", "Search teams and submit multiple choices.", <TeamSelection />),
  entry("FloatingDialog", "Open a panel while keeping the rest of the page available.", <Modal kind="FloatingDialog"/>),
  entry("HoverCard", "Inspect details using hover, keyboard focus or touch.", <HoverCard label="Team details" trigger="Design team"><p>Design and research</p><Link href="#multiselect">Choose teams</Link></HoverCard>),
  entry(
    "Combobox",
    "Type to choose an option using a keyboard-accessible popup.",
    <SearchCombo />,
    section(
      "States",
      sample(
        "Selected",
        <Combobox
          label="Category"
          defaultValue="Inputs"
          options={treeOptions}
        />,
      ),
      sample(
        "Disabled",
        <Combobox label="Category" disabled options={treeOptions} />,
      ),
      sample(
        "Invalid",
        <Combobox
          label="Category"
          invalid
          description="Choose a category."
          options={treeOptions}
        />,
      ),
      sample("Failed lookup and retry", <LookupExample />),
      sample("Read only", <Combobox label="Category" defaultValue="Inputs" options={treeOptions} readOnly />),
      sample("Loading", <Combobox label="Category" loading options={[]} />),
    ),
  ),
  entry(
    "Menu",
    "Open a list of actions with mouse or keyboard.",
    <ActionMenu />,
    section(
      "Triggers",
      sample("Outline", <ActionMenu variant="outline" />),
      sample("Ghost", <ActionMenu variant="ghost" />),
    ),
  ),
  entry(
    "Tabs",
    "Switch between panels within the same view.",
    <Tabs label="Project" items={tabItems} />,
    section(
      "Variants",
      sample(
        "Vertical",
        <Tabs
          label="Project sections"
          items={tabItems}
          orientation="vertical"
        />,
      ),
      sample(
        "Automatic activation in RTL",
        <div dir="rtl"><Tabs label="Project sections" items={tabItems} activation="automatic" /></div>,
      ),
      sample(
        "Manual activation",
        <Tabs label="Project views" items={tabItems} activation="manual" />,
      ),
    ),
  ),
  entry(
    "Tree",
    "Select an item in a hierarchy. Use the up and down arrows to move, and the left and right arrows to collapse or expand a branch.",
    <Tree />,
  ),
  entry(
    "TreeItem",
    "Represent a branch, a selectable leaf or a disabled item inside a tree.",
    <Tree />,
  ),
  entry(
    "Tooltip",
    "Reveal a short description on hover or keyboard focus.",
    <Tooltip label="Changes are saved automatically">
      Save status
    </Tooltip>,
    section(
      "Placement",
      ...sides.map((side) =>
        sample(
          titleCase(side),
          <Tooltip side={side} label="Changes saved">
            {titleCase(side)}
          </Tooltip>,
        ),
      ),
    ),
    section(
      "States",
      sample(
        "Disabled",
        <Tooltip disabled label="Changes saved">
          Save status
        </Tooltip>,
      ),
    ),
  ),
  entry(
    "Popover",
    "Open contextual information next to its trigger.",
    <Popover label="Details" trigger="Show details">
      Last edited this morning.
    </Popover>,
    section(
      "Triggers",
      ...(["outline", "ghost"] as const).map((v) =>
        sample(
          titleCase(v),
          <Popover triggerVariant={v} label="Details" trigger="Show details">
            Last edited this morning.
          </Popover>,
        ),
      ),
    ),
    section(
      "Placement",
      ...sides.map((side) =>
        sample(
          titleCase(side),
          <Popover side={side} label="Draft details" trigger="Show details">
            Last edited this morning.
          </Popover>,
        ),
      ),
    ),
    section(
      "Alignment",
      ...alignments.map((align) =>
        sample(
          titleCase(align),
          <Popover
            align={align}
            label="Draft details"
            trigger="Show details"
          >
            Last edited this morning.
          </Popover>,
        ),
      ),
    ),
  ),
  ...(["Dialog", "Drawer", "ConfirmDialog"] as const).map((kind, i) =>
    entry(
      kind,
      [
        "Open a modal surface for a focused task.",
        "Open a panel from the edge of the viewport.",
        "Ask for confirmation before committing a change.",
      ][i],
      <Modal kind={kind} />,
      ...(kind === "Drawer" ? [section("Edge", ...(["start","end","top","bottom"] as const).map(edge => sample(titleCase(edge), <Modal kind="Drawer" edge={edge}/>)))] : []),
      ...(kind === "ConfirmDialog"
        ? [section("States", sample("Pending", <Modal kind={kind} pending />))]
        : []),
    ),
  ),
  entry(
    "ToastViewport",
    "Show brief notifications after an action.",
    <Toast />,
    section(
      "Kinds",
      ...(["success", "warning", "error", "info"] as const).map((k) =>
        sample(titleCase(k), <Toast kind={k} />),
      ),
    ),
  ),
  entry(
    "Backdrop",
    "Dim the surface behind an overlay.",
    <div className="backdrop-demo">
      <Card>Background content</Card>
      <Backdrop style={{ position: "absolute", inset: 0 }} />
    </div>,
  ),
  entry(
    "PermanentDrawer",
    "Keep supporting navigation visible beside the main content.",
    <PermanentDrawer>
      <Stack>{navLinks}</Stack>
    </PermanentDrawer>,
  ),
  entry(
    "SpeedDial",
    "Provide a compact trigger for a small group of actions.",
    <SpeedDial label="Quick navigation">{navLinks}</SpeedDial>,
  ),
];
function SearchCombo() {
  return <Combobox label="Category" searchable clearable options={treeOptions} />;
}
function Transfer() {
  const [value, moveItems] = useReducer(
    (_items: string[], next: string[]) => next,
    ["Inputs"],
  );
  return (
    <TransferList
      items={treeOptions.map((o) => ({ id: o.value, label: o.label }))}
      value={value}
      onValueChange={moveItems}
    />
  );
}
const data = [
  { label: "Mon", value: 12 },
  { label: "Tue", value: 18 },
  { label: "Wed", value: 15 },
  { label: "Thu", value: 24 },
  { label: "Fri", value: 21 },
];
const points = data.map((p, i) => ({
  x: Date.UTC(2026, 10, 23 + i) / 1000,
  y: p.value,
}));
const plotAxis = {
  stroke: (plot: UPlotInstance) => getComputedStyle(plot.root).color,
  grid: { stroke: "rgba(128, 128, 128, 0.26)" },
  ticks: { stroke: "rgba(128, 128, 128, 0.48)" },
};

function repaintOnSchemeChange(plot: UPlotInstance) {
  const stage = plot.root.closest("[data-ui-theme]");
  if (!stage) return;
  const observer = new MutationObserver(() => plot.redraw(true, true));
  observer.observe(stage, {
    attributes: true,
    attributeFilter: ["data-ui-theme"],
  });
  const destroyHooks = plot.hooks.destroy ?? [];
  plot.hooks.destroy = destroyHooks;
  destroyHooks.push(() => observer.disconnect());
}

export const advanced = [
  entry(
      "TransferList",
      "Move selected options between two lists.",
      <Transfer />,
  ),
  entry(
      "TreeView",
      "Browse grouped links. Each section is a native accordion: expand it, then use Tab to reach its links. For arrow-key navigation and item selection, use Tree.",
      <TreeView
        label="Sections"
        nodes={[
          {
            id: "controls",
            label: "Controls",
            children: [
              { id: "button", label: "Button", href: "#button" },
              { id: "checkbox", label: "Checkbox", href: "#checkbox" },
            ],
          },
        ]}
      />,
  ),
  entry(
      "Masonry",
      "Arrange elements of different heights into columns.",
      <Masonry>
        {[
          ["Foundations", "Colour, type and spacing"],
          ["Actions", "Buttons"],
          ["Display", "Badges and status messages"],
          ["Navigation", "Breadcrumbs, links and steppers"],
          ["Forms", "Inputs and selection controls"],
        ].map(([label, detail], i) => (
          <Paper key={label} className={"masonry-tile tile-" + i}>
            <strong>{label}</strong>
            <span>{detail}</span>
          </Paper>
        ))}
      </Masonry>,
  ),
  entry(
      "DataTable",
      "Sort columns and page through a table of records.",
      <DataTable
        caption="Weekly activity"
        rows={data}
        rowKey={(r) => r.label}
        pageSize={3}
        columns={[
          { key: "day", header: "Day", value: (r) => r.label },
          {
            key: "total",
            header: "Views",
            sortable: true,
            value: (r) => r.value,
          },
        ]}
      />,
      section("Results", sample("Filter and recover", <FilteredTable />),
        sample("Loading", <DataTable caption="Pending results" columns={[]} rows={[]} rowKey={String} loadState={{status:'loading'}}/>),
        sample("Failed", <DataTable caption="Unavailable results" columns={[]} rows={[]} rowKey={String} loadState={{status:'error'}}/>)),
  ),
  entry(
      "LineChart",
      "Plot a series over time and inspect the underlying data.",
      <LineChart
        label="Weekly views"
        seriesLabel="Views"
        points={points}
        showCaption
      />,
      section(
        "States",
        sample("Empty", <LineChart label="Weekly views" points={[]} />),
        sample(
          "Single point",
          <LineChart label="Weekly views" points={points.slice(0, 1)} />,
        ),
      ),
    ),
    entry(
      "Sparkline",
      "Show a compact trend alongside a value.",
      <Sparkline label="Weekly views" points={points} />,
      section(
        "States",
        sample("Empty", <Sparkline label="No views" points={[]} />),
      ),
    ),
    entry(
      "BarChart",
      "Compare values across named categories.",
      <BarChart label="Weekly views" data={data} showCaption />,
      section(
        "States",
        sample("Empty", <BarChart label="Weekly views" data={[]} />),
      ),
    ),
  {
    ...entry(
      "Table bar chart",
      "Compare categories with bars drawn inside a semantic table.",
      <TableBarChart label="Weekly views" data={data} />,
    ),
    symbol: "BarChart",
  },
  {
    ...entry(
      "UPlot",
      "Create a responsive plot from uPlot options and aligned data.",
      <UPlot
        className="plot-example"
        onCreate={repaintOnSchemeChange}
        options={{
          scales: { x: { time: false } },
          axes: [plotAxis, plotAxis],
          series: [
            {},
            {
              label: "Views",
              stroke: (plot) => getComputedStyle(plot.ctx.canvas).color,
            },
          ],
        }}
        data={[[1, 2, 3, 4, 5], data.map((p) => p.value)]}
      />,
    ),
  },
];
