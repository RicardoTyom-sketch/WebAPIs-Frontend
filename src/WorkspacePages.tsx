import { useEffect, useState } from 'react';
import { ApiError, api, describe, formatDate, savedBuild } from './api';
import type { Blog, Publication } from './api';
import { Empty, Feedback, PageHeader } from './ui';

export function BlogLibrary({ blogs, activeId, choose }: { blogs: Blog[]; activeId: number | null; choose: (id: number) => void }) {
  return <>
    <PageHeader title="Mis blogs" description="Selecciona el sitio que quieres administrar."
      action={<a className="button" href="#/blogs/nuevo">Nuevo blog</a>} />
    {blogs.length === 0 ? <Empty title="Todavía no hay blogs">Crea uno para empezar a administrar su contenido.</Empty>
      : <ul className="card blog-list">
        {blogs.map((blog) => <li key={blog.blog_id}>
          <div><h2>{blog.name}</h2>{blog.description && <p>{blog.description}</p>}</div>
          <div className="actions">
            {blog.blog_id === activeId ? <span className="badge ready">Activo</span>
              : <button className="secondary" type="button" onClick={() => choose(blog.blog_id)}>Seleccionar</button>}
            <a href="#/blogs/datos" onClick={() => choose(blog.blog_id)}>Editar datos</a>
          </div>
        </li>)}
      </ul>}
  </>;
}

export function isLocalRelease(value: string) {
  const url = new URL(value, location.href);
  return ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || /^\/published\/build-[a-f0-9]{8}\//.test(url.pathname);
}

export function useCurrentPublication(blogId: number) {
  const [state, setState] = useState<{ release: Publication | null; loading: boolean; error: string }>({
    release: null, loading: true, error: '',
  });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    api<Publication>('/blogs/' + blogId + '/publication').then((release) => {
      if (current) setState({ release, loading: false, error: '' });
    }).catch((error) => {
      if (current) setState({ release: null, loading: false, error: error instanceof ApiError && error.status === 404 ? '' : describe(error) });
    });
    return () => { current = false; };
  }, [blogId, attempt]);
  return { ...state, retry: () => {
    setState((value) => ({ ...value, loading: true, error: '' }));
    setAttempt((value) => value + 1);
  } };
}

export function Overview({ blog }: { blog: Blog }) {
  const [totals, setTotals] = useState<{ total: number; drafts: number; ready: number } | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const published = useCurrentPublication(blog.blog_id);
  const build = savedBuild(blog.blog_id);

  useEffect(() => {
    let current = true;
    const posts = '/blogs/' + blog.blog_id + '/posts?limit=1';
    Promise.all(['', '&status=BORRADOR', '&status=LISTO'].map((suffix) => api<{ total: number }>(posts + suffix)))
      .then(([all, drafts, ready]) => { if (current) setTotals({ total: all.total, drafts: drafts.total, ready: ready.total }); })
      .catch((reason) => { if (current) setError(describe(reason)); });
    return () => { current = false; };
  }, [blog.blog_id, attempt]);

  return <>
    <PageHeader title="Resumen" description={blog.name} action={<a className="button" href="#/entradas/nueva">Nueva publicación</a>} />
    <Feedback error={error} />
    {error && <button type="button" className="secondary" onClick={() => { setError(''); setAttempt((value) => value + 1); }}>Reintentar</button>}
    {!error && !totals && <p role="status">Consultando publicaciones…</p>}
    {totals && <dl className="overview-counts">
      <div><dt>Publicaciones</dt><dd>{totals.total}</dd></div>
      <div><dt>Borradores</dt><dd>{totals.drafts}</dd></div>
      <div><dt>Listas para generar</dt><dd>{totals.ready}</dd></div>
    </dl>}
    <div className="overview-grid">
      <section className="card stack">
        <h2>Vista previa</h2>
        <p>{build?.stale ? 'Hay cambios por regenerar.' : build ? 'Generada el ' + formatDate(build.built_at) : 'No hay una vista previa guardada en esta sesión.'}</p>
        <a href="#/vista-previa">Revisar sitio</a>
      </section>
      <section className="card stack">
        <h2>Publicación</h2>
        <Feedback error={published.error} />
        {published.loading ? <p role="status">Consultando estado…</p>
          : published.error ? <button className="secondary" onClick={published.retry}>Reintentar</button>
          : <p>{published.release?.public_url ? (isLocalRelease(published.release.public_url) ? 'Versión local disponible.' : 'Sitio publicado en Vercel.') : 'Todavía no se ha publicado este blog.'}</p>}
        <a href="#/publicacion">Ver publicación</a>
      </section>
    </div>
  </>;
}

export function DeploymentSettings({ blog }: { blog: Blog }) {
  const { release, loading, error, retry } = useCurrentPublication(blog.blog_id);
  return <>
    <PageHeader title="Configuración" description="Datos generales y estado del despliegue de este blog."
      action={<a className="button secondary" href="#/blogs/datos">Editar datos del blog</a>} />
    <div className="overview-grid">
      <section className="card stack"><h2>Datos generales</h2><p>{blog.name}</p>{blog.description && <p>{blog.description}</p>}
        <p className="muted">Identificador del blog: {blog.blog_id}</p></section>
      <section className="card stack">
        <h2>Despliegue</h2>
        <Feedback error={error} />
        {loading ? <p role="status">Consultando estado…</p>
          : error ? <button className="secondary" onClick={retry}>Reintentar</button>
          : release?.public_url ? <a href={release.public_url} target="_blank" rel="noopener noreferrer">
            {isLocalRelease(release.public_url) ? 'Abrir versión local' : 'Abrir publicación en Vercel'}</a>
          : <p>Este blog todavía no tiene una publicación activa.</p>}
        <p className="muted">El proyecto de Vercel, el destino y las credenciales se configuran en el servidor.</p>
      </section>
    </div>
  </>;
}
