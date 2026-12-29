import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';
import App, { createQueryClient } from './App';
import { serverHead, type PageData } from './lib/serverPage';
import { findPage, NotFoundPage } from './pages';

/** The page for an address, or undefined when the browser draws that one by itself. */
export const serverPage = (pathname: string) => {
  const route = findPage(pathname);
  return route?.server ? { path: route.path, file: route.file } : undefined;
};

/** Draws a page as HTML, using only the data it is given. */
export const render = async (url: string, data: PageData): Promise<{ html: string; title: string }> => {
  await (findPage(new URL(url, 'http://site').pathname)?.Page ?? NotFoundPage).preload();
  const client = createQueryClient(Infinity);
  for (const item of data) client.setQueryData(item.key, item.data);
  const html = renderToString(<StaticRouter location={url}><App client={client} /></StaticRouter>);
  client.clear();
  return { html, title: serverHead.title };
};
