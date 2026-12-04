import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ApiError, api, describe, formatDate, saveBuild, savedBuild } from './api';
import type { Blog, Build, Counts, PostSummary, Publication, Status } from './api';
import { Empty, Feedback, PageHeader } from './ui';
import { isLocalRelease } from './WorkspacePages';

const PAGE_SIZE = 10;

export function Entries({ blog }: { blog: Blog }) {
  const [status, setStatus] = useState<Status | ''>('');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<{ items: PostSummary[]; total: number } | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [queryText, setQueryText] = useState('');

  async function getPage(filter: Status | '', limit: number, offset: number) {
    const query = new URLSearchParams({ limit: String(limit), offset: String(offset) });
    if (filter) query.set('status', filter);
    return api<{ items: PostSummary[]; total: number }>('/blogs/' + blog.blog_id + '/posts?' + query);
  }

  function load() {
    setError('');
    setData(null);
    let active = true;
    async function list() {
      if (!queryText) return getPage(status, PAGE_SIZE, page * PAGE_SIZE);
      const text = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
      const terms = text(queryText).split(/\s+/);
      const matching: PostSummary[] = [];
      let offset = 0;
      let total: number;
      do {
        const batch = await getPage(status, 100, offset);
        if (!active) return null;
        total = batch.total;
        matching.push(...batch.items.filter(({ title, slug }) => terms.every((term) => text(title + ' ' + slug).includes(term))));
        if (batch.items.length === 0) break;
        offset += batch.items.length;
      } while (offset < total);
      return { items: matching.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE), total: matching.length };
    }
    list().then((result) => { if (active && result) setData(result); })
      .catch((ex: unknown) => { if (active) setError(describe(ex)); });
    return () => { active = false; };
  }
  useEffect(load, [blog.blog_id, page, status, queryText]);

  return <>
    <PageHeader title="Publicaciones" description="Escribe, organiza y prepara las entradas de tu blog."
      action={<a className="button" href="#/entradas/nueva">Nueva entrada</a>} />
    <section className="card table-card" aria-label="Listado de entradas">
      <div className="table-tools">
        <form className="entry-search" onSubmit={(event) => {
          event.preventDefault();
          setPage(0);
          setQueryText(search.trim());
        }}>
          <label>Buscar por título o enlace<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
          <button type="submit" className="secondary">Buscar</button>
        </form>
        <div className="filters" aria-label="Filtrar por estado">
          {([['', 'Todas'], ['BORRADOR', 'Borradores'], ['LISTO', 'Listas']] as const).map(([value, label]) =>
            <button className="filter" type="button" key={value} aria-pressed={status === value}
              onClick={() => { setStatus(value); setPage(0); }}>{label}</button>)}
        </div>
        {data && <span className="muted">{data.total} {data.total === 1 ? 'entrada' : 'entradas'}</span>}
      </div>
      {error && <div className="table-pad"><Feedback error={error} /><button className="secondary" onClick={load}>Reintentar</button></div>}
      {!error && !data && <p role="status" className="table-pad">Cargando entradas…</p>}
      {data && data.items.length === 0 && <Empty title={queryText ? 'No se encontraron publicaciones' : status ? 'No hay entradas con este estado' : 'Aún no hay entradas'}
        action={status || queryText ? <button className="secondary" onClick={() => { setStatus(''); setQueryText(''); setSearch(''); setPage(0); }}>Ver todas</button>
          : <a className="button secondary" href="#/entradas/nueva">Escribir primera entrada</a>}>
        {status ? 'Puedes cambiar el filtro para ver otras entradas.' : 'Empieza un borrador y publícalo cuando esté listo.'}
      </Empty>}
      {!!data?.items.length && <div className="table-scroll"><table>
        <thead><tr><th scope="col">Título</th><th scope="col">Estado</th><th scope="col">Última edición ↓</th></tr></thead>
        <tbody>{data.items.map((item) => <tr key={item.post_id}>
          <th scope="row"><a href={'#/entradas/' + item.post_id}>{item.title}</a><small>/blog/{item.slug}/</small></th>
          <td><span className={'badge ' + (item.status === 'LISTO' ? 'ready' : '')}>
            {item.status === 'LISTO' ? 'Lista' : 'Borrador'}</span></td>
          <td>{formatDate(item.updated_at)}</td>
        </tr>)}</tbody>
      </table></div>}
      {data && (data.total > PAGE_SIZE || page > 0) && <div className="pagination">
        <button className="secondary" disabled={page === 0} onClick={() => setPage(page - 1)}>Anterior</button>
        <span>Página {page + 1}</span>
        <button className="secondary" disabled={(page + 1) * PAGE_SIZE >= data.total}
          onClick={() => setPage(page + 1)}>Siguiente</button>
      </div>}
    </section>
  </>;
}

export function PublicationView({ blogId, preview }: { blogId: number; preview: boolean }) {
  const [build, setBuild] = useState<Build | null>(() => savedBuild(blogId));
  const [release, setRelease] = useState<Publication | null>(null);
  const [current, setCurrent] = useState<Publication | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const releasePath = build ? '/blogs/' + blogId + '/builds/' + build.build_id : '';
  function rememberPublication(value: Publication) {
    setRelease(value);
    if (value.status === 'READY') setCurrent(value);
  }
  useEffect(() => {
    let active = true;
    api<Publication>('/blogs/' + blogId + '/publication').then((value) => {
      if (active) setCurrent((previous) => previous ?? value);
    }).catch((ex: unknown) => {
      if (active && !(ex instanceof ApiError && ex.status === 404)) setError(describe(ex));
    });
    return () => { active = false; };
  }, [blogId]);
  const refreshStatus = async () => {
    try { rememberPublication(await api<Publication>(releasePath + '/publication')); }
    catch (ex) { if (!(ex instanceof ApiError && ex.status === 404)) setError(describe(ex)); }
  };
  useEffect(() => {
    if (releasePath) void refreshStatus();
  }, [releasePath]);
  useEffect(() => {
    if (release?.status !== 'PENDING') return;
    const timer = setInterval(() => void refreshStatus(), 3500);
    return () => clearInterval(timer);
  }, [releasePath, release?.status]);

  async function perform(operation: 'build' | 'publish') {
    setError('');
    setBusy(operation);
    try {
      if (operation === 'build') {
        const value = await api<Build>('/blogs/' + blogId + '/build', { method: 'POST' });
        saveBuild(blogId, value);
        setRelease(null);
        setBuild(value);
      } else {
        rememberPublication(await api<Publication>(releasePath + '/publish', { method: 'POST' }));
      }
    } catch (ex) {
      if (operation === 'publish' && ex instanceof ApiError && ex.status === 409 && build) {
        const stale = { ...build, stale: true };
        saveBuild(blogId, stale);
        setBuild(stale);
      }
      setError(describe(ex));
    } finally { setBusy(''); }
  }

  const pending = release?.status === 'PENDING';
  const publicUrl = release?.public_url ?? current?.public_url;
  const canUpload = build && !build.stale && !pending && release?.status !== 'READY';
  const buildButton = <button disabled={Boolean(busy) || pending}
    onClick={() => void perform('build')}>{busy === 'build' ? 'Generando…' : build ? 'Regenerar sitio' : 'Generar sitio'}</button>;
  return <>
    <PageHeader title={preview ? 'Vista previa' : 'Publicación'}
      description={preview ? 'Genera el sitio y recorre las páginas antes de publicarlo.' : 'Confirma la subida de la versión que revisaste.'}
      action={preview ? (build ? buildButton : undefined) : <a className="button secondary" href="#/vista-previa">Ir a vista previa</a>} />
    <Feedback error={error} message={release?.status === 'READY'
      ? (release.public_url && isLocalRelease(release.public_url) ? 'Versión local publicada' : 'Sitio publicado en Vercel')
        + (release.published_at ? ' · ' + formatDate(release.published_at) : '') : ''} />
    {build?.stale && <p className="message info" role="status">Hay cambios pendientes. Regenera el sitio para subirlos.</p>}
    {pending && <p role="status" className="message info">Publicación en curso. El enlace aparecerá al terminar.</p>}
    {release?.status === 'ERROR' && <Feedback error="El despliegue falló. Puedes volver a intentar con «Subir»." />}
    {preview ? <section className="card preview-card">
      {build ? <>
        <div className="preview-toolbar">
          <p className="muted">Generada · {formatDate(build.built_at)}</p>
          <a className="button secondary" href="#/publicacion">Continuar a publicación</a>
        </div>
        <iframe key={build.build_id} src={'/api/v1/builds/' + build.build_id + '/preview/'}
          title="Vista previa del sitio generado" sandbox="allow-same-origin" />
      </> : <Empty title="Genera el sitio para revisarlo" action={buildButton}>
        Recorre la portada, el blog, el portafolio y el contacto en la vista previa.
      </Empty>}
    </section> : <div className="overview-grid">
      <section className="card stack">
        <h2>Versión por subir</h2>
        <p>{build ? 'Generada el ' + formatDate(build.built_at) : 'Genera y revisa el sitio desde Vista previa.'}</p>
        {canUpload && <button disabled={Boolean(busy)} onClick={() => void perform('publish')}>
          {busy === 'publish' ? 'Subiendo…' : 'Subir'}</button>}
      </section>
      <section className="card stack">
        <h2>Sitio disponible</h2>
        {publicUrl ? <a href={publicUrl} target="_blank" rel="noopener noreferrer">
          {isLocalRelease(publicUrl) ? 'Abrir versión local' : 'Abrir sitio en Vercel'}
        </a> : <p>Todavía no hay un enlace publicado.</p>}
      </section>
    </div>}
  </>;
}

export function MetricsView({ blogId }: { blogId: number }) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [values, setValues] = useState<Counts | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(true);
  async function load(event?: FormEvent) {
    event?.preventDefault();
    setValues(null);
    setError('');
    const query = new URLSearchParams();
    if (from) query.set('date_from', from);
    if (to) query.set('date_to', to);
    setBusy(true);
    try { setValues(await api<Counts>('/blogs/' + blogId + '/metrics?' + query)); }
    catch (ex) { setError(describe(ex)); }
    finally { setBusy(false); }
  }
  useEffect(() => { void load(); }, [blogId]);
  return <>
    <PageHeader title="Analíticas" description="Consulta la actividad del sitio publicado." />
    <form className="card date-form" onSubmit={load}>
      <label>Desde<input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} /></label>
      <label>Hasta<input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} /></label>
      <button type="submit" disabled={busy}>{busy ? 'Consultando…' : 'Consultar'}</button>
    </form>
    <Feedback error={error} />
    {busy && <p role="status">Consultando visitas…</p>}
    {values && <div className="metrics-grid">
      <div className="card metric"><h2>Visitas</h2><strong>{values.views_total.toLocaleString('es-MX')}</strong></div>
      <div className="card metric"><h2>Visitantes únicos</h2><strong>{values.unique_visitors.toLocaleString('es-MX')}</strong></div>
    </div>}
    {values?.views_total === 0 && <p className="muted">Aún no hay visitas en el periodo seleccionado.</p>}
  </>;
}
