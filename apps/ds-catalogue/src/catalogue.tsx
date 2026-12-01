import { ImportFiles, ReportFilters } from './report-examples';
import { FilterChip } from '@keel/ds/filter-chip';
import { FileInput } from '@keel/ds/file-input';
import { DashboardFilters, periods } from './dashboard-examples';
import { BusyActions, CopyRetryExample, SaveExample } from './state-examples';
import { useReducer, type ReactNode } from "react";
import { Button } from '@keel/ds/button';
import { ButtonGroup } from '@keel/ds/button-group';
import { Checkbox } from '@keel/ds/checkbox';
import { CopyButton } from '@keel/ds/copy-button';
import { CopyableCode } from '@keel/ds/copyable-code';
import { Field } from '@keel/ds/field';
import { Icon } from '@keel/ds/icon';
import { IconButton } from '@keel/ds/icon-button';
import { Input } from '@keel/ds/input';
import { NumberField } from '@keel/ds/number-field';
import { PasswordInput } from '@keel/ds/password-input';
import { Radio } from '@keel/ds/radio';
import { RadioGroup } from '@keel/ds/radio-group';
import { Rating as RatingComponent } from '@keel/ds/rating';
import { SegmentedControl } from '@keel/ds/segmented-control';
import { Select } from '@keel/ds/select';
import { Slider } from '@keel/ds/slider';
import { Switch } from '@keel/ds/switch';
import { TagsInput } from '@keel/ds/tags-input';
import { TextField } from '@keel/ds/text-field';
import { Textarea, TextareaAutosize } from '@keel/ds/textarea';
import { ToggleButton } from '@keel/ds/toggle-button';
import { DatePicker } from '@keel/ds/date-picker';
import { TimePicker } from '@keel/ds/time-picker';
import { DateTimePicker } from '@keel/ds/date-time-picker';

export type Sample = { name: string; content: ReactNode; note?: string };
export type Section = { title: string; samples: Sample[] };
export type Entry = {
  name: string;
  description: string;
  preview: ReactNode;
  sections: Section[];
  symbol?: string;
};
export const sample = (
  name: string,
  content: ReactNode,
  note?: string,
): Sample => ({ name, content, note });
export const section = (title: string, ...samples: Sample[]): Section => ({
  title,
  samples,
});
export const entry = (
  name: string,
  description: string,
  preview: ReactNode,
  ...sections: Section[]
): Entry => ({ name, description, preview, sections });
export const titleCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const tones = [
  "accent",
  "neutral",
  "success",
  "warning",
  "danger",
  "info",
] as const;
const addIcon = <Icon strokeLinecap="round"><path d="M12 3v18M3 12h18" /></Icon>;
const variants = ["solid", "outline", "ghost"] as const;
const variantNotes = [
  "For the main action on a page.",
  "For a supporting action.",
  "For a low-emphasis action.",
];

function Toggle({ pressed = false }: { pressed?: boolean }) {
  const [on, toggle] = useReducer((current: boolean) => !current, pressed);
  return (
    <ToggleButton variant="outline" pressed={on} onPressedChange={() => toggle()}>
      {on ? "Pinned" : "Pin item"}
    </ToggleButton>
  );
}
function Rating({
  initial = 3,
  disabled = false,
}: {
  initial?: number;
  disabled?: boolean;
}) {
  return (
    <RatingComponent
      label="Your rating"
      defaultValue={initial}
      disabled={disabled}
    />
  );
}
const wrap = (label: string, control: ReactNode) => (
  <label className="choice-label">
    {control}
    {label}
  </label>
);
export const actions = [
  entry(
    "Button",
    "Trigger an action with a click, tap or keypress. Choose a variant to give each action the right emphasis.",
    <div className="demo-row">
      {variants.map((v) => (
        <Button key={v} variant={v}>
          {titleCase(v)}
        </Button>
      ))}
    </div>,
    section(
      "Variants",
      ...variants.map((v, i) =>
        sample(
          titleCase(v),
          <Button variant={v}>{titleCase(v)}</Button>,
          variantNotes[i],
        ),
      ),
    ),
    section(
      "Tones",
      ...tones.map((t) =>
        sample(
          titleCase(t),
          <div className="demo-row">
            {variants.map((v) => (
              <Button key={v} tone={t} variant={v}>
                {titleCase(v)}
              </Button>
            ))}
          </div>,
        ),
      ),
    ),
    section("Size", ...(["small","medium","large"] as const).map(size =>
      sample(titleCase(size), <Button controlSize={size}>Save</Button>))),
    section(
      "States",
      sample(
        "Enabled",
        <Button>Continue</Button>,
        "Hover, hold or tab to the button to try its native states.",
      ),
      sample("Disabled", <Button disabled>Continue</Button>),
      sample("Saving", <BusyActions />),
      sample("Save and recover", <SaveExample />),
    ),
  ),
  entry(
    "ButtonGroup",
    "Keep related actions together in one group.",
    <ButtonGroup aria-label="Editing actions">
      <Button>Save</Button>
      <Button variant="outline">Cancel</Button>
    </ButtonGroup>,
    section("Orientation", sample("Vertical", <ButtonGroup orientation="vertical" aria-label="Vertical editing actions"><Button>Save</Button><Button variant="outline">Cancel</Button></ButtonGroup>)),
  ),
  entry(
    "ToggleButton",
    "Switch a persistent choice on or off.",
    <Toggle />,
    section(
      "States",
      sample("Released", <Toggle />),
      sample("Pressed", <Toggle pressed />),
      sample(
        "Disabled",
        <ToggleButton disabled pressed={false} onPressedChange={() => {}}>
          Pin item
        </ToggleButton>,
      ),
    ),
  ),
  entry(
    "IconButton",
    "Use a compact, square button for a single action. Give it an accessible name that describes the action.",
    <IconButton aria-label="Add item">{addIcon}</IconButton>,
    section(
      "Variants",
      ...variants.map((v) =>
        sample(
          titleCase(v),
          <IconButton aria-label="Add item" variant={v}>
            {addIcon}
          </IconButton>,
        ),
      ),
    ),
    section(
      "Tones",
      ...tones.map((t) =>
        sample(
          titleCase(t),
          <IconButton aria-label="Add item" tone={t}>
            {addIcon}
          </IconButton>,
        ),
      ),
    ),
    section(
      "States",
      sample(
        "Disabled",
        <IconButton disabled aria-label="Add item">
          {addIcon}
        </IconButton>,
      ),
    ),
  ),
  entry(
    "CopyButton",
    "Copy a value to the clipboard. A tick confirms that the copy succeeded.",
    <CopyButton value="@keel/ds" label="Copy package name" />,
    section(
      "States",
      sample("Retry a failed copy", <CopyRetryExample />),
      sample(
        "Disabled",
        <CopyButton value="@keel/ds" label="Copy package name" disabled />,
      ),
    ),
  ),
  entry(
    "CopyableCode",
    "Show a command or code sample with a built-in copy action.",
    <CopyableCode value="npm run dev" label="Copy command" />,
    section(
      "Variants",
      sample(
        "Inline",
        <CopyableCode value="@keel/ds" label="Copy package" />,
      ),
      sample(
        "Multiline",
        <CopyableCode
          value={"npm install\nnpm run dev"}
          label="Copy commands"
        />,
      ),
    ),
  ),
];

const inputStates = (
  render: (props: {
    disabled?: boolean;
    readOnly?: boolean;
    "aria-invalid"?: boolean;
  }) => ReactNode,
) =>
  section(
    "States",
    sample("Read only", render({ readOnly: true })),
    sample("Invalid", render({ "aria-invalid": true })),
    sample("Disabled", render({ disabled: true })),
  );
const teamOptions = ["Design", "Engineering", "Research"].map(label => ({ label, value: label }));

function InvalidTeamSelect() {
  const [team, chooseTeam] = useReducer((_previous: string | null, value: string | null) => value, null);
  return <Select label="Team" options={teamOptions} value={team} clearable
    placeholder="Choose a team" invalid={team === null}
    description={team === null ? "Choose a team to continue." : undefined}
    onValueChange={request => chooseTeam(request.value)} />;
}

export const inputs: Entry[] = [
  entry("FilterChip", "Choose any combination of filters, or use a radio group for a single choice.", <ReportFilters/>,
    section("Choices", sample("Single choice", <fieldset><legend>Period</legend><div className="demo-row">
      <FilterChip type="radio" name="period" value="week" defaultChecked>Week</FilterChip>
      <FilterChip type="radio" name="period" value="month">Month</FilterChip></div></fieldset>),
    sample("Disabled", <FilterChip disabled defaultChecked>Archived</FilterChip>))),
  entry("FileInput", "Choose local files and review the names before submitting a form.", <ImportFiles/>,
    section("States", sample("Single file", <FileInput label="Attachment"/>),
      sample("Disabled", <FileInput label="Attachment" disabled/>), sample("Read only", <FileInput label="Attachment" readOnly/>))),

  entry("SegmentedControl", "Choose one reporting period or view.", <SegmentedControl label="Reporting period" options={periods} defaultValue="30"/>,
    section("States", sample("Vertical", <SegmentedControl label="Period" orientation="vertical" options={periods}/>),
      sample("Disabled option", <SegmentedControl label="Period" options={[...periods, {value:"365",label:"1 year",disabled:true}]}/>))),
  entry("PasswordInput", "Enter a password and control its visibility.", <PasswordInput label="Password" autoComplete="current-password"/>,
    section("States", sample("New password", <PasswordInput label="New password" autoComplete="new-password" hint="Use at least twelve characters."/>),
      sample("Disabled", <PasswordInput label="Password" disabled/>))),
  entry("TagsInput", "Add free-text labels by typing or pasting. Commas and line breaks separate pasted tags.",
    <TagsInput label="Report tags" defaultValue={["priority", "review"]}/>,
    section("States", sample("Empty", <TagsInput label="Report tags"/>), sample("Read only", <TagsInput label="Report tags" readOnly defaultValue={["finance"]}/>))),

  entry(
    "TextField",
    "Collect a single line of text with a label and an optional hint or error.",
    <TextField
      label="Project name"
      placeholder="Untitled project"
      hint="Choose a name for your workspace."
    />,
    section(
      "States",
      sample("Valid", <TextField label="Username" success="Available" defaultValue="alex" required />),
      sample("Filled with sections", <TextField label="Amount" variant="filled" leadingSection="£" trailingSection="GBP" controlSize="large" />),
      sample("Checking", <TextField label="Username" defaultValue="alex" loading />),
      sample("Unstyled", <TextField label="Inline name" variant="unstyled" defaultValue="Keel" />),
      sample(
        "Filled",
        <TextField label="Project name" defaultValue="Design library" />,
      ),
      sample(
        "Invalid",
        <TextField label="Project name" error="Enter a project name." />,
      ),
      sample(
        "Disabled",
        <TextField
          label="Project name"
          disabled
          defaultValue="Design library"
        />,
      ),
      sample(
        "Read only",
        <TextField
          label="Project name"
          readOnly
          defaultValue="Design library"
        />,
      ),
    ),
  ),
  entry(
    "Input",
    "Use a native input for short text values.",
    <Input aria-label="Name" placeholder="Enter a name" />,
    inputStates((p) => (
      <Input aria-label="Name" defaultValue="Keel" {...p} />
    )),
  ),
  entry(
    "Field",
    "Connect a label, hint and validation message to a form control.",
    <Field label="Team name" hint="Visible to your teammates.">
      {(p) => <Input {...p} />}
    </Field>,
    section(
      "States",
      sample(
        "Error",
        <Field label="Team name" error="Choose a name.">
          {(p) => <Input {...p} />}
        </Field>,
      ),
    ),
  ),
  ...(
    [
      ["Textarea", Textarea],
      ["TextareaAutosize", TextareaAutosize],
    ] as const
  ).map(([name, Control]) => {
    return entry(
      name,
      "Enter and edit text across multiple lines.",
      <Control aria-label="Notes" placeholder="Write a note…" rows={3} />,
      inputStates((p) => (
        <Control aria-label="Notes" defaultValue="Design review notes" {...p} />
      )),
    );
  }),
  entry(
    "Select",
    "Choose a team from the styled dropdown. Type to highlight a match, then press Enter to select it.",
    <Select label="Team" options={teamOptions} defaultValue="Design" />,
    section(
      "Variants",
      sample("Multiple", <Select multiple label="Teams" options={teamOptions} defaultValue={["Design"]} />),
      sample("Disabled", <Select disabled label="Team" options={teamOptions} defaultValue="Design" />),
      sample("Invalid", <InvalidTeamSelect />),
    ),
    section("Dashboard filters", sample("Styled select-only picker", <DashboardFilters/>)),
  ),
  entry(
    "NumberField",
    "Enter a number directly or adjust it with the native stepper.",
    <NumberField aria-label="Quantity" defaultValue={2} min={0} />,
    inputStates((p) => (
      <NumberField aria-label="Quantity" defaultValue={2} {...p} />
    )),
  ),
  entry(
    "Slider",
    "Select a value along a continuous range.",
    <Slider aria-label="Volume" defaultValue={45} />,
    section(
      "States",
      sample("Minimum", <Slider aria-label="Volume" defaultValue={0} />),
      sample("Maximum", <Slider aria-label="Volume" defaultValue={100} />),
      sample("Disabled", <Slider disabled aria-label="Volume" />),
    ),
  ),
  entry(
    "Checkbox",
    "Select an independent option, or show that only part of a group is selected.",
    wrap("Email updates", <Checkbox />),
    section(
      "States",
      sample("Unchecked", wrap("Updates", <Checkbox />)),
      sample("Checked", wrap("Updates", <Checkbox defaultChecked />)),
      sample("Mixed", wrap("Select all", <Checkbox indeterminate />)),
      sample("Checked and disabled", wrap("Updates", <Checkbox disabled defaultChecked />)),
      sample("Mixed and disabled", wrap("Select all", <Checkbox disabled indeterminate />)),
      sample("Disabled", wrap("Updates", <Checkbox disabled />)),
    ),
  ),
  entry(
    "Switch",
    "Turn a setting on or off.",
    wrap("Notifications", <Switch defaultChecked />),
    section(
      "States",
      sample("Off", wrap("Notifications", <Switch />)),
      sample("On", wrap("Notifications", <Switch defaultChecked />)),
      sample("Disabled", wrap("Notifications", <Switch disabled />)),
    ),
  ),
  entry(
    "Radio",
    "Select one option from a set.",
    <div className="demo-row">
      {["Daily", "Weekly"].map((l, i) => (
        <label className="choice-label" key={l}>
          <Radio name="frequency" defaultChecked={!i} /><span>{l}</span>
        </label>
      ))}
    </div>,
    section(
      "States",
      sample("Checked", wrap("Daily", <Radio defaultChecked />)),
      sample("Unchecked", wrap("Weekly", <Radio />)),
      sample("Disabled", wrap("Monthly", <Radio disabled />)),
    ),
  ),
  entry(
    "RadioGroup",
    "Group mutually exclusive choices under one accessible label.",
    <RadioGroup legend="Delivery frequency">
      {["Daily", "Weekly", "Monthly"].map((l, i) => (
        <label className="choice-label" key={l}>
          <Radio name="delivery" defaultChecked={!i} />
          <span>{l}</span>
        </label>
      ))}
    </RadioGroup>,
  ),
  entry(
    "Rating",
    "Choose a rating using the stars or the arrow keys.",
    <Rating />,
    section(
      "States",
      sample("Empty", <Rating initial={0} />),
      sample("Full", <Rating initial={5} />),
      sample("Disabled", <Rating disabled />),
    ),
  ),
  ...(
    [
      ["DatePicker", DatePicker, "2026-12-01"],
      ["TimePicker", TimePicker, "09:30"],
      ["DateTimePicker", DateTimePicker, "2026-12-01T09:30"],
    ] as const
  ).map(([name, Control, value]) => ({
    ...entry(
      name,
      "Enter a value directly or use the native picker.",
      <Control aria-label={name} defaultValue={value} />,
      inputStates((p) => (
        <Control aria-label={name} defaultValue={value} {...p} />
      )),
    ),
  })),
];
