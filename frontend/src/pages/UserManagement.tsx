import React, { useState, useEffect } from 'react';
import api from '../api/axios';
import { useAuth } from '../modules/auth/AuthContext';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '../components/ui/dialog';
import { Label } from '../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { toast } from 'sonner';
import { Loader2, PenLine, UserPlus } from 'lucide-react';
import { Card, CardContent } from '../components/ui/card';
import { Skeleton } from '../components/ui/skeleton';
import { Callout, PageHeader } from '../components/workspace';
import { cn } from '../lib/utils';

const UserManagement: React.FC = () => {
  const { isAdmin } = useAuth();
  const [users, setUsers] = useState<any[]>([]);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [accountStatus, setAccountStatus] = useState('');
  const officeLabel = (office: any) => (typeof office === 'string' ? office : office?.code || office?.name || '');
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    role: 'ENCODER',
    office: '',
    isActive: true,
  });

  const fetchUsers = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await api.get('/users');
      const payload = response.data?.data ?? response.data;
      if (!Array.isArray(payload)) throw new Error('Invalid user response');
      setUsers(payload);
    } catch {
      setError('User accounts are unavailable. Retry to retrieve the current records.');
      setUsers([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleOpenAdd = () => {
    setSaveError('');
    setEditingId(null);
    setFormData({
      name: '',
      email: '',
      password: '',
      role: 'ENCODER',
      office: '',
      isActive: true,
    });
    setIsModalOpen(true);
  };

  const handleEdit = (u: any) => {
    setSaveError('');
    setEditingId(u.id);
    setFormData({
      name: u.name || u.fullName || u.email?.split('@')[0] || '',
      email: u.email || '',
      password: '',
      role: u.role || 'ENCODER',
      office: officeLabel(u.office),
      isActive: u.isActive !== undefined ? Boolean(u.isActive) : true,
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setSaveError('');
    setIsSubmitting(true);
    try {
      if (editingId) {
        const payload = { ...formData };
        if (!payload.password) delete (payload as any).password;
        await api.put(`/users/${editingId}`, payload);
        toast.success('User updated successfully');
      } else {
        if (!formData.password) throw new Error('Password is required');
        await api.post('/users', formData);
        toast.success('User created successfully');
      }
      setIsModalOpen(false);
      fetchUsers();
    } catch (err: any) {
      const msg =
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        err.message ||
        'Operation failed';
      setSaveError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const visibleUsers = users.filter(
    (u) =>
      (!accountStatus || (accountStatus === 'active' ? u.isActive === true : u.isActive === false)) &&
      [u.name, u.fullName, u.email, u.role, officeLabel(u.office)].some(
        (value) => typeof value === 'string' && value.toLowerCase().includes(search.toLowerCase())
      )
  );

  const activeCount = users.filter((u) => u.isActive === true).length;

  return (
    <div className="analytics-dashboard management-page">
      <PageHeader
        title="User Administration"
        description="Manage system access and roles"
        actions={
          isAdmin ? (
            <Button
              onClick={handleOpenAdd}
              className="min-h-[42px] rounded-lg bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white font-semibold px-4"
            >
              <UserPlus className="h-4 w-4 mr-2" aria-hidden="true" />
              Add user
            </Button>
          ) : undefined
        }
      />

      <Callout variant="warning" aria-label="Account data scope">
        Office and status reflect stored assignments. They do not confirm LGU designation or institutional approval.
      </Callout>

      <Card className="border-[var(--border)] bg-white rounded-xl shadow-none">
        <CardContent className="p-5">
          <div className="management-filters">
            <label>
              Search users
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Name, email, role or office"
                className="min-h-[44px] rounded-lg border-[var(--input)] bg-white"
              />
            </label>
            <label>
              Account status
              <select
                aria-label="Account status"
                value={accountStatus}
                onChange={(e) => setAccountStatus(e.target.value)}
              >
                <option value="">All statuses</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </label>
            {(search || accountStatus) && (
              <Button
                variant="outline"
                className="min-h-[44px] rounded-lg"
                onClick={() => {
                  setSearch('');
                  setAccountStatus('');
                }}
              >
                Clear filters
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <Card className="border-[var(--border)] bg-white rounded-xl overflow-hidden shadow-none">
        <header className="px-6 py-4 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2 bg-white">
          <h2 className="text-base font-semibold text-[var(--foreground)]">System users</h2>
          <span className="text-xs font-medium text-[var(--muted-foreground)]">
            {loading
              ? 'Loading accounts…'
              : error
                ? 'Accounts unavailable'
                : `${visibleUsers.length} of ${users.length} accounts · ${activeCount} active`}
          </span>
        </header>

        <CardContent className="p-0">
          {loading ? (
            <div role="status" className="p-6 space-y-3">
              <span className="sr-only">Loading user accounts...</span>
              <Skeleton className="h-10 rounded-lg" />
              <Skeleton className="h-10 rounded-lg" />
            </div>
          ) : error ? (
            <div role="alert" className="p-5">
              <Callout
                variant="error"
                action={
                  <Button variant="outline" size="sm" onClick={fetchUsers}>
                    Retry users
                  </Button>
                }
              >
                {error}
              </Callout>
            </div>
          ) : (
            <div className="table-scroll">
              <Table aria-label="System users" className="analytics-table">
                <TableHeader>
                  <TableRow className="border-b border-[var(--border)]">
                    <TableHead className="pl-6">Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Office</TableHead>
                    <TableHead>Status</TableHead>
                    {isAdmin && <TableHead className="pr-6 text-right">Actions</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleUsers.length === 0 ? (
                    <TableRow>
                      <TableCell
                        colSpan={isAdmin ? 6 : 5}
                        className="text-center py-12 text-[var(--muted-foreground)] text-sm"
                      >
                        No users match the current selection.
                      </TableCell>
                    </TableRow>
                  ) : (
                    visibleUsers.map((u) => {
                      const roleUpper = (u.role || '').toUpperCase();
                      const officeName = officeLabel(u.office) || 'Not recorded';
                      const isActive = u.isActive === true;
                      const roleLabel =
                        roleUpper === 'SUPER_ADMIN'
                          ? 'Super Admin'
                          : roleUpper === 'ADMIN'
                            ? 'Admin'
                            : roleUpper === 'ENCODER'
                              ? 'Encoder'
                              : roleUpper === 'VIEWER'
                                ? 'Viewer'
                                : roleUpper || 'Viewer';

                      return (
                        <TableRow key={u.id} className="hover:bg-[#faf9fc] border-b border-[var(--border)] last:border-0">
                          <TableCell className="font-semibold text-[var(--foreground)] pl-6">
                            {u.name || u.fullName || u.email?.split('@')[0]}
                          </TableCell>
                          <TableCell className="text-[var(--foreground)]">{u.email}</TableCell>
                          <TableCell>
                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[var(--info-bg)] text-[var(--info-text)]">
                              {roleLabel}
                            </span>
                          </TableCell>
                          <TableCell className="text-[var(--foreground)]">{officeName}</TableCell>
                          <TableCell>
                            <span
                              className={cn(
                                'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold',
                                isActive
                                  ? 'bg-[var(--info-bg)] text-[var(--primary)]'
                                  : 'bg-[var(--muted)] text-[var(--muted-foreground)]'
                              )}
                            >
                              {u.isActive == null ? 'Not recorded' : isActive ? 'Active' : 'Inactive'}
                            </span>
                          </TableCell>
                          {isAdmin && (
                            <TableCell className="text-right pr-6">
                              <Button
                                variant="outline"
                                size="sm"
                                aria-label={'Edit user ' + (u.name || u.fullName || u.email)}
                                onClick={() => handleEdit(u)}
                                className="min-h-[36px] rounded-lg border-[var(--border)] bg-white text-[var(--foreground)] hover:bg-[var(--muted)] px-3"
                              >
                                <PenLine className="h-3.5 w-3.5 mr-1.5" aria-hidden="true" />
                                Edit
                              </Button>
                            </TableCell>
                          )}
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={isModalOpen}
        onOpenChange={(open) => {
          if (!isSubmitting) setIsModalOpen(open);
        }}
      >
        <DialogContent showCloseButton={!isSubmitting} className="portal-theme management-dialog sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="text-xl font-bold text-[var(--foreground)]">
              {editingId ? 'Edit User' : 'Add New User'}
            </DialogTitle>
            <p className="text-sm text-[var(--muted-foreground)]">
              Assign roles and office permissions to municipal staff.
            </p>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="pt-4" aria-busy={isSubmitting}>
            {saveError && (
              <Callout variant="error" role="alert" className="mb-4">
                {saveError}
              </Callout>
            )}
            {isSubmitting && (
              <p role="status" className="mb-4 text-sm text-[var(--muted-foreground)]">
                Saving changes...
              </p>
            )}
            <fieldset disabled={isSubmitting} className="space-y-5 min-w-0">
              <div className="space-y-1.5">
                <Label htmlFor="name" className="text-sm font-semibold text-[var(--foreground)]">
                  Full Name <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="name"
                  className="rounded-lg border-[var(--input)] min-h-[44px]"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. Juan De La Cruz"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="email" className="text-sm font-semibold text-[var(--foreground)]">
                  Email Address <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="email"
                  type="email"
                  className="rounded-lg border-[var(--input)] min-h-[44px]"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="juan@talibon.gov.ph"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="password" className="text-sm font-semibold text-[var(--foreground)]">
                  {editingId ? 'New Password (leave blank to keep current)' : 'Password'}
                </Label>
                <Input
                  id="password"
                  type="password"
                  className="rounded-lg border-[var(--input)] min-h-[44px]"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  required={!editingId}
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label className="text-sm font-semibold text-[var(--foreground)]">
                    System Role <span className="text-red-500">*</span>
                  </Label>
                  <Select value={formData.role} onValueChange={(val) => setFormData({ ...formData, role: val })}>
                    <SelectTrigger aria-label="Role" className="rounded-lg border-[var(--input)] min-h-[44px]">
                      <SelectValue placeholder="Select role" />
                    </SelectTrigger>
                    <SelectContent className="portal-theme rounded-xl">
                      <SelectItem value="SUPER_ADMIN">Super Admin (System-wide)</SelectItem>
                      <SelectItem value="ADMIN">Admin (Full Access)</SelectItem>
                      <SelectItem value="ENCODER">Encoder (Data Entry)</SelectItem>
                      <SelectItem value="VIEWER">Viewer (Read Only)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="office" className="text-sm font-semibold text-[var(--foreground)]">
                    Office <span className="text-red-500">*</span>
                  </Label>
                  <Input
                    id="office"
                    className="rounded-lg border-[var(--input)] min-h-[44px]"
                    value={formData.office}
                    onChange={(e) => setFormData({ ...formData, office: e.target.value })}
                    placeholder="e.g. MSWDO"
                    required
                  />
                </div>
              </div>
              {editingId && (
                <div className="flex items-center gap-3 p-3.5 bg-[var(--muted)] rounded-xl border border-[var(--border)]">
                  <input
                    type="checkbox"
                    id="isActive"
                    className="w-5 h-5 rounded border-[var(--input)] accent-[var(--primary)]"
                    checked={formData.isActive}
                    onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                  />
                  <Label htmlFor="isActive" className="text-sm font-semibold text-[var(--foreground)] cursor-pointer">
                    Account Active
                  </Label>
                  <span className="text-xs text-[var(--muted-foreground)]">
                    Deactivating will revoke all system access immediately.
                  </span>
                </div>
              )}
              <DialogFooter className="pt-4 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsModalOpen(false)}
                  className="min-h-[44px] rounded-lg"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  className="min-h-[44px] bg-[var(--primary)] hover:bg-[var(--primary-hover)] text-white rounded-lg font-semibold min-w-[130px]"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : 'Save User'}
                </Button>
              </DialogFooter>
            </fieldset>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default UserManagement;
