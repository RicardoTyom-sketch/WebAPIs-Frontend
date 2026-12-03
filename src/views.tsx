import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ApiError, api, describe, formatDate, invalidateBuild, json, saveBuild, savedBuild } from './api';
import type { Blog, Build, Counts, LandingData, PostSummary, Publication, Status } from './api';
import { Empty, Feedback, PageHeader } from './ui';

const PAGE_SIZE = 10;

export function Entries({ blog }: { blog: Blog }) {
  const [status, setStatus] = useState<Status | ''>('');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<{ items: PostSummary[]; total: number } | null>(null);
  const [error, setError] = useState('');
  function load() {
    setError('');
    setData(null);
    const query = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(page * PAGE_SIZE) });
    if (status) query.set('status', status);
    let active = true;
    api<{ items: PostSummary[]; total: number }>('/blogs/' + blog.blog_id + '/posts?' + query)
      .then((result) => { if (active) setData(result); })
      .catch((ex: unknown) => { if (active) setError(describe(ex)); });
    return () => { active = false; };
  }
  useEffect(load, [blog.blog_id, page, status]);

  return <>
    <PageHeader title="Entradas" description="Escribe, organiza y prepara las entradas de tu blog."
      action={<a className="button" href="#/entradas/nueva">Nueva entrada</a>} />
    <section className="card table-card" aria-label="Listado de entradas">
      <div className="table-tools">
        <div className="filters" aria-label="Filtrar por estado">
          {([['', 'Todas'], ['BORRADOR', 'Borradores'], ['LISTO', 'Listas']] as const).map(([value, label]) =>
            <button className="filter" type="button" key={value} aria-pressed={status === value}
              onClick={() => { setStatus(value); setPage(0); }}>{label}</button>)}
        </div>
        {data && <span className="muted">{data.total} {data.total === 1 ? 'entrada' : 'entradas'}</span>}
      </div>
      {error && <div className="table-pad"><Feedback error={error} /><button className="secondary" onClick={load}>Reintentar</button></div>}
      {!error && !data && <p role="status" className="table-pad">Cargando entradas…</p>}
      {data && data.items.length === 0 && <Empty title={status ? 'No hay entradas con este estado' : 'Aún no hay entradas'}
        action={status ? <button className="secondary" onClick={() => setStatus('')}>Ver todas</button>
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

type EditableSection = { id: number; title: string; content: string };
const initialSection = { id: 1, title: '', content: '' };

export function LandingEditor({ blogIds }: { blogIds: number[] }) {
  const [headline, setHeadline] = useState('');
  const [summary, setSummary] = useState('');
  const [sections, setSections] = useState<EditableSection[]>([initialSection]);
  const [nextId, setNextId] = useState(2);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  function load() {
    setLoading(true);
    setError('');
    api<LandingData>('/landing').then((value) => {
      setHeadline(value.headline);
      setSummary(value.summary ?? '');
      setSections(value.sections.map(({ title, content }, i) => ({ id: i + 1, title, content })));
      setNextId(value.sections.length + 1);
    }).catch((ex: unknown) => {
      if (!(ex instanceof ApiError && ex.status === 404)) setError(describe(ex));
    }).finally(() => setLoading(false));
  }
  useEffect(load, []);

  function move(index: number, offset: number) {
    setSections((list) => {
      const result = [...list];
      const destination = index + offset;
      if (destination >= 0 && destination < result.length) {
        [result[destination], result[index]] = [result[index], result[destination]];
      }
      return result;
    });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setMessage('');
    setBusy(true);
    try {
      await api<LandingData>('/landing', json('PUT', {
        headline, summary: summary || null,
        sections: sections.map(({ title, content }, i) => ({ title, content, order: i + 1 })),
      }));
      blogIds.forEach(invalidateBuild);
      setMessage('Landing guardada. Genera el sitio para ver los cambios.');
    } catch (ex) { setError(describe(ex)); }
    finally { setBusy(false); }
  }

  return <>
    <PageHeader title="Landing profesional" description="Edita la portada de tu sitio y ordena sus secciones." />
    <Feedback error={error} message={message} />
    {loading ? <p role="status">Cargando la landing…</p>
      : error && !headline ? <button className="secondary" onClick={load}>Reintentar</button>
      : <form className="stack landing-form" onSubmit={submit}>
        <section className="card stack">
          <h2>Presentación</h2>
          <label>Titular<input value={headline} onChange={(e) => setHeadline(e.target.value)} required minLength={5} maxLength={120} /></label>
          <label>Resumen <span className="muted">(opcional)</span><textarea value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={300} rows={3} /></label>
        </section>
        {sections.map((section, index) => <fieldset className="card stack" key={section.id}>
          <legend>Sección {index + 1}</legend>
          <label>Título de sección<input required value={section.title} maxLength={150}
            onChange={(e) => setSections(sections.map((item) => item.id === section.id ? { ...item, title: e.target.value } : item))} /></label>
          <label>Contenido de sección <span className="muted">Markdown</span>
            <textarea required value={section.content} maxLength={20000} rows={5}
              onChange={(e) => setSections(sections.map((item) => item.id === section.id ? { ...item, content: e.target.value } : item))} /></label>
          <div className="actions">
            <button type="button" className="secondary" disabled={index === 0} onClick={() => move(index, -1)}>Antes</button>
            <button type="button" className="secondary" disabled={index === sections.length - 1} onClick={() => move(index, 1)}>Después</button>
            <button type="button" className="text-button danger-text" disabled={sections.length === 1}
              onClick={() => setSections(sections.filter((item) => item.id !== section.id))}>Quitar sección</button>
          </div>
        </fieldset>)}
        <div className="actions">
          <button className="secondary" type="button" disabled={sections.length >= 30}
            onClick={() => { setSections([...sections, { id: nextId, title: '', content: '' }]); setNextId(nextId + 1); }}>
            Añadir sección
          </button>
          <button type="submit" disabled={busy}>{busy ? 'Guardando…' : 'Guardar landing'}</button>
        </div>
      </form>}
  </>;
}

export function PublicationView({ blogId }: { blogId: number }) {
  const [build, setBuild] = useState<Build | null>(() => savedBuild(blogId));
  const [release, setRelease] = useState<Publication | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const releasePath = build ? '/blogs/' + blogId + '/builds/' + build.build_id : '';
  const refreshStatus = async () => {
    try { setRelease(await api<Publication>(releasePath + '/publication')); }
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
        setRelease(await api<Publication>(releasePath + '/publish', { method: 'POST' }));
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
  const canUpload = build && !build.stale && !pending && release?.status !== 'READY';
  const buildButton = <button className={canUpload ? 'secondary' : ''} disabled={Boolean(busy) || pending}
    onClick={() => void perform('build')}>{busy === 'build' ? 'Generando…' : build ? 'Regenerar sitio' : 'Generar sitio'}</button>;
  return <>
    <PageHeader title="Publicación" description="Genera el sitio, revisa el resultado y sube la versión que revisaste."
      action={<a className="text-button" href="#/entradas">Revisar entradas</a>} />
    <Feedback error={error} message={release?.status === 'READY'
      ? 'Sitio publicado' + (release.published_at ? ' · ' + formatDate(release.published_at) : '') : ''} />
    {build?.stale && <p className="message info" role="status">Hay cambios pendientes. Regenera el sitio para subirlos.</p>}
    {pending && <p role="status" className="message info">Publicación en curso. El enlace aparecerá al terminar.</p>}
    {release?.status === 'ERROR' && <Feedback error="El despliegue falló. Puedes volver a intentar con «Subir»." />}
    <section className="card preview-card">
      <div className="preview-toolbar">
        <div><h2>Vista previa</h2>
          {build && <p className="muted">Generada · {formatDate(build.built_at)}</p>}</div>
        {build && <div className="actions">
          {buildButton}
          {canUpload && <button disabled={Boolean(busy)} onClick={() => void perform('publish')}>
            {busy === 'publish' ? 'Subiendo…' : 'Subir'}</button>}
          {release?.public_url && <a className="button" href={release.public_url} target="_blank" rel="noreferrer">Abrir sitio</a>}
        </div>}
      </div>
      {build ? <iframe key={build.build_id} src={'/api/v1/builds/' + build.build_id + '/preview/'}
        title="Vista previa del sitio generado" sandbox="allow-same-origin" />
        : <Empty title="Genera el sitio para revisarlo" action={buildButton}>
          La vista previa incluirá la landing y las entradas listas.
        </Empty>}
    </section>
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
