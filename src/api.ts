export type Status = 'BORRADOR' | 'LISTO';
export type Session = { username: string; csrf_token: string };
export type Blog = { blog_id: number; name: string; description: string | null; portrait_alt: string | null };
export type PostInput = { title: string; slug: string; content: string };
export type PostSummary = Omit<PostInput, 'content'> & { post_id: number; status: Status; updated_at: string };
export type Post = PostInput & PostSummary & { blog_id: number; cover_alt: string | null };
export type Section = { title: string; content: string; order: number };
export type LandingData = { headline: string; summary: string | null; sections: Section[]; updated_at?: string };
export type Build = { build_id: string; built_at: string; preview_url: string; stale?: boolean };
export type Publication = {
  build_id: string;
  status: 'PENDING' | 'READY' | 'ERROR';
  public_url: string | null;
  published_at: string | null;
};
export type Counts = { views_total: number; unique_visitors: number };
let csrf = '';

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function setSession(session: Session | null) {
  csrf = session?.csrf_token ?? '';
}

function validationMessage(details: unknown): string {
  if (typeof details === 'string') return details;
  if (!Array.isArray(details)) return 'No pudimos completar la solicitud. Inténtalo de nuevo.';
  const messages: string[] = [];
  for (const issue of details) {
    const field = Array.isArray(issue?.loc) ? issue.loc.at(-1) : undefined;
    const friendly: Record<string, string> = {
      title: 'Escribe un título de 5 a 150 caracteres.',
      slug: 'Usa solo minúsculas, números y guiones para el enlace.',
      content: 'Agrega contenido válido.',
      headline: 'Escribe un titular de 5 a 120 caracteres.',
      name: 'Escribe un nombre de 3 a 100 caracteres.',
      sections: 'Revisa que la landing tenga al menos una sección válida.',
      date_from: 'Revisa la fecha inicial.',
      date_to: 'Revisa la fecha final.',
    };
    messages.push(friendly[field] ?? 'Revisa los campos y vuelve a intentar.');
  }
  return [...new Set(messages)].join(' ');
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  const method = options.method ?? 'GET';
  if (method !== 'GET' && csrf) headers.set('X-CSRF-Token', csrf);
  let response: Response;
  try {
    response = await fetch('/api/v1' + path, { ...options, headers, credentials: 'same-origin' });
  } catch {
    throw new ApiError(0, 'No pudimos conectar con el CMS. Inténtalo de nuevo.');
  }
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => null);
  if (response.status === 401 && path !== '/auth/login' && path !== '/auth/session') {
    window.dispatchEvent(new Event('webapis-session-ended'));
  }
  if (!response.ok) throw new ApiError(response.status, validationMessage(body?.detail));
  if (body == null) throw new ApiError(502, 'El CMS devolvió una respuesta inválida.');
  return body as T;
}

export const json = (method: string, data: unknown): RequestInit => ({
  method, body: JSON.stringify(data), headers: { 'Content-Type': 'application/json' },
});

export const describe = (error: unknown) => error instanceof Error ? error.message : 'Ocurrió un error inesperado.';
export const formatDate = (value: string) => new Intl.DateTimeFormat('es-MX', {
  day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
}).format(new Date(value));

export function savedBuild(blogId: number): Build | null {
  try {
    const build = JSON.parse(sessionStorage.getItem('webapis-build:' + blogId) ?? 'null') as Build | null;
    return build && /^build-[0-9a-f]{8}$/.test(build.build_id) ? build : null;
  } catch {
    return null;
  }
}

export function saveBuild(blogId: number, build: Build) {
  try {
    sessionStorage.setItem('webapis-build:' + blogId, JSON.stringify(build));
  } catch {
    // El panel sigue funcionando cuando el almacenamiento está bloqueado.
  }
}

export function invalidateBuild(blogId: number) {
  const build = savedBuild(blogId);
  if (build) saveBuild(blogId, { ...build, stale: true });
}
