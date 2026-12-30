import { useState } from 'react';
import { ArrowLeft, Download, ExternalLink, FileText, Pencil, Trash2, X } from 'lucide-react';
import type { Attachment, Lesson, Section, Subsection } from '../types/devops';
import { formatBytes, formatDate, isSafeHref } from '../lib/validation';
import { MarkdownContent } from './MarkdownContent';
import { SafeImage } from './SafeImage';

interface LessonDetailProps {
  lesson: Lesson;
  section?: Section;
  subsection?: Subsection;
  isAdmin: boolean;
  onBack: () => void;
  onEdit: (lesson: Lesson) => void;
  onDelete: (lesson: Lesson) => void;
}

export function LessonDetail({
  lesson,
  section,
  subsection,
  isAdmin,
  onBack,
  onEdit,
  onDelete,
}: LessonDetailProps) {
  const [lightboxImage, setLightboxImage] = useState<Attachment | null>(null);
  const [previewPdf, setPreviewPdf] = useState<Attachment | null>(null);

  const images = (lesson.attachments || []).filter((a) => a.kind === 'image' && isSafeHref(a.url));
  const pdfs = (lesson.attachments || []).filter((a) => a.kind === 'pdf' && isSafeHref(a.url));

  return (
    <article className="max-w-3xl">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to {section?.title || 'Sections'}
        </button>

        {isAdmin && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onEdit(lesson)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit
            </button>
            <button
              type="button"
              onClick={() => onDelete(lesson)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-red-700 dark:text-red-300 bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete
            </button>
          </div>
        )}
      </div>

      <div className="pb-6 border-b border-slate-200 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-3">
          <span>{section?.title || 'DevOps'}</span>
          {subsection && (
            <>
              <span aria-hidden="true">/</span>
              <span>{subsection.title}</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>Updated {formatDate(lesson.updatedAt || lesson.createdAt)}</span>
          <span aria-hidden="true">·</span>
          <span>{lesson.authorName}</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight leading-tight">
          {lesson.title}
        </h1>
      </div>

      <div className="py-6">
        <MarkdownContent content={lesson.description} />
      </div>

      {images.length > 0 && (
        <section className="pt-6 border-t border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-4">Attached Images</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {images.map((img) => (
              <button
                key={img.id}
                type="button"
                onClick={() => setLightboxImage(img)}
                className="group text-left border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700 transition-colors cursor-pointer"
              >
                <div className="aspect-[4/3] w-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <SafeImage
                    src={img.url}
                    alt={img.name}
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                  />
                </div>
                <div className="px-3 py-2 flex items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-xs text-slate-700 dark:text-slate-300 truncate">{img.name}</span>
                  <span className="text-xs text-slate-400 tabular-nums shrink-0">{formatBytes(img.size)}</span>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {pdfs.length > 0 && (
        <section className="pt-6 mt-6 border-t border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-4">PDF Documents</h2>
          <ul className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg bg-white dark:bg-slate-900">
            {pdfs.map((pdf) => (
              <li key={pdf.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">{pdf.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">PDF · {formatBytes(pdf.size)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setPreviewPdf(pdf)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Preview
                  </button>
                  <a
                    href={`${pdf.url}?download=1`}
                    download={pdf.name}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download
                  </a>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4"
          onClick={() => setLightboxImage(null)}
        >
          <div className="relative max-w-4xl w-full bg-white dark:bg-slate-900 rounded-xl overflow-hidden shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800">
              <span className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">{lightboxImage.name}</span>
              <button type="button" onClick={() => setLightboxImage(null)} className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 bg-slate-50 dark:bg-slate-950 flex items-center justify-center max-h-[80vh] overflow-auto">
              <SafeImage src={lightboxImage.url} alt={lightboxImage.name} className="max-h-[72vh] w-auto rounded" />
            </div>
          </div>
        </div>
      )}

      {previewPdf && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4"
          onClick={() => setPreviewPdf(null)}
        >
          <div className="relative max-w-5xl w-full h-[88vh] bg-white dark:bg-slate-900 rounded-xl overflow-hidden shadow-2xl flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800 shrink-0">
              <span className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate">{previewPdf.name}</span>
              <div className="flex items-center gap-2">
                <a
                  href={`${previewPdf.url}?download=1`}
                  download={previewPdf.name}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </a>
                <button type="button" onClick={() => setPreviewPdf(null)} className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <iframe src={previewPdf.url} title={previewPdf.name} className="w-full flex-1 bg-slate-100 dark:bg-slate-950" />
          </div>
        </div>
      )}
    </article>
  );
}
