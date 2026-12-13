import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { MailPlus, RefreshCw } from 'lucide-react';
import { api, ApiError } from '../../api/client';
import { Button } from '../../components/common/Button';
import { Card, CardContent, CardHeader } from '../../components/common/Card';

interface Invitation {
  id: string;
  email: string;
  created_at: string;
  accepted_at: string | null;
  state: 'requested' | 'sending' | 'uncertain';
  revoked: boolean;
  manageable: boolean;
  revision: number;
}

function date(iso: string) {
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function Invitations() {
  const [email, setEmail] = useState('');
  const [search, setSearch] = useState('');
  const [confirm, setConfirm] = useState<Invitation | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const list = useQuery({
    queryKey: ['admin', 'invitations'],
    queryFn: () => api.get<Invitation[]>('/invitations'),
    gcTime: 0,
    retry: false,
    refetchInterval: 30000,
  });
  const rows = list.data ?? [];
  const visible = rows.filter(row => row.email.toLowerCase().includes(search.trim().toLowerCase()));

  async function submit(row?: Invitation) {
    if (busy || list.isError) return;
    setBusy(true);
    setNotice('');
    setError('');
    try {
      if (row && !row.manageable) {
        await api.post('/invitations/verify', { id: row.id });
        setNotice('Account verified. You can now manage access. Email delivery is still unconfirmed.');
      } else if (row) {
        await api.post('/invitations/access', {
          id: row.id, revision: row.revision, revoked: !row.revoked,
        });
        setNotice(row.revoked ? 'CourseKind access restored.' : 'CourseKind access revoked.');
      } else {
        await api.post('/invitations', { email: email.trim() });
        setNotice('Setup email requested. Ask the learner to check their inbox and spam folder.');
        setEmail('');
        setSearch('');
      }
    } catch (e) {
      setError(e instanceof ApiError && e.status === 409
        ? e.message : 'Could not confirm the change. Check the list before trying again.');
    } finally {
      setConfirm(null);
      await list.refetch();
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <p className="text-sm font-medium text-indigo-700">Admin</p>
        <h1 className="mt-1 text-2xl font-bold text-gray-900">Invitations</h1>
      </div>
      <Card>
        <CardContent>
          <form onSubmit={e => { e.preventDefault(); void submit(); }}>
            <label htmlFor="invite-email" className="font-semibold text-gray-900">Learner email</label>
            <div className="mt-2 flex flex-col gap-3 sm:flex-row">
              <input id="invite-email" type="email" required maxLength={254} autoComplete="off"
                className="min-h-11 min-w-0 flex-1 rounded-xl border border-gray-300 px-3"
                placeholder="learner@example.org" value={email} disabled={busy}
                onChange={e => setEmail(e.target.value)} />
              <Button type="submit" disabled={busy || !email.trim() || !list.isSuccess}>
                <MailPlus size={18} className="mr-2" aria-hidden />Send invitation
              </Button>
            </div>
            <p className="mt-3 text-sm text-gray-600">
              New learners get CourseKind access only. Connect sends a “Reset your password” email for setup.
              Share the CourseKind address with them so they can sign in.
            </p>
          </form>
          <div role="status" className="mt-2 text-sm font-medium text-indigo-800">
            {busy ? 'Updating invitations…' : notice}
          </div>
          {error && <p role="alert" className="mt-2 text-sm text-red-800">{error}</p>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold text-gray-900">Invited learners</h2>
            <Button size="sm" variant="ghost" disabled={busy || list.isFetching}
              onClick={() => void list.refetch()}>
              <RefreshCw size={16} className="mr-2" aria-hidden />Refresh
            </Button>
          </div>
          <p className="text-sm text-gray-600">
            Only invitations sent here appear below. Accepted means the learner signed in to CourseKind.
          </p>
          {!list.isError && rows.length > 0 && (
            <input type="search" aria-label="Search invitations" placeholder="Search by email"
              className="mt-4 min-h-11 w-full rounded-xl border border-gray-300 px-3 text-sm"
              value={search} onChange={e => { setSearch(e.target.value); setConfirm(null); }} />
          )}
        </CardHeader>
        {list.isError ? <p role="alert" className="p-6">Cannot load invitations. Check admin access and refresh.</p>
          : list.isPending ? <p className="p-6">Loading invitations…</p>
          : !visible.length ? <p className="p-6 text-gray-600">{rows.length ? 'No matching invitations.' : 'No invitations yet.'}</p>
          : <ul className="divide-y divide-gray-100">
            {visible.map(row => {
              const action = row.revoked ? 'Restore' : 'Revoke';
              const pending = row.state === 'sending' ? 'Sending' : 'Pending';
              return (
                <li key={row.id} className="space-y-3 p-5 sm:px-6">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <p className="break-all font-medium text-gray-900">{row.email}</p>
                      <p className="text-sm text-gray-600">Invited {date(row.created_at)}</p>
                      {row.accepted_at && <p className="text-sm text-gray-600">First sign-in {date(row.accepted_at)}</p>}
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className={'rounded-full px-3 py-1 text-sm font-medium ' + (row.revoked ? 'bg-red-50 text-red-800' : row.accepted_at ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900')}>
                        {row.revoked ? 'Revoked' : row.accepted_at ? 'Accepted' : row.state === 'uncertain' ? 'Unconfirmed' : pending}
                      </span>
                      {!row.manageable && row.state === 'uncertain' && (
                        <Button size="sm" variant="secondary" disabled={busy}
                          onClick={() => void submit(row)}>Check setup</Button>
                      )}
                      {row.manageable && (
                        <Button size="sm" variant="secondary" disabled={busy}
                          aria-label={action + ' access for ' + row.email} onClick={() => setConfirm(row)}>
                          {action} access
                        </Button>
                      )}
                    </div>
                  </div>
                  {row.state === 'uncertain' && !row.accepted_at && <p className="text-sm text-amber-900">
                    {row.manageable ? 'Account verified. Check whether the learner received their email.'
                      : 'Check setup to verify this account without sending another email.'}
                  </p>}
                  {confirm?.id === row.id && confirm.revision === row.revision && (
                    <div className="rounded-xl bg-gray-50 p-4">
                      <p className="break-words text-sm text-gray-800">
                        {action} CourseKind access for {row.email}? {row.revoked
                          ? 'They can resume with their existing account.'
                          : 'Their next request will be blocked. Saved work and other Connect services stay intact.'}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button size="sm" variant={row.revoked ? 'primary' : 'danger'} disabled={busy}
                          onClick={() => void submit(confirm)}>Confirm {action.toLowerCase()}</Button>
                        <Button size="sm" variant="ghost" disabled={busy} onClick={() => setConfirm(null)}>Cancel</Button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>}
      </Card>
    </div>
  );
}
