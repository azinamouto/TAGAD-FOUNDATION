import { useQuickAdd } from '../components/layout/QuickAdd';
import React, { useState, useEffect } from 'react';
import api from '../api/axios';
import { useAuth } from '../modules/auth/AuthContext';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { cn } from '../lib/utils';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog';
import { Label } from '../components/ui/label';
import { toast } from 'sonner';
import { Plus, Edit, Trash2, Undo2, CheckCircle, Send, Loader2 } from 'lucide-react';
import { Card, CardContent } from '../components/ui/card';

const GADPlan: React.FC = () => {
  const { user, isAdmin, hasRole } = useAuth();
  const [plans, setPlans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [year, setYear] = useState(new Date().getFullYear());
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [revisionId, setRevisionId] = useState<string | null>(null);
  const [revisionRemarks, setRevisionRemarks] = useState('');
  const [transitioning, setTransitioning] = useState(false);
  const [budgetPlan, setBudgetPlan] = useState<{ id: string; office: string; year: number; amount: string } | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  const defaultOfficeName = user?.office?.code || user?.office?.name || '';

  const [formData, setFormData] = useState({
    year: new Date().getFullYear().toString(),
    office: '',
    genderIssue: '',
    causeOfIssue: '',
    gadResult: '',
    activity: '',
    performanceIndicator: '',
    targetGroup: '',
    timeline: '',
    responsibleOffice: '',
    budget: '',
    fundSource: 'GAD Budget'
  });

  const [revision, setRevision] = useState(0);
  const refreshPlans = () => setRevision(value => value + 1);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    api.get(`/gad-plans?year=${year}`, { signal }).then(response => {
      if (signal.aborted) return;
      const payload = response.data?.data ?? response.data;
      const headers = response.data?.meta?.plans ?? [];
      setPlans(Array.isArray(payload) ? payload.map(item => ({
        ...item, annualBudget: headers.find((header: { id: string }) => header.id === item.planId)?.totalBudget,
      })) : []);
    }).catch(() => {
      if (signal.aborted) return;
      toast.error('Could not load GAD plans.');
      setPlans([]);
    }).finally(() => {
      if (!signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [year, revision]);

  const handleOpenAdd = () => {
    setEditingId(null);
    setFormData({
      year: year.toString(),
      office: defaultOfficeName,
      genderIssue: '',
      causeOfIssue: '',
      gadResult: '',
      activity: '',
      performanceIndicator: '',
      targetGroup: '',
      timeline: '',
      responsibleOffice: defaultOfficeName,
      budget: '',
      fundSource: 'GAD Budget'
    });
    setIsModalOpen(true);
  };

  useQuickAdd(handleOpenAdd);

  const handleEdit = (p: any) => {
    setEditingId(p.id);
    setFormData({
      year: (p.year ?? p.fiscalYear ?? year).toString(),
      office: p.office || defaultOfficeName,
      genderIssue: p.genderIssue || '',
      causeOfIssue: p.causeOfIssue || '',
      gadResult: p.gadResult || '',
      activity: p.activity || '',
      performanceIndicator: p.performanceIndicator || '',
      targetGroup: p.targetGroup || '',
      timeline: p.timeline || '',
      responsibleOffice: p.responsibleOffice || p.office || defaultOfficeName,
      budget: (p.budget ?? 0).toString(),
      fundSource: p.fundSource || 'GAD Budget'
    });
    setIsModalOpen(true);
  };

  const handleStatusUpdate = async (id: string, status: string, remarks?: string) => {
    if (status === 'REVISED' && !remarks?.trim()) return;
    setTransitioning(true);
    try {
      const action = status === 'SUBMITTED' ? 'submit' : status === 'APPROVED' ? 'approve' : 'revise';
      await api.post(`/gad-plans/${id}/${action}`, remarks ? { remarks: remarks.trim() } : {});
      setRevisionId(null);
      toast.success(`Plan ${status.toLowerCase()} successfully`);
      refreshPlans();
    } catch (error: any) {
      const msg = error.response?.data?.error?.message || error.response?.data?.message || 'Failed to update status';
      toast.error(msg);
    } finally {
      setTransitioning(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this plan entry?')) return;
    try {
      await api.delete(`/gad-plans/${id}`);
      toast.success('Deleted successfully');
      refreshPlans();
    } catch (error) {
      toast.error('Failed to delete');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const payload = {
        ...formData,
        year: parseInt(formData.year) || year,
        budget: parseFloat(formData.budget) || 0
      };
      if (editingId) {
        await api.put(`/gad-plans/${editingId}`, payload);
        toast.success('Updated successfully');
      } else {
        await api.post('/gad-plans', payload);
        toast.success('Added successfully');
      }
      setIsModalOpen(false);
      if (payload.year !== year) setYear(payload.year);
      else refreshPlans();
    } catch (error: any) {
      const msg = error.response?.data?.error?.message || error.response?.data?.message || 'Failed to save plan entry';
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  async function saveAnnualBudget(event: React.FormEvent) {
    event.preventDefault();
    if (!budgetPlan || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await api.put('/admin/gad-plans/' + budgetPlan.id, { totalBudget: Number(budgetPlan.amount) });
      setBudgetPlan(null);
      toast.success('Annual budget saved.');
      refreshPlans();
    } catch (error: any) {
      toast.error(error.response?.data?.error?.message || 'Could not save the annual budget.');
    } finally { setIsSubmitting(false); }
  }

  const isViewer = hasRole('VIEWER') && !isAdmin && !hasRole('ENCODER');

  return (
    <div className="space-y-8 animate-in fade-in duration-500 max-w-[1600px] mx-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">GAD Plan & Budget (GPB)</h1>
          <p className="text-sm font-medium text-muted-foreground">Plan activities and set a budget for each year.</p>
        </div>
        <div className="flex flex-wrap gap-3 items-center">
          <div className="flex items-center gap-2 bg-card px-3 py-1.5 rounded-lg border border-border shadow-sm">
            <span className="text-xs font-semibold text-muted-foreground">Fiscal Year</span>
            <select aria-label="Fiscal Year"
              className="bg-transparent border-none focus:ring-0 text-sm font-bold text-primary cursor-pointer outline-none"
              value={year}
              onChange={(e) => setYear(parseInt(e.target.value))}
            >
              {[2024, 2025, 2026, 2027].map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          {!isViewer && (
            <Button onClick={handleOpenAdd} className="bg-primary hover:bg-primary text-white rounded-lg shadow-sm font-semibold">
              <Plus className="h-4 w-4 mr-2" /> Add Entry
            </Button>
          )}
        </div>
      </div>

      <Card className="border-border shadow-sm bg-card rounded-xl overflow-hidden">
        <CardContent className="p-0">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow className="border-none">
                <TableHead className="text-xs font-semibold py-4 pl-6 text-muted-foreground w-72">Gender Issue / Activity</TableHead>
                <TableHead className="text-xs font-semibold py-4 text-muted-foreground">Office</TableHead>
                <TableHead className="text-xs font-semibold py-4 text-muted-foreground">Budget</TableHead>
                <TableHead className="text-xs font-semibold py-4 text-muted-foreground">Fund Source</TableHead>
                <TableHead className="text-xs font-semibold py-4 text-muted-foreground">Status</TableHead>
                <TableHead className="text-xs font-semibold py-4 pr-6 text-muted-foreground text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={6} className="text-center py-24"><Loader2 className="h-10 w-10 animate-spin mx-auto text-primary" /></TableCell></TableRow>
              ) : plans.length === 0 ? (
                <TableRow><TableCell colSpan={6} className="text-center py-24 text-muted-foreground italic text-sm">No plans found for this year</TableCell></TableRow>
              ) : plans.map((p) => {
                const budgetVal = Number(p.budget ?? 0);
                const statusNormalized = (p.status || 'DRAFT').toUpperCase();
                return (
                  <TableRow key={p.id} className="hover:bg-accent/20 border-b border-border last:border-0 transition-colors group">
                    <TableCell className="py-4 pl-6">
                      <div className="font-bold text-foreground text-sm leading-tight">{p.genderIssue}</div>
                      <div className="text-xs text-primary font-bold mt-1.5 ">{p.activity}</div>
                    </TableCell>
                    <TableCell className="text-foreground py-4">{p.office || defaultOfficeName}</TableCell>
                    <TableCell className="whitespace-nowrap py-4">
                      <strong>₱{budgetVal.toLocaleString()}</strong>
                      {p.planId && p.annualBudget != null && <div className="text-muted-foreground text-sm">
                        Annual budget {p.annualBudget > 0 ? '₱' + Number(p.annualBudget).toLocaleString() : 'not set'}
                        {!isViewer && ['DRAFT', 'REVISED'].includes(statusNormalized) && <Button variant="link" type="button"
                          onClick={() => setBudgetPlan({ id: p.planId, year: p.fiscalYear, office: p.office, amount: p.annualBudget > 0 ? String(p.annualBudget) : '' })}>
                          {p.annualBudget > 0 ? 'Edit annual budget' : 'Set annual budget'}
                        </Button>}
                      </div>}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-xs font-medium py-4">{p.fundSource}</TableCell>
                    <TableCell className="py-4">
                      <span className={cn(
                        "inline-flex items-center px-2 py-0.5 rounded text-xs font-semibold",
                        statusNormalized === 'APPROVED' ? 'bg-violet-100 text-violet-900' :
                        statusNormalized === 'SUBMITTED' ? 'bg-accent text-primary' : 'bg-muted text-muted-foreground'
                      )}>
                        {statusNormalized}
                      </span>
                      {p.revisionRemarks && <p className="text-sm text-muted-foreground mt-2">Revision: {p.revisionRemarks}</p>}
                    </TableCell>
                    <TableCell className="text-right py-4 pr-6">
                      <div className="flex justify-end gap-2 flex-wrap">
                        {['DRAFT', 'REVISED'].includes(statusNormalized) && !isViewer && (
                          <Button variant="outline" onClick={() => handleEdit(p)} className="text-primary"><Edit aria-hidden />Edit</Button>
                        )}
                        {['DRAFT', 'REVISED'].includes(statusNormalized) && !isViewer && (
                          <Button variant="outline" aria-label={statusNormalized === 'REVISED' ? 'Resubmit plan' : 'Submit plan'} disabled={transitioning} onClick={() => handleStatusUpdate(p.id, 'SUBMITTED')} className="text-primary"><Send aria-hidden />{statusNormalized === 'REVISED' ? 'Resubmit plan' : 'Submit plan'}</Button>
                        )}
                        {statusNormalized === 'SUBMITTED' && isAdmin && (
                          <Button variant="outline" aria-label="Approve plan" disabled={transitioning} onClick={() => handleStatusUpdate(p.id, 'APPROVED')} className="text-primary"><CheckCircle aria-hidden />Approve plan</Button>
                        )}
                        {statusNormalized === 'SUBMITTED' && isAdmin && (
                          <Button variant="outline" aria-label="Request revision" disabled={transitioning} onClick={() => { setRevisionId(p.id); setRevisionRemarks(''); }} className="text-primary"><Undo2 aria-hidden />Request revision</Button>
                        )}
                        {isAdmin && (
                          <Button variant="outline" onClick={() => handleDelete(p.id)} className="text-destructive"><Trash2 aria-hidden />Delete</Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={!!budgetPlan} onOpenChange={open => { if (!open && !isSubmitting) setBudgetPlan(null); }}>
        <DialogContent className="portal-theme management-dialog sm:max-w-xl">
          <DialogHeader><DialogTitle>Annual budget for {budgetPlan?.office} · {budgetPlan?.year}</DialogTitle></DialogHeader>
          {budgetPlan && <form onSubmit={saveAnnualBudget} className="space-y-4">
            <p>Enter the documented annual budget for this office. It applies to all activities in this plan.</p>
            <Label htmlFor="annual-budget">Annual budget (₱)</Label>
            <Input id="annual-budget" required type="number" min="0.01" step="0.01" value={budgetPlan.amount}
              onChange={event => setBudgetPlan({ ...budgetPlan, amount: event.target.value })} />
            <Button type="submit" disabled={isSubmitting}>Save annual budget</Button>
          </form>}
        </DialogContent>
      </Dialog>
      <Dialog open={!!revisionId} onOpenChange={(open) => { if (!open && !transitioning) setRevisionId(null); }}>
        <DialogContent className="portal-theme management-dialog sm:max-w-xl"><DialogHeader><DialogTitle>Request plan revision</DialogTitle></DialogHeader>
          <form onSubmit={(event) => { event.preventDefault(); if (revisionId) void handleStatusUpdate(revisionId, 'REVISED', revisionRemarks); }} className="space-y-4">
            <Label htmlFor="revision-remarks">Revision remarks (required)</Label>
            <textarea id="revision-remarks" required maxLength={2000} value={revisionRemarks} onChange={event => setRevisionRemarks(event.target.value)} className="w-full border border-input bg-background p-3" />
            <Button type="submit" disabled={transitioning || !revisionRemarks.trim()}>Request revision</Button>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="portal-theme management-dialog sm:max-w-4xl">
          <DialogHeader>
            <DialogTitle className="text-2xl font-bold text-foreground">{editingId ? 'Edit GAD Plan Entry' : 'New GAD Plan Entry'}</DialogTitle>
            <p className="text-sm text-muted-foreground">Describe the issue, the planned activity and its cost.</p>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-8 pt-8">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="year" className="text-sm font-semibold text-foreground">Budget Year <span className="text-red-500">*</span></Label>
                  <Input id="year" type="number" className="rounded-lg border-input py-3" value={formData.year} onChange={e => setFormData({...formData, year: e.target.value})} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="genderIssue" className="text-sm font-semibold text-foreground">Gender issue or requirement <span className="text-red-500">*</span></Label>
                  <Input id="genderIssue" className="rounded-lg border-input py-3" value={formData.genderIssue} onChange={e => setFormData({...formData, genderIssue: e.target.value})} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="causeOfIssue" className="text-sm font-semibold text-foreground">Cause of Issue <span className="text-red-500">*</span></Label>
                  <Input id="causeOfIssue" className="rounded-lg border-input py-3" value={formData.causeOfIssue} onChange={e => setFormData({...formData, causeOfIssue: e.target.value})} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="gadResult" className="text-sm font-semibold text-foreground">Expected result <span className="text-red-500">*</span></Label>
                  <Input id="gadResult" className="rounded-lg border-input py-3" value={formData.gadResult} onChange={e => setFormData({...formData, gadResult: e.target.value})} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="activity" className="text-sm font-semibold text-foreground">Planned activity <span className="text-red-500">*</span></Label>
                  <Input id="activity" className="rounded-lg border-input py-3" value={formData.activity} onChange={e => setFormData({...formData, activity: e.target.value})} required />
                </div>
              </div>
              <div className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="performanceIndicator" className="text-sm font-semibold text-foreground">How will you measure success? <span className="text-red-500">*</span></Label>
                  <Input id="performanceIndicator" className="rounded-lg border-input py-3" value={formData.performanceIndicator} onChange={e => setFormData({...formData, performanceIndicator: e.target.value})} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="targetGroup" className="text-sm font-semibold text-foreground">Who will benefit? <span className="text-red-500">*</span></Label>
                  <Input id="targetGroup" className="rounded-lg border-input py-3" value={formData.targetGroup} onChange={e => setFormData({...formData, targetGroup: e.target.value})} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="timeline" className="text-sm font-semibold text-foreground">When will it take place? <span className="text-red-500">*</span></Label>
                  <Input id="timeline" placeholder="e.g. Q1 2025" className="rounded-lg border-input py-3" value={formData.timeline} onChange={e => setFormData({...formData, timeline: e.target.value})} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="budget" className="text-sm font-semibold text-foreground">Estimated Budget (₱) <span className="text-red-500">*</span></Label>
                  <Input id="budget" type="number" step="0.01" className="rounded-lg border-input py-6 font-bold text-primary" value={formData.budget} onChange={e => setFormData({...formData, budget: e.target.value})} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="fundSource" className="text-sm font-semibold text-foreground">Source of funds <span className="text-red-500">*</span></Label>
                  <Input id="fundSource" className="rounded-lg border-input py-3" value={formData.fundSource} onChange={e => setFormData({...formData, fundSource: e.target.value})} required />
                </div>
              </div>
            </div>
            <DialogFooter className="pt-8 gap-3">
              <Button type="button" variant="ghost" onClick={() => setIsModalOpen(false)} className="rounded-lg text-muted-foreground font-semibold">Cancel</Button>
              <Button type="submit" className="bg-primary hover:bg-primary text-white rounded-lg shadow-sm font-bold min-w-[160px]" disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : 'Save Plan Entry'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default GADPlan;
