import { createRoot } from 'react-dom/client';
import '@keel/ds/styles.css';
import '@keel/ds/themes/tide.css';
import './pilot.css';
import { ServiceDesk } from './service-desk';

createRoot(document.getElementById('root')!).render(<ServiceDesk />);
