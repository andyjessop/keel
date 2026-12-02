import "../src/css/index.css";
import { StrictMode, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  Empty,
  NumberField,
  Progress,
  Rating,
  Select,
  Slider,
  Stack,
  Switch,
  Table,
  TextField,
  Theme,
  Tree,
  Typography,
} from "../src/index";
import { TreeItem } from "../src/react/tree";
import { ApplicationFixture } from "../src/react/application.fixture";

/**
 * A page that exercises the package the way an app would: native controls styled by CSS, then the React
 * components that add behaviour (menu, combobox, dialog, popover, tooltip, tabs, toast, tree).
 */
const Gallery = (): ReactNode => {
  // Tree expansion is controlled: the host owns it and the tree asks for changes.
  const [expanded, setExpanded] = useState<readonly string[]>([]);
  return (
  <Stack>
    <Typography as="h1">@keel/ds</Typography>
    <Card>
      <Stack>
        <Typography as="h2">Native controls</Typography>
        <Stack>
          <Button>Solid</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="ghost" tone="danger">
            Ghost danger
          </Button>
        </Stack>
        <TextField label="Email" name="email" />
        <Select aria-label="Plan" defaultValue="pro">
          <option value="free">Free</option>
          <option value="pro">Pro</option>
        </Select>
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
          onExpandedChange={({ id, expanded: open }) =>
            setExpanded((ids) => (open ? [...ids, id] : ids.filter((x) => x !== id)))
          }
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
