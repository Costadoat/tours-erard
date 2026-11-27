import { useEffect, useState } from 'react';
import api from '../api/client';

// Cache des images déjà chargées (URL objet) pour la session
const cache = new Map();

/** <img> dont la source est récupérée avec le jeton d'authentification. */
export default function AuthImage({ src, alt, ...props }) {
  const [url, setUrl] = useState(cache.get(src) || null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (cache.has(src)) { setUrl(cache.get(src)); return; }
    let alive = true;
    api.get(src, { responseType: 'blob' })
      .then(res => {
        const u = URL.createObjectURL(res.data);
        cache.set(src, u);
        if (alive) setUrl(u);
      })
      .catch(() => alive && setFailed(true));
    return () => { alive = false; };
  }, [src]);

  if (failed) return <span className="auth-image-error" title={alt}>🖼️</span>;
  if (!url) return <span className="auth-image-loading" />;
  return <img src={url} alt={alt} {...props} />;
}
