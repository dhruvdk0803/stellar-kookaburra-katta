import { createRoot, hydrateRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App, { createQueryClient } from './App';
import { drawnByServer, readPageData } from './lib/serverPage';
import { findPage, NotFoundPage } from './pages';
import './fonts/fonts.css';
import './globals.css';

const client = createQueryClient();
for (const { key, data } of readPageData()) client.setQueryData(key, data);

const app = <BrowserRouter><App client={client} /></BrowserRouter>;
const root = document.getElementById('root')!;
const start = () => { if (drawnByServer) hydrateRoot(root, app); else createRoot(root).render(app); };
// With the page's own code at hand, it is drawn in one go.
(findPage(window.location.pathname)?.Page ?? NotFoundPage).preload().then(start, start);
