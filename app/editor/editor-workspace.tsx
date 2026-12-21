"use client"
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useRouter, useSelectedLayoutSegments } from 'next/navigation';
import type { UserProfile } from '@/lib/profile';
import { FolderPlus, Loader2, Type } from 'lucide-react';
import { useTheme } from 'next-themes';
import { ProjectShell } from '@/components/editor/project-shell';
import { SidebarCustom } from '@/components/editor/sidebar-custom';
import { Sidebar, SidebarContent, SidebarProvider } from '@/components/ui/sidebar';
import { countProjectTextStats, SIDEBAR_OPEN_STORAGE_KEY, CONNECTIONS_OPEN_STORAGE_KEY } from '@/app/editor/editor-utils';
import { useProjectEditorState } from '@/app/editor/[projectId]/hooks/useProjectEditorState';
import { useCollabSocket } from '@/app/editor/[projectId]/hooks/useCollabSocket';
import { useProjectPresence } from '@/app/editor/[projectId]/hooks/useProjectPresence';
import { PresenceAvatars } from '@/app/editor/[projectId]/components/PresenceAvatars';
import { peersByItem, premountedItems, type Peer } from '@/app/editor/presence';
import { EditorTitleSlot, EditorActions } from '@/app/editor/[projectId]/components/EditorHeader';
import { WriteView } from '@/app/editor/[projectId]/components/WriteView';
import { noteThemeProps } from '@/app/editor/note-theme';
import { startExistingProject } from '@/lib/projects-store';
import { TaskHint } from '@/components/editor/task-hint';
import { GraphView } from '@/components/editor/graph-view';
import { hasPendingEmbedDrafts, subscribeEmbedDrafts } from '@/app/editor/embed-draft-status';
import { subscribeNotificationCount } from '@/lib/notification-stream';
import { RequestAccess } from '@/components/project/request-access';
import { AlertDialog, AlertDialogAction, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';

export function EditorWorkspace({ user }: { user: Pick<UserProfile, 'userId' | 'username' | 'imageUrl'> }) {
  const segments = useSelectedLayoutSegments();
  const routeProjectId = segments[0];
  return routeProjectId ? <ProjectEditor routeProjectId={routeProjectId} user={user} /> : null;
}

export function ProjectEditor({ routeProjectId, user }: { routeProjectId: string; user: Pick<UserProfile, 'userId' | 'username' | 'imageUrl'> }) {
  const workspaceRef = useRef<HTMLDivElement>(null);
  const [toolbarOpen, setToolbarOpen] = useState(false);
  const formattingTriggerRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const resize = () => {
      workspaceRef.current?.style.setProperty('--editor-viewport-height', `${viewport.height}px`);
      if (workspaceRef.current) {
        workspaceRef.current.dataset.keyboardOpen = String(viewport.height < window.innerHeight * 0.75);
        workspaceRef.current.dataset.shortViewport = String(viewport.width <= 1023 && viewport.height <= 400);
      }
    };
    resize();
    viewport.addEventListener('resize', resize);
    return () => viewport.removeEventListener('resize', resize);
  }, []);

  const [leftSidebarOpen, setLeftSidebarOpen] = useState(
    () => { try { return typeof window === 'undefined' || localStorage.getItem(SIDEBAR_OPEN_STORAGE_KEY) !== 'false'; } catch { return true; } }
  );
  const [writeRevealed, setWriteRevealed] = useState(false);
  const [connectionsPanelOpen, setConnectionsPanelOpen] = useState(
    () => { try { return typeof window !== 'undefined' && localStorage.getItem(CONNECTIONS_OPEN_STORAGE_KEY) === 'true'; } catch { return false; } }
  );
  useEffect(() => {
    try { localStorage.setItem(SIDEBAR_OPEN_STORAGE_KEY, String(leftSidebarOpen)); } catch {}
  }, [leftSidebarOpen]);
  useEffect(() => {
    try { localStorage.setItem(CONNECTIONS_OPEN_STORAGE_KEY, String(connectionsPanelOpen)); } catch {}
  }, [connectionsPanelOpen]);
  const project = useProjectEditorState(routeProjectId, connectionsPanelOpen, user);
  const { resolvedTheme } = useTheme();
  const appTheme = useRef(resolvedTheme);
  useEffect(() => { appTheme.current = resolvedTheme; }, [resolvedTheme]);
  useLayoutEffect(() => {
    const root = document.documentElement;
    const { className, style: { colorScheme, ...variables } } = noteThemeProps(project.noteTheme);
    const entries = Object.entries(variables);
    for (const [name, value] of entries) root.style.setProperty(name, String(value));
    if (className) root.classList.add(className);
    const previous = colorScheme ? { dark: root.classList.contains('dark'), light: root.classList.contains('light'), colorScheme: root.style.colorScheme } : null;
    const enforce = () => {
      if (!colorScheme) return;
      if (root.classList.contains('dark') !== (colorScheme === 'dark')) root.classList.toggle('dark', colorScheme === 'dark');
      if (root.classList.contains('light') !== (colorScheme === 'light')) root.classList.toggle('light', colorScheme === 'light');
      if (root.style.colorScheme !== colorScheme) root.style.colorScheme = colorScheme;
    };
    const observer = colorScheme ? new MutationObserver(enforce) : null;
    if (observer) {
      enforce();
      observer.observe(root, { attributes: true, attributeFilter: ['class', 'style'] });
    }
    return () => {
      observer?.disconnect();
      for (const [name] of entries) root.style.removeProperty(name);
      if (className) root.classList.remove(className);
      if (previous) {
        root.classList.toggle('dark', appTheme.current ? appTheme.current === 'dark' : previous.dark);
        root.classList.toggle('light', appTheme.current ? appTheme.current === 'light' : previous.light);
        root.style.colorScheme = appTheme.current ?? previous.colorScheme;
      }
    };
  }, [project.noteTheme]);
  const hasPendingEmbedDraft = useSyncExternalStore(subscribeEmbedDrafts, hasPendingEmbedDrafts, () => false);
  const projectId = project.projectId;
  const { refreshProject } = project;
  const readOnly = project.role === 'VIEWER';
  const collabSocket = useCollabSocket(!project.isDraft && !!user.userId);
  const peers = useProjectPresence(collabSocket, projectId, project.loaded && user.userId ? {
    user: { id: String(user.userId), name: user.username || 'Someone', imageUrl: user.imageUrl ?? null },
    role: project.role,
    itemId: project.selectedItemId ?? null,
    trailId: project.activeTrailId ?? null,
  } : null, project.receiveStructure);
  const peersOnItems = useMemo(() => peersByItem(peers), [peers]);
  const presenceItemIds = useMemo(() => premountedItems(peersOnItems), [peersOnItems]);
  const selectPeer = (peer: Peer) => {
    const item = peer.itemId && Object.hasOwn(project.items, peer.itemId) ? project.items[peer.itemId] : null;
    if (item) project.handleSelectItem(item, peer.trailId ?? undefined);
  };
  const router = useRouter();
  const [accessRevoked, setAccessRevoked] = useState(false);
  useEffect(() => {
    if (!user.userId) return;
    return subscribeNotificationCount(String(user.userId), () => {}, (type, eventProjectId) => {
      if (eventProjectId !== projectId) return;
      if (type === 'access-revoked') setAccessRevoked(true);
      else refreshProject();
    });
  }, [user.userId, projectId, refreshProject]);
  const lostAccess = accessRevoked || project.accessLost;
  useEffect(() => {
    if (!lostAccess) return;
    const timer = setTimeout(() => router.replace('/projects'), 5000);
    return () => clearTimeout(timer);
  }, [lostAccess, router]);
  useEffect(() => {
    if (project.loaded) document.title = `${project.projectTitle} | Tramo`;
  }, [project.loaded, project.projectTitle]);

  const textStats = useMemo(
    () => countProjectTextStats(project.items),
    [project.items]
  );

  const startingRef = useRef(false);
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState('');
  const startWriting = async () => {
    if (startingRef.current) return;
    startingRef.current = true;
    setStarting(true);
    setStartError('');
    try {
      const result = await startExistingProject(projectId, project.activeTrailId, project.restoreEpoch);
      window.location.assign(`/editor/${result.projectId}?note=${result.itemId}&trail=${result.trailId ?? ''}&write=1`);
    } catch {
      setStartError('Could not open a note. Please try again.');
      startingRef.current = false;
      setStarting(false);
    }
  };

  const emptyState = (
    <div className="flex h-full w-full min-h-[60vh] flex-1 flex-col items-center justify-center gap-3 rounded-2xl bg-popover text-center text-muted-foreground">
      <FolderPlus className="h-12 w-12 opacity-40" />
      <p className="text-lg font-medium">{project.activeTrail ? project.activeTrail.title : 'Start with a note'}</p>
      <p className="max-w-sm text-sm">Write first. A trail is an ordered sequence of notes; you can organize and reuse them as you go.</p>
      {!readOnly && <button type="button" disabled={starting} onClick={startWriting} className="rounded-full bg-primary px-5 py-2 text-sm text-primary-foreground disabled:opacity-50">{starting ? 'Opening…' : 'Start writing'}</button>}
      {startError && <p role="alert" className="text-sm text-destructive">{startError}</p>}
    </div>
  );

  if (project.noAccess) return <RequestAccess projectId={routeProjectId} />;

  return (
    <SidebarProvider
      ref={workspaceRef}
      onKeyDown={event => {
        if (event.key !== 'Escape' || !toolbarOpen || workspaceRef.current?.dataset.shortViewport !== 'true') return;
        if ((event.target as HTMLElement).closest('[role="menu"], [role="dialog"], [role="listbox"]')) return;
        event.preventDefault();
        event.stopPropagation();
        setToolbarOpen(false);
        requestAnimationFrame(() => formattingTriggerRef.current?.focus());
      }}
      open={leftSidebarOpen}
      onOpenChange={setLeftSidebarOpen}
      style={{ "--sidebar-width": "18rem" } as React.CSSProperties}
      className="editor-workspace h-dvh min-h-0"
    >
      <ProjectShell
        homeHref="/projects"
        showLogo={false}
        titleSlot={
          project.loaded ? <EditorTitleSlot
            readOnly={readOnly}
            projectTitle={project.projectTitle}
            draft={project.isDraft}
            onDraftTitleChange={project.onDraftProjectTitle}
            onRenameProject={project.handleRenameProject}
            saveStatus={project.saveStatus === 'error' ? 'error' : hasPendingEmbedDraft ? 'unsaved' : project.saveStatus}
            saveError={project.saveError}
            onCopyUnsyncedText={project.onCopyUnsyncedText}
          /> : <div className="h-5 w-36 animate-pulse rounded bg-muted" />
        }
        actions={
          project.loaded && <>
          {project.view === 'write' && project.selectedItem && <button ref={formattingTriggerRef} type="button" className="editor-toolbar-toggle size-11 shrink-0 items-center justify-center rounded-lg border border-border bg-muted text-foreground hover:bg-accent" aria-label={toolbarOpen ? 'Close formatting' : 'Formatting'} title="Formatting" aria-expanded={toolbarOpen} aria-controls="editor-formatting-toolbar" onClick={() => setToolbarOpen(open => !open)}>
            <Type className="size-4" />
          </button>}
          <EditorActions
            items={project.items}
            onReviewEmbed={error => {
              const item = project.items[error.itemId];
              if (item) project.handleSelectItem(item, undefined, error.index);
            }}
            disabled={project.isDraft}
            restoreEpoch={project.restoreEpoch}
            textStats={textStats}
            projectId={projectId}
            projectTitle={project.projectTitle}
            beforeExport={async () => {
              if (!project.contentSynced) throw new Error('Some note changes are still syncing. Please try again.');
              try { await project.flushProjectChanges(); }
              catch { throw new Error('Could not save project changes. Retry the failed edit or refresh the project before exporting.'); }
            }}
            profile={project.profile}
            canShare={project.role === 'OWNER'}
            canEdit={!readOnly}
            presence={<PresenceAvatars peers={peers} items={project.items} onSelect={selectPeer} />}
          />
          </>
        }
        sidebar={
          project.loaded ? <SidebarCustom
            readOnly={readOnly}
            homeHref="/projects"
            draft={project.isDraft}
            onDraftTrailTitleChange={project.onDraftTrailTitle}
            onDraftItemTitleChange={project.onDraftItemTitle}
            projectId={projectId}
            trails={project.trails}
            items={project.items}
            selectedItemId={project.selectedItemId}
            activeTrailId={project.activeTrailId}
            onSelectItem={project.handleSelectItem}
            onCreateTrail={project.handleCreateTrail}
            onCreateItem={project.handleCreateItem}
            onCreateLooseItem={project.handleCreateLooseItem}
            onLinkItemToTrail={project.handleLinkItemToTrail}
            onRenameTrail={project.handleRenameTrail}
            onRenameItem={project.handleRenameItem}
            onDeleteTrail={project.handleDeleteTrail}
            onUnlinkItemFromTrail={project.handleUnlinkItemFromTrail}
            onDeleteItem={project.handleDeleteItem}
            onReorderTrailItems={project.handleReorderTrailItems}
            onReorderTrails={project.handleReorderTrails}
            trailOrderError={project.trailOrderError}
            onMoveItemToTrail={project.handleMoveItemToTrail}
            peersByItem={peersOnItems}
          /> : <Sidebar><SidebarContent><div className="m-6 h-5 w-32 animate-pulse rounded bg-muted" /></SidebarContent></Sidebar>
        }
        content={
          <div className="flex min-w-0 flex-1 flex-col gap-3 overflow-hidden">
            <h1 className="sr-only">{project.projectTitle || 'Untitled project'}</h1>
            {project.draftError && <div role="alert" className="flex items-center gap-2 text-sm text-destructive">{project.draftError}<button type="button" className="underline" onClick={project.retryDraft}>Retry</button></div>}
            {project.titleSaveError && <div role="alert" className="flex items-center gap-2 text-sm text-destructive">{project.titleSaveError}<button type="button" className="underline" onClick={project.retryItemTitles}>Retry</button></div>}
            <div className="relative flex min-h-0 min-w-0 flex-1 gap-3 overflow-hidden">
            {(!project.loaded || (project.view !== 'graph' && !!project.selectedItem && !writeRevealed && !project.contentLoadError)) && <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-background text-sm text-muted-foreground" role="status"><Loader2 aria-hidden="true" className="h-5 w-5 animate-spin motion-reduce:animate-none" />Loading editor…</div>}
            {project.loaded && <>
            {project.view === 'graph' && (
              <GraphView
                projectId={projectId}
                graphColors={project.graphColors}
                onSaveColors={readOnly ? undefined : project.handleSetGraphColors}
                trails={project.trails}
                items={project.items}
                mapPreviews={project.mapPreviews}
                onRetryMapPreviews={project.retryMapPreviews}
                activeTrailId={project.activeTrailId}
                selectedItemId={project.selectedItemId}
                onSelectItem={project.handleSelectItem}
                onClose={() => project.setView('write')}
              />
            )}
            <div className={project.view === 'graph' ? 'hidden' : 'editor-write-layout flex min-h-0 min-w-0 flex-1 gap-3 overflow-hidden'} inert={project.view === 'graph'}>
            {project.selectedItem ? (
              <WriteView
                readOnly={readOnly}
                toolbarOpen={toolbarOpen}
                hint={project.profile && !readOnly && <TaskHint id={`${project.profile.username}:write`}>
                  Start writing in the note. Your changes save automatically; you can add a title later.
                </TaskHint>}
                draft={project.isDraft}
                onDraftTitleChange={project.onDraftItemTitle}
                resolveProjectId={project.resolveProjectId}
                active={project.view === 'write'}
                projectId={projectId}
                item={project.selectedItem}
                items={project.items}
                mapPreviews={project.mapPreviews}
                onRetryMapPreviews={project.retryMapPreviews}
                trails={project.trails}
                graphColors={project.graphColors}
                noteTheme={project.noteTheme}
                activeTrailId={project.activeTrailId}
                trail={project.activeTrail}
                reorderNotice={project.activeTrailId ? project.reorderNotices[project.activeTrailId] : undefined}
                onDismissReorderNotice={() => { if (project.activeTrailId) project.dismissReorderNotice(project.activeTrailId); }}
                contentLoadError={project.contentLoadError}
                onRevealChange={setWriteRevealed}
                onRetryContent={project.retryContent}
                navigationRequest={project.navigationRequest}
                onVisibleItem={project.handleVisibleItem}
                onSelectTrail={project.handleSelectTrail}
                onCommitTitle={project.commitItemTitle}
                onSetTitleAlign={project.handleSetItemTitleAlign}
                onSelectItem={project.handleSelectItem}
                onCreateItem={project.handleCreateItem}
                onOpenGraph={() => project.setView('graph')}
                onChange={project.onChange}
                collab={user.userId ? { userId: String(user.userId), username: user.username || 'Someone' } : undefined}
                collabSocket={collabSocket}
                presenceItemIds={presenceItemIds}
                collabHandoff={project.collabHandoff}
                onCollabHandoff={project.onCollabHandoff}
                onCollabChange={project.onCollabChange}
                onCollabStatus={project.setCollabStatus}
                onAccessChanged={refreshProject}
                extractionActions={{
                  restoreEpoch: project.restoreEpoch,
                  beforeExtract: async () => {
                    try { await project.flushProjectChanges(); }
                    catch { throw new Error('Could not save project changes. Your selection is kept; retry the failed edit before extracting.'); }
                  },
                  onExtracted: project.applyExtraction,
                }}
                connectionsPanelOpen={!project.isDraft && connectionsPanelOpen}
                onToggleConnectionsPanelOpen={() => setConnectionsPanelOpen((o) => !o)}
              />
             ) : emptyState}
            </div>
            </>}
            </div>
          </div>
        }
      />
      <AlertDialog open={lostAccess}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>You no longer have access to this project</AlertDialogTitle>
            <AlertDialogDescription>The project was moved to the trash, or the owner removed you or revoked the link you joined with. Changes you had not saved yet were not kept. Returning to your projects in a few seconds.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => router.replace('/projects')}>Back to projects</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SidebarProvider>
  )
}
