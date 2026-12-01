import "../src/css/index.css";
import { StrictMode, useReducer, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { Alert } from '@keel/ds/alert';
import { Badge } from '@keel/ds/badge';
import { Button } from '@keel/ds/button';
import { Card } from '@keel/ds/card';
import { Checkbox } from '@keel/ds/checkbox';
import { Empty } from '@keel/ds/empty';
import { NumberField } from '@keel/ds/number-field';
import { Progress } from '@keel/ds/progress';
import { Rating } from '@keel/ds/rating';
import { Select } from '@keel/ds/select';
import { Slider } from '@keel/ds/slider';
import { Stack } from '@keel/ds/stack';
import { Switch } from '@keel/ds/switch';
import { Table } from '@keel/ds/table';
import { TextField } from '@keel/ds/text-field';
import { Theme } from '@keel/ds/theme';
import { Tree } from '@keel/ds/tree';
import { Typography } from '@keel/ds/typography';
import { TreeItem } from '@keel/ds/tree-item';
import { ApplicationFixture } from '../src/react/application.fixture';

/**
 * A page that exercises the package the way an app would: native controls styled by CSS, then the React
 * components that add behaviour (menu, combobox, dialog, popover, tooltip, tabs, toast, tree).
 */
const Gallery = (): ReactNode => {
  // Tree expansion is controlled: the host owns it and the tree asks for changes.
  const [expanded, expand] = useReducer((ids: string[], event: {id: string; expanded: boolean}) => {
    const others = ids.filter(id => id !== event.id);
    return event.expanded ? [...others, event.id] : others;
  }, []);
  return (
  <Stack>
    <Typography as="h1">@keel/ds</Typography>
    <Card>
      <Stack>
        <Typography as="h2">Form controls</Typography>
        <Stack>
          <Button>Solid</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="ghost" tone="danger">
            Ghost danger
          </Button>
        </Stack>
        <TextField label="Email" name="email" />
        <Select label="Plan" defaultValue="pro" options={[
          { value: "free", label: "Free" }, { value: "pro", label: "Pro" },
        ]} />
        <NumberField aria-label="Quantity" defaultValue={2} />
        <Slider aria-label="Volume" defaultValue={40} />
        <label>
          <Checkbox name="subscribe" /> Subscribe
        </label>
        <Switch aria-label="Notifications" />
        <Rating label="Rating" value={3} onValueChange={() => undefined} />
        <Progress label="Upload" value={60} max={100} />
        <Badge tone="success">Active</Badge>
        <Alert tone="warning">Check your settings.</Alert>
        <Empty title="Nothing here yet" description="Create your first item." />
        <Table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Role</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Ada</td>
              <td>Engineer</td>
            </tr>
          </tbody>
        </Table>
      </Stack>
    </Card>
    <Card>
      <Stack>
        <Typography as="h2">Behaviour</Typography>
        <Tree
          label="Files"
          expandedIds={expanded}
          onExpandedChange={event => expand(event)}
        >
          <TreeItem id="docs" label="Docs">
            <TreeItem id="readme" label="README" />
          </TreeItem>
        </Tree>
        <ApplicationFixture />
      </Stack>
    </Card>
  </Stack>
  );
};

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root");
createRoot(root).render(
  <StrictMode>
    <Theme scheme="light">
      <Gallery />
    </Theme>
  </StrictMode>,
);
