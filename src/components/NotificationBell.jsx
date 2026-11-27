import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../api/client';

const POLL_MS = 60000;

function ilYa(str) {
  const d = new Date(str.replace(' ', 'T'));
  const s = Math.floor((Date.now() - d.getTime()) / 1000);
  if (s < 60) return "à l'instant";
  if (s < 3600) return `il y a ${Math.floor(s / 60)} min`;
  if (s < 86400) return `il y a ${Math.floor(s / 3600)} h`;
  if (s < 7 * 86400) return `il y a ${Math.floor(s / 86400)} j`;
  return d.toLocaleDateString('fr-FR');
}

/** Cloche de notifications (activité des projets de travaux). */
export default function NotificationBell() {
  const navigate = useNavigate();
  const ref = useRef();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState({ non_lues: 0, items: [] });

  const load = () => api.get('/notifications').then(r => setData(r.data)).catch(() => {});

  useEffect(() => {
    load();
    const timer = setInterval(() => document.visibilityState === 'visible' && load(), POLL_MS);
    const onRefresh = () => load();
    window.addEventListener('notifications:refresh', onRefresh);
    return () => { clearInterval(timer); window.removeEventListener('notifications:refresh', onRefresh); };
  }, []);

  useEffect(() => {
    if (!open) return;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const openItem = async (n) => {
    setOpen(false);
    if (!n.lu) await api.patch(`/notifications/${n.id}/lu`).catch(() => {});
    load();
    if (n.lien) navigate(n.lien);
  };

  const toutLu = async () => {
    await api.patch('/notifications/tout-lu').catch(() => {});
    load();
  };

  return (
    <div className="notif-bell" ref={ref}>
      <button className="notif-bell-btn" onClick={() => setOpen(!open)} aria-label={`Notifications (${data.non_lues} non lues)`}>
        🔔{data.non_lues > 0 && <span className="notif-bell-count">{data.non_lues > 99 ? '99+' : data.non_lues}</span>}
      </button>
      {open && (
        <div className="notif-dropdown">
          <div className="notif-dropdown-header">
            <strong>Notifications</strong>
            {data.non_lues > 0 && <button className="link-btn" onClick={toutLu}>Tout marquer comme lu</button>}
          </div>
          {data.items.length === 0 ? (
            <p className="notif-empty">Aucune notification.</p>
          ) : (
            <ul>
              {data.items.map(n => (
                <li key={n.id}>
                  <button className={`notif-item ${n.lu ? '' : 'notif-item--unread'}`} onClick={() => openItem(n)}>
                    {n.travaux_titre && <span className="notif-item-titre">{n.travaux_titre}</span>}
                    <span className="notif-item-msg">{n.message}</span>
                    <span className="notif-item-date">{ilYa(n.created_at)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
