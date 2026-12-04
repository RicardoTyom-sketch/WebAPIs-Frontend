import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { ApiError, api, describe, invalidateBuild, json } from './api';
import type { Blog, LandingData, Section } from './api';
import { Feedback, PageHeader } from './ui';

const sectionKinds = {
  section: 'Sección del portafolio',
  about: 'Biografía',
  education: 'Formación académica',
  learning: 'Aprendizajes',
  technologies: 'Tecnologías exploradas',
  projects: 'Proyectos desplegables',
  interests: 'Intereses y objetivos',
  contact: 'Presentación de contacto',
  professional: 'Contacto académico y profesional',
  personal: 'Redes personales y contenido',
};
type Kind = keyof typeof sectionKinds;
type Editable = { id: number; title: string; content: string; kind: Kind };
const profileKinds: Kind[] = ['about', 'education', 'contact', 'professional', 'personal'];
const portfolioKinds = (Object.keys(sectionKinds) as Kind[]).filter((kind) => !profileKinds.includes(kind));
const format = /^<!-- webapis:([a-z]+) -->\s*/;
let nextId = 0;

function split({ title, content }: Section): Editable {
  const match = content.match(format);
  const kind = match && Object.hasOwn(sectionKinds, match[1]) ? match[1] as Kind : 'section';
  return { id: ++nextId, title, kind, content: kind === 'section' ? content : content.replace(format, '') };
}

function toSection({ title, content, kind }: Editable, index: number): Section {
  const prefix = kind === 'section' ? '' : '<!-- webapis:' + kind + ' -->\n\n';
  return { title, content: prefix + content, order: index + 1 };
}

async function fetchLanding(path: string) {
  try { return await api<LandingData>(path); }
  catch (error) { if (!(error instanceof ApiError && error.status === 404)) throw error; }
  return null;
}

function validContacts(value: string) {
  return value.trim().split('\n').filter((line) => line.trim()).every((line) => {
    const address = /^- \[[^\]]+\]\(([^)\s]+)\)(?:\s+—\s+.+)?\s*$/.exec(line.trim())?.[1];
    try {
      const url = new URL(address ?? '');
      return (url.protocol === 'https:' && !url.username && !url.password)
        || (url.protocol === 'mailto:' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(url.pathname) && !url.search && !url.hash);
    } catch { return false; }
  });
}

export function SiteContent({ blog, tab }: { blog: Blog; tab: 'profile' | 'sections' }) {
  const editingProfile = tab === 'profile';
  const [headline, setHeadline] = useState(blog.name.length >= 5 ? blog.name : '');
  const [summary, setSummary] = useState('');
  const [sections, setSections] = useState<Editable[]>([]);
  const [base, setBase] = useState<LandingData | null>(null);
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [attempt, setAttempt] = useState(0);
  const path = '/blogs/' + blog.blog_id + '/landing';
  const portfolio = sections.filter(({ kind }) => !profileKinds.includes(kind));

  useEffect(() => {
    let current = true;
    fetchLanding(path).then((value) => {
      if (!current) return;
      setBase(value);
      setHeadline(value?.headline ?? (blog.name.length >= 5 ? blog.name : ''));
      setSummary(value?.summary ?? '');
      setSections((value?.sections ?? []).slice().sort((a, b) => a.order - b.order).map(split));
      setPhase('ready');
    }).catch((reason) => {
      if (!current) return;
      setError(describe(reason));
      setPhase('error');
    });
    return () => { current = false; };
  }, [path, blog.name, attempt]);

  function retry() {
    setError('');
    setPhase('loading');
    setAttempt((value) => value + 1);
  }

  function updateSection(id: number, changes: Partial<Editable>) {
    setSections((current) => current.map((item) => item.id === id ? { ...item, ...changes } : item));
    setMessage('');
  }

  function setProfile(kind: Kind, content: string) {
    const entry = sections.find((section) => section.kind === kind);
    if (entry) updateSection(entry.id, { content });
    else setSections((current) => [...current, { id: ++nextId, title: sectionKinds[kind], content, kind }]);
    setMessage('');
  }

  function move(index: number, offset: number) {
    const left = portfolio[index];
    const right = portfolio[index + offset];
    setSections((current) => current.map((item) => item.id === left.id ? right : item.id === right.id ? left : item));
    setMessage('');
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setMessage('');
    setError('');
    if (sections.some(({ kind, content }) => ['professional', 'personal'].includes(kind) && !validContacts(content))) {
      setError('Escribe un enlace HTTPS o mailto por línea siguiendo el ejemplo de contactos.');
      return;
    }
    const nonempty = sections.filter(({ kind, content }) => !profileKinds.includes(kind) || content.trim());
    if (nonempty.length > 30) {
      setError('El CMS admite 30 secciones. Quita una antes de añadir otra.');
      return;
    }
    setBusy(true);
    try {
      const latest = await fetchLanding(path);
      if (latest?.updated_at !== base?.updated_at || Boolean(latest) !== Boolean(base)) {
        throw new Error('El contenido cambió en otra vista. Copia tus cambios y recarga antes de guardar.');
      }
      const saved = await api<LandingData>(path, json('PUT', { headline, summary: summary || null, sections: nonempty.map(toSection) }));
      setBase(saved);
      setSections(saved.sections.map(split));
      invalidateBuild(blog.blog_id);
      setMessage(editingProfile ? 'Perfil guardado. Genera el sitio para ver los cambios.' : 'Secciones guardadas. Genera el sitio para ver los cambios.');
    } catch (reason) { setError(describe(reason)); }
    finally { setBusy(false); }
  }

  return <>
    <PageHeader title={editingProfile ? 'Perfil' : 'Secciones'}
      description={editingProfile ? 'Edita cómo te presentas y cómo pueden contactarte.' : 'Organiza el contenido que alimenta el inicio y el portafolio.'} />
    <Feedback error={error} message={message} />
    {phase === 'loading' && <p role="status">Cargando el contenido…</p>}
    {phase === 'error' && <button type="button" className="secondary" onClick={retry}>Reintentar</button>}
    {phase === 'ready' && <form className="stack landing-form" onSubmit={save}>
      {editingProfile ? <>
        <section className="card stack">
          <h2>Presentación</h2>
          <label>Nombre público<input required minLength={5} maxLength={120} value={headline}
            onChange={(event) => { setHeadline(event.target.value); setMessage(''); }} /></label>
          <label>Presentación breve<textarea maxLength={300} rows={3} value={summary}
            onChange={(event) => { setSummary(event.target.value); setMessage(''); }} /></label>
        </section>
        <section className="card stack">
          <h2>Biografía y formación</h2>
          {(['about', 'education'] as const).map((kind) => <label key={kind}>{sectionKinds[kind]}
            <textarea rows={5} maxLength={19960} value={sections.find((item) => item.kind === kind)?.content ?? ''}
              onChange={(event) => setProfile(kind, event.target.value)} />
          </label>)}
        </section>
        <section className="card stack">
          <h2>Contacto y redes</h2>
          <p className="muted">Escribe un enlace por línea. Ejemplo: <code>- [Correo](mailto:nombre@ejemplo.com) — Descripción</code></p>
          {(['contact', 'professional', 'personal'] as const).map((kind) => <label key={kind}>{sectionKinds[kind]}
            <textarea rows={kind === 'contact' ? 3 : 5} maxLength={19960}
              value={sections.find((item) => item.kind === kind)?.content ?? ''}
              onChange={(event) => setProfile(kind, event.target.value)} />
          </label>)}
        </section>
      </> : <>
        {!base && <label>Nombre público<input required minLength={5} maxLength={120} value={headline}
          onChange={(event) => setHeadline(event.target.value)} /></label>}
        {portfolio.map((section, index) => <fieldset className="card stack" key={section.id}>
          <legend>{section.title || 'Sección nueva'}</legend>
          <label>Tipo de sección<select value={section.kind} onChange={(event) => updateSection(section.id, { kind: event.target.value as Kind })}>
            {portfolioKinds.map((kind) => <option key={kind} value={kind}>{sectionKinds[kind]}</option>)}
          </select></label>
          <label>Título de sección<input required maxLength={150} value={section.title}
            onChange={(event) => updateSection(section.id, { title: event.target.value })} /></label>
          <label>Contenido de sección <span className="muted">Markdown · usa `###` para subtítulos</span>
            <textarea required maxLength={19960} rows={6} value={section.content}
              onChange={(event) => updateSection(section.id, { content: event.target.value })} />
          </label>
          <div className="actions">
            <button type="button" className="secondary" disabled={index === 0} onClick={() => move(index, -1)}>Antes</button>
            <button type="button" className="secondary" disabled={index === portfolio.length - 1} onClick={() => move(index, 1)}>Después</button>
            <button type="button" className="text-button danger-text" onClick={() => {
              if (window.confirm('¿Quitar esta sección al guardar?')) setSections((items) => items.filter(({ id }) => id !== section.id));
            }}>Quitar sección</button>
          </div>
        </fieldset>)}
        {portfolio.length === 0 && <p className="muted">Añade una sección para empezar a construir tu portafolio.</p>}
      </>}
      <div className="actions">
        {!editingProfile && <button type="button" className="secondary" disabled={sections.length >= 30}
          onClick={() => setSections((items) => [...items, { id: ++nextId, title: '', content: '', kind: 'section' }])}>Añadir sección</button>}
        <button type="submit" disabled={busy}>{busy ? 'Guardando…' : editingProfile ? 'Guardar perfil' : 'Guardar secciones'}</button>
      </div>
    </form>}
  </>;
}
