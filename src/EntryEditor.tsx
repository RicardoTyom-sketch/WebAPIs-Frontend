import { useEffect, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { api, describe, formatDate, invalidateBuild, json } from './api';
import type { Post, PostInput, PostSummary, Status } from './api';
import { Feedback, PageHeader } from './ui';

const blank: PostInput = { title: '', slug: '', content: '' };
const fields = ({ title, slug, content }: PostInput): PostInput => ({ title, slug, content });
const slugFor = (title: string) => title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9]+/g, '-').slice(0, 100).replace(/^-|-$/g, '');

function localDraft(key: string): PostInput | null {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null');
    return value && typeof value.title === 'string' && typeof value.slug === 'string'
      && typeof value.content === 'string' ? fields(value) : null;
  } catch { return null; }
}

function removeDraft(key: string) {
  try { localStorage.removeItem(key); } catch { /* Recuperación local no disponible. */ }
}

export function EntryEditor({ blogId, id }: { blogId: number; id?: number }) {
  const draftKey = 'webapis-draft:' + blogId + ':' + (id ?? 'new');
  const [draft, setDraft] = useState<PostInput>(blank);
  const [post, setPost] = useState<Post | null>(null);
  const [loading, setLoading] = useState(Boolean(id));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [recovered, setRecovered] = useState(false);
  const [backup, setBackup] = useState(false);
  const [slugTouched, setSlugTouched] = useState(Boolean(id));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [alt, setAlt] = useState('');
  const [coverVersion, setCoverVersion] = useState(0);

  function load() {
    setError('');
    const saved = localDraft(draftKey);
    if (!id) {
      if (saved) { setDraft(saved); setRecovered(true); setSlugTouched(Boolean(saved.slug)); }
      return;
    }
    setLoading(true);
    api<Post>('/posts/' + id).then((result) => {
      if (result.blog_id !== blogId) throw new Error('Esta entrada pertenece a otro blog.');
      setPost(result);
      setAlt(result.cover_alt ?? '');
      setDraft(saved || fields(result));
      setRecovered(Boolean(saved));
    }).catch((ex: unknown) => setError(describe(ex))).finally(() => setLoading(false));
  }

  useEffect(load, [blogId, id]);

  const dirty = JSON.stringify(draft) !== JSON.stringify(post ? fields(post) : blank);
  function edit(values: PostInput) {
    setDraft(values);
    setMessage('');
    try {
      localStorage.setItem(draftKey, JSON.stringify(values));
      setBackup(true);
    } catch { setBackup(false); }
  }

  async function saveDraft(): Promise<number> {
    if (post) {
      if (dirty) {
        const result = await api<PostSummary>('/posts/' + post.post_id, json('PUT', draft));
        setPost({ ...post, ...draft, ...result });
        if (post.status === 'LISTO') invalidateBuild(blogId);
      }
      removeDraft(draftKey);
      setBackup(false);
      setRecovered(false);
      return post.post_id;
    }
    const result = await api<{ post_id: number }>('/blogs/' + blogId + '/posts', json('POST', draft));
    removeDraft(draftKey);
    return result.post_id;
  }

  async function act(task: () => Promise<void>) {
    setError('');
    setMessage('');
    setBusy(true);
    try { await task(); }
    catch (ex) { setError(describe(ex)); }
    finally { setBusy(false); }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void act(async () => {
      const savedId = await saveDraft();
      if (!post) location.hash = '#/entradas/' + savedId;
      else setMessage('Cambios guardados en el CMS.');
    });
  }

  function changeStatus() {
    if (!post) return;
    void act(async () => {
      if (dirty) await saveDraft();
      const operation = post.status === 'LISTO' ? 'back-to-draft' : 'mark-ready';
      const updated = await api<{ status: Status; updated_at: string }>(
        '/posts/' + post.post_id + '/' + operation, { method: 'POST' },
      );
      setPost((current) => current && { ...current, ...updated });
      invalidateBuild(blogId);
      setMessage(updated.status === 'LISTO'
        ? 'La entrada se incluirá en la próxima generación.'
        : 'La entrada quedará fuera de la próxima generación.');
    });
  }

  function selectFile(event: ChangeEvent<HTMLInputElement>) {
    setError('');
    const next = event.target.files?.[0] ?? null;
    if (next && next.size > 4 * 1024 * 1024) {
      event.target.value = '';
      setFile(null);
      setError('Selecciona una imagen de hasta 4 MB.');
      return;
    }
    setFile(next);
  }

  function saveCover(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!post || !file) return;
    void act(async () => {
      const cover = await api<{ alt: string }>('/posts/' + post.post_id + '/cover?alt=' + encodeURIComponent(alt), {
        method: 'PUT', body: file, headers: { 'Content-Type': file.type },
      });
      setPost({ ...post, cover_alt: cover.alt });
      setFile(null);
      setCoverVersion((value) => value + 1);
      if (post.status === 'LISTO') invalidateBuild(blogId);
      setMessage('Portada guardada.');
    });
  }

  function deleteCover() {
    if (!post || !window.confirm('¿Quitar la portada de esta publicación?')) return;
    void act(async () => {
      await api('/posts/' + post.post_id + '/cover', { method: 'DELETE' });
      setPost({ ...post, cover_alt: null });
      setAlt('');
      if (post.status === 'LISTO') invalidateBuild(blogId);
      setMessage('Portada retirada.');
    });
  }

  function deletePost() {
    if (!post) return;
    void act(async () => {
      await api('/posts/' + post.post_id, { method: 'DELETE' });
      removeDraft(draftKey);
      if (post.status === 'LISTO') invalidateBuild(blogId);
      location.hash = '#/entradas';
    });
  }

  return <>
    <a className="back-link" href="#/entradas">Volver a entradas</a>
    <PageHeader title={id ? 'Editar entrada' : 'Nueva entrada'}
      action={post && <span className={'badge ' + (post.status === 'LISTO' ? 'ready' : '')}>
        {post.status === 'LISTO' ? 'Lista para generar' : 'Borrador'}
      </span>} />
    <Feedback error={error} message={message} />
    {loading ? <p role="status">Cargando la entrada…</p>
      : id && !post ? <button className="secondary" onClick={load}>Reintentar</button>
      : <div className="editor-grid">
        <form className="card stack" onSubmit={submit}>
          {recovered && <p className="message info" role="status">
            Se recuperó una copia local.{' '}
            <button type="button" className="text-button" onClick={() => {
              removeDraft(draftKey); setDraft(post ? fields(post) : blank); setRecovered(false); setBackup(false);
            }}>Descartar copia</button>
          </p>}
          <label>Título<input id="post-title" required minLength={5} maxLength={150} value={draft.title}
            placeholder="Título de tu entrada"
            onChange={(e) => edit({ ...draft, title: e.target.value, slug: slugTouched ? draft.slug : slugFor(e.target.value) })} /></label>
          <label>Enlace de la entrada
            <span className="input-prefix"><span aria-hidden="true">/blog/</span>
              <input id="post-slug" aria-label="Slug" required maxLength={100} pattern="[a-z0-9]+(-[a-z0-9]+)*"
                value={draft.slug} onChange={(e) => { setSlugTouched(true); edit({ ...draft, slug: e.target.value }); }} />
            </span>
          </label>
          <label>Contenido <span className="muted">Markdown</span>
            <textarea id="post-body" className="writing" required maxLength={200000} rows={15}
              placeholder="Escribe tu entrada…" value={draft.content}
              onChange={(e) => edit({ ...draft, content: e.target.value })} />
          </label>
          <div className="form-footer">
            <span className="muted" role="status">
              {backup && dirty ? 'Copia guardada en este navegador'
                : post ? 'Guardado en CMS · ' + formatDate(post.updated_at) : 'Los borradores quedan en el panel'}
            </span>
            <button type="submit" disabled={busy || (!!post && !dirty)}>
              {busy ? 'Guardando…' : post ? 'Guardar cambios' : 'Guardar borrador'}
            </button>
          </div>
        </form>
        <div className="stack">
          <section className="card stack">
            <h2>Publicación</h2>
            <p className="muted">{post?.status === 'LISTO'
              ? 'La entrada entrará al siguiente sitio que generes.'
              : 'Marca la entrada como lista después de revisar el contenido.'}</p>
            {post && <button type="button" className="secondary" disabled={busy} onClick={changeStatus}>
              {post.status === 'LISTO' ? 'Volver a borrador' : 'Marcar como lista'}
            </button>}
          </section>
          <form className="card stack" onSubmit={saveCover}>
            <h2>Imagen de portada</h2>
            {post ? <>
              {post.cover_alt && <img className="cover" src={'/api/v1/posts/' + post.post_id + '/cover?v=' + coverVersion}
                alt={post.cover_alt} />}
              <label>Archivo<input key={coverVersion} type="file" accept="image/jpeg,image/png,image/webp" onChange={selectFile} /></label>
              <label>Texto alternativo<input value={alt} onChange={(e) => setAlt(e.target.value)} maxLength={180} required /></label>
              <p className="muted">JPEG, PNG o WebP · máximo 4 MB</p>
              <button type="submit" className="secondary" disabled={busy || !file || !alt.trim()}>Guardar portada</button>
              {post.cover_alt && <button type="button" className="text-button" disabled={busy} onClick={deleteCover}>Quitar portada</button>}
            </> : <p className="muted">Guarda el borrador para añadir una portada.</p>}
          </form>
          {post && <section className="card stack">
            {confirmDelete ? <>
              <p>¿Eliminar «{post.title}»? Se retirará del sitio cuando publiques otra versión.</p>
              <div className="actions">
                <button className="danger" disabled={busy} onClick={deletePost}>Confirmar eliminación</button>
                <button className="secondary" onClick={() => setConfirmDelete(false)}>Cancelar</button>
              </div>
            </> : <button className="text-button danger-text" disabled={busy} onClick={() => setConfirmDelete(true)}>Eliminar entrada</button>}
          </section>}
        </div>
      </div>}
  </>;
}
