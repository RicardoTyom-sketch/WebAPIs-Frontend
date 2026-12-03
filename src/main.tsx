import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { ApiError, api, describe, json, setSession } from './api';
import type { Blog, Session } from './api';
import { EntryEditor } from './EntryEditor';
import { Entries, LandingEditor, MetricsView, PublicationView } from './views';
import { Feedback } from './ui';
import './styles.css';

type Route = { kind: 'entries' | 'new' | 'edit' | 'landing' | 'publication' | 'metrics'; id?: number };

function readRoute(): Route {
  const path = location.hash.slice(1);
  const match = /^\/entradas\/(\d+)$/.exec(path);
  if (match) return { kind: 'edit', id: Number(match[1]) };
  if (path === '/entradas/nueva') return { kind: 'new' };
  if (path === '/landing') return { kind: 'landing' };
  if (path === '/publicacion') return { kind: 'publication' };
  if (path === '/metricas') return { kind: 'metrics' };
  return { kind: 'entries' };
}

function SignIn({ accept }: { accept: (session: Session) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setBusy(true);
    const form = new FormData(event.currentTarget);
    try {
      accept(await api<Session>('/auth/login', json('POST', {
        username: form.get('username'), password: form.get('password'),
      })));
    } catch (ex) { setError(describe(ex)); }
    finally { setBusy(false); }
  }
  return <main className="signin">
    <div className="signin-field">
      <form className="signin-form" onSubmit={submit}>
        <div className="logo" aria-hidden="true">/</div>
        <h1>Panel editorial</h1>
        <p>Inicia sesión para administrar tu blog.</p>
        <Feedback error={error} />
        <label>Usuario<input name="username" autoComplete="username" autoFocus required /></label>
        <label>Contraseña<input name="password" type="password" autoComplete="current-password" required /></label>
        <button type="submit" disabled={busy}>{busy ? 'Iniciando…' : 'Iniciar sesión'}</button>
      </form>
    </div>
    <div className="signin-art" aria-hidden="true"><div className="signin-grid" /></div>
  </main>;
}

function Setup({ onCreate }: { onCreate: (blog: Blog) => void }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      onCreate(await api<Blog>('/blogs', json('POST', {
        name: data.get('name'), description: data.get('description') || null,
      })));
    } catch (ex) { setError(describe(ex)); }
    finally { setBusy(false); }
  }
  return <form className="card stack setup" onSubmit={submit}>
    <div><h1>Crea tu blog</h1><p>El nombre aparecerá en el panel y en el sitio.</p></div>
    <Feedback error={error} />
    <label>Nombre<input name="name" required minLength={3} maxLength={100} autoFocus /></label>
    <label>Descripción <span className="muted">(opcional)</span><textarea name="description" maxLength={300} rows={3} /></label>
    <button type="submit" disabled={busy}>{busy ? 'Creando…' : 'Crear blog'}</button>
  </form>;
}

const links = [
  { title: 'Entradas', href: '#/entradas', matches: ['entries', 'new', 'edit'], mark: 'lines' },
  { title: 'Landing', href: '#/landing', matches: ['landing'], mark: 'panel' },
  { title: 'Publicación', href: '#/publicacion', matches: ['publication'], mark: 'publish' },
  { title: 'Analíticas', href: '#/metricas', matches: ['metrics'], mark: 'chart' },
];

function Workspace({ session, close }: { session: Session; close: () => void }) {
  const [route, setRoute] = useState(readRoute);
  const [blogs, setBlogs] = useState<Blog[] | null>(null);
  const [blogId, setBlogId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [logoutBusy, setLogoutBusy] = useState(false);

  function loadBlogs() {
    setError('');
    api<Blog[]>('/blogs').then((list) => {
      setBlogs(list);
      setBlogId((previous) => list.find((item) => item.blog_id === previous)?.blog_id ?? list[0]?.blog_id ?? null);
    }).catch((ex: unknown) => setError(describe(ex)));
  }

  useEffect(loadBlogs, []);
  useEffect(() => {
    const update = () => setRoute(readRoute());
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);

  async function logout() {
    setLogoutBusy(true);
    setError('');
    try {
      await api('/auth/logout', { method: 'POST' });
      close();
    } catch (ex) { setError(describe(ex)); }
    finally { setLogoutBusy(false); }
  }

  const activeBlog = blogs?.find((item) => item.blog_id === blogId);
  return <div className="workspace">
    <a className="skip" href="#panel-content" onClick={(event) => {
      event.preventDefault();
      document.getElementById('panel-content')?.focus();
    }}>Saltar al contenido</a>
    <aside className="sidebar">
      <a className="sidebar-brand" href="#/entradas"><span className="logo" aria-hidden="true">/</span><span>Bitácora</span></a>
      {activeBlog && <div className="blog-context">
        {blogs!.length > 1
          ? <select aria-label="Blog activo" value={blogId ?? ''} onChange={(e) => setBlogId(Number(e.target.value))}>
            {blogs!.map((item) => <option key={item.blog_id} value={item.blog_id}>{item.name}</option>)}
          </select>
          : <span>{activeBlog.name}</span>}
      </div>}
      <nav aria-label="Panel editorial">
        {activeBlog && links.map((link) => <a key={link.href} href={link.href}
          aria-current={link.matches.includes(route.kind) ? 'page' : undefined}>
          <span className={'nav-mark ' + link.mark} aria-hidden="true" />{link.title}
        </a>)}
      </nav>
      <div className="account">
        <span className="avatar" aria-hidden="true">{session.username.slice(0, 1).toUpperCase()}</span>
        <div><strong>{session.username}</strong><button className="text-button" disabled={logoutBusy} onClick={logout}>Cerrar sesión</button></div>
      </div>
    </aside>
    <main id="panel-content" className="workspace-main" tabIndex={-1}>
      <Feedback error={error} />
      {!blogs && (error ? <button className="secondary" onClick={loadBlogs}>Reintentar</button> : <p role="status">Cargando el panel…</p>)}
      {blogs?.length === 0 && <Setup onCreate={(newBlog) => { setBlogs([newBlog]); setBlogId(newBlog.blog_id); }} />}
      {activeBlog && <>
        {route.kind === 'entries' && <Entries key={activeBlog.blog_id} blog={activeBlog} />}
        {(route.kind === 'new' || route.kind === 'edit') && <EntryEditor key={activeBlog.blog_id + '/' + (route.id ?? 'new')}
          blogId={activeBlog.blog_id} id={route.id} />}
        {route.kind === 'landing' && <LandingEditor blogIds={blogs!.map((item) => item.blog_id)} />}
        {route.kind === 'publication' && <PublicationView key={activeBlog.blog_id} blogId={activeBlog.blog_id} />}
        {route.kind === 'metrics' && <MetricsView key={activeBlog.blog_id} blogId={activeBlog.blog_id} />}
      </>}
    </main>
  </div>;
}

function App() {
  const [session, update] = useState<Session | null | undefined>(undefined);
  const [bootError, setBootError] = useState('');
  function accept(value: Session | null) { setSession(value); update(value); }

  function restore() {
    setBootError('');
    api<Session>('/auth/session').then(accept).catch((ex: unknown) => {
      if (ex instanceof ApiError && ex.status === 401) accept(null);
      else setBootError(describe(ex));
    });
  }

  useEffect(() => {
    restore();
    const expire = () => accept(null);
    window.addEventListener('webapis-session-ended', expire);
    return () => window.removeEventListener('webapis-session-ended', expire);
  }, []);

  if (session === undefined) return <main className="boot">
    {bootError ? <><Feedback error={bootError} /><button onClick={restore}>Reintentar</button></>
      : <p role="status">Comprobando sesión…</p>}
  </main>;
  return session ? <Workspace session={session} close={() => accept(null)} /> : <SignIn accept={accept} />;
}

createRoot(document.getElementById('root')!).render(<App />);
