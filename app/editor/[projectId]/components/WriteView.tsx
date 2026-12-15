// Copyright (C) 2026 Ezequiel Martino
// SPDX-License-Identifier: AGPL-3.0-only
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Plus } from 'lucide-react';
import type { EditorState } from 'lexical';
import { createPortal } from 'react-dom';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { $getRoot, $getSelection, $isRangeSelection, $isTextNode, $nodesOfType, COMMAND_PRIORITY_HIGH, KEY_ARROW_UP_COMMAND, KEY_ARROW_DOWN_COMMAND, type LexicalEditor } from 'lexical';
import { mergeRegister } from '@lexical/utils';
import { useScrollSpy } from '@/hooks/use-scroll-spy';
import { SafeNoteComposer } from '@/components/editor/safe-note-composer';
import { ContentEditable } from '@lexical/react/LexicalContentEditable';
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary';
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin';
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin';
import { ListPlugin } from '@lexical/react/LexicalListPlugin';
import { CheckListPlugin } from '@lexical/react/LexicalCheckListPlugin';
import { LinkPlugin } from '@lexical/react/LexicalLinkPlugin';
import { ClickableLinkPlugin } from '@lexical/react/LexicalClickableLinkPlugin';
import { MarkdownShortcutPlugin } from '@lexical/react/LexicalMarkdownShortcutPlugin';
import { HorizontalRulePlugin } from '@lexical/react/LexicalHorizontalRulePlugin';
import { TabIndentationPlugin } from '@lexical/react/LexicalTabIndentationPlugin';
import { OnChangePlugin } from '@lexical/react/LexicalOnChangePlugin';
import { useBasicTypeaheadTriggerMatch } from '@lexical/react/LexicalTypeaheadMenuPlugin';
import { EDITOR_TRANSFORMERS } from '../../plugins/markdownTransformers';

import ToolbarPlugin from '../../plugins/ToolbarPlugin';
import { EditorImagesProvider } from '@/components/editor/editor-images-provider';
import ImagesPlugin from '../../plugins/ImagesPlugin';
import EquationsPlugin from '../../plugins/EquationsPlugin';
import MusicPlugin from '../../plugins/MusicPlugin';
import GraphPlugin from '../../plugins/GraphPlugin';
import EmbedsPlugin from '@/app/editor/plugins/EmbedsPlugin';
import EmbedErrorsPlugin from '@/app/editor/plugins/EmbedErrorsPlugin';
import { TablePlugin } from '@lexical/react/LexicalTablePlugin';
import { CodeBlockGuardPlugin } from '../../plugins/CodeBlockGuardPlugin';
import TitlePlugin from '../../plugins/TitlePlugin';
import { $isTitleNode, TITLE_TYPE } from '@/app/editor/nodes/TitleNode';
import ListTabPlugin from '../../plugins/ListTabPlugin';
import ListStylePlugin from '../../plugins/ListStylePlugin';
import PastePlugin from '../../plugins/PastePlugin';
import CodeHighlightPlugin from '../../plugins/CodeHighlightPlugin';
import CodeLanguagePlugin from '../../plugins/CodeLanguagePlugin';
import TableActionPlugin from '../../plugins/TableActionPlugin';
import TrailingParagraphPlugin from '../../plugins/TrailingParagraphPlugin';
import SlashMenuPlugin from '../../plugins/SlashMenuPlugin';
import FloatingLinkEditorPlugin from '../../plugins/FloatingLinkEditorPlugin';
import FindReplacePlugin from '../../plugins/FindReplacePlugin';
import DraggableBlockPlugin from '../../plugins/DraggableBlockPlugin';
import ItemMentionPlugin from '../../plugins/ItemMentionPlugin';
import ExtractSelectionPlugin, { type ExtractionActions } from '../../plugins/ExtractSelectionPlugin';
import WikiLinkPlugin from '../../plugins/WikiLinkPlugin';
import ItemLinkClickPlugin from '../../plugins/ItemLinkClickPlugin';
import CollaborationNotePlugin, { hasRememberedCaret, rememberCaret, type CollabClosedReason, type CollabHandoff, type CollabStatus, type CollabWaiting } from '../../plugins/CollaborationNotePlugin';
import type { HocuspocusProviderWebsocket } from '@hocuspocus/provider';
import { AlertDialog, AlertDialogAction, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { editorConfig, placeholder } from '../../lexical-config';
import { isLegacyNoteContent } from '@/app/editor/note-content';
import { ImageNode } from '@/app/editor/nodes/ImageNode';
import { restoreItemHistory, saveItemSession, type ItemEditorSession } from '@/app/editor/item-editor-session';
import { useVirtualNotes } from '@/app/editor/[projectId]/hooks/useVirtualNotes';
import { ConnectionsPanel } from '@/components/editor/connections-panel';
import { TrailConnector } from '@/components/editor/trail-connector';
import { NextTrailButton } from '@/components/editor/next-trail-button';
import type { ReorderNotice } from '../hooks/useProjectEditorState';
import { Trail, Item, TitleAlign } from '../../types';
import type { MapPreviews } from '@/lib/projects-store';
import { LexicalReadOnly } from '@/components/project/lexical-read-only';
import { noteThemeProps } from '@/app/editor/note-theme';

interface WriteViewProps {
  hint?: ReactNode;
  toolbarOpen?: boolean;
  draft?: boolean;
  readOnly?: boolean;
  onDraftTitleChange?: (id: string, title: string) => void;
  resolveProjectId?: () => Promise<string | undefined>;
  active?: boolean;
  projectId: string;
  item: Item;
  items: Record<string, Item>;
  mapPreviews: MapPreviews | null | undefined;
  onRetryMapPreviews: () => void;
  trails: Trail[];
  graphColors?: string | null;
  noteTheme?: string | null;
  activeTrailId: string | undefined;
  trail: Trail | undefined;
  reorderNotice?: ReorderNotice;
  onDismissReorderNotice: () => void;
  contentLoadError: boolean;
  onRetryContent: () => void;
  onRevealChange?: (revealed: boolean) => void;
  navigationRequest?: { itemId: string; sequence: number; focus: boolean; embedIndex?: number };
  onVisibleItem: (itemId: string) => void;
  onSelectTrail: (trailId: string) => void;
  onCommitTitle: (itemId: string, currentTitle: string, nextValue: string) => void;
  onSetTitleAlign: (itemId: string, titleAlign: TitleAlign) => void;
  onSelectItem: (item: Item, trailId?: string) => void;
  onCreateItem: (trailId: string, title: string) => void;
  onOpenGraph: () => void;
  onChange: (itemId: string, editorState: EditorState, pendingCommand?: boolean) => void;
  collab?: { userId: string; username: string };
  collabSocket?: HocuspocusProviderWebsocket | null;
  presenceItemIds?: Set<string>;
  collabHandoff?: CollabHandoff & { itemId: string } | null;
  onCollabHandoff?: (applied: boolean) => void;
  onCollabChange?: (itemId: string, editorState: EditorState) => void;
  onCollabStatus?: (itemId: string, status: CollabStatus | null) => void;
  onAccessChanged?: () => void;
  extractionActions: ExtractionActions;
  connectionsPanelOpen: boolean;
  onToggleConnectionsPanelOpen: () => void;
  imagesUnavailable?: string;
}

function focusEditor(editor: LexicalEditor, edge: 'start' | 'end' = 'start') {
  editor.getRootElement()?.focus({ preventScroll: true });
  editor.update(() => {
    const root = $getRoot();
    const first = root.getFirstChild();
    const body = $isTitleNode(first) ? first.getNextSibling() : null;
    if (edge === 'end') root.selectEnd();
    else if (body) body.selectStart();
    else root.selectStart();
  }, { discrete: true });
}

function focusTitle(editor: LexicalEditor) {
  const key = editor.getEditorState().read(() => {
    const first = $getRoot().getFirstChild();
    return $isTitleNode(first) ? first.getKey() : null;
  });
  if (key) {
    editor.getRootElement()?.focus({ preventScroll: true });
    editor.update(() => {
      const first = $getRoot().getFirstChild();
      if ($isTitleNode(first)) first.selectStart();
    }, { discrete: true });
    editor.getElementByKey(key)?.scrollIntoView({ block: 'nearest' });
    return;
  }
  const title = editor.getRootElement()?.closest('.trail-item-editor')?.querySelector<HTMLInputElement>('input[data-note-title]');
  if (!title) return;
  title.focus({ preventScroll: true });
  title.setSelectionRange(0, 0);
  title.scrollIntoView({ block: 'nearest' });
}

function isOnBoundaryLine(editor: LexicalEditor, direction: -1 | 1): boolean | null {
  const root = editor.getRootElement();
  const selection = window.getSelection();
  if (!root || !selection?.isCollapsed || !selection.rangeCount || !root.contains(selection.anchorNode)) return null;
  const caret = selection.getRangeAt(0).cloneRange();
  let rect = caret.getBoundingClientRect();
  if (!rect.height && caret.startContainer.nodeType === Node.TEXT_NODE) {
    const length = caret.startContainer.textContent?.length ?? 0;
    const offset = caret.startOffset;
    if (offset < length) caret.setEnd(caret.startContainer, offset + 1);
    else if (offset > 0) caret.setStart(caret.startContainer, offset - 1);
    rect = caret.getBoundingClientRect();
  }
  if (!rect.height) {
    const container = caret.startContainer;
    const element = container.nodeType === Node.ELEMENT_NODE ? container as Element : container.parentElement;
    if (!element || element === root || element.textContent) return null;
    rect = element.getBoundingClientRect();
  }
  if (!rect.height) return null;
  const contents = document.createRange();
  const block = direction === -1 ? root.firstElementChild : root.lastElementChild;
  if (!block) return null;
  contents.selectNodeContents(block);
  const lines = Array.from(contents.getClientRects()).filter(line => line.height > 0);
  if (!lines.length) return null;
  return lines.every(line => direction === -1
    ? rect.top - line.top < rect.height / 2
    : line.bottom - rect.bottom < rect.height / 2);
}

function ItemNavigationPlugin({ itemId, register, move }: {
  itemId: string;
  register: (itemId: string, editor: LexicalEditor | null) => void;
  move: (itemId: string, direction: -1 | 1, title?: boolean) => boolean;
}) {
  const [editor] = useLexicalComposerContext();
  useEffect(() => {
    register(itemId, editor);
    return () => register(itemId, null);
  }, [editor, itemId, register]);
  useEffect(() => {
    const navigate = (event: KeyboardEvent, direction: -1 | 1) => {
      if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || event.isComposing || editor.isComposing()) return false;
      const target = event.target as HTMLElement | null;
      if (target?.closest('table, pre, [role="dialog"], [role="menu"], [data-lexical-decorator="true"]')) return false;
      if (document.querySelector('.item-mention-menu, [role="dialog"], [role="menu"], [role="listbox"]:not(:empty)')) return false;
      const selection = $getSelection();
      if (!$isRangeSelection(selection) || !selection.isCollapsed()) return false;
      const root = $getRoot();
      const boundary = direction === -1 ? root.getFirstDescendant() : root.getLastDescendant();
      const node = selection.anchor.getNode();
      const block = node.getTopLevelElement();
      if (!block || ['table', 'code', 'image', 'equation', 'music', 'graph', 'embed'].includes(block.getType())) return false;
      if (!block.is(direction === -1 ? root.getFirstChild() : root.getLastChild())) return false;
      const offset = direction === -1 ? 0 : node.getTextContentSize();
      const atBoundary = root.getTextContentSize() === 0 || (boundary?.is(node) && selection.anchor.offset === offset);
      if (!(isOnBoundaryLine(editor, direction) ?? atBoundary)) return false;
      if (direction === -1 && $isTitleNode(block)) {
        if (!move(itemId, -1)) return false;
      } else if (direction === -1) requestAnimationFrame(() => focusTitle(editor));
      else if (!move(itemId, direction, true)) return false;
      event.preventDefault();
      return true;
    };
    return mergeRegister(
      editor.registerCommand(KEY_ARROW_UP_COMMAND, (event) => navigate(event, -1), COMMAND_PRIORITY_HIGH),
      editor.registerCommand(KEY_ARROW_DOWN_COMMAND, (event) => navigate(event, 1), COMMAND_PRIORITY_HIGH),
    );
  }, [editor, itemId, move]);
  return null;
}

interface ItemEditorProps {
  revealed: boolean;
  item: Item;
  props: WriteViewProps;
  focused: boolean;
  toolbar: HTMLDivElement | null;
  onFocus: (itemId: string) => void;
  register: (itemId: string, editor: LexicalEditor | null) => void;
  move: (itemId: string, direction: -1 | 1, title?: boolean) => boolean;
  session: ItemEditorSession;
  onPendingImages: (itemId: string, pending: boolean) => void;
  onContentError: (itemId: string) => void;
  socket: HocuspocusProviderWebsocket | null;
  onCollabClosed: (reason: CollabClosedReason) => void;
}

function pendingBody(editor: LexicalEditor): CollabHandoff | null {
  const children = editor.getEditorState().toJSON().root.children.filter(child => child.type !== TITLE_TYPE);
  const typed = children.some(child => child.type !== 'paragraph' || ('children' in child && Array.isArray(child.children) && child.children.length > 0));
  return typed ? { base: '', content: JSON.stringify({ root: { children } }), prepend: true } : null;
}

function ItemEditor(props: ItemEditorProps) {
  const [collaborative] = useState(() => !props.props.draft && !!props.props.collab);
  const [initialContent] = useState(() => collaborative ? null : props.session.state?.clone(null) ?? props.item.content);
  return <SafeNoteComposer initialConfig={{ ...editorConfig, editable: !props.props.readOnly, editorState: collaborative ? null : initialContent || undefined }}
    onError={() => props.onContentError(props.item.id)}
    fallback={<div className="trail-item-editor pl-7 py-4">
      <h3 className="font-display text-[1.75rem]">{props.item.title}</h3>
      <p role="alert" className="mt-2 text-sm text-destructive">Could not open this note. Its original content has not been changed.</p>
    </div>}>
    <ItemEditorContent {...props} collaborative={collaborative} />
  </SafeNoteComposer>;
}

function ItemEditorContent({ item, props, revealed, focused, toolbar, onFocus, register, move, session, onPendingImages, socket, onCollabClosed, collaborative }: ItemEditorProps & { collaborative: boolean }) {
  const [editor] = useLexicalComposerContext();
  const legacyContent = useMemo(() => !!item.content && isLegacyNoteContent(item.content), [item.content]);
  const [titleFocused, setTitleFocused] = useState(false);
  const matchSlash = useBasicTypeaheadTriggerMatch('/', { minLength: 0 });
  const [anchor, setAnchor] = useState<HTMLDivElement | null>(null);
  const [history] = useState(() => restoreItemHistory(session, editor));
  const lastContentRef = useRef(JSON.stringify(editor.getEditorState().toJSON()));
  const [live, setLive] = useState(!collaborative);
  const [fresh] = useState(() => item.id.startsWith('temp-'));
  const [previousId, setPreviousId] = useState(item.id);
  const [newNoteHandoff, setNewNoteHandoff] = useState<CollabHandoff | null>(null);
  if (previousId !== item.id) {
    setPreviousId(item.id);
    if (previousId.startsWith('temp-') && !item.id.startsWith('temp-')) setNewNoteHandoff(pendingBody(editor));
  }
  const draftHandoff = props.collabHandoff?.itemId === item.id;
  const [waiting, setWaiting] = useState<CollabWaiting>(null);
  useEffect(() => {
    const unregister = editor.registerUpdateListener(({ editorState }) => {
      session.state = editorState;
      onPendingImages(item.editorKey ?? item.id, editorState.read(() => $nodesOfType(ImageNode).some(node => !node.__imageId)));
    });
    return () => { unregister(); saveItemSession(session, editor, history); };
  }, [editor, history, item.id, item.editorKey, session, onPendingImages]);
  useEffect(() => () => { if (!collaborative) rememberCaret(editor, item.id); }, [editor, collaborative, item.id]);
  useEffect(() => { editor.setEditable(!props.readOnly); }, [editor, props.readOnly]);
  return (
      <div className="trail-item-editor" data-item-id={item.id} ref={setAnchor} style={{ '--title-align': item.titleAlign } as CSSProperties} onFocusCapture={event => {
        if (event.currentTarget.contains(event.target)) onFocus(item.id);
      }}>
        {!collaborative && <ItemTitle item={item} readOnly={props.readOnly} onDraftTitleChange={props.onDraftTitleChange} move={move} onCommitTitle={props.onCommitTitle} onFocus={() => {
          setTitleFocused(true);
          onFocus(item.id);
        }} />}
        {legacyContent && <p role="status" className="pl-7 py-2 text-sm text-destructive">This saved note uses content that no longer meets the current limits. Unchanged legacy embeds are preserved while you edit the rest of the note. Fix them before publishing.</p>}
        {props.trails.filter(trail => trail.itemIds.includes(item.id)).length > 1 && <div className="pl-7 py-2 text-xs text-muted-foreground">
          <p>Used in {props.trails.filter(trail => trail.itemIds.includes(item.id)).length} trails. Edits appear in {props.trails.filter(trail => trail.itemIds.includes(item.id)).length === 2 ? 'both' : 'all of them'}.</p>
          <div className="mt-1 flex flex-wrap gap-3">{props.trails.filter(trail => trail.itemIds.includes(item.id)).map(trail => <button type="button" key={trail.id} onClick={() => props.onSelectItem(item, trail.id)} className="underline">{trail.title}</button>)}</div>
        </div>}
        {!live && <div aria-busy="true" className={fresh ? 'pending-note fresh' : 'pending-note'}>
          {waiting && <p role="status" className="px-7 pt-2 text-xs text-muted-foreground">
            {waiting === 'limit' ? 'Too many open tabs. Close one to keep editing.' : 'Connecting…'}
          </p>}
          {collaborative && <h1 className="note-title pending-note-title" data-placeholder="Untitled note">{item.title}</h1>}
          {!fresh && <LexicalReadOnly content={item.content ?? ''} title={item.title} />}
        </div>}
        <div className={live || fresh ? 'relative' : 'hidden'}>
          <RichTextPlugin contentEditable={
            <ContentEditable className="editor-input" aria-label={`Content of ${item.title || 'Untitled note'}`} aria-placeholder={placeholder}
              onFocus={() => { setTitleFocused(false); onFocus(item.id); }}
              placeholder={<div className="editor-placeholder">{placeholder}</div>} />
          } ErrorBoundary={LexicalErrorBoundary} />
        </div>
        {collaborative
          ? socket && props.collab && !item.id.startsWith('temp-') && <CollaborationNotePlugin itemId={item.id} socket={socket} username={props.collab.username} userId={props.collab.userId} cursorsContainer={anchor}
            handoff={draftHandoff ? props.collabHandoff : newNoteHandoff} onHandoff={draftHandoff ? props.onCollabHandoff : () => setNewNoteHandoff(null)} onWaiting={setWaiting}
            onStatus={(id, status) => { if (status === 'synced') setLive(true); props.onCollabStatus?.(id, status); }} onClosed={onCollabClosed} />
          : <HistoryPlugin externalHistoryState={history} />}
        <ListPlugin />
        <CheckListPlugin />
        <LinkPlugin />
        <ItemLinkClickPlugin items={props.items} onNavigate={(id) => { const target = props.items[id]; if (target) props.onSelectItem(target); }} />
        <ClickableLinkPlugin newTab />
        <ImagesPlugin projectId={props.projectId} resolveProjectId={props.resolveProjectId} previewUrls={session.previewUrls} />
        <EquationsPlugin />
        <MusicPlugin />
        <GraphPlugin />
        <EmbedsPlugin />
        <EmbedErrorsPlugin enabled={revealed && props.active !== false} index={props.navigationRequest?.itemId === item.id ? props.navigationRequest.embedIndex : undefined}
          sequence={props.navigationRequest?.sequence} />
        <TablePlugin hasHorizontalScroll />
        <CodeBlockGuardPlugin />
        <PastePlugin />
        <CodeHighlightPlugin />
        <CodeLanguagePlugin />
        <TableActionPlugin />
        <TrailingParagraphPlugin />
        <ListTabPlugin />
        <ListStylePlugin />
        <TabIndentationPlugin />
        <HorizontalRulePlugin />
        <SlashMenuPlugin projectId={props.projectId} resolveProjectId={props.resolveProjectId} imagesUnavailable={props.imagesUnavailable}
          onClose={() => {
            if (props.draft) requestAnimationFrame(() => props.onChange(item.id, editor.getEditorState(), false));
          }} />
        <ItemMentionPlugin items={props.items} currentItemId={item.id} />
        <WikiLinkPlugin items={props.items} currentItemId={item.id} />
        <MarkdownShortcutPlugin transformers={EDITOR_TRANSFORMERS} />
        <ItemNavigationPlugin itemId={item.id} register={register} move={move} />
        {collaborative && live && <TitlePlugin />}
        <OnChangePlugin onChange={(state, editor, tags) => {
          const json = JSON.stringify(state.toJSON());
          if (json === lastContentRef.current) return;
          lastContentRef.current = json;
          if (collaborative) { props.onCollabChange?.(item.id, state); return; }
          if (tags.has('extraction') || props.readOnly) return;
          const pendingCommand = !!props.draft && state.read(() => {
            const selection = $getSelection();
            if (!$isRangeSelection(selection) || !selection.isCollapsed()) return false;
            const node = selection.anchor.getNode();
            return $isTextNode(node) && matchSlash(node.getTextContent().slice(0, selection.anchor.offset), editor) !== null;
          });
          props.onChange(item.id, state, pendingCommand);
        }} ignoreSelectionChange ignoreHistoryMergeTagChange={false} />
        {focused && props.active !== false && !props.readOnly && <>
          {collaborative && <ExtractSelectionPlugin projectId={props.projectId} itemId={item.id} trail={props.trail}
            sharedCount={props.trails.filter(trail => trail.itemIds.includes(item.id)).length} actions={props.extractionActions}
            onOpen={result => props.onSelectItem(result.item, result.trailId)} />}
          {toolbar && createPortal(<ToolbarPlugin projectId={props.projectId} resolveProjectId={props.resolveProjectId} imagesUnavailable={props.imagesUnavailable}
            history={collaborative ? undefined : history}
            titleFocused={titleFocused} titleAlign={item.titleAlign}
            onSetTitleAlign={(align) => props.onSetTitleAlign(item.id, align)} />, toolbar)}
          <FloatingLinkEditorPlugin />
          <FindReplacePlugin />
          {anchor && <DraggableBlockPlugin anchorElem={anchor} />}
        </>}
      </div>
  );
}

function ItemTitle({ item, onCommitTitle, onFocus, move, onDraftTitleChange, readOnly }: {
  onDraftTitleChange?: (id: string, title: string) => void;
  readOnly?: boolean;
  item: Item;
  onCommitTitle: WriteViewProps['onCommitTitle'];
  onFocus: () => void;
  move: (itemId: string, direction: -1 | 1) => boolean;
}) {
  const [editor] = useLexicalComposerContext();
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const input = inputRef.current;
    if (input && input !== document.activeElement) input.value = item.title;
  }, [item.title]);
  return <div className="pl-7 pt-2">
    <input ref={inputRef} data-note-title defaultValue={item.title} aria-label="Note title" readOnly={readOnly} onFocus={(event) => {
      event.currentTarget.select();
      onFocus();
    }}
      onChange={event => onDraftTitleChange?.(item.id, event.target.value)}
      maxLength={255}
      onBlur={(event) => { if (!readOnly) onCommitTitle(item.id, item.title, event.target.value); }}
      onKeyDown={(event) => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          if (event.altKey || event.metaKey || event.ctrlKey || event.shiftKey || event.nativeEvent.isComposing || editor.isComposing()) return;
          if (event.currentTarget.selectionStart !== event.currentTarget.selectionEnd) return;
          if (document.querySelector('[role="dialog"], [role="menu"], [role="listbox"]:not(:empty)')) return;
          if (event.key === 'ArrowUp') {
            if (move(item.id, -1)) event.preventDefault();
            return;
          }
          event.preventDefault();
          requestAnimationFrame(() => focusEditor(editor));
          return;
        }
        if (event.key !== 'Enter' || event.metaKey || event.ctrlKey || event.nativeEvent.isComposing) return;
        event.preventDefault();
        event.currentTarget.blur();
        focusEditor(editor);
      }} placeholder="Untitled note" style={{ textAlign: item.titleAlign }}
      title={item.title}
      className="w-full min-w-0 truncate border-0 bg-transparent font-display text-[1.75rem] font-medium leading-normal text-foreground outline-none placeholder:text-muted-foreground" />
  </div>;
}

export function WriteView(props: WriteViewProps) {
  const { item, items, trail, navigationRequest, onVisibleItem, active = true } = props;
  const [imageError, setImageError] = useState<string | null>(null);
  useEffect(() => {
    const onError = (event: Event) => setImageError((event as CustomEvent<string>).detail);
    window.addEventListener('editor-image-error', onError);
    return () => window.removeEventListener('editor-image-error', onError);
  }, []);
  const [focusedItemId, setFocusedItemId] = useState(item.id);
  const [positionedContext, setPositionedContext] = useState<string | null>(null);
  const [toolbar, setToolbar] = useState<HTMLDivElement | null>(null);
  const socket = props.collabSocket ?? null;
  const [collabClosed, setCollabClosed] = useState(false);
  const onCollabClosed = (reason: CollabClosedReason) => {
    if (reason === 'reload') setCollabClosed(true);
    else props.onAccessChanged?.();
  };
  const editorInnerRef = useRef<HTMLDivElement>(null);
  const slotRefs = useRef(new Map<string, HTMLElement>());
  const editors = useRef(new Map<string, LexicalEditor>());
  const [sessions] = useState(() => new Map<string, ItemEditorSession>());
  const [invalidItems, setInvalidItems] = useState<Set<string>>(() => new Set());
  const [busyItems, setBusyItems] = useState<Set<string>>(() => new Set());
  const [pendingMove, setPendingMove] = useState<{ itemId: string; direction: -1 | 1; title: boolean; context: string; sequence?: number } | null>(null);
  const handledRequest = useRef<number | null>(null);
  const [settledContext, setSettledContext] = useState<string | null>(null);
  const [registrations, setRegistrations] = useState(0);
  const positionedTarget = useRef<string | null>(null);
  const inTrail = !!trail?.itemIds.includes(item.id);
  const nextTrail = inTrail && trail ? props.trails[props.trails.findIndex(candidate => candidate.id === trail.id) + 1] : undefined;
  const previousTrail = inTrail && trail ? props.trails[props.trails.findIndex(candidate => candidate.id === trail.id) - 1] : undefined;
  const steps = inTrail && trail ? trail.steps : [{ itemId: item.id }];
  const ids = useMemo(() => inTrail && trail ? trail.itemIds : [item.id], [inTrail, trail, item.id]);
  const theme = useMemo(() => noteThemeProps(props.noteTheme), [props.noteTheme]);
  const focusedId = ids.includes(focusedItemId) ? focusedItemId : item.id;
  const contentReady = ids.every((id) => items[id]?.content != null);
  const context = inTrail ? `trail:${trail!.editorKey ?? trail!.id}` : `item:${item.editorKey ?? item.id}`;
  const revealed = contentReady && settledContext === context;
  const { visibleIds, selectionIds, heights } = useVirtualNotes(editorInnerRef, slotRefs, ids, active && contentReady);
  const moveTarget = pendingMove?.context === context && pendingMove.sequence === navigationRequest?.sequence ? pendingMove : null;
  useEffect(() => () => {
    for (const session of sessions.values()) session.previewUrls.forEach(url => URL.revokeObjectURL(url));
  }, [sessions]);
  useEffect(() => {
    const editorKeys = new Set(Object.values(items).map(item => item.editorKey ?? item.id));
    for (const [id, session] of sessions) {
      if (editorKeys.has(id)) continue;
      session.previewUrls.forEach(url => URL.revokeObjectURL(url));
      sessions.delete(id);
    }
  }, [items, sessions]);
  const pinScrollSpy = useScrollSpy({ root: editorInnerRef, slots: slotRefs, ids, enabled: active && revealed, onVisible: (id) => {
    if (!navigationRequest || handledRequest.current === navigationRequest.sequence) onVisibleItem(id);
  } });
  const onRevealChange = props.onRevealChange;
  const revealedRef = useRef(revealed);
  const pendingFocus = useRef<LexicalEditor | null>(null);
  useEffect(() => {
    revealedRef.current = revealed;
    onRevealChange?.(revealed);
  }, [revealed, onRevealChange]);
  useEffect(() => {
    const editor = pendingFocus.current;
    if (!revealed || !editor) return;
    pendingFocus.current = null;
    const frame = requestAnimationFrame(() => focusEditor(editor));
    return () => cancelAnimationFrame(frame);
  }, [revealed]);
  const releaseAnchor = useRef(() => {});
  useEffect(() => () => releaseAnchor.current(), []);
  const anchor = useCallback((target: HTMLElement) => {
    releaseAnchor.current();
    const container = editorInnerRef.current;
    const column = container?.firstElementChild;
    if (!container || !column) return;
    const top = target.getBoundingClientRect().top;
    let expected = container.scrollTop;
    const observer = new ResizeObserver(() => {
      container.scrollTop += target.getBoundingClientRect().top - top;
      expected = container.scrollTop;
    });
    const onScroll = () => { if (Math.abs(container.scrollTop - expected) > 1) release(); };
    const release = () => {
      observer.disconnect();
      container.removeEventListener('scroll', onScroll);
      for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) container.removeEventListener(type, release);
      releaseAnchor.current = () => {};
    };
    observer.observe(column);
    container.addEventListener('scroll', onScroll, { passive: true });
    for (const type of ['wheel', 'touchstart', 'pointerdown', 'keydown']) container.addEventListener(type, release, { passive: true });
    releaseAnchor.current = release;
  }, []);

  const onFocus = useCallback((itemId: string) => {
    setFocusedItemId(itemId);
    onVisibleItem(itemId);
  }, [onVisibleItem]);
  const onPendingImages = useCallback((id: string, pending: boolean) => {
    setBusyItems(previous => {
      if (previous.has(id) === pending) return previous;
      const next = new Set(previous);
      if (pending) next.add(id);
      else next.delete(id);
      return next;
    });
  }, []);
  const register = useCallback((id: string, editor: LexicalEditor | null) => {
    if (editor) {
      editors.current.set(id, editor);
      if (!revealedRef.current) setRegistrations(count => count + 1);
      setInvalidItems(previous => {
        if (!previous.has(id)) return previous;
        const next = new Set(previous);
        next.delete(id);
        return next;
      });
    } else editors.current.delete(id);
  }, []);
  const onContentError = useCallback((id: string) => {
    setInvalidItems(previous => new Set(previous).add(id));
  }, []);
  const move = useCallback((id: string, direction: -1 | 1, title = false) => {
    const next = ids[ids.indexOf(id) + direction];
    if (!next || items[next]?.content == null) return false;
    setPendingMove({ itemId: next, direction, title, context, sequence: navigationRequest?.sequence });
    return true;
  }, [ids, items, context, navigationRequest?.sequence]);
  useEffect(() => {
    if (!active || !moveTarget) return;
    const frame = requestAnimationFrame(() => {
      const editor = editors.current.get(moveTarget.itemId);
      if (!editor && !invalidItems.has(moveTarget.itemId)) return;
      slotRefs.current.get(moveTarget.itemId)?.scrollIntoView({ block: 'nearest' });
      if (editor) {
        if (moveTarget.title) focusTitle(editor);
        else focusEditor(editor, moveTarget.direction === -1 ? 'end' : 'start');
      } else slotRefs.current.get(moveTarget.itemId)?.focus();
      setPendingMove(previous => previous === moveTarget ? null : previous);
    });
    return () => cancelAnimationFrame(frame);
  }, [active, moveTarget, visibleIds, invalidItems]);

  useEffect(() => {
    const request = navigationRequest;
    if (!active || !contentReady || (positionedContext === context && (!request || handledRequest.current === request.sequence))) return;
    const frame = requestAnimationFrame(() => {
      const targetId = request?.itemId ?? item.id;
      const editor = editors.current.get(targetId);
      if (!editor && !invalidItems.has(targetId)) return;
      handledRequest.current = request?.sequence ?? null;
      pinScrollSpy();
      const target = slotRefs.current.get(targetId);
      target?.scrollIntoView({ block: 'start' });
      if (target) anchor(target);
      positionedTarget.current = targetId;
      setFocusedItemId(targetId);
      onVisibleItem(targetId);
      setPositionedContext(context);
      if (request?.focus && request.embedIndex === undefined && editor && !hasRememberedCaret(targetId)) {
        if (revealedRef.current) requestAnimationFrame(() => focusEditor(editor));
        else pendingFocus.current = editor;
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [active, navigationRequest, contentReady, onVisibleItem, pinScrollSpy, anchor, positionedContext, context, item.id, visibleIds, invalidItems]);

  useEffect(() => {
    if (positionedContext !== context || settledContext === context) return;
    const target = positionedTarget.current;
    const ready = !!target && visibleIds.has(target) && [...visibleIds].every(id => !ids.includes(id) || editors.current.has(id) || invalidItems.has(id));
    const frame = ready ? requestAnimationFrame(() => setSettledContext(context)) : 0;
    const fallback = setTimeout(() => setSettledContext(context), 600);
    return () => { cancelAnimationFrame(frame); clearTimeout(fallback); };
  }, [positionedContext, settledContext, context, ids, visibleIds, invalidItems, registrations]);

  useEffect(() => {
    if (!active || props.draft) return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('[role="dialog"], [role="menu"], [role="listbox"], .find-replace-bar')) return;
      if (event.key === 'Enter' && (event.metaKey || event.ctrlKey) && !event.altKey && inTrail && trail && !props.readOnly
          && target?.closest('.trail-item-editor')) {
        event.preventDefault();
        props.onCreateItem(trail.id, 'Untitled');
      }
      if (!event.altKey || (!event.metaKey && !event.ctrlKey) || event.shiftKey) return;
      if (target?.closest('input, textarea, [contenteditable="true"]') && !target.closest('.trail-item-editor')) return;
      const origin = target?.closest<HTMLElement>('[data-item-id]')?.dataset.itemId ?? item.id;
      if ((event.key !== 'ArrowUp' && event.key !== 'ArrowDown') || event.isComposing) return;
      event.preventDefault();
      if (event.key === 'ArrowDown' && nextTrail && origin === ids[ids.length - 1]) {
        props.onSelectTrail(nextTrail.id);
      } else if (event.key === 'ArrowUp' && previousTrail && origin === ids[0]) {
        const previousItem = items[previousTrail.itemIds[previousTrail.itemIds.length - 1]];
        if (previousItem) props.onSelectItem(previousItem, previousTrail.id);
        else props.onSelectTrail(previousTrail.id);
      } else move(origin, event.key === 'ArrowUp' ? -1 : 1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return <EditorImagesProvider projectId={props.projectId} publicRead={false}>
    <div data-tour="write-panel" className="flex min-w-0 flex-1 flex-col overflow-hidden">
      {imageError && <div role="alert" className="flex shrink-0 items-center gap-2 text-sm text-destructive">{imageError}<button type="button" className="underline" onClick={() => setImageError(null)}>Dismiss</button></div>}
      <div className="editor-container relative flex flex-1 min-h-0 flex-col" aria-busy={!revealed}>
        {!revealed && props.contentLoadError && <div className="absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-background text-sm text-muted-foreground" role="status">
          <p>Could not load the editor.</p><button type="button" className="text-foreground underline" onClick={props.onRetryContent}>Retry</button>
        </div>}
        <div ref={setToolbar} id="editor-formatting-toolbar" data-editor-toolbar data-open={props.toolbarOpen ?? false} className="min-h-[52px]" style={{ visibility: revealed ? undefined : 'hidden' }} />
        {props.reorderNotice && props.reorderNotice.error && <div
          role={props.reorderNotice.error ? 'alert' : 'status'} className="mx-4 my-2 max-h-36 shrink-0 overflow-y-auto rounded-lg border border-border bg-muted p-3 text-sm">
          {props.reorderNotice.error && <p className="text-destructive">{props.reorderNotice.error}</p>}
          <button type="button" className="mt-2 text-muted-foreground underline" onClick={props.onDismissReorderNotice}>Dismiss</button>
        </div>}
        <div className={`editor-inner ${theme.className}`.trim()} ref={editorInnerRef} style={{ ...theme.style, visibility: revealed ? undefined : 'hidden' }} inert={!revealed}>
          <div className="editor-content-column">
            {props.hint}
            {steps.map((step, index) => {
              const stepItem = items[step.itemId];
              if (!stepItem) return null;
              const editorKey = stepItem.editorKey ?? stepItem.id;
              const mounted = visibleIds.has(stepItem.id) || selectionIds.has(stepItem.id) || stepItem.id === item.id || stepItem.id === focusedId || stepItem.id === moveTarget?.itemId || busyItems.has(editorKey) || !!props.presenceItemIds?.has(stepItem.id);
              let session = sessions.get(editorKey);
              if (!session) {
                session = { undo: [], redo: [], previewUrls: new Set() };
                sessions.set(editorKey, session);
              }
              return <section key={editorKey} tabIndex={-1} data-item-id={step.itemId} data-mounted={mounted} aria-label={`Step ${index + 1}: ${stepItem.title}`}
                style={mounted ? undefined : { height: heights.get(stepItem.id) ?? 240, overflow: 'hidden' }}
                ref={(element) => {
                  if (!element) {
                    slotRefs.current.delete(step.itemId);
                    return;
                  }
                  slotRefs.current.set(step.itemId, element);
                  if (step.itemId.startsWith('temp-') && !element.dataset.entered) {
                    element.dataset.entered = 'true';
                    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
                    element.animate(still
                      ? [{ opacity: 0 }, { opacity: 1 }]
                      : [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'translateY(0)' }],
                    { duration: still ? 150 : 260, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
                  }
                }}>
                {index > 0 && trail && <div className="trail-divider mt-4">
                  <TrailConnector />
                </div>}
                <div className={`pl-7 pt-6 text-[0.6875rem] font-medium uppercase tracking-[0.1em] ${item.id === stepItem.id ? 'text-foreground' : 'text-muted-foreground'}`}>
                  Step {index + 1}
                </div>
                {stepItem.content != null && (mounted ? <ItemEditor item={stepItem} revealed={revealed} props={props} focused={focusedId === stepItem.id}
                  toolbar={toolbar} onFocus={onFocus} register={register} move={move} session={session} onPendingImages={onPendingImages} onContentError={onContentError}
                  socket={socket} onCollabClosed={onCollabClosed} /> : <button type="button"
                  aria-label={`Open note: ${stepItem.title}`} onClick={() => props.onSelectItem(stepItem, props.activeTrailId)}
                  className="w-full pl-7 pt-2 text-left font-display text-[1.75rem] font-medium" style={{ textAlign: stepItem.titleAlign }}>
                  {stepItem.title}
                </button>)}
                {index === steps.length - 1 && nextTrail && <NextTrailButton trail={nextTrail} onSelectTrail={props.onSelectTrail}>
                  <kbd className="text-xs text-muted-foreground">⌘⌥↓</kbd>
                </NextTrailButton>}
              </section>;
            })}
            {inTrail && trail && !props.readOnly && <div className="mt-16 flex justify-center pb-4">
              <button type="button" disabled={props.draft} onClick={() => props.onCreateItem(trail.id, 'Untitled')}
                className="flex items-center gap-1.5 text-[0.6875rem] font-medium uppercase tracking-[0.1em] text-muted-foreground hover:text-foreground disabled:opacity-50">
                <Plus className="h-3.5 w-3.5" /> Add next step <kbd>⌘↵</kbd>
              </button>
            </div>}
          </div>
        </div>
      </div>
    </div>
    {!props.draft && <ConnectionsPanel item={items[focusedId]} items={items} trails={props.trails} mapPreviews={props.mapPreviews} onRetryMapPreviews={props.onRetryMapPreviews} graphColors={props.graphColors} activeTrailId={props.activeTrailId}
      onSelectItem={props.onSelectItem} onOpenGraph={props.onOpenGraph}
      open={props.connectionsPanelOpen} onToggleOpen={props.onToggleConnectionsPanelOpen} />}
    <AlertDialog open={collabClosed}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>This note changed in another session</AlertDialogTitle>
          <AlertDialogDescription>It was restored to an earlier version or rejected an invalid edit. Reload to keep editing the latest version.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogAction onClick={() => window.location.reload()}>Reload</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </EditorImagesProvider>;
}
