import { useState, type FormEvent } from 'react';
import {
  FolderPlus,
  KeyRound,
  Layers,
  Loader2,
  LogOut,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { Lesson, Section, Subsection } from '../types/devops';
import { getAdminToken } from '../lib/adminSession';
import { formatDate } from '../lib/validation';
import { LessonEditorForm } from './ContentForms';
import { SectionIcon } from './SectionIcon';

interface AdminDashboardProps {
  sections: Section[];
  subsections: Subsection[];
  lessons: Lesson[];
  seeding: boolean;
  adminSource: 'local-admin' | 'firebase-admin' | null;
  adminName: string;
  onLogout: () => void;
  onSeedStarter: () => void;
  onLessonSaved: (lessonId: string) => void;
  onOpenSectionModal: (editing?: Section | null) => void;
  onOpenSubsectionModal: (editing?: Subsection | null, sectionId?: string) => void;
  onDeleteSection: (section: Section) => void;
  onDeleteSubsection: (subsection: Subsection) => void;
  onEditLesson: (lesson: Lesson) => void;
  onDeleteLesson: (lesson: Lesson) => void;
  onViewLesson: (lesson: Lesson) => void;
}

type AdminTab = 'upload' | 'content' | 'structure' | 'security';

export function AdminDashboard({
  sections,
  subsections,
  lessons,
  seeding,
  adminSource,
  adminName,
  onLogout,
  onSeedStarter,
  onLessonSaved,
  onOpenSectionModal,
  onOpenSubsectionModal,
  onDeleteSection,
  onDeleteSubsection,
  onEditLesson,
  onDeleteLesson,
  onViewLesson,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('upload');
  const [query, setQuery] = useState('');
  const [sectionFilter, setSectionFilter] = useState('all');

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newUsername, setNewUsername] = useState(adminName || 'admin');
  const [newPassword, setNewPassword] = useState('');
  const [pwSaving, setPwSaving] = useState(false);
  const [pwMsg, setPwMsg] = useState('');
  const [pwError, setPwError] = useState('');

  const sectionById = new Map(sections.map((s) => [s.id, s]));
  const subById = new Map(subsections.map((s) => [s.id, s]));

  const filteredLessons = lessons.filter((lesson) => {
    if (sectionFilter !== 'all' && lesson.sectionId !== sectionFilter) return false;
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (
      lesson.title.toLowerCase().includes(q) ||
      lesson.description.toLowerCase().includes(q) ||
      (sectionById.get(lesson.sectionId)?.title.toLowerCase().includes(q) ?? false)
    );
  });

  const handleChangePassword = async (e: FormEvent) => {
    e.preventDefault();
    setPwError('');
    setPwMsg('');
    const token = getAdminToken();
    if (!token) {
      setPwError('Password changes are only available for username/password Admin sessions.');
      return;
    }
    setPwSaving(true);
    try {
      const res = await fetch('/api/admin/auth/change-password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          username: newUsername.trim(),
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; username?: string };
      if (!res.ok) {
        setPwError(data.error || 'Could not update password.');
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setPwMsg(`Admin credentials updated for "${data.username || newUsername}".`);
    } catch {
      setPwError('Network error while updating password.');
    } finally {
      setPwSaving(false);
    }
  };

  return (
    <div className="max-w-5xl space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
            Admin Dashboard
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5">
            Signed in as {adminName}. Changes publish immediately to the live public website.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {sections.length === 0 && (
            <button
              type="button"
              onClick={onSeedStarter}
              disabled={seeding}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 rounded-lg hover:bg-teal-100 dark:hover:bg-teal-900/60 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
            >
              {seeding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              Load Starter Sections
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenSectionModal(null)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <FolderPlus className="w-4 h-4" />
            New Section
          </button>
          <button
            type="button"
            onClick={() => onOpenSubsectionModal(null)}
            disabled={sections.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <Layers className="w-4 h-4" />
            New Subsection
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-red-700 dark:text-red-300 bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-4 h-4" />
            Logout
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => setTab('upload')}
            className={`px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'upload'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Upload Content
          </button>
          <button
            type="button"
            onClick={() => setTab('content')}
            className={`px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'content'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Manage Content ({lessons.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('structure')}
            className={`px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'structure'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Sections & Subsections ({sections.length})
          </button>
          {adminSource === 'local-admin' && (
            <button
              type="button"
              onClick={() => setTab('security')}
              className={`px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'security'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Admin Password
            </button>
          )}
        </div>

        <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
          <span>{sections.length} sections</span>
          <span aria-hidden="true">·</span>
          <span>{subsections.length} subsections</span>
          <span aria-hidden="true">·</span>
          <span>{lessons.length} lessons</span>
        </div>
      </div>

      {tab === 'upload' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 max-w-3xl">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mb-1">
            Publish New Learning Content
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
            Add a title, write your notes, attach optional images or PDF guides, and click Submit to publish instantly.
          </p>

          {sections.length === 0 ? (
            <div className="p-6 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-center space-y-3">
              <p className="text-sm text-slate-700 dark:text-slate-300">
                Create your first section (like DevOps, Linux, or Docker) or load the starter 10 DevOps sections to begin publishing.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={onSeedStarter}
                  disabled={seeding}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer disabled:opacity-60"
                >
                  {seeding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  Load Starter Sections
                </button>
                <button
                  type="button"
                  onClick={() => onOpenSectionModal(null)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Create Custom Section
                </button>
              </div>
            </div>
          ) : (
            <LessonEditorForm
              sections={sections}
              subsections={subsections}
              submitLabel="Submit & Publish"
              onSaved={(id) => onLessonSaved(id)}
            />
          )}
        </div>
      )}

      {tab === 'content' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search lessons..."
                className="w-full pl-9 pr-3.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
            </div>
            <select
              value={sectionFilter}
              onChange={(e) => setSectionFilter(e.target.value)}
              className="px-3.5 py-2 text-sm bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            >
              <option value="all">All sections</option>
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          </div>

          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {filteredLessons.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                No content matches your filter yet. Switch to Upload Content to publish your first entry.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <th className="py-3 px-4">Title</th>
                      <th className="py-3 px-4">Location</th>
                      <th className="py-3 px-4">Files</th>
                      <th className="py-3 px-4">Updated</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                    {filteredLessons.map((lesson) => {
                      const sec = sectionById.get(lesson.sectionId);
                      const sub = subById.get(lesson.subsectionId);
                      return (
                        <tr key={lesson.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100">
                            <button
                              type="button"
                              onClick={() => onViewLesson(lesson)}
                              className="text-left hover:text-teal-700 dark:hover:text-teal-400 transition-colors cursor-pointer"
                            >
                              {lesson.title}
                            </button>
                          </td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                            {sec?.title || 'Unknown'}
                            {sub ? ` / ${sub.title}` : ''}
                          </td>
                          <td className="py-3 px-4 text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                            {lesson.attachments?.length || 0}
                          </td>
                          <td className="py-3 px-4 text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                            {formatDate(lesson.updatedAt || lesson.createdAt)}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => onEditLesson(lesson)}
                              className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-md cursor-pointer"
                              aria-label={`Edit ${lesson.title}`}
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteLesson(lesson)}
                              className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-md ml-1 cursor-pointer"
                              aria-label={`Delete ${lesson.title}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'structure' && (
        <div className="space-y-4">
          {sections.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center text-sm text-slate-500 dark:text-slate-400">
              No sections created yet. Click New Section or Load Starter Sections above.
            </div>
          ) : (
            sections.map((sec) => {
              const secSubs = subsections.filter((sub) => sub.sectionId === sec.id);
              const lessonCount = lessons.filter((l) => l.sectionId === sec.id).length;
              return (
                <div key={sec.id} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                        <SectionIcon iconKey={sec.iconKey} className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{sec.title}</h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          Order {sec.order} · {secSubs.length} subsections · {lessonCount} lessons
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenSubsectionModal(null, sec.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/60 rounded-md cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Subsection
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenSectionModal(sec)}
                        className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-md cursor-pointer"
                        aria-label={`Edit ${sec.title}`}
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSection(sec)}
                        className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-md cursor-pointer"
                        aria-label={`Delete ${sec.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  {secSubs.length > 0 && (
                    <ul className="divide-y divide-slate-100 dark:divide-slate-800 px-5">
                      {secSubs.map((sub) => (
                        <li key={sub.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                          <span className="text-slate-700 dark:text-slate-300">{sub.title}</span>
                          <div className="flex items-center gap-1">
                            <span className="text-xs text-slate-400 tabular-nums mr-2">
                              {lessons.filter((l) => l.subsectionId === sub.id).length} lessons
                            </span>
                            <button
                              type="button"
                              onClick={() => onOpenSubsectionModal(sub, sec.id)}
                              className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded cursor-pointer"
                              aria-label={`Edit ${sub.title}`}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteSubsection(sub)}
                              className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded cursor-pointer"
                              aria-label={`Delete ${sub.title}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'security' && adminSource === 'local-admin' && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 max-w-lg space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-400 flex items-center justify-center">
              <KeyRound className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Change Admin Login</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Or override anytime via ADMIN_USERNAME / ADMIN_PASSWORD in Settings → Secrets.
              </p>
            </div>
          </div>

          <form onSubmit={handleChangePassword} className="space-y-4">
            <div>
              <label htmlFor="chg-user" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Username
              </label>
              <input
                id="chg-user"
                type="text"
                required
                minLength={3}
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
            </div>
            <div>
              <label htmlFor="chg-cur" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Current Password
              </label>
              <input
                id="chg-cur"
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
            </div>
            <div>
              <label htmlFor="chg-new" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                New Password
              </label>
              <input
                id="chg-new"
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 8 characters"
                className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
            </div>
            {pwError && (
              <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                {pwError}
              </div>
            )}
            {pwMsg && (
              <div className="p-3 rounded-lg bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-xs text-teal-800 dark:text-teal-300">
                {pwMsg}
              </div>
            )}
            <button
              type="submit"
              disabled={pwSaving}
              className="px-5 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              {pwSaving && <Loader2 className="w-4 h-4 animate-spin" />}
              Update Password
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
