import type { ReactNode } from 'react';

export function Feedback({ error, message }: { error?: string; message?: string }) {
  return <>
    {error && <p className="message error" role="alert">{error}</p>}
    {message && <p className="message success" role="status">{message}</p>}
  </>;
}

export function PageHeader({ title, description, action }: {
  title: string; description?: string; action?: ReactNode;
}) {
  return <header className="page-heading">
    <div><h1>{title}</h1>{description && <p>{description}</p>}</div>
    {action}
  </header>;
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return <div className="empty">
    <div className="empty-icon" aria-hidden="true"><span /></div>
    <h2>{title}</h2>{children && <p>{children}</p>}{action}
  </div>;
}
