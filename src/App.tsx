import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  FilePlus2,
  FolderPlus,
  Layers,
  Loader2,
  LogOut,
  Menu,
  Moon,
  Paperclip,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { logoutCustomAdmin } from './lib/adminSession';
import { auth } from './lib/firebase';
import {
  checkIsAdmin,
  deleteLesson,
  deleteSectionCascade,
  deleteSubsectionCascade,
  loadKnowledgeBase,
  seedStarterCurriculum,
} from './lib/repository';
import { formatDate } from './lib/validation';
import type { Lesson, Section, Subsection } from './types/devops';
import { AdminDashboard } from './components/AdminDashboard';
import { AdminLoginPage } from './components/AdminLoginPage';
import { AuthModal, type AuthMode } from './components/AuthModal';
import { ConfirmDialog } from './components/ConfirmDialog';
import { LessonFormModal, SectionFormModal, SubsectionFormModal } from './components/ContentForms';
import { LessonDetail } from './components/LessonDetail';
import { SafeImage } from './components/SafeImage';
import { SectionIcon } from './components/SectionIcon';

const HERO_IMAGE = '/src/assets/images/hero_devops_architecture_1798476037318.jpg';
const CONTAINERS_IMAGE = '/src/assets/images/devops_containers_guide_1798476038142.jpg';
const PIPELINE_IMAGE = '/src/assets/images/devops_pipeline_guide_1798476035543.jpg';
const THEME_STORAGE_KEY = 'devops-opensource-theme';

type ViewState =
  | { type: 'home' }
  | { type: 'sections' }
  | { type: 'section'; sectionId: string; subsectionId?: string }
  | { type: 'lesson'; lessonId: string }
  | { type: 'admin-login' }
  | { type: 'admin' };

type PendingDelete =
  | { kind: 'section'; section: Section }
  | { kind: 'subsection'; subsection: Subsection }
  | { kind: 'lesson'; lesson: Lesson }
  | null;

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isFirebaseAdmin, setIsFirebaseAdmin] = useState(false);
  const [localAdmin, setLocalAdmin] = useState<{ username: string } | null>(null);

  const isAdmin = Boolean(localAdmin || isFirebaseAdmin);
  const adminSource: 'local-admin' | 'firebase-admin' | null = localAdmin
    ? 'local-admin'
    : isFirebaseAdmin
      ? 'firebase-admin'
      : null;
  const adminName =
    localAdmin?.username ||
    firebaseUser?.displayName ||
    firebaseUser?.email?.split('@')[0] ||
    'Admin';

  const [sections, setSections] = useState<Section[]>([]);
  const [subsections, setSubsections] = useState<Subsection[]>([]);
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [dataError, setDataError] = useState('');

  const [view, setView] = useState<ViewState>({ type: 'home' });
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [toast, setToast] = useState<string>('');
  const [seeding, setSeeding] = useState(false);

  // Modals
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<AuthMode>('signin');
  const [sectionModal, setSectionModal] = useState<{ open: boolean; editing: Section | null }>({
    open: false,
    editing: null,
  });
  const [subsectionModal, setSubsectionModal] = useState<{
    open: boolean;
    editing: Subsection | null;
    sectionId?: string;
  }>({ open: false, editing: null });
  const [lessonModal, setLessonModal] = useState<{
    open: boolean;
    editing: Lesson | null;
    sectionId?: string;
    subsectionId?: string;
  }>({ open: false, editing: null });
  const [pendingDelete, setPendingDelete] = useState<PendingDelete>(null);
  const [deleting, setDeleting] = useState(false);

  const addMenuRef = useRef<HTMLDivElement | null>(null);

  // Sync Tailwind dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [darkMode]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast((prev) => (prev === message ? '' : prev)), 3200);
  }, []);

  // Close Add dropdown on outside click
  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (addMenuRef.current && !addMenuRef.current.contains(e.target as Node)) {
        setAddMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  // Subscribe to Firebase Auth state (keeps Google/Email reader & owner sign-in working)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setFirebaseUser(nextUser);
      const admin = await checkIsAdmin(nextUser);
      setIsFirebaseAdmin(admin);
    });
    return unsubscribe;
  }, []);

  // Immediately load live public content (no login required!)
  const refreshData = useCallback(async () => {
    setLoadingData(true);
    setDataError('');
    try {
      const snap = await loadKnowledgeBase();
      setSections(snap.sections);
      setSubsections(snap.subsections);
      setLessons(snap.lessons);
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Unable to load learning content.');
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  const sectionById = useMemo(() => new Map(sections.map((s) => [s.id, s])), [sections]);
  const subsectionById = useMemo(() => new Map(subsections.map((s) => [s.id, s])), [subsections]);

  const toggleSectionExpand = (sectionId: string) => {
    setExpandedSections((prev) => {
      const next = new Set(prev);
      if (next.has(sectionId)) next.delete(sectionId);
      else next.add(sectionId);
      return next;
    });
  };

  const navigate = (next: ViewState) => {
    setView(next);
    setMobileMenuOpen(false);
    if (next.type === 'section') {
      setExpandedSections((prev) => new Set(prev).add(next.sectionId));
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogout = async () => {
    try {
      if (localAdmin) {
        await logoutCustomAdmin();
        setLocalAdmin(null);
      }
      if (firebaseUser) {
        await signOut(auth);
      }
      if (view.type === 'admin' || view.type === 'admin-login') {
        setView({ type: 'home' });
      }
      showToast('Logged out.');
    } catch {
      showToast('Could not log out right now.');
    }
  };

  const handleSeedStarter = async () => {
    setSeeding(true);
    try {
      await seedStarterCurriculum();
      await refreshData();
      showToast('Starter DevOps sections and lessons loaded.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load starter sections.');
    } finally {
      setSeeding(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      if (pendingDelete.kind === 'section') {
        const subIds = subsections.filter((s) => s.sectionId === pendingDelete.section.id).map((s) => s.id);
        const lessonIds = lessons.filter((l) => l.sectionId === pendingDelete.section.id).map((l) => l.id);
        await deleteSectionCascade(pendingDelete.section.id, subIds, lessonIds);
        if (view.type === 'section' && view.sectionId === pendingDelete.section.id) {
          setView({ type: 'sections' });
        }
        showToast(`Deleted "${pendingDelete.section.title}".`);
      } else if (pendingDelete.kind === 'subsection') {
        const lessonIds = lessons.filter((l) => l.subsectionId === pendingDelete.subsection.id).map((l) => l.id);
        await deleteSubsectionCascade(pendingDelete.subsection.id, lessonIds);
        if (view.type === 'section' && view.subsectionId === pendingDelete.subsection.id) {
          setView({ type: 'section', sectionId: pendingDelete.subsection.sectionId });
        }
        showToast(`Deleted "${pendingDelete.subsection.title}".`);
      } else {
        await deleteLesson(pendingDelete.lesson.id);
        if (view.type === 'lesson' && view.lessonId === pendingDelete.lesson.id) {
          setView({ type: 'section', sectionId: pendingDelete.lesson.sectionId });
        }
        showToast(`Deleted "${pendingDelete.lesson.title}".`);
      }
      await refreshData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setDeleting(false);
      setPendingDelete(null);
    }
  };

  const filteredTree = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) {
      return sections.map((sec) => ({
        section: sec,
        subs: subsections.filter((sub) => sub.sectionId === sec.id),
      }));
    }
    return sections
      .map((sec) => {
        const secMatches = sec.title.toLowerCase().includes(q) || sec.description.toLowerCase().includes(q);
        const matchingSubs = subsections.filter(
          (sub) => sub.sectionId === sec.id && (sub.title.toLowerCase().includes(q) || secMatches)
        );
        const hasMatchingLesson = lessons.some(
          (l) => l.sectionId === sec.id && l.title.toLowerCase().includes(q)
        );
        if (!secMatches && matchingSubs.length === 0 && !hasMatchingLesson) return null;
        return {
          section: sec,
          subs: secMatches ? subsections.filter((sub) => sub.sectionId === sec.id) : matchingSubs,
        };
      })
      .filter((x): x is { section: Section; subs: Subsection[] } => x !== null);
  }, [sections, subsections, lessons, searchQuery]);

  const activeSection = view.type === 'section' ? sectionById.get(view.sectionId) : undefined;
  const activeLesson = view.type === 'lesson' ? lessons.find((l) => l.id === view.lessonId) : undefined;
  const isLoggedIn = Boolean(localAdmin || firebaseUser);

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="p-4 space-y-3 border-b border-slate-200 dark:border-slate-800">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search topics..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
          />
        </div>

        {isAdmin && (
          <div className="relative" ref={addMenuRef}>
            <button
              type="button"
              onClick={() => setAddMenuOpen((prev) => !prev)}
              className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add
              <ChevronDown className="w-3.5 h-3.5 ml-auto opacity-80" />
            </button>
            {addMenuOpen && (
              <div className="absolute left-0 right-0 mt-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg py-1 z-30">
                <button
                  type="button"
                  onClick={() => {
                    setAddMenuOpen(false);
                    setSectionModal({ open: true, editing: null });
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <FolderPlus className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                  New Section
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddMenuOpen(false);
                    setSubsectionModal({
                      open: true,
                      editing: null,
                      sectionId: view.type === 'section' ? view.sectionId : sections[0]?.id,
                    });
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Layers className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                  New Subsection
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddMenuOpen(false);
                    setLessonModal({
                      open: true,
                      editing: null,
                      sectionId: view.type === 'section' ? view.sectionId : sections[0]?.id,
                      subsectionId: view.type === 'section' ? view.subsectionId : '',
                    });
                  }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <FilePlus2 className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                  New Content
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto p-3 space-y-1" aria-label="Learning sections">
        {loadingData ? (
          <div className="space-y-2 p-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className="h-8 bg-slate-100 dark:bg-slate-800 rounded-md animate-pulse" />
            ))}
          </div>
        ) : filteredTree.length === 0 ? (
          <p className="px-3 py-6 text-xs text-slate-500 dark:text-slate-400 text-center">
            {sections.length === 0 ? 'No sections published yet.' : 'No topics match your search.'}
          </p>
        ) : (
          filteredTree.map(({ section, subs }) => {
            const isSelected = view.type === 'section' && view.sectionId === section.id && !view.subsectionId;
            const isExpanded = expandedSections.has(section.id) || Boolean(searchQuery.trim());
            const lessonCount = lessons.filter((l) => l.sectionId === section.id).length;

            return (
              <div key={section.id}>
                <div
                  className={`flex items-center gap-1 rounded-lg transition-colors ${
                    isSelected
                      ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-900 dark:text-teal-200'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleSectionExpand(section.id)}
                    className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer shrink-0"
                    aria-label={isExpanded ? `Collapse ${section.title}` : `Expand ${section.title}`}
                  >
                    {subs.length > 0 ? (
                      isExpanded ? (
                        <ChevronDown className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5" />
                      )
                    ) : (
                      <span className="w-3.5 h-3.5 block" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate({ type: 'section', sectionId: section.id })}
                    className="flex-1 flex items-center gap-2 py-2 pr-3 text-sm font-medium text-left min-w-0 cursor-pointer"
                  >
                    <SectionIcon iconKey={section.iconKey} className="w-4 h-4 shrink-0 opacity-80" />
                    <span className="truncate">{section.title}</span>
                    {lessonCount > 0 && (
                      <span className="ml-auto text-[11px] text-slate-400 tabular-nums shrink-0">
                        {lessonCount}
                      </span>
                    )}
                  </button>
                </div>

                {isExpanded && subs.length > 0 && (
                  <div className="ml-6 pl-3 mt-0.5 mb-1.5 border-l border-slate-200 dark:border-slate-800 space-y-0.5">
                    {subs.map((sub) => {
                      const subSelected =
                        view.type === 'section' &&
                        view.sectionId === section.id &&
                        view.subsectionId === sub.id;
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() =>
                            navigate({ type: 'section', sectionId: section.id, subsectionId: sub.id })
                          }
                          className={`w-full text-left px-2.5 py-1.5 rounded-md text-[13px] transition-colors truncate cursor-pointer ${
                            subSelected
                              ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 font-medium'
                              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
                          }`}
                        >
                          {sub.title}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </nav>
    </div>
  );

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      {/* Top Bar Contract: 3 clean single-line zones */}
      <header className="sticky top-0 z-40 h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-8">
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="lg:hidden p-2 -ml-2 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-md cursor-pointer"
            aria-label="Open menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => navigate({ type: 'home' })}
            className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            DevOps OpenSource
          </button>
        </div>

        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
          <button
            type="button"
            onClick={() => navigate({ type: 'home' })}
            className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              view.type === 'home'
                ? 'text-teal-700 dark:text-teal-400'
                : 'hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Home
          </button>
          <button
            type="button"
            onClick={() => navigate({ type: 'sections' })}
            className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              view.type === 'sections' || view.type === 'section' || view.type === 'lesson'
                ? 'text-teal-700 dark:text-teal-400'
                : 'hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Sections
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => navigate({ type: 'admin' })}
              className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                view.type === 'admin'
                  ? 'text-teal-700 dark:text-teal-400'
                  : 'hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Admin
            </button>
          )}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setDarkMode((prev) => !prev)}
            className="p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors cursor-pointer shrink-0"
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            title={darkMode ? 'Light mode' : 'Dark mode'}
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {isLoggedIn ? (
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Logout
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setAuthModalMode('signin');
                setAuthModalOpen(true);
              }}
              className="px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          )}
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:flex w-[264px] shrink-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex-col sticky top-16 h-[calc(100vh-4rem)]">
          {sidebarContent}
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="fixed inset-0 bg-slate-900/50" onClick={() => setMobileMenuOpen(false)} />
            <aside className="relative w-72 max-w-[85vw] bg-white dark:bg-slate-900 h-full shadow-xl flex flex-col">
              <div className="h-14 px-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="font-semibold text-slate-900 dark:text-slate-100">DevOps OpenSource</span>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  aria-label="Close menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="px-4 pt-3 flex items-center gap-4 text-sm font-medium border-b border-slate-100 dark:border-slate-800 pb-3">
                <button type="button" onClick={() => navigate({ type: 'home' })} className="text-slate-700 dark:text-slate-300 cursor-pointer">
                  Home
                </button>
                <button type="button" onClick={() => navigate({ type: 'sections' })} className="text-slate-700 dark:text-slate-300 cursor-pointer">
                  Sections
                </button>
                {isAdmin && (
                  <button type="button" onClick={() => navigate({ type: 'admin' })} className="text-teal-700 dark:text-teal-400 cursor-pointer">
                    Admin
                  </button>
                )}
              </div>
              <div className="flex-1 min-h-0">{sidebarContent}</div>
            </aside>
          </div>
        )}

        {/* Main Viewport */}
        <main className="flex-1 min-w-0 flex flex-col">
          <div className="flex-1 w-full max-w-6xl mx-auto px-5 sm:px-8 lg:px-12 py-8 sm:py-10">
            {dataError && (
              <div className="mb-6 p-4 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
                {dataError}
              </div>
            )}

            {/* HOME VIEW */}
            {view.type === 'home' && (
              <div className="space-y-14">
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
                  <div className="lg:col-span-6 flex flex-col justify-center space-y-5">
                    <h1 className="text-3xl sm:text-4xl lg:text-[2.65rem] font-semibold tracking-tight leading-[1.15] text-slate-900 dark:text-slate-100">
                      Learn and organize DevOps in one clear place.
                    </h1>
                    <p className="text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-[54ch]">
                      A clean, beginner-friendly handbook structured from sections to subsections to practical notes, images, and PDF guides.
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => navigate({ type: 'sections' })}
                        className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors cursor-pointer"
                      >
                        Explore Sections
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => navigate({ type: 'admin' })}
                          className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          Open Admin Dashboard
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="lg:col-span-6">
                    <div className="h-full min-h-[240px] lg:min-h-[300px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                      <SafeImage
                        src={HERO_IMAGE}
                        alt="Minimalist architectural illustration of interconnected servers, containers, and cloud nodes"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  </div>
                </section>

                {/* Learning Path Highlights */}
                <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col">
                    <div className="aspect-[16/9] bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <SafeImage
                        src={CONTAINERS_IMAGE}
                        alt="Modular containers illustration for Docker and Kubernetes"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-6">
                      <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Containers & Orchestration</p>
                      <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                        Docker and Kubernetes
                      </h2>
                      <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        Package applications cleanly, run local multi-service stacks, and scale deployments step by step.
                      </p>
                    </div>
                  </div>

                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col">
                    <div className="aspect-[16/9] bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <SafeImage
                        src={PIPELINE_IMAGE}
                        alt="Automated pipeline track illustration for CI/CD, Jenkins, Terraform, and AWS"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-6">
                      <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">Automation & Cloud</p>
                      <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100 mb-1.5">
                        CI/CD, Jenkins, Terraform & AWS
                      </h2>
                      <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        Build repeatable delivery pipelines and provision cloud infrastructure using code and playbooks.
                      </p>
                    </div>
                  </div>
                </section>

                {/* Browse Sections Grid */}
                <section className="space-y-5">
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">Sections</h2>
                      <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                        Organized as Section → Subsection → Learning Content.
                      </p>
                    </div>
                    {isAdmin && sections.length === 0 && (
                      <button
                        type="button"
                        onClick={handleSeedStarter}
                        disabled={seeding}
                        className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer disabled:opacity-60"
                      >
                        {seeding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                        Load Starter Sections
                      </button>
                    )}
                  </div>

                  {loadingData ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {[1, 2, 3, 4, 5, 6].map((n) => (
                        <div key={n} className="h-32 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl animate-pulse" />
                      ))}
                    </div>
                  ) : sections.length === 0 ? (
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
                      <p className="text-base font-medium text-slate-900 dark:text-slate-100">
                        Your DevOps library is ready to be populated.
                      </p>
                      <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                        {isAdmin
                          ? 'Load the 10 starter DevOps sections or create your own from the Admin Dashboard.'
                          : 'Use Admin Login below to add sections, subsections, notes, images, and PDF guides.'}
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {sections.map((sec) => {
                        const subCount = subsections.filter((sub) => sub.sectionId === sec.id).length;
                        const lessonCount = lessons.filter((l) => l.sectionId === sec.id).length;
                        return (
                          <button
                            key={sec.id}
                            type="button"
                            onClick={() => navigate({ type: 'section', sectionId: sec.id })}
                            className="group text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-700/50 dark:hover:border-teal-500/50 rounded-xl p-5 transition-colors flex flex-col cursor-pointer"
                          >
                            <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-teal-700 dark:text-teal-400 flex items-center justify-center mb-3.5">
                              <SectionIcon iconKey={sec.iconKey} className="w-4 h-4" />
                            </div>
                            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 group-hover:text-teal-800 dark:group-hover:text-teal-300 transition-colors">
                              {sec.title}
                            </h3>
                            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 line-clamp-2 flex-1 leading-relaxed">
                              {sec.description || 'Explore learning notes and attached guides.'}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-4 tabular-nums">
                              {subCount} {subCount === 1 ? 'subsection' : 'subsections'} · {lessonCount}{' '}
                              {lessonCount === 1 ? 'lesson' : 'lessons'}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Recently Updated Lessons */}
                {lessons.length > 0 && (
                  <section className="space-y-4">
                    <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">Recently Updated</h2>
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
                      {lessons.slice(0, 6).map((lesson) => {
                        const sec = sectionById.get(lesson.sectionId);
                        const sub = subsectionById.get(lesson.subsectionId);
                        return (
                          <button
                            key={lesson.id}
                            type="button"
                            onClick={() => navigate({ type: 'lesson', lessonId: lesson.id })}
                            className="w-full text-left px-5 py-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors flex flex-wrap items-center justify-between gap-3 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{lesson.title}</h3>
                              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                {sec?.title || 'DevOps'}
                                {sub ? ` / ${sub.title}` : ''}
                                {' · '}
                                {formatDate(lesson.updatedAt || lesson.createdAt)}
                              </p>
                            </div>
                            <div className="flex items-center gap-3 text-xs text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                              {lesson.attachments?.length > 0 && (
                                <span className="inline-flex items-center gap-1">
                                  <Paperclip className="w-3.5 h-3.5" />
                                  {lesson.attachments.length}
                                </span>
                              )}
                              <ArrowRight className="w-4 h-4 text-slate-400" />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}
              </div>
            )}

            {/* ALL SECTIONS DIRECTORY */}
            {view.type === 'sections' && (
              <div className="space-y-6">
                <div className="flex flex-wrap items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <h1 className="text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
                      All Sections
                    </h1>
                    <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                      Choose a topic to browse subsections, notes, images, and downloadable PDFs.
                    </p>
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setSectionModal({ open: true, editing: null })}
                      className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      Add Section
                    </button>
                  )}
                </div>

                {sections.length === 0 ? (
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
                    <p className="text-sm text-slate-600 dark:text-slate-400">No sections have been added yet.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {sections.map((sec) => {
                      const secSubs = subsections.filter((s) => s.sectionId === sec.id);
                      const lessonCount = lessons.filter((l) => l.sectionId === sec.id).length;
                      return (
                        <button
                          key={sec.id}
                          type="button"
                          onClick={() => navigate({ type: 'section', sectionId: sec.id })}
                          className="group text-left bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-teal-700/50 dark:hover:border-teal-500/50 rounded-xl p-5 transition-colors flex flex-col cursor-pointer"
                        >
                          <div className="flex items-center justify-between mb-3.5">
                            <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-teal-700 dark:text-teal-400 flex items-center justify-center">
                              <SectionIcon iconKey={sec.iconKey} className="w-4 h-4" />
                            </div>
                            <span className="text-xs text-slate-400 tabular-nums">{lessonCount} lessons</span>
                          </div>
                          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 group-hover:text-teal-800 dark:group-hover:text-teal-300 transition-colors">
                            {sec.title}
                          </h2>
                          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 line-clamp-2 leading-relaxed flex-1">
                            {sec.description}
                          </p>
                          {secSubs.length > 0 && (
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-4 truncate">
                              {secSubs.map((s) => s.title).join(' · ')}
                            </p>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* SECTION VIEW */}
            {view.type === 'section' && activeSection && (() => {
              const secSubs = subsections.filter((sub) => sub.sectionId === activeSection.id);
              const visibleLessons = lessons.filter((l) => {
                if (l.sectionId !== activeSection.id) return false;
                if (view.subsectionId) return l.subsectionId === view.subsectionId;
                return true;
              });
              const activeSub = view.subsectionId ? subsectionById.get(view.subsectionId) : undefined;

              return (
                <div className="space-y-6">
                  <div className="pb-6 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-start justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <button
                          type="button"
                          onClick={() => navigate({ type: 'sections' })}
                          className="hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                        >
                          Sections
                        </button>
                        <span aria-hidden="true">/</span>
                        <span className="text-slate-700 dark:text-slate-300 font-medium">{activeSection.title}</span>
                        {activeSub && (
                          <>
                            <span aria-hidden="true">/</span>
                            <span className="text-slate-700 dark:text-slate-300 font-medium">{activeSub.title}</span>
                          </>
                        )}
                      </div>
                      <h1 className="text-2xl sm:text-3xl font-semibold text-slate-900 dark:text-slate-100 tracking-tight">
                        {activeSub ? activeSub.title : activeSection.title}
                      </h1>
                      <p className="text-sm text-slate-600 dark:text-slate-400 max-w-2xl leading-relaxed">
                        {activeSub?.description || activeSection.description || 'Browse learning notes in this topic.'}
                      </p>
                    </div>

                    {isAdmin && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setSectionModal({ open: true, editing: activeSection })}
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Edit Section
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setSubsectionModal({ open: true, editing: null, sectionId: activeSection.id })
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                        >
                          <Plus className="w-4 h-4" />
                          Add Subsection
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setLessonModal({
                              open: true,
                              editing: null,
                              sectionId: activeSection.id,
                              subsectionId: view.subsectionId || '',
                            })
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer whitespace-nowrap"
                        >
                          <Plus className="w-4 h-4" />
                          Add Content
                        </button>
                      </div>
                    )}
                  </div>

                  {secSubs.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg w-fit max-w-full">
                      <button
                        type="button"
                        onClick={() => navigate({ type: 'section', sectionId: activeSection.id })}
                        className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                          !view.subsectionId
                            ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                            : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                        }`}
                      >
                        All
                      </button>
                      {secSubs.map((sub) => (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() =>
                            navigate({ type: 'section', sectionId: activeSection.id, subsectionId: sub.id })
                          }
                          className={`px-3 py-1.5 text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                            view.subsectionId === sub.id
                              ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {sub.title}
                        </button>
                      ))}
                    </div>
                  )}

                  {visibleLessons.length === 0 ? (
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
                      <p className="text-sm text-slate-600 dark:text-slate-400">No learning content posted here yet.</p>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() =>
                            setLessonModal({
                              open: true,
                              editing: null,
                              sectionId: activeSection.id,
                              subsectionId: view.subsectionId || '',
                            })
                          }
                          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                          Add First Entry
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
                      {visibleLessons.map((lesson) => {
                        const sub = subsectionById.get(lesson.subsectionId);
                        return (
                          <button
                            key={lesson.id}
                            type="button"
                            onClick={() => navigate({ type: 'lesson', lessonId: lesson.id })}
                            className="w-full text-left px-6 py-5 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors flex items-start justify-between gap-4 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{lesson.title}</h3>
                              <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 line-clamp-2 max-w-2xl leading-relaxed">
                                {lesson.description.replace(/[#`*]/g, '').trim()}
                              </p>
                              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-2.5 tabular-nums">
                                <span>{sub ? sub.title : 'General'}</span>
                                <span aria-hidden="true">·</span>
                                <span>{formatDate(lesson.updatedAt || lesson.createdAt)}</span>
                                {lesson.attachments?.length > 0 && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>
                                      {lesson.attachments.length}{' '}
                                      {lesson.attachments.length === 1 ? 'attachment' : 'attachments'}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                            <ArrowRight className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* LESSON VIEW */}
            {view.type === 'lesson' && activeLesson && (
              <LessonDetail
                lesson={activeLesson}
                section={sectionById.get(activeLesson.sectionId)}
                subsection={subsectionById.get(activeLesson.subsectionId)}
                isAdmin={isAdmin}
                onBack={() =>
                  navigate({
                    type: 'section',
                    sectionId: activeLesson.sectionId,
                    subsectionId: activeLesson.subsectionId || undefined,
                  })
                }
                onEdit={(lesson) =>
                  setLessonModal({
                    open: true,
                    editing: lesson,
                    sectionId: lesson.sectionId,
                    subsectionId: lesson.subsectionId,
                  })
                }
                onDelete={(lesson) => setPendingDelete({ kind: 'lesson', lesson })}
              />
            )}

            {/* DEDICATED ADMIN LOGIN PAGE */}
            {view.type === 'admin-login' && (
              <AdminLoginPage
                onCancel={() => navigate({ type: 'home' })}
                onSuccess={(username, source) => {
                  if (source === 'local-admin') {
                    setLocalAdmin({ username });
                  }
                  showToast(`Welcome back, ${username}.`);
                  navigate({ type: 'admin' });
                }}
              />
            )}

            {/* ADMIN DASHBOARD */}
            {view.type === 'admin' &&
              (isAdmin ? (
                <AdminDashboard
                  sections={sections}
                  subsections={subsections}
                  lessons={lessons}
                  seeding={seeding}
                  adminSource={adminSource}
                  adminName={adminName}
                  onLogout={handleLogout}
                  onSeedStarter={handleSeedStarter}
                  onLessonSaved={async (lessonId) => {
                    await refreshData();
                    showToast('Published live to DevOps OpenSource.');
                    navigate({ type: 'lesson', lessonId });
                  }}
                  onOpenSectionModal={(editing = null) => setSectionModal({ open: true, editing })}
                  onOpenSubsectionModal={(editing = null, sectionId) =>
                    setSubsectionModal({ open: true, editing, sectionId })
                  }
                  onDeleteSection={(section) => setPendingDelete({ kind: 'section', section })}
                  onDeleteSubsection={(subsection) => setPendingDelete({ kind: 'subsection', subsection })}
                  onEditLesson={(lesson) =>
                    setLessonModal({
                      open: true,
                      editing: lesson,
                      sectionId: lesson.sectionId,
                      subsectionId: lesson.subsectionId,
                    })
                  }
                  onDeleteLesson={(lesson) => setPendingDelete({ kind: 'lesson', lesson })}
                  onViewLesson={(lesson) => navigate({ type: 'lesson', lessonId: lesson.id })}
                />
              ) : (
                <AdminLoginPage
                  onCancel={() => navigate({ type: 'home' })}
                  onSuccess={(username, source) => {
                    if (source === 'local-admin') {
                      setLocalAdmin({ username });
                    }
                    showToast(`Welcome back, ${username}.`);
                    navigate({ type: 'admin' });
                  }}
                />
              ))}
          </div>

          <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-5 mt-auto">
            <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
              <span>DevOps OpenSource · Organized learning notes and guides</span>
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  onClick={() => navigate({ type: 'home' })}
                  className="hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                >
                  Home
                </button>
                <button
                  type="button"
                  onClick={() => navigate({ type: 'sections' })}
                  className="hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                >
                  Sections
                </button>
                <button
                  type="button"
                  onClick={() => navigate({ type: isAdmin ? 'admin' : 'admin-login' })}
                  className="hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                >
                  {isAdmin ? 'Admin Dashboard' : 'Admin Login'}
                </button>
              </div>
            </div>
          </footer>
        </main>
      </div>

      {/* Toast Feedback */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-2.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-sm shadow-lg">
          {toast}
        </div>
      )}

      {/* Auth Modal for regular reader sign-in/up */}
      <AuthModal
        open={authModalOpen}
        initialMode={authModalMode}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={() => showToast('Signed in successfully.')}
      />

      {/* Admin Content Modals */}
      <SectionFormModal
        open={sectionModal.open}
        editing={sectionModal.editing}
        defaultOrder={sections.length + 1}
        onClose={() => setSectionModal({ open: false, editing: null })}
        onSaved={async () => {
          await refreshData();
          showToast(sectionModal.editing ? 'Section updated & published.' : 'Section created & published.');
        }}
      />

      <SubsectionFormModal
        open={subsectionModal.open}
        sections={sections}
        initialSectionId={subsectionModal.sectionId}
        editing={subsectionModal.editing}
        defaultOrder={
          subsections.filter((s) => s.sectionId === (subsectionModal.sectionId || sections[0]?.id)).length + 1
        }
        onClose={() => setSubsectionModal({ open: false, editing: null })}
        onSaved={async () => {
          await refreshData();
          showToast(subsectionModal.editing ? 'Subsection updated & published.' : 'Subsection created & published.');
        }}
      />

      <LessonFormModal
        open={lessonModal.open}
        sections={sections}
        subsections={subsections}
        initialSectionId={lessonModal.sectionId}
        initialSubsectionId={lessonModal.subsectionId}
        editing={lessonModal.editing}
        onClose={() => setLessonModal({ open: false, editing: null })}
        onSaved={async (lessonId) => {
          await refreshData();
          showToast(lessonModal.editing ? 'Content updated & published.' : 'Content published.');
          navigate({ type: 'lesson', lessonId });
        }}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        loading={deleting}
        title={
          pendingDelete?.kind === 'section'
            ? `Delete "${pendingDelete.section.title}"?`
            : pendingDelete?.kind === 'subsection'
              ? `Delete "${pendingDelete.subsection.title}"?`
              : pendingDelete?.kind === 'lesson'
                ? `Delete "${pendingDelete.lesson.title}"?`
                : 'Confirm delete'
        }
        description={
          pendingDelete?.kind === 'section'
            ? 'This will also remove all subsections and lessons inside this section. This action cannot be undone.'
            : pendingDelete?.kind === 'subsection'
              ? 'This will also remove all lessons inside this subsection. This action cannot be undone.'
              : 'This learning entry will be permanently removed.'
        }
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
