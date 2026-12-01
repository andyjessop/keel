import { createRoot } from "react-dom/client";
import "@keel/ds/styles.css";
import "@keel/ds/themes/default.css";
import "./docs.css";
import App from "./App";

createRoot(document.getElementById("root")!).render(<App />);
