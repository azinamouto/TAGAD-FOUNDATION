import { useQuickAdd } from '../components/layout/QuickAdd';
import { MOVAttachmentWidget } from '../modules/documents/components/MOVAttachmentWidget';
import React, { useState, useEffect } from 'react';
import api from '../api/axios';
import { useAuth } from '../modules/auth/AuthContext';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog';
import { Label } from '../components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { toast } from 'sonner';
import { Plus, Edit, Trash2, Loader2 } from 'lucide-react';
import { Card, CardContent } from '../components/ui/card';
import { cn } from '../lib/utils';

const Accomplishments: React.FC = () => {
  const { user, isAdmin, hasRole } = useAuth();
  const [accs, setAccs] = useState<any[]>([]);
  const [gadPlans, setGadPlans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [attachmentId, setAttachmentId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    gadPlanId: '',
    actualOutput: '',
    actualBeneficiaryMale: '0',
    actualBeneficiaryFemale: '0',
    actualBudgetUsed: '',
    remarks: ''
  });

  const fetchData = async () => {
    setLoading(true);
    try {
      const [accResponse, plansResponse] = await Promise.all([
        api.get('/accomplishments'),
        api.get('/gad-plans?status=APPROVED')
      ]);
      const accList = accResponse.data?.data ?? accResponse.data;
      const planList = plansResponse.data?.data ?? plansResponse.data;
      setAccs(Array.isArray(accList) ? accList : []);
      setGadPlans(Array.isArray(planList) ? planList : []);
    } catch (error) {
      toast.error('Failed to fetch accomplishments');
      setAccs([]);
      setGadPlans([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleOpenAdd = () => {
    setEditingId(null);
    setFormData({
      gadPlanId: '',
      actualOutput: '',
      actualBeneficiaryMale: '0',
      actualBeneficiaryFemale: '0',
      actualBudgetUsed: '',
      remarks: ''
    });
    setIsModalOpen(true);
  };

  useQuickAdd(handleOpenAdd);

  const handleEdit = (a: any) => {
    setEditingId(a.id);
    setFormData({
      gadPlanId: (a.gadPlanId || a.gadPlanItemId || a.gadPlan?.id || '').toString(),
      actualOutput: a.actualOutput || '',
      actualBeneficiaryMale: (a.actualBeneficiaryMale ?? a.actualMale ?? 0).toString(),
      actualBeneficiaryFemale: (a.actualBeneficiaryFemale ?? a.actualFemale ?? 0).toString(),
      actualBudgetUsed: (a.actualBudgetUsed ?? 0).toString(),
      remarks: a.remarks || ''
    });
    setIsModalOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Delete this accomplishment record?')) return;
    try {
      await api.delete(`/accomplishments/${id}`);
      toast.success('Deleted successfully');
      fetchData();
    } catch (error) {
      toast.error('Failed to delete');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.gadPlanId) return toast.error('Please select a GAD activity');
    setIsSubmitting(true);
    try {
      const payload = {
        gadPlanId: formData.gadPlanId,
        fiscalYear: gadPlans.find(p => String(p.id) === formData.gadPlanId)?.fiscalYear,
        actualOutput: formData.actualOutput,
        actualBeneficiaryMale: parseInt(formData.actualBeneficiaryMale) || 0,
        actualBeneficiaryFemale: parseInt(formData.actualBeneficiaryFemale) || 0,
        actualBudgetUsed: parseFloat(formData.actualBudgetUsed) || 0,
        remarks: formData.remarks
      };
      if (editingId) {
        await api.put(`/accomplishments/${editingId}`, payload);
        toast.success('Updated successfully');
      } else {
        await api.post('/accomplishments', payload);
        toast.success('Added successfully');
      }
      setIsModalOpen(false);
      fetchData();
    } catch (error: any) {
      const msg = error.response?.data?.error?.message || error.response?.data?.message || 'Failed to save accomplishment';
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const isViewer = hasRole('VIEWER') && !isAdmin && !hasRole('ENCODER');

  return (
    <div className="space-y-8 animate-in fade-in duration-500 max-w-[1600px] mx-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Accomplishment Report (GAR)</h1>
          <p className="text-sm font-medium text-muted-foreground">Record results and spending for approved activities.</p>
        </div>
        {!isViewer && (
          <Button onClick={handleOpenAdd} className="bg-primary hover:bg-primary text-white rounded-lg shadow-sm font-semibold px-6">
            <Plus className="h-4 w-4 mr-2" /> Add Achievement
          </Button>
        )}
      </div>

      <Card className="border-border shadow-sm bg-card rounded-xl overflow-hidden">
        <CardContent className="p-0">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow className="border-none">
                <TableHead className="text-xs font-semibold py-4 pl-6 text-muted-foreground w-[400px]">Plan Activity / Achievement</TableHead>
                <TableHead className="text-xs font-semibold py-4 text-muted-foreground">Participants</TableHead>
                <TableHead className="text-xs font-semibold py-4 text-muted-foreground">Amount spent</TableHead>
                <TableHead className="text-xs font-semibold py-4 text-muted-foreground">Budget used</TableHead>
                <TableHead className="text-xs font-semibold py-4 pr-6 text-muted-foreground text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow><TableCell colSpan={5} className="text-center py-24 text-primary font-bold text-lg"><Loader2 className="h-10 w-10 animate-spin mx-auto mb-2" /> Loading accomplishments...</TableCell></TableRow>
              ) : accs.length === 0 ? (
                <TableRow><TableCell colSpan={5} className="text-center py-24 text-muted-foreground italic text-sm">No achievements recorded yet</TableCell></TableRow>
              ) : accs.map((a) => {
                const totalTarget = Number(a.gadPlan?.budget ?? a.program?.budgetTarget ?? 1);
                const totalActual = Number(a.actualBudgetUsed ?? 0);
                const utilization = totalTarget > 0 ? (totalActual / totalTarget) * 100 : 0;
                const actMale = Number(a.actualBeneficiaryMale ?? a.actualMale ?? 0);
                const actFemale = Number(a.actualBeneficiaryFemale ?? a.actualFemale ?? 0);
                const planActivity = a.gadPlan?.activity || a.program?.title || 'GAD Activity';

                return (
                  <TableRow key={a.id} className="hover:bg-accent/20 border-b border-border last:border-0 transition-colors group">
                    <TableCell className="py-5 pl-6">
                      <div className="font-bold text-foreground text-sm leading-tight mb-1">{planActivity}</div>
                      <div className="text-xs text-muted-foreground font-medium italic line-clamp-1 bg-muted py-1 px-2 rounded-md inline-block">
                        {a.actualOutput}
                      </div>
                    </TableCell>
                    <TableCell className="py-5">
                      <div className="text-sm font-bold text-foreground">
                        {(actMale + actFemale).toLocaleString()} <span className="text-xs text-muted-foreground font-medium ml-1">total</span>
                      </div>
                      <div className="text-xs font-semibold text-muted-foreground mt-1 space-x-2">
                        <span>Male {actMale}</span>
                        <span className="text-foreground">|</span>
                        <span>Female {actFemale}</span>
                      </div>
                    </TableCell>
                    <TableCell className="py-5">
                      <div className="font-bold text-foreground text-sm">₱{totalActual.toLocaleString()}</div>
                      <div className="text-xs font-bold text-muted-foreground mt-1">Target: ₱{totalTarget.toLocaleString()}</div>
                    </TableCell>
                    <TableCell className="py-5">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden min-w-[100px]">
                            <div
                              className={cn("h-full rounded-full transition-all duration-700", utilization > 100 ? "bg-red-500" : "bg-primary")}
                              style={{ width: `${Math.min(utilization, 100)}%` }}
                            />
                          </div>
                          <span className={cn("text-xs font-extrabold px-1.5 py-0.5 rounded uppercase tracking-tighter shrink-0",
                            utilization > 100 ? "bg-red-50 text-red-500" : "bg-accent text-primary")}>
                            {utilization.toFixed(1)}%
                          </span>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="text-right py-5 pr-6">
                      <Button variant="outline" onClick={() => setAttachmentId(a.id)}>Supporting files <span className="sr-only">MOV attachments</span></Button>
                      <div className="flex justify-end gap-2 mt-2">
                        {!isViewer && (
                          <Button variant="outline" onClick={() => handleEdit(a)} className="text-primary"><Edit aria-hidden />Edit</Button>
                        )}
                        {isAdmin && (
                          <Button variant="outline" onClick={() => handleDelete(a.id)} className="text-destructive"><Trash2 aria-hidden />Delete</Button>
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

      <Dialog open={!!attachmentId} onOpenChange={open => { if (!open) setAttachmentId(null); }}>
        <DialogContent className="portal-theme management-dialog sm:max-w-xl"><DialogHeader><DialogTitle>Supporting files</DialogTitle></DialogHeader>
          {attachmentId && <MOVAttachmentWidget key={attachmentId} accomplishmentId={attachmentId} canUpload={isAdmin || hasRole('ENCODER')} />}
        </DialogContent>
      </Dialog>
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent className="portal-theme management-dialog sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-2xl font-bold text-foreground">{editingId ? 'Edit Accomplishment' : 'Add New Accomplishment'}</DialogTitle>
            <p className="text-sm text-muted-foreground">Choose an approved activity, then add the results and cost.</p>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-6 pt-6">
            <div className="space-y-2">
              <Label htmlFor="activity-choice" className="text-sm font-semibold text-foreground">Approved GAD activity <span className="text-red-500">*</span></Label>
              <Select disabled={!!editingId} value={formData.gadPlanId} onValueChange={val => setFormData({...formData, gadPlanId: val})}>
                <SelectTrigger id="activity-choice" className="rounded-lg border-input py-6 font-medium">
                  <SelectValue placeholder="Choose an approved plan activity..." />
                </SelectTrigger>
                <SelectContent className="rounded-xl overflow-hidden shadow-2xl">
                  {gadPlans.map(p => (
                    <SelectItem key={p.id} value={p.id.toString()} className="hover:bg-accent py-3 cursor-pointer">
                      <span className="font-bold block">{p.activity || p.title}</span>
                      <span className="text-xs text-muted-foreground font-medium">{p.office || ''} • Budget: ₱{Number(p.budget ?? 0).toLocaleString()}</span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="actualOutput" className="text-sm font-semibold text-foreground">What was completed? <span className="text-red-500">*</span></Label>
              <Input id="actualOutput" className="rounded-lg border-input py-3" value={formData.actualOutput} onChange={e => setFormData({...formData, actualOutput: e.target.value})} placeholder="e.g. Conducted sensitivity training for 50 staff members" required />
            </div>
            <div className="grid sm:grid-cols-2 gap-4 p-3 rounded-xl bg-muted border border-border">
              <div className="space-y-4">
                <p className="text-xs font-semibold text-muted-foreground">Actual attendance</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="actualBeneficiaryMale" className="text-xs font-semibold text-muted-foreground">Male</Label>
                    <Input id="actualBeneficiaryMale" className="h-10 rounded-lg border-input" type="number" min="0" required value={formData.actualBeneficiaryMale} onChange={e => setFormData({...formData, actualBeneficiaryMale: e.target.value})} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="actualBeneficiaryFemale" className="text-xs font-semibold text-muted-foreground">Female</Label>
                    <Input id="actualBeneficiaryFemale" className="h-10 rounded-lg border-input" type="number" min="0" required value={formData.actualBeneficiaryFemale} onChange={e => setFormData({...formData, actualBeneficiaryFemale: e.target.value})} />
                  </div>
                </div>
              </div>
              <div className="space-y-4">
                <div className="space-y-2 sm:pt-8">
                  <Label htmlFor="actualBudgetUsed" className="text-xs font-semibold text-muted-foreground">Amount spent (₱) <span className="text-red-500">*</span></Label>
                  <Input id="actualBudgetUsed" type="number" min="0" step="0.01" className="rounded-lg border-input h-10 font-bold text-primary" value={formData.actualBudgetUsed} onChange={e => setFormData({...formData, actualBudgetUsed: e.target.value})} required />
                </div>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="remarks" className="text-sm font-semibold text-foreground">Notes on the results</Label>
              <Input id="remarks" className="rounded-lg border-input py-3" value={formData.remarks} onChange={e => setFormData({...formData, remarks: e.target.value})} placeholder="Any additional notes or observations..." />
            </div>
            <DialogFooter className="pt-6 gap-3">
              <Button type="button" variant="ghost" onClick={() => setIsModalOpen(false)} className="rounded-lg text-muted-foreground font-semibold">Cancel</Button>
              <Button type="submit" className="bg-primary hover:bg-primary text-white rounded-lg shadow-sm font-bold min-w-[170px]" disabled={isSubmitting}>
                {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : 'Save Achievement'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Accomplishments;
