import { useEffect, useState } from 'react';
import { Shield, Trash2, UserPlus, X } from 'lucide-react';
import type { StaffUser, UserRole } from '../../types/exhibit';
import {
  deleteStaffUserRole,
  fetchStaffUsers,
  upsertStaffUserRole,
} from '../../lib/firebase';

interface UserRolesPanelProps {
  onClose: () => void;
}

export function UserRolesPanel({ onClose }: UserRolesPanelProps) {
  const [users, setUsers] = useState<StaffUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [uid, setUid] = useState('');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<UserRole>('contributor');
  const [message, setMessage] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      setUsers(await fetchStaffUsers());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid.trim() || !email.trim()) return;
    setMessage(null);
    await upsertStaffUserRole({
      uid: uid.trim(),
      email: email.trim(),
      displayName: displayName.trim(),
      role,
    });
    setUid('');
    setEmail('');
    setDisplayName('');
    setRole('contributor');
    setMessage('Staff role saved.');
    await load();
  };

  const handleRoleChange = async (user: StaffUser, nextRole: UserRole) => {
    await upsertStaffUserRole({ ...user, role: nextRole });
    setMessage(`Updated ${user.email} to ${nextRole}.`);
    await load();
  };

  const handleRemove = async (targetUid: string) => {
    await deleteStaffUserRole(targetUid);
    setMessage('Removed role assignment.');
    await load();
  };

  return (
    <div className="admin-modal-backdrop" role="dialog" aria-modal="true" aria-label="Staff Roles">
      <div className="admin-modal">
        <div className="admin-modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Shield size={20} color="var(--brass-bright)" />
            <h2 style={{ margin: 0, fontFamily: 'var(--font-serif)', fontSize: 20 }}>
              Staff Access & Roles (<code>users/{'{uid}'}</code>)
            </h2>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Close staff roles">
            <X size={16} />
          </button>
        </div>

        <div className="admin-modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <form onSubmit={handleAdd} className="cms-card" style={{ background: 'var(--bg-slate)' }}>
            <h3>Assign Staff Role</h3>
            <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>
              Create the user in Firebase Authentication first, then paste their UID here to assign
              their CMS permissions.
            </p>
            <div className="form-grid-2">
              <div className="field">
                <label>Firebase Auth UID *</label>
                <input
                  required
                  value={uid}
                  placeholder="e.g. aBcDeFg12345"
                  onChange={(e) => setUid(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Email *</label>
                <input
                  required
                  type="email"
                  value={email}
                  placeholder="staff@dartmouthmuseum.org"
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>
            <div className="form-grid-2">
              <div className="field">
                <label>Display Name</label>
                <input
                  value={displayName}
                  placeholder="Optional staff name"
                  onChange={(e) => setDisplayName(e.target.value)}
                />
              </div>
              <div className="field">
                <label>Role</label>
                <select value={role} onChange={(e) => setRole(e.target.value as UserRole)}>
                  <option value="contributor">Contributor (Drafts & Submit Review)</option>
                  <option value="editor">Editor (Publish, Archive & Delete)</option>
                  <option value="admin">Admin (Full Access & Manage Roles)</option>
                </select>
              </div>
            </div>
            <div>
              <button type="submit" className="btn btn-primary">
                <UserPlus size={15} /> Save Staff Role
              </button>
            </div>
          </form>

          {message ? <div className="alert-box success">{message}</div> : null}

          {loading ? (
            <p style={{ color: 'var(--text-muted)' }}>Loading staff directory…</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {users.map((u) => (
                <div
                  key={u.uid}
                  style={{
                    background: 'var(--bg-slate)',
                    border: '1px solid var(--border-muted)',
                    borderRadius: 10,
                    padding: 12,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700 }}>{u.displayName || u.email}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {u.email} · UID: <code>{u.uid}</code>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <select
                      aria-label={`Role for ${u.email}`}
                      value={u.role}
                      onChange={(e) => handleRoleChange(u, e.target.value as UserRole)}
                      style={{
                        background: 'var(--surface-2)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-subtle)',
                        borderRadius: 6,
                        padding: '6px 8px',
                      }}
                    >
                      <option value="contributor">contributor</option>
                      <option value="editor">editor</option>
                      <option value="admin">admin</option>
                    </select>
                    <button
                      type="button"
                      className="btn btn-sm btn-danger"
                      onClick={() => handleRemove(u.uid)}
                      aria-label={`Remove ${u.email}`}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
