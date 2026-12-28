import { lazy, Suspense, useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { TopAppBar, BottomNavBar } from './components/Navigation';
import { MoreSheet, PhoneHeader, PhoneTabBar } from './components/PhoneShell';
import { AuthModal } from './components/AuthModal';
import { UploadZone, type ExtractedUpload } from './components/UploadZone';
import { StatusPanel } from './components/StatusPanel';
import { ConceptCard } from './components/ConceptCard';
import { HeroScreen } from './components/HeroScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AccountDialog } from './components/AccountDialog';
import { CommandPalette, screenCommands, type Command } from './components/CommandPalette';
import type { SearchMode } from './components/SearchScreen';
import {
  AskCitation,
  AskTurn,
  Concept,
  ConceptCategory,
  DocumentResult,
  GraphData,
  GraphMode,
  SavedGraph,
  SearchHit,
  SourceFocus,
  UploadStatus,
  User,
} from './types';
import { ApiError, apiFetch, exportDocument, fetchCurrentUser, setToken, toGraphData } from './lib/api';
import { cn } from './lib/utils';
import { navigate, SCREEN_TITLES, useRoute, type Screen } from './lib/router';
import { useTheme } from './lib/theme';
import { usePhone } from './lib/phone';
import { switchProcessingMode, useProcessingBusy } from './lib/processingMode';
import { ProcessingModeToggle } from './components/ProcessingModeToggle';
import { applyDocumentFieldPolicy } from './lib/fieldPolicy';

// Home and Upload load with the app; the others when first opened (or when the browser is idle).
const screens = {
  graph: () => import('./components/GraphScreen'),
  details: () => import('./components/DetailsScreen'),
  history: () => import('./components/HistoryScreen'),
  insights: () => import('./components/InsightsScreen'),
  document: () => import('./components/DocumentScreen'),
  packets: () => import('./components/PacketScreen'),
  search: () => import('./components/SearchScreen'),
};
const GraphScreen = lazy(() => screens.graph().then(m => ({ default: m.GraphScreen })));
const DetailsScreen = lazy(() => screens.details().then(m => ({ default: m.DetailsScreen })));
const HistoryScreen = lazy(() => screens.history().then(m => ({ default: m.HistoryScreen })));
const InsightsScreen = lazy(() => screens.insights().then(m => ({ default: m.InsightsScreen })));
const DocumentScreen = lazy(() => screens.document().then(m => ({ default: m.DocumentScreen })));
const PacketScreen = lazy(() => screens.packets().then(m => ({ default: m.PacketScreen })));
const SearchScreen = lazy(() => screens.search().then(m => ({ default: m.SearchScreen })));
const whenIdle = (fn: () => void) =>
  window.requestIdleCallback ? window.requestIdleCallback(fn, { timeout: 4000 }) : window.setTimeout(fn, 1500);

const LAST_GRAPH_KEY = 'doxentra_last_graph';
const NO_NODES = new Set<string>();
const LAST_DOCS_KEY = 'doxentra_last_docs';
const MASK_KEY = 'doxentra_mask_pii';

const CATEGORY_BY_TYPE: Record<string, ConceptCategory> = {
  major: 'Core Concept',
  header: 'Main Topic',
  'sub-topic': 'Sub-topic',
  concept: 'Key Detail',
};

function loadLastGraph(): GraphData | null {
  try {
    const raw = sessionStorage.getItem(LAST_GRAPH_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function loadLastDocs(): DocumentResult[] {
  try {
    const raw = sessionStorage.getItem(LAST_DOCS_KEY);
    return raw ? JSON.parse(raw).map(applyDocumentFieldPolicy) : [];
  } catch {
    return [];
  }
}

export default function App() {
  const route = useRoute();
  const currentScreen = route.screen;
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showAccount, setShowAccount] = useState(false);
  const [showPalette, setShowPalette] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const { theme, toggleTheme } = useTheme();
  const processingBusy = useProcessingBusy();
  const [uploads, setUploads] = useState<UploadStatus[]>([]);
  const [graphData, setGraphData] = useState<GraphData | null>(loadLastGraph);
  const [viewedNodeIds, setViewedNodeIds] = useState<Set<string>>(new Set());
  // Document intelligence: documents of this session, the open one, and the selected field.
  const [recentDocs, setRecentDocs] = useState<DocumentResult[]>(loadLastDocs);
  const [lastDocId, setLastDocId] = useState<string | null>(() => loadLastDocs()[0]?.id ?? null);
  // The address decides which document is open; without one, the last opened.
  const currentDocId = route.documentId ?? lastDocId;
  const [linkError, setLinkError] = useState<string | null>(null);
  const [selectedFieldKey, setSelectedFieldKey] = useState<string | null>(null);
  // A cited passage (not a field) to show on its page.
  const [sourceFocus, setSourceFocus] = useState<SourceFocus | null>(null);
  const phone = usePhone();
  const [showMore, setShowMore] = useState(false);
  // Search screen: plain search or questions to the documents (kept while navigating).
  const [searchMode, setSearchMode] = useState<SearchMode>('search');
  const [askTurns, setAskTurns] = useState<AskTurn[]>([]);
  const [askScope, setAskScope] = useState('');
  // Personal data masked on the document page, in exports and in the entity graph (kept per tab).
  const [maskPii, setMaskPii] = useState(() => {
    try {
      return sessionStorage.getItem(MASK_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [maskedDoc, setMaskedDoc] = useState<{ doc: DocumentResult | null; error: string | null }>({
    doc: null,
    error: null,
  });
  // Graph screen: the concept map, or the people & documents of the workspace.
  const [graphMode, setGraphMode] = useState<GraphMode>('concepts');
  const [entityGraph, setEntityGraph] = useState<{ data: GraphData | null; loading: boolean; error: string | null }>({
    data: null,
    loading: false,
    error: null,
  });
  // Original files of this session, so a concept map can be built without signing in.
  const uploadedFiles = useRef(new Map<string, File>());
  const currentDoc = recentDocs.find(d => d.id === currentDocId) || null;
  // The document whose selected field or passage is on screen.
  const focusedDocId = useRef(currentDocId);

  const setCurrentScreen = (screen: Screen) => navigate(screen, screen === 'document' ? lastDocId : null);

  useEffect(() => {
    whenIdle(() =>
      Object.values(screens).forEach(load =>
        load().catch(() => {
          /* loaded again when opened */
        }),
      ),
    );
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setShowPalette(open => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // A document reached by its address (link, reload, back button) may not be loaded yet.
  const linkedDocLoaded = !route.documentId || recentDocs.some(d => d.id === route.documentId);
  useEffect(() => {
    if (!route.documentId) return;
    const id = route.documentId;
    if (focusedDocId.current !== id) {
      focusedDocId.current = id;
      setSelectedFieldKey(null);
      setSourceFocus(null);
    }
    setLinkError(null);
    if (linkedDocLoaded) return setLastDocId(id);
    let cancelled = false;
    apiFetch<DocumentResult>(`/documents/${encodeURIComponent(id)}`)
      .then(doc => {
        if (cancelled) return;
        setRecentDocs(prev => [doc, ...prev.filter(d => d.id !== doc.id)].slice(0, 10));
        setLastDocId(id);
      })
      .catch(
        err =>
          !cancelled &&
          setLinkError(
            err instanceof ApiError && (err.status === 404 || err.status === 401)
              ? 'This document was deleted, or belongs to another account or browser.'
              : err instanceof Error
                ? err.message
                : 'Could not open the document.',
          ),
      );
    return () => {
      cancelled = true;
    };
  }, [route.documentId, linkedDocLoaded, user?.id]);

  useEffect(() => {
    // File names can hold personal data, so they stay out of the title while masked.
    const name =
      currentScreen === 'document' && currentDoc && !maskPii
        ? currentDoc.title || currentDoc.filename
        : SCREEN_TITLES[currentScreen];
    document.title =
      currentScreen === 'hero' ? 'Doxentra - Document Intelligence & Knowledge Mapping' : `${name} · Doxentra`;
  }, [currentScreen, currentDoc, maskPii]);

  // Scroll to top on screen change
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [currentScreen]);

  // Restore the signed-in user from the saved token
  useEffect(() => {
    fetchCurrentUser().then(u => u && setUser(u));
  }, []);

  // Keep the current map across page reloads (per browser tab)
  useEffect(() => {
    try {
      if (graphData) sessionStorage.setItem(LAST_GRAPH_KEY, JSON.stringify(graphData));
    } catch {
      /* storage full or unavailable */
    }
  }, [graphData]);

  useEffect(() => {
    try {
      sessionStorage.setItem(LAST_DOCS_KEY, JSON.stringify(recentDocs.slice(0, 10)));
    } catch {
      /* storage full or unavailable */
    }
  }, [recentDocs]);

  useEffect(() => {
    try {
      sessionStorage.setItem(MASK_KEY, maskPii ? '1' : '0');
    } catch {
      /* storage unavailable */
    }
  }, [maskPii]);

  // The masked document comes from the server, so nothing personal is ever rendered.
  useEffect(() => {
    if (!maskPii || !currentDoc) return;
    let cancelled = false;
    apiFetch<DocumentResult>(`/documents/${encodeURIComponent(currentDoc.id)}?redact=1`)
      .then(doc => !cancelled && setMaskedDoc({ doc, error: null }))
      .catch(
        err =>
          !cancelled &&
          setMaskedDoc({
            doc: null,
            error:
              err instanceof ApiError && err.status === 404
                ? 'This result is not saved for this account, so it cannot be masked. Upload it again to mask it.'
                : err instanceof Error
                  ? err.message
                  : 'Could not mask this document.',
          }),
      );
    return () => {
      cancelled = true;
    };
  }, [maskPii, currentDoc?.id, currentDoc?.auditCount]);

  // The entity graph is rebuilt each time it is shown: documents change in between.
  useEffect(() => {
    if (currentScreen !== 'graph' || graphMode !== 'entities') return;
    let cancelled = false;
    setEntityGraph(g => ({ ...g, loading: true, error: null }));
    apiFetch<GraphData>(`/entity-graph${maskPii ? '?redact=1' : ''}`)
      .then(
        g =>
          !cancelled && setEntityGraph({ data: { ...g, filename: '', kind: 'entities' }, loading: false, error: null }),
      )
      .catch(
        err =>
          !cancelled &&
          setEntityGraph({
            data: null,
            loading: false,
            error: err instanceof Error ? err.message : 'Could not load the graph.',
          }),
      );
    return () => {
      cancelled = true;
    };
  }, [currentScreen, graphMode, user?.id, recentDocs.length, maskPii]);

  const concepts: Concept[] = useMemo(() => {
    if (!graphData) return [];
    const order = ['major', 'header', 'sub-topic', 'concept'];
    return [...graphData.nodes]
      .sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type) || (b.importance || 0) - (a.importance || 0))
      .slice(0, 12)
      .map(n => ({
        id: n.id,
        title: n.label,
        description: n.desc || 'Concept extracted from your document.',
        category: CATEGORY_BY_TYPE[n.type] || 'Key Detail',
        tags: [graphData.metadata.category || 'General'].filter(Boolean),
      }));
  }, [graphData]);

  const showGraph = (item: SavedGraph) => {
    setGraphData(toGraphData(item));
    setGraphMode('concepts');
    setViewedNodeIds(new Set());
    setCurrentScreen('graph');
  };

  const showDocument = (doc: DocumentResult, fieldKey: string | null = null, focus: SourceFocus | null = null) => {
    setRecentDocs(prev => [doc, ...prev.filter(d => d.id !== doc.id)].slice(0, 10));
    focusedDocId.current = doc.id;
    setLastDocId(doc.id);
    setSelectedFieldKey(fieldKey);
    setSourceFocus(fieldKey ? null : focus);
    navigate('document', doc.id);
  };

  const onDocumentsReady = (results: ExtractedUpload[], open: boolean) => {
    for (const r of results) uploadedFiles.current.set(r.doc.id, r.file);
    const docs = results.map(r => r.doc);
    // The batch first (last uploaded on top), then earlier documents.
    setRecentDocs(prev => [...[...docs].reverse(), ...prev.filter(d => !docs.some(n => n.id === d.id))].slice(0, 10));
    const last = docs[docs.length - 1].id;
    setLastDocId(last);
    setSelectedFieldKey(null);
    if (open) navigate('document', last);
  };

  const openDocumentById = async (id: string, fieldKey: string | null = null, focus: SourceFocus | null = null) => {
    const doc = await apiFetch<DocumentResult>(`/documents/${encodeURIComponent(id)}`);
    showDocument(doc, fieldKey, focus);
  };

  const openSearchHit = (hit: SearchHit) =>
    openDocumentById(
      hit.documentId,
      hit.kind === 'field' || hit.kind === 'issue' ? hit.fieldKey || null : null,
      hit.kind === 'text' || hit.kind === 'entity'
        ? { page: hit.page, quote: hit.sourceQuote || hit.snippet.replace(/^…|…$/g, ''), label: hit.label }
        : null,
    );

  const openCitation = (c: AskCitation) =>
    openDocumentById(
      c.documentId,
      c.kind === 'field' ? c.fieldKey || null : null,
      c.kind === 'text' ? { page: c.page, quote: c.quote, label: `Cited passage · page ${c.page}` } : null,
    );

  /** Ask questions about the open document. */
  const askAboutDocument = () => {
    if (currentDoc) setAskScope(currentDoc.id);
    setSearchMode('ask');
    setCurrentScreen('search');
  };

  const handleExport = async (format: 'json' | 'csv') => {
    if (!currentDoc) return;
    const named = maskPii && maskedDoc.doc?.id === currentDoc.id ? maskedDoc.doc : currentDoc;
    try {
      await exportDocument(named, format, true, maskPii);
    } catch (err) {
      // Not saved for this account or guest workspace: export what is on screen.
      if (err instanceof ApiError && (err.status === 404 || err.status === 401))
        return exportDocument(currentDoc, format, false, maskPii);
      throw err;
    }
  };

  /** Concept map / roadmap / quiz for the open document. */
  const buildConceptMap = async () => {
    if (!currentDoc) return;
    const done = (data: SavedGraph) => {
      setRecentDocs(prev => prev.map(d => (d.id === currentDoc.id ? { ...d, hasGraph: true } : d)));
      showGraph(data);
    };
    try {
      return done(
        await apiFetch<SavedGraph>(`/documents/${encodeURIComponent(currentDoc.id)}/concept-map`, { method: 'POST' }),
      );
    } catch (err) {
      if (!(err instanceof ApiError && (err.status === 404 || err.status === 401))) throw err;
    }
    // Not saved for this account or guest workspace: run the original concept-map upload.
    const file = uploadedFiles.current.get(currentDoc.id);
    if (!file) throw new Error('Sign in, or upload the file again, to build a concept map from this document.');
    const form = new FormData();
    form.append('pdf', file);
    done(await apiFetch<SavedGraph>('/upload', { method: 'POST', body: form }));
  };

  const onNodeExplored = (nodeId: string) => {
    setViewedNodeIds(prev => (prev.has(nodeId) ? prev : new Set(prev).add(nodeId)));
  };

  const handleAuth = (authedUser: User) => {
    setUser(authedUser);
    setShowAuthModal(false);
  };

  const handleSignOut = () => {
    setToken(null);
    forgetWorkspace();
  };

  /** The next person on this browser must not see these documents. */
  const forgetWorkspace = () => {
    try {
      [LAST_DOCS_KEY, LAST_GRAPH_KEY, 'doxentra_open_packet'].forEach(key => sessionStorage.removeItem(key));
    } catch {
      /* storage unavailable */
    }
    navigate('hero', null, { replace: true });
    window.location.reload();
  };

  const onDocumentDeleted = (id: string) => {
    setRecentDocs(prev => prev.filter(d => d.id !== id));
    if (lastDocId === id) setLastDocId(recentDocs.find(d => d.id !== id)?.id ?? null);
  };

  const commands: Command[] = [
    ...screenCommands(setCurrentScreen),
    {
      id: 'ask',
      label: 'Ask your documents a question',
      icon: 'forum',
      run: () => {
        setSearchMode('ask');
        navigate('search');
      },
    },
    {
      id: 'theme',
      label: theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode',
      icon: theme === 'light' ? 'dark_mode' : 'light_mode',
      run: toggleTheme,
    },
    {
      id: 'mask',
      label: maskPii ? 'Show personal data' : 'Mask personal data',
      icon: maskPii ? 'visibility' : 'visibility_off',
      run: () => setMaskPii(m => !m),
    },
    ...(processingBusy
      ? []
      : [{ id: 'mode', label: 'Switch processing mode (Deep AI / Privacy)', icon: 'lock', run: switchProcessingMode }]),
    {
      id: 'account',
      label: user ? 'Account and data' : 'Manage workspace data',
      hint: 'Export or delete everything',
      icon: 'settings',
      run: () => setTimeout(() => setShowAccount(true)),
    },
    user
      ? { id: 'sign-out', label: 'Sign out', icon: 'logout', run: handleSignOut }
      : { id: 'sign-in', label: 'Sign in', icon: 'login', run: () => setTimeout(() => setShowAuthModal(true)) },
  ];

  const renderScreen = () => {
    switch (currentScreen) {
      case 'packets':
        return maskPii ? (
          <div className="max-w-xl mx-auto py-24 px-6 text-center space-y-4">
            <h2 className="text-2xl font-bold">Packet review is hidden while personal data is masked</h2>
            <p className="text-sm text-on-surface-variant">
              The case view includes source pages, values and reviewer findings.
            </p>
            <button
              onClick={() => setMaskPii(false)}
              className="px-5 py-2.5 bg-primary text-on-primary rounded-full text-sm font-bold"
            >
              Show packet details
            </button>
          </div>
        ) : (
          <PacketScreen
            onOpenDocument={(id, fieldKey = null, quote = null, page = null) =>
              openDocumentById(id, fieldKey, !fieldKey && quote ? { page, quote, label: 'Policy source' } : null)
            }
          />
        );
      case 'hero':
        return (
          <HeroScreen
            onStartJourney={() => setCurrentScreen('upload')}
            onOpenSaved={() => (user ? setCurrentScreen('history') : setShowAuthModal(true))}
            isSignedIn={!!user}
          />
        );
      case 'graph':
        return graphMode === 'entities' ? (
          <GraphScreen
            key="entities"
            data={entityGraph.data}
            mode="entities"
            onModeChange={setGraphMode}
            loading={entityGraph.loading}
            error={entityGraph.error}
            onNodeExplored={() => {}}
            viewedNodeIds={NO_NODES}
            onUploadClick={() => setCurrentScreen('upload')}
            onOpenDocument={(id, fieldKey) => openDocumentById(id, fieldKey)}
          />
        ) : (
          <GraphScreen
            key="concepts"
            data={graphData}
            mode="concepts"
            onModeChange={setGraphMode}
            onNodeExplored={onNodeExplored}
            viewedNodeIds={viewedNodeIds}
            onUploadClick={() => setCurrentScreen('upload')}
          />
        );
      case 'details':
        return (
          <DetailsScreen
            data={graphData}
            viewedNodeIds={viewedNodeIds}
            onNavigate={setCurrentScreen}
            masked={maskPii}
            onOpenDocument={id => openDocumentById(id)}
          />
        );
      case 'history':
        return (
          <HistoryScreen
            onLoadGraph={showGraph}
            onOpenDocument={id => openDocumentById(id)}
            onSearchClick={() => setCurrentScreen('search')}
            user={user}
            onSignInClick={() => setShowAuthModal(true)}
            onShowInsights={() => setCurrentScreen('insights')}
            onManageData={() => setShowAccount(true)}
            onDocumentDeleted={onDocumentDeleted}
            masked={maskPii}
          />
        );
      case 'insights':
        return (
          <InsightsScreen
            onOpenDocument={(id, fieldKey) => openDocumentById(id, fieldKey)}
            onShowDocuments={() => setCurrentScreen('history')}
            onUploadClick={() => setCurrentScreen('upload')}
            masked={maskPii}
            ownerKey={user?.id || 'guest'}
          />
        );
      case 'document':
        if (route.documentId && !currentDoc) {
          return (
            <div className="py-24 text-center space-y-5" data-testid="document-link">
              <p role={linkError ? 'alert' : 'status'} className="font-medium text-slate-500 dark:text-slate-400">
                {linkError || 'Opening the document…'}
              </p>
              {linkError && (
                <div className="flex flex-wrap justify-center gap-3">
                  <button
                    onClick={() => setCurrentScreen('history')}
                    className="px-5 py-2.5 bg-primary text-on-primary text-sm font-bold rounded-xl hover:opacity-90"
                  >
                    Open library
                  </button>
                  {!user && (
                    <button
                      onClick={() => setShowAuthModal(true)}
                      className="px-5 py-2.5 bg-primary/10 text-primary text-sm font-bold rounded-xl hover:bg-primary/20"
                    >
                      Sign in
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        }
        if (maskPii && currentDoc && maskedDoc.doc?.id !== currentDoc.id) {
          return (
            <div className="py-24 text-center space-y-5" data-testid="masking">
              <p className={cn('font-medium', maskedDoc.error ? 'text-red-500' : 'text-slate-500')}>
                {maskedDoc.error || 'Masking personal data…'}
              </p>
              {maskedDoc.error && (
                <button
                  onClick={() => setMaskPii(false)}
                  className="px-5 py-2.5 bg-primary text-on-primary text-sm font-bold rounded-xl hover:opacity-90"
                >
                  Show personal data
                </button>
              )}
            </div>
          );
        }
        return (
          <DocumentScreen
            doc={maskPii && currentDoc ? maskedDoc.doc : currentDoc}
            masked={maskPii}
            onToggleMask={() => setMaskPii(m => !m)}
            onEntityGraph={() => {
              setGraphMode('entities');
              setCurrentScreen('graph');
            }}
            recentDocs={recentDocs}
            selectedFieldKey={selectedFieldKey}
            onSelectField={key => {
              setSelectedFieldKey(key);
              setSourceFocus(null);
            }}
            onSelectDoc={d => {
              setRecentDocs(prev => (prev.some(item => item.id === d.id) ? prev : [d, ...prev].slice(0, 10)));
              focusedDocId.current = d.id;
              setLastDocId(d.id);
              setSelectedFieldKey(null);
              setSourceFocus(null);
              navigate('document', d.id);
            }}
            onUploadClick={() => setCurrentScreen('upload')}
            onExport={handleExport}
            onBuildConceptMap={buildConceptMap}
            onAsk={askAboutDocument}
            focus={sourceFocus}
            onClearFocus={() => setSourceFocus(null)}
            onOpenDocument={(id, fieldKey) => openDocumentById(id, fieldKey)}
            onDocumentChange={
              maskPii ? undefined : updated => setRecentDocs(prev => prev.map(d => (d.id === updated.id ? updated : d)))
            }
          />
        );
      case 'search':
        return (
          <SearchScreen
            user={user}
            onSignInClick={() => setShowAuthModal(true)}
            onOpenHit={openSearchHit}
            mode={searchMode}
            onModeChange={setSearchMode}
            askTurns={askTurns}
            setAskTurns={setAskTurns}
            askScope={askScope}
            setAskScope={setAskScope}
            onOpenCitation={openCitation}
          />
        );
      case 'upload':
      default:
        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 max-md:gap-5 max-md:py-4">
            {/* Left Column: Discovered Concepts */}
            <div className={cn('lg:col-span-7 order-2 lg:order-1', !graphData && 'max-md:hidden')}>
              <div className="phone-panel bg-surface-container-low rounded-xl p-5 sm:p-6 md:p-8 lg:min-h-[600px] flex flex-col border border-slate-200 dark:border-slate-700">
                <div className="flex flex-wrap lg:flex-nowrap justify-start md:justify-between items-center mb-6 md:mb-10 gap-4 gap-y-3">
                  <div className="basis-full md:basis-auto">
                    <h3 className="text-xl sm:text-2xl font-headline font-bold">Discovered Concepts</h3>
                    <p className="text-[10px] text-on-surface-variant uppercase tracking-[0.2em] mt-1 max-lg:wrap-anywhere">
                      {graphData ? graphData.filename : 'Waiting for a document'}
                    </p>
                  </div>
                  {currentDoc && (
                    <button
                      onClick={() => setCurrentScreen('document')}
                      className="flex items-center gap-2 px-3 py-1.5 bg-primary/10 rounded-full text-[10px] text-primary font-bold uppercase hover:bg-primary/20 transition-colors shrink-0"
                    >
                      <span className="material-symbols-outlined text-sm">plagiarism</span>
                      Open Results
                    </button>
                  )}
                  {graphData && (
                    <button
                      onClick={() => setCurrentScreen('graph')}
                      className="flex items-center gap-2 px-3 py-1.5 bg-tertiary/10 rounded-full text-[10px] text-tertiary font-bold uppercase hover:bg-tertiary/20 transition-colors shrink-0"
                    >
                      <span className="material-symbols-outlined text-sm">account_tree</span>
                      Open Graph
                    </button>
                  )}
                </div>

                {concepts.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <AnimatePresence mode="popLayout">
                      {concepts.map(concept => (
                        <ConceptCard key={concept.id} concept={concept} />
                      ))}
                    </AnimatePresence>
                  </div>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center text-center py-16 text-slate-400">
                    <span className="material-symbols-outlined text-6xl mb-4 text-slate-300 dark:text-slate-600">
                      hub
                    </span>
                    <p className="font-medium text-slate-500 dark:text-slate-400">No concepts yet</p>
                    <p className="text-sm mt-1 max-w-xs dark:text-slate-500">
                      Upload a PDF and the key concepts from it will appear here.
                    </p>
                  </div>
                )}

                {graphData && (
                  <div className="mt-auto pt-8">
                    <p className="text-[10px] font-mono text-primary/60 tracking-widest uppercase">
                      {graphData.nodes.length} concepts · {graphData.edges.length} connections
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Upload Zone */}
            <div className="lg:col-span-5 space-y-8 max-md:space-y-4 order-1 lg:order-2">
              <section>
                <motion.h2
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="phone-title text-4xl font-headline font-bold mb-2"
                >
                  {phone ? 'Scan a document' : 'Knowledge Extraction'}
                </motion.h2>
                <motion.p
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 }}
                  className="text-on-surface-variant leading-relaxed max-md:text-[15px] max-md:leading-snug"
                >
                  {phone
                    ? 'Invoices, certificates, marksheets, forms and IDs. Lay it flat, in good light.'
                    : 'Upload forms, certificates, invoices or reports — PDFs, scans or photos — and the AI will classify them, extract key fields and flag missing or inconsistent details.'}
                </motion.p>
                {!user && (
                  <p className="text-xs text-slate-500 mt-3">
                    <button
                      onClick={() => setShowAuthModal(true)}
                      className="relative text-primary font-bold hover:underline max-lg:after:absolute max-lg:after:-inset-x-1 max-lg:after:-inset-y-2.5"
                    >
                      Sign in
                    </button>{' '}
                    to save your documents and maps to History.
                  </p>
                )}
              </section>

              {!phone && <ProcessingModeToggle />}
              <UploadZone onDocumentsReady={onDocumentsReady} setUploads={setUploads} />

              <AnimatePresence>{uploads.length > 0 && <StatusPanel uploads={uploads} />}</AnimatePresence>
              {phone && <ProcessingModeToggle />}
            </div>
          </div>
        );
    }
  };

  return (
    <div className="min-h-screen pb-32 overflow-x-clip">
      <a
        href="#main"
        onClick={e => {
          e.preventDefault();
          document.getElementById('main')?.focus();
        }}
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:px-4 focus:py-2 focus:rounded-full focus:bg-primary focus:text-on-primary focus:text-sm focus:font-bold"
      >
        Skip to content
      </a>
      {phone ? (
        <PhoneHeader
          screen={currentScreen}
          title={
            currentScreen === 'document' && currentDoc && !maskPii
              ? currentDoc.title || currentDoc.filename
              : currentScreen === 'search' && searchMode === 'ask'
                ? 'Ask'
                : undefined
          }
          user={user}
          onSignInClick={() => setShowAuthModal(true)}
          onMenuClick={() => setShowMore(true)}
          onSearchClick={() => setShowPalette(true)}
        />
      ) : (
        <TopAppBar
          user={user}
          onSignInClick={() => setShowAuthModal(true)}
          onSignOut={handleSignOut}
          onAccountClick={() => setShowAccount(true)}
          onSearchClick={() => setShowPalette(true)}
          currentScreen={currentScreen}
          onScreenChange={setCurrentScreen}
        />
      )}

      <main
        id="main"
        tabIndex={-1}
        className="outline-none max-md:pt-phone-header md:pt-24 px-4 md:px-6 max-w-7xl mx-auto"
      >
        <motion.div
          key={currentScreen}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
        >
          <ErrorBoundary key={currentScreen}>
            <Suspense
              fallback={
                <div role="status" aria-label="Loading" className="flex justify-center py-32">
                  <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" />
                </div>
              }
            >
              {renderScreen()}
            </Suspense>
          </ErrorBoundary>
        </motion.div>
      </main>

      {phone ? (
        <PhoneTabBar
          screen={currentScreen}
          asking={searchMode === 'ask'}
          menuOpen={showMore}
          onScreenChange={setCurrentScreen}
          onAskClick={() => {
            if (currentScreen !== 'search') setSearchMode('ask');
            setCurrentScreen('search');
          }}
          onMenuClick={() => setShowMore(true)}
        />
      ) : (
        <BottomNavBar currentScreen={currentScreen} onScreenChange={setCurrentScreen} />
      )}
      <MoreSheet
        isOpen={phone && showMore}
        onClose={() => setShowMore(false)}
        screen={currentScreen}
        user={user}
        masked={maskPii}
        onToggleMask={() => setMaskPii(m => !m)}
        onScreenChange={screen => {
          if (screen === 'search') setSearchMode('search');
          setCurrentScreen(screen);
        }}
        onSignInClick={() => setShowAuthModal(true)}
        onSignOut={handleSignOut}
        onAccountClick={() => setShowAccount(true)}
      />

      <AuthModal isOpen={showAuthModal} onClose={() => setShowAuthModal(false)} onAuth={handleAuth} />

      <AccountDialog
        isOpen={showAccount}
        onClose={() => setShowAccount(false)}
        user={user}
        onUserChange={setUser}
        onErased={() => {
          if (user) setToken(null);
          forgetWorkspace();
        }}
      />
      <CommandPalette
        isOpen={showPalette}
        onClose={() => setShowPalette(false)}
        commands={commands}
        onOpenHit={openSearchHit}
        masked={maskPii}
      />

      {/* Decorative Glows */}
      <div className="md:hidden absolute inset-x-0 top-0 h-80 -z-10 pointer-events-none bg-[radial-gradient(70%_100%_at_15%_0%,rgba(8,145,178,0.14),transparent),radial-gradient(60%_90%_at_95%_0%,rgba(124,58,237,0.12),transparent)]"></div>
      <div className="fixed top-[-10%] right-[-10%] w-[50%] h-[50%] bg-primary/3 blur-[120px] rounded-full -z-10 pointer-events-none"></div>
      <div className="fixed bottom-[-10%] left-[-10%] w-[40%] h-[40%] bg-secondary/3 blur-[120px] rounded-full -z-10 pointer-events-none"></div>
    </div>
  );
}
