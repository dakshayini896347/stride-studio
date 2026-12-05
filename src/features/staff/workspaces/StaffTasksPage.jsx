import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Plus,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { supabase } from '../../../lib/supabase/client';
import { normalizeSupabaseError } from '../../../lib/supabase/errors';
import { useToast } from '../../../hooks/useToast';
import { PageHeader } from '../../../components/PageHeader';
import { StatCard } from '../../../components/StatCard';
import { DataTable } from '../../../components/DataTable';
import { Modal } from '../../../components/Modal';
import { StatusBadge } from '../../../components/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '../../../components/States';
import { formatDateTime } from '../../../utils/formatters';
import { recordAdminActivity } from '../../../utils/activityLogger';
import {
  ROLE_META,
  STAFF_ROLES,
  getDefaultRouteForRole,
  getRoleLabel,
  isAssignableStaffRole,
} from '../staffPermissions';
import { fetchStaffDirectory } from '../staffService';
import {
  STAFF_ALLOWED_TASK_STATUSES,
  TASK_PRIORITIES,
  validateStaffTaskCreateInput,
} from '../workspaceHelpers';

const INITIAL_TASK_FORM = {
  title: '',
  description: '',
  priority: 'normal',
  assigned_role: 'inventory_staff',
  assigned_to: '',
  due_at: '',
};

function renderTaskStatusBadge(status) {
  const normalized = status === 'completed' ? 'delivered' : status;
  return <StatusBadge status={normalized} label={String(status).replace(/_/g, ' ')} />;
}

export function StaffTasksPage() {
  const { profile } = useAuth();
  const { showToast } = useToast();
  const isManager = profile?.role === 'manager';

  const [tasks, setTasks] = useState([]);
  const [taskNotesByTaskId, setTaskNotesByTaskId] = useState({});
  const [assignableMembers, setAssignableMembers] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Manager create task modal
  const [createOpen, setCreateOpen] = useState(false);
  const [taskForm, setTaskForm] = useState(INITIAL_TASK_FORM);
  const [createErr, setCreateErr] = useState('');
  const [creating, setCreating] = useState(false);

  // Task update / completion modal (operational staff + manager)
  const [selectedTask, setSelectedTask] = useState(null);
  const [nextStatus, setNextStatus] = useState('in_progress');
  const [completionNote, setCompletionNote] = useState('');
  const [savingUpdate, setSavingUpdate] = useState(false);

  const loadTasks = useCallback(async () => {
    if (!supabase || !profile?.id) return;
    setLoading(true);
    setError('');
    try {
      const requests = [
        supabase
          .from('staff_tasks')
          .select(
            'id, title, description, priority, status, assigned_role, assigned_to, due_at, created_by, completed_by, completed_at, created_at, updated_at'
          )
          .order('created_at', { ascending: false })
          .limit(100),
        supabase
          .from('activity_logs')
          .select('id, entity_id, summary, metadata, created_at')
          .eq('entity_type', 'staff_task')
          .order('created_at', { ascending: false })
          .limit(100),
      ];

      if (isManager) {
        requests.push(fetchStaffDirectory());
      }

      const [tasksRes, notesRes, dirRes] = await Promise.all(requests);
      if (tasksRes.error) throw tasksRes.error;
      if (notesRes.error) throw notesRes.error;

      setTasks(tasksRes.data || []);

      const groupedNotes = {};
      for (const entry of notesRes.data || []) {
        if (!entry.entity_id) continue;
        if (!groupedNotes[entry.entity_id]) groupedNotes[entry.entity_id] = [];
        groupedNotes[entry.entity_id].push(entry);
      }
      setTaskNotesByTaskId(groupedNotes);

      if (isManager && dirRes?.staff) {
        setAssignableMembers(
          dirRes.staff.filter((m) => m.is_active === true && isAssignableStaffRole(m.role))
        );
      }
    } catch (err) {
      setError(normalizeSupabaseError(err, 'Unable to load staff tasks.'));
    } finally {
      setLoading(false);
    }
  }, [profile?.id, isManager]);

  useEffect(() => {
    loadTasks();
  }, [loadTasks]);

  const assigneeLookup = useMemo(() => {
    const map = {};
    for (const m of assignableMembers) {
      map[m.id] = `${m.full_name || m.email} (${getRoleLabel(m.role)})`;
    }
    return map;
  }, [assignableMembers]);

  const summary = useMemo(() => {
    let open = 0;
    let inProgress = 0;
    let completed = 0;
    for (const t of tasks) {
      if (t.status === 'open') open += 1;
      else if (t.status === 'in_progress') inProgress += 1;
      else if (t.status === 'completed') completed += 1;
    }
    return { total: tasks.length, open, inProgress, completed };
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (isManager && roleFilter !== 'all' && t.assigned_role !== roleFilter) return false;
      return true;
    });
  }, [tasks, statusFilter, roleFilter, isManager]);

  function openTaskModal(task) {
    setSelectedTask(task);
    setNextStatus(task.status === 'cancelled' ? 'open' : task.status);
    setCompletionNote('');
  }

  async function handleCreateTask(e) {
    e.preventDefault();
    if (!isManager || !supabase) return;
    setCreateErr('');

    const validationErr = validateStaffTaskCreateInput(taskForm);
    if (validationErr) {
      setCreateErr(validationErr);
      return;
    }

    setCreating(true);
    try {
      const payload = {
        title: taskForm.title.trim(),
        description: taskForm.description.trim() || null,
        priority: taskForm.priority,
        status: 'open',
        assigned_role: taskForm.assigned_role || null,
        assigned_to: taskForm.assigned_to || null,
        due_at: taskForm.due_at ? new Date(taskForm.due_at).toISOString() : null,
        created_by: profile.id,
      };

      const { data: created, error: insErr } = await supabase
        .from('staff_tasks')
        .insert(payload)
        .select('id, title, assigned_role, assigned_to')
        .single();

      if (insErr) throw insErr;

      await recordAdminActivity({
        actorId: profile.id,
        action: 'staff_task_create',
        entityType: 'staff_task',
        entityId: created.id,
        summary: `Assigned task "${created.title}" (${created.assigned_role || 'direct'})`,
      });

      showToast('Staff task created and assigned.', 'success');
      setCreateOpen(false);
      setTaskForm(INITIAL_TASK_FORM);
      await loadTasks();
    } catch (err) {
      const msg = normalizeSupabaseError(err, 'Unable to create task.');
      setCreateErr(msg);
      showToast(msg, 'error');
    } finally {
      setCreating(false);
    }
  }

  async function handleUpdateTaskStatus(e) {
    e.preventDefault();
    if (!selectedTask || !supabase) return;

    if (!isManager && !STAFF_ALLOWED_TASK_STATUSES.includes(nextStatus)) {
      showToast('Operational staff can only set status to Open, In Progress, or Completed.', 'error');
      return;
    }

    setSavingUpdate(true);
    try {
      // Strictly send ONLY { status } so DB triggers preserve audit & assignment columns untouched.
      const { error: updErr } = await supabase
        .from('staff_tasks')
        .update({ status: nextStatus })
        .eq('id', selectedTask.id);

      if (updErr) throw updErr;

      const cleanNote = completionNote.trim();
      await recordAdminActivity({
        actorId: profile.id,
        action: 'staff_task_status',
        entityType: 'staff_task',
        entityId: selectedTask.id,
        summary: `Task "${selectedTask.title}" marked ${nextStatus.replace(/_/g, ' ')}${
          cleanNote ? `: ${cleanNote}` : ''
        }`,
        metadata: {
          status: nextStatus,
          ...(cleanNote ? { note: cleanNote } : {}),
        },
      });

      showToast('Task status updated.', 'success');
      setSelectedTask(null);
      setCompletionNote('');
      await loadTasks();
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Unable to update task status.'), 'error');
    } finally {
      setSavingUpdate(false);
    }
  }

  async function handleManagerCancelTask(task) {
    if (!isManager || !supabase || task.status === 'cancelled') return;
    try {
      const { error: cancelErr } = await supabase
        .from('staff_tasks')
        .update({ status: 'cancelled' })
        .eq('id', task.id);
      if (cancelErr) throw cancelErr;

      await recordAdminActivity({
        actorId: profile.id,
        action: 'staff_task_cancel',
        entityType: 'staff_task',
        entityId: task.id,
        summary: `Cancelled task "${task.title}"`,
      });

      showToast('Task cancelled.', 'success');
      await loadTasks();
    } catch (err) {
      showToast(normalizeSupabaseError(err, 'Unable to cancel task.'), 'error');
    }
  }

  const dashboardHref = getDefaultRouteForRole(profile?.role);

  return (
    <div>
      <PageHeader
        title={isManager ? 'Team Tasks & Assignments' : 'My Assigned Tasks'}
        subtitle={
          isManager
            ? 'Create, assign, and monitor operational tasks across Manager, Inventory Staff, and Order Staff roles.'
            : 'View operational tasks assigned to you or your role and record progress or completion notes.'
        }
        breadcrumbs={[{ label: 'Dashboard', to: dashboardHref }, { label: 'Tasks' }]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={loadTasks}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-lg border border-surface-border bg-surface px-3.5 py-2 text-xs font-semibold uppercase tracking-wide text-ink hover:bg-surface-subtle disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              Refresh
            </button>
            {isManager && (
              <button
                type="button"
                onClick={() => {
                  setCreateErr('');
                  setTaskForm(INITIAL_TASK_FORM);
                  setCreateOpen(true);
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase tracking-wider text-ink hover:bg-brand-orange-hover"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Assign New Task
              </button>
            )}
          </div>
        }
      />

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total Visible Tasks" value={summary.total} icon={ClipboardList} highlight />
        <StatCard label="Open" value={summary.open} icon={ClipboardList} />
        <StatCard label="In Progress" value={summary.inProgress} icon={RefreshCw} />
        <StatCard label="Completed" value={summary.completed} icon={CheckCircle2} />
      </div>

      {/* Filters */}
      <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-surface-border bg-surface p-3.5">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter tasks by status"
          className="rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand-orange focus:outline-none"
        >
          <option value="all">All Statuses</option>
          <option value="open">Open</option>
          <option value="in_progress">In Progress</option>
          <option value="completed">Completed</option>
          {isManager && <option value="cancelled">Cancelled</option>}
        </select>

        {isManager && (
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            aria-label="Filter tasks by assigned role"
            className="rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand-orange focus:outline-none"
          >
            <option value="all">All Roles</option>
            {STAFF_ROLES.map((r) => (
              <option key={r} value={r}>
                {ROLE_META[r].label}
              </option>
            ))}
          </select>
        )}
      </div>

      {loading ? (
        <LoadingState message="Loading tasks..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadTasks} />
      ) : (
        <DataTable
          rows={filteredTasks}
          columns={[
            {
              key: 'title',
              label: 'Task',
              render: (t) => (
                <div>
                  <p className="font-semibold text-ink">{t.title}</p>
                  {t.description && (
                    <p className="mt-0.5 text-xs text-ink-muted line-clamp-2">{t.description}</p>
                  )}
                </div>
              ),
            },
            {
              key: 'assignment',
              label: 'Assigned To',
              render: (t) => (
                <div className="text-xs">
                  <p className="font-semibold text-ink">
                    {t.assigned_to
                      ? assigneeLookup[t.assigned_to] ||
                        (t.assigned_to === profile?.id ? 'Assigned to You' : 'Specific Staff Member')
                      : 'Role Queue'}
                  </p>
                  {t.assigned_role && (
                    <p className="text-ink-muted">{getRoleLabel(t.assigned_role)}</p>
                  )}
                </div>
              ),
            },
            {
              key: 'priority',
              label: 'Priority',
              render: (t) => (
                <StatusBadge
                  status={t.priority === 'urgent' ? 'critical' : t.priority}
                  label={t.priority}
                />
              ),
            },
            {
              key: 'status',
              label: 'Status',
              render: (t) => (
                <div className="space-y-1">
                  {renderTaskStatusBadge(t.status)}
                  {t.completed_at && (
                    <p className="text-[11px] text-ink-muted">
                      Done {formatDateTime(t.completed_at)}
                    </p>
                  )}
                </div>
              ),
            },
            {
              key: 'due_at',
              label: 'Due',
              render: (t) => (
                <span className="text-xs text-ink-muted">
                  {t.due_at ? formatDateTime(t.due_at) : 'No due date'}
                </span>
              ),
            },
            {
              key: 'actions',
              label: 'Actions',
              align: 'right',
              render: (t) => (
                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!isManager && t.status === 'cancelled'}
                    onClick={() => openTaskModal(t)}
                    className="rounded-md border border-surface-border px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-surface-subtle disabled:opacity-45"
                  >
                    Update
                  </button>
                  {isManager && t.status !== 'cancelled' && (
                    <button
                      type="button"
                      onClick={() => handleManagerCancelTask(t)}
                      className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                    >
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Cancel
                    </button>
                  )}
                </div>
              ),
            },
          ]}
          emptyComponent={
            <EmptyState
              title="No tasks found"
              description={
                isManager
                  ? 'Create and assign a new task to coordinate inventory checks or order fulfillment.'
                  : 'No tasks are currently assigned to you or your staff role.'
              }
            />
          }
        />
      )}

      {/* Manager Create Task Modal */}
      {isManager && (
        <Modal
          open={createOpen}
          onClose={() => !creating && setCreateOpen(false)}
          title="Assign Staff Task"
          subtitle="Assign to a staff role queue and/or a specific active team member."
          size="md"
        >
          <form onSubmit={handleCreateTask} className="space-y-4">
            {createErr && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
              >
                {createErr}
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink">
                Task Title *
              </label>
              <input
                type="text"
                required
                maxLength={160}
                value={taskForm.title}
                onChange={(e) => setTaskForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="e.g. Audit Adidas Grand Court UK 9 shelf count"
                className="w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand-orange focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink">
                Instructions / Description
              </label>
              <textarea
                rows={3}
                value={taskForm.description}
                onChange={(e) => setTaskForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Include SKU codes, order numbers, or handling instructions..."
                className="w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand-orange focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink">
                  Target Role *
                </label>
                <select
                  value={taskForm.assigned_role}
                  onChange={(e) =>
                    setTaskForm((f) => ({ ...f, assigned_role: e.target.value, assigned_to: '' }))
                  }
                  className="w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand-orange focus:outline-none"
                >
                  {STAFF_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_META[r].label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink">
                  Specific Staff Member (Optional)
                </label>
                <select
                  value={taskForm.assigned_to}
                  onChange={(e) => setTaskForm((f) => ({ ...f, assigned_to: e.target.value }))}
                  className="w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand-orange focus:outline-none"
                >
                  <option value="">Any active staff in role</option>
                  {assignableMembers
                    .filter((m) => !taskForm.assigned_role || m.role === taskForm.assigned_role)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.full_name || m.email}
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink">
                  Priority
                </label>
                <select
                  value={taskForm.priority}
                  onChange={(e) => setTaskForm((f) => ({ ...f, priority: e.target.value }))}
                  className="w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-ink capitalize focus:border-brand-orange focus:outline-none"
                >
                  {TASK_PRIORITIES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink">
                  Due Date (Optional)
                </label>
                <input
                  type="datetime-local"
                  value={taskForm.due_at}
                  onChange={(e) => setTaskForm((f) => ({ ...f, due_at: e.target.value }))}
                  className="w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand-orange focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-surface-border pt-4">
              <button
                type="button"
                disabled={creating}
                onClick={() => setCreateOpen(false)}
                className="rounded-lg border border-surface-border px-4 py-2 text-xs font-semibold uppercase tracking-wide text-ink hover:bg-surface-subtle"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase tracking-wider text-ink hover:bg-brand-orange-hover disabled:opacity-60"
              >
                {creating ? 'Assigning...' : 'Create & Assign Task'}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {/* Update Task Status & Completion Note Modal */}
      <Modal
        open={Boolean(selectedTask)}
        onClose={() => !savingUpdate && setSelectedTask(null)}
        title={selectedTask?.title || 'Task Details'}
        subtitle={
          selectedTask?.assigned_role
            ? `Assigned role: ${getRoleLabel(selectedTask.assigned_role)}`
            : ''
        }
        size="md"
      >
        {selectedTask && (
          <div className="space-y-4">
            {selectedTask.description && (
              <div className="rounded-lg border border-surface-border bg-surface-subtle p-3 text-xs text-ink-body">
                {selectedTask.description}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-xs text-ink-muted">
              <div>
                <span className="font-semibold text-ink">Created:</span>{' '}
                {formatDateTime(selectedTask.created_at)}
              </div>
              <div>
                <span className="font-semibold text-ink">Completed:</span>{' '}
                {selectedTask.completed_at ? formatDateTime(selectedTask.completed_at) : '—'}
              </div>
            </div>

            <form onSubmit={handleUpdateTaskStatus} className="space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink">
                  Task Status
                </label>
                <select
                  value={nextStatus}
                  onChange={(e) => setNextStatus(e.target.value)}
                  className="w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand-orange focus:outline-none"
                >
                  {STAFF_ALLOWED_TASK_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s.replace(/_/g, ' ')}
                    </option>
                  ))}
                  {isManager && <option value="cancelled">cancelled</option>}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-ink">
                  Progress / Completion Note (Logged in Audit History)
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={completionNote}
                  onChange={(e) => setCompletionNote(e.target.value)}
                  placeholder="Optional note recorded to append-only activity logs (database audit timestamps remain server-managed)."
                  className="w-full rounded-md border border-surface-border bg-surface px-3 py-2 text-sm text-ink focus:border-brand-orange focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  disabled={savingUpdate}
                  onClick={() => setSelectedTask(null)}
                  className="rounded-lg border border-surface-border px-4 py-2 text-xs font-semibold uppercase tracking-wide text-ink hover:bg-surface-subtle"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={savingUpdate}
                  className="rounded-lg bg-brand-orange px-4 py-2 text-xs font-bold uppercase tracking-wider text-ink hover:bg-brand-orange-hover disabled:opacity-60"
                >
                  {savingUpdate ? 'Saving...' : 'Save Status'}
                </button>
              </div>
            </form>

            {/* Recent Logged Notes for this Task */}
            {(taskNotesByTaskId[selectedTask.id] || []).length > 0 && (
              <div className="border-t border-surface-border pt-3">
                <p className="mb-2 text-xs font-bold uppercase tracking-wide text-ink-muted">
                  Task Audit Notes
                </p>
                <ul className="space-y-1.5 text-xs">
                  {taskNotesByTaskId[selectedTask.id].map((entry) => (
                    <li
                      key={entry.id}
                      className="rounded border border-surface-border bg-surface-subtle px-2.5 py-2"
                    >
                      <p className="text-ink">{entry.metadata?.note || entry.summary}</p>
                      <p className="mt-0.5 text-[11px] text-ink-muted">
                        {formatDateTime(entry.created_at)}
                      </p>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
