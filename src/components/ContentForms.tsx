import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { FileText, Image as ImageIcon, Loader2, Trash2, Upload, X } from 'lucide-react';
import type { Attachment, IconKey, Lesson, Section, Subsection } from '../types/devops';
import { ALLOWED_ICON_KEYS, formatBytes, SCHEMA_LIMITS } from '../lib/validation';
import {
  createLesson,
  createSection,
  createSubsection,
  deleteUploadedFile,
  updateLesson,
  updateSection,
  updateSubsection,
  uploadAttachmentFile,
} from '../lib/repository';
import { SectionIcon } from './SectionIcon';

interface SectionModalProps {
  open: boolean;
  editing?: Section | null;
  defaultOrder: number;
  onClose: () => void;
  onSaved: (sectionId?: string) => void;
}

export function SectionFormModal({ open, editing, defaultOrder, onClose, onSaved }: SectionModalProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [iconKey, setIconKey] = useState<IconKey>('terminal');
  const [order, setOrder] = useState(defaultOrder);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setTitle(editing.title);
      setDescription(editing.description);
      setIconKey(editing.iconKey);
      setOrder(editing.order);
    } else {
      setTitle('');
      setDescription('');
      setIconKey('terminal');
      setOrder(defaultOrder);
    }
    setError('');
  }, [open, editing, defaultOrder]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Section title is required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      if (editing) {
        await updateSection(editing.id, { title, description, iconKey, order, isPublic: true });
        onSaved(editing.id);
      } else {
        const id = await createSection({ title, description, iconKey, order, isPublic: true });
        onSaved(id);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save section.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4">
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            {editing ? 'Edit Section' : 'New Section'}
          </h2>
          <button type="button" onClick={onClose} className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-md cursor-pointer" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label htmlFor="sec-title" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Section Title
            </label>
            <input
              id="sec-title"
              type="text"
              required
              maxLength={SCHEMA_LIMITS.SECTION_TITLE_MAX}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Docker, Kubernetes, AWS"
              className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
          </div>
          <div>
            <label htmlFor="sec-desc" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Short Description
            </label>
            <textarea
              id="sec-desc"
              rows={2}
              maxLength={SCHEMA_LIMITS.SECTION_DESC_MAX}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Briefly describe what learners will find in this section."
              className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <span className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">Icon</span>
              <div className="grid grid-cols-6 gap-1.5">
                {ALLOWED_ICON_KEYS.map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setIconKey(key)}
                    title={key}
                    className={`h-9 rounded-lg flex items-center justify-center border transition-colors cursor-pointer ${
                      iconKey === key
                        ? 'border-teal-700 bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <SectionIcon iconKey={key} className="w-4 h-4" />
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label htmlFor="sec-order" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Display Order
              </label>
              <input
                id="sec-order"
                type="number"
                min={0}
                max={SCHEMA_LIMITS.MAX_ORDER}
                value={order}
                onChange={(e) => setOrder(Number(e.target.value) || 0)}
                className="w-full px-3.5 py-2 text-sm tabular-nums bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
            </div>
          </div>

          {error && <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">{error}</div>}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {editing ? 'Save & Publish' : 'Create Section'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface SubsectionModalProps {
  open: boolean;
  sections: Section[];
  initialSectionId?: string;
  editing?: Subsection | null;
  defaultOrder: number;
  onClose: () => void;
  onSaved: (subsectionId?: string) => void;
}

export function SubsectionFormModal({
  open,
  sections,
  initialSectionId,
  editing,
  defaultOrder,
  onClose,
  onSaved,
}: SubsectionModalProps) {
  const [sectionId, setSectionId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [order, setOrder] = useState(defaultOrder);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setSectionId(editing.sectionId);
      setTitle(editing.title);
      setDescription(editing.description);
      setOrder(editing.order);
    } else {
      setSectionId(initialSectionId || sections[0]?.id || '');
      setTitle('');
      setDescription('');
      setOrder(defaultOrder);
    }
    setError('');
  }, [open, editing, initialSectionId, sections, defaultOrder]);

  if (!open) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!sectionId) {
      setError('Select a parent section first.');
      return;
    }
    if (!title.trim()) {
      setError('Subsection title is required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      if (editing) {
        await updateSubsection(editing.id, { sectionId, title, description, order, isPublic: true });
        onSaved(editing.id);
      } else {
        const id = await createSubsection({ sectionId, title, description, order, isPublic: true });
        onSaved(id);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save subsection.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4">
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            {editing ? 'Edit Subsection' : 'New Subsection'}
          </h2>
          <button type="button" onClick={onClose} className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-md cursor-pointer" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label htmlFor="sub-section" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Parent Section
            </label>
            <select
              id="sub-section"
              required
              value={sectionId}
              onChange={(e) => setSectionId(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            >
              {sections.length === 0 && <option value="">Create a section first</option>}
              {sections.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="sub-title" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
              Subsection Title
            </label>
            <input
              id="sub-title"
              type="text"
              required
              maxLength={SCHEMA_LIMITS.SUBSECTION_TITLE_MAX}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Docker Compose, Pods & Services"
              className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label htmlFor="sub-desc" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Short Description
              </label>
              <input
                id="sub-desc"
                type="text"
                maxLength={SCHEMA_LIMITS.SUBSECTION_DESC_MAX}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Optional note"
                className="w-full px-3.5 py-2 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
            </div>
            <div>
              <label htmlFor="sub-order" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Order
              </label>
              <input
                id="sub-order"
                type="number"
                min={0}
                max={SCHEMA_LIMITS.MAX_ORDER}
                value={order}
                onChange={(e) => setOrder(Number(e.target.value) || 0)}
                className="w-full px-3.5 py-2 text-sm tabular-nums bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
            </div>
          </div>

          {error && <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">{error}</div>}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer">
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || sections.length === 0}
              className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {editing ? 'Save & Publish' : 'Create Subsection'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

interface LessonEditorFieldsProps {
  sections: Section[];
  subsections: Subsection[];
  initialSectionId?: string;
  initialSubsectionId?: string;
  editing?: Lesson | null;
  submitLabel?: string;
  onCancel?: () => void;
  onSaved: (lessonId: string) => void;
}

export function LessonEditorForm({
  sections,
  subsections,
  initialSectionId,
  initialSubsectionId,
  editing,
  submitLabel,
  onCancel,
  onSaved,
}: LessonEditorFieldsProps) {
  const [sectionId, setSectionId] = useState(editing?.sectionId || initialSectionId || sections[0]?.id || '');
  const [subsectionId, setSubsectionId] = useState(editing?.subsectionId || initialSubsectionId || '');
  const [title, setTitle] = useState(editing?.title || '');
  const [description, setDescription] = useState(editing?.description || '');
  const [attachments, setAttachments] = useState<Attachment[]>(editing?.attachments || []);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (editing) {
      setSectionId(editing.sectionId);
      setSubsectionId(editing.subsectionId);
      setTitle(editing.title);
      setDescription(editing.description);
      setAttachments(editing.attachments || []);
    } else if (initialSectionId) {
      setSectionId(initialSectionId);
      setSubsectionId(initialSubsectionId || '');
    } else if (!sectionId && sections[0]) {
      setSectionId(sections[0].id);
    }
  }, [editing, initialSectionId, initialSubsectionId, sections, sectionId]);

  const availableSubsections = subsections.filter((s) => s.sectionId === sectionId);

  const handleSectionChange = (nextSectionId: string) => {
    setSectionId(nextSectionId);
    const valid = subsections.some((sub) => sub.sectionId === nextSectionId && sub.id === subsectionId);
    if (!valid) setSubsectionId('');
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    if (attachments.length + files.length > SCHEMA_LIMITS.MAX_ATTACHMENTS) {
      setError(`You can attach up to ${SCHEMA_LIMITS.MAX_ATTACHMENTS} files per lesson.`);
      return;
    }

    setUploading(true);
    setError('');
    try {
      const uploaded: Attachment[] = [];
      for (const file of files) {
        if (file.size > SCHEMA_LIMITS.MAX_UPLOAD_BYTES) {
          throw new Error(`${file.name} exceeds the 10 MB upload limit.`);
        }
        const item = await uploadAttachmentFile(file);
        uploaded.push(item);
      }
      setAttachments((prev) => [...prev, ...uploaded]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'File upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveAttachment = async (target: Attachment) => {
    setAttachments((prev) => prev.filter((item) => item.id !== target.id));
    if (!editing?.attachments.some((a) => a.id === target.id)) {
      await deleteUploadedFile(target.url);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!sectionId) {
      setError('Please select a section first.');
      return;
    }
    if (!title.trim()) {
      setError('Title is required.');
      return;
    }
    if (!description.trim()) {
      setError('Description is required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      if (editing) {
        await updateLesson(editing.id, {
          sectionId,
          subsectionId,
          title,
          description,
          attachments,
          isPublic: true,
        });
        onSaved(editing.id);
      } else {
        const id = await createLesson({
          sectionId,
          subsectionId,
          title,
          description,
          attachments,
          isPublic: true,
        });
        setTitle('');
        setDescription('');
        setAttachments([]);
        onSaved(id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish content.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="lesson-section" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
            Section
          </label>
          <select
            id="lesson-section"
            required
            value={sectionId}
            onChange={(e) => handleSectionChange(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
          >
            {sections.length === 0 && <option value="">Create a section first</option>}
            {sections.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="lesson-subsection" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
            Subsection <span className="text-slate-400 font-normal">(optional)</span>
          </label>
          <select
            id="lesson-subsection"
            value={subsectionId}
            onChange={(e) => setSubsectionId(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm border border-slate-300 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
          >
            <option value="">General (directly under section)</option>
            {availableSubsections.map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label htmlFor="lesson-title" className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
          Title
        </label>
        <input
          id="lesson-title"
          type="text"
          required
          maxLength={SCHEMA_LIMITS.LESSON_TITLE_MAX}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g., How Docker Volumes Persist Data"
          className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
        />
      </div>

      <div>
        <div className="flex items-center justify-between mb-1">
          <label htmlFor="lesson-desc" className="block text-sm font-medium text-slate-700 dark:text-slate-300">
            Description
          </label>
          <span className="text-xs text-slate-500 dark:text-slate-400">Supports headings, lists, and code blocks</span>
        </div>
        <textarea
          id="lesson-desc"
          required
          rows={7}
          maxLength={SCHEMA_LIMITS.LESSON_DESC_MAX}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Write clear beginner-friendly notes, steps, or commands..."
          className="w-full px-3.5 py-2.5 text-sm leading-relaxed bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
        />
      </div>

      <div>
        <span className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
          Attach Images & PDFs
        </span>
        <label className="flex flex-col items-center justify-center gap-1.5 p-5 border border-dashed border-slate-300 dark:border-slate-700 rounded-lg bg-slate-50/70 dark:bg-slate-950/60 hover:bg-slate-50 dark:hover:bg-slate-800/60 hover:border-teal-700/60 transition-colors cursor-pointer">
          {uploading ? (
            <Loader2 className="w-5 h-5 text-teal-700 dark:text-teal-400 animate-spin" />
          ) : (
            <Upload className="w-5 h-5 text-slate-500 dark:text-slate-400" />
          )}
          <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
            {uploading ? 'Uploading attachment...' : 'Click to upload images or PDF files'}
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400">PNG, JPEG, WebP, GIF, or PDF · Up to 10 MB each</span>
          <input
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp,image/gif,application/pdf"
            onChange={handleFileChange}
            disabled={uploading || saving}
            className="hidden"
          />
        </label>

        {attachments.length > 0 && (
          <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-950">
            {attachments.map((att) => (
              <li key={att.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                  {att.kind === 'image' ? (
                    <ImageIcon className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                  ) : (
                    <FileText className="w-4 h-4 text-slate-600 dark:text-slate-400 shrink-0" />
                  )}
                  <span className="text-sm text-slate-800 dark:text-slate-200 truncate">{att.name}</span>
                  <span className="text-xs text-slate-400 tabular-nums shrink-0">{formatBytes(att.size)}</span>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveAttachment(att)}
                  className="p-1 text-slate-400 hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer"
                  aria-label={`Remove ${att.name}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 leading-relaxed">
          {error}
        </div>
      )}

      <div className="flex items-center justify-end gap-2.5 pt-2">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            Cancel
          </button>
        )}
        <button
          type="submit"
          disabled={saving || uploading || sections.length === 0}
          className="px-5 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
        >
          {saving && <Loader2 className="w-4 h-4 animate-spin" />}
          {submitLabel || (editing ? 'Save & Publish' : 'Submit')}
        </button>
      </div>
    </form>
  );
}

interface LessonModalProps {
  open: boolean;
  sections: Section[];
  subsections: Subsection[];
  initialSectionId?: string;
  initialSubsectionId?: string;
  editing?: Lesson | null;
  onClose: () => void;
  onSaved: (lessonId: string) => void;
}

export function LessonFormModal({
  open,
  sections,
  subsections,
  initialSectionId,
  initialSubsectionId,
  editing,
  onClose,
  onSaved,
}: LessonModalProps) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-[2px] p-4">
      <div className="w-full max-w-2xl max-h-[92vh] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-lg flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            {editing ? 'Edit Learning Content' : 'Add Learning Content'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-md cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">
          <LessonEditorForm
            sections={sections}
            subsections={subsections}
            initialSectionId={initialSectionId}
            initialSubsectionId={initialSubsectionId}
            editing={editing}
            onCancel={onClose}
            onSaved={(id) => {
              onSaved(id);
              onClose();
            }}
          />
        </div>
      </div>
    </div>
  );
}
