import { useState } from 'react';
import type { FormEvent } from 'react';
import { api, describe, invalidateBuild, json } from './api';
import type { Blog } from './api';
import { Feedback, PageHeader } from './ui';

export function BlogSettings({ blog, onChange, view }: { blog: Blog; onChange: (blog: Blog) => void; view: 'metadata' | 'portrait' }) {
  const [name, setName] = useState(blog.name);
  const [description, setDescription] = useState(blog.description ?? '');
  const [alt, setAlt] = useState(blog.portrait_alt ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const resource = '/blogs/' + blog.blog_id;

  async function perform(operation: string, action: () => Promise<void>) {
    setBusy(operation);
    setError('');
    setMessage('');
    try {
      await action();
      invalidateBuild(blog.blog_id);
    } catch (ex) { setError(describe(ex)); }
    finally { setBusy(''); }
  }

  function saveBlog(event: FormEvent) {
    event.preventDefault();
    void perform('blog', async () => {
      const saved = await api<Blog>(resource, json('PUT', { name, description: description || null }));
      onChange(saved);
      setName(saved.name);
      setDescription(saved.description ?? '');
      setMessage('Configuración del blog guardada.');
    });
  }

  function savePortrait(event: FormEvent) {
    event.preventDefault();
    if (!file) return;
    void perform('portrait', async () => {
      const result = await api<{ alt: string }>(resource + '/portrait?alt=' + encodeURIComponent(alt), {
        method: 'PUT', body: file, headers: { 'Content-Type': file.type },
      });
      setFile(null);
      setAlt(result.alt);
      setRevision((value) => value + 1);
      onChange({ ...blog, portrait_alt: result.alt });
      setMessage('Fotografía de perfil guardada.');
    });
  }

  function removePortrait() {
    if (!window.confirm('¿Quitar la fotografía de este blog?')) return;
    void perform('portrait', async () => {
      await api(resource + '/portrait', { method: 'DELETE' });
      setAlt('');
      setFile(null);
      setRevision((value) => value + 1);
      onChange({ ...blog, portrait_alt: null });
      setMessage('Fotografía de perfil retirada.');
    });
  }

  return <>
    {view === 'metadata' && <PageHeader title="Datos del blog" description="Define el título y la descripción del sitio."
      action={<a className="button secondary" href="#/blogs">Mis blogs</a>} />}
    <Feedback error={error} message={message} />
    <div className="landing-form">
      {view === 'metadata' && <form className="card stack" onSubmit={saveBlog}>
        <label>Nombre<input value={name} required minLength={3} maxLength={100} onChange={(e) => setName(e.target.value)} /></label>
        <label>Descripción <span className="muted">(opcional)</span>
          <textarea value={description} rows={4} maxLength={300} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <button type="submit" disabled={Boolean(busy)}>{busy === 'blog' ? 'Guardando…' : 'Guardar configuración'}</button>
      </form>}
      {view === 'portrait' && <form className="card stack" onSubmit={savePortrait}>
        <h2>Fotografía de perfil</h2>
        {blog.portrait_alt && <img className="cover portrait-preview"
          src={'/api/v1' + resource + '/portrait?v=' + revision} alt={blog.portrait_alt} />}
        <label>{blog.portrait_alt ? 'Reemplazar fotografía' : 'Archivo de fotografía'}
          <input key={revision} type="file" accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              setError('');
              const selected = e.target.files?.[0] ?? null;
              if (selected && selected.size > 4 * 1024 * 1024) {
                e.target.value = '';
                setFile(null);
                setError('Selecciona una imagen de hasta 4 MB.');
                return;
              }
              setFile(selected);
            }} />
        </label>
        <label>Texto alternativo<input required maxLength={180} value={alt} onChange={(e) => setAlt(e.target.value)} /></label>
        <p className="muted">JPEG, PNG o WebP · máximo 4 MB</p>
        <button type="submit" className="secondary" disabled={Boolean(busy) || !file || !alt.trim()}>Guardar fotografía</button>
        {blog.portrait_alt && <button type="button" className="text-button" disabled={Boolean(busy)} onClick={removePortrait}>
          Quitar fotografía
        </button>}
      </form>}
    </div>
  </>;
}
