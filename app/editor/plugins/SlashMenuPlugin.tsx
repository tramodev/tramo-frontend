// Copyright (C) 2026 Ezequiel Martino
// SPDX-License-Identifier: AGPL-3.0-only
"use client"

import { ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { TypeaheadMenu } from '@/app/editor/plugins/TypeaheadMenu';
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  LexicalTypeaheadMenuPlugin,
  MenuOption,
  useBasicTypeaheadTriggerMatch,
} from '@lexical/react/LexicalTypeaheadMenuPlugin';
import { $createParagraphNode, $getSelection, $isRangeSelection, COMMAND_PRIORITY_HIGH, ElementNode, KEY_ESCAPE_COMMAND, LexicalEditor, TextNode } from 'lexical';
import { $createHeadingNode, $createQuoteNode, HeadingTagType } from '@lexical/rich-text';
import { $createCodeNode } from '@lexical/code';
import { $setBlocksType } from '@lexical/selection';
import {
  INSERT_CHECK_LIST_COMMAND,
  INSERT_UNORDERED_LIST_COMMAND,
} from '@lexical/list';
import { INSERT_HORIZONTAL_RULE_COMMAND } from '@lexical/react/LexicalHorizontalRuleNode';
import {
  CheckSquare,
  ChartSpline,
  Heading1,
  Heading2,
  Heading3,
  Image as ImageIcon,
  List as ListIcon,
  ListOrdered,
  ListTree,
  Minus,
  Music,
  Quote,
  Radical,
  Table as TableIcon,
  Sigma,
  SquareCode,
  Type,
  Video,
} from 'lucide-react';
import { $setNumberedList } from '@/app/editor/list-style';
import { insertImageWithUpload } from './ImagesPlugin';
import { INSERT_EQUATION_COMMAND, INSERT_GRAPH_COMMAND, INSERT_MUSIC_COMMAND, OPEN_EMBED_DIALOG_COMMAND } from '@/app/editor/commands';
import { INSERT_TABLE_COMMAND } from '@lexical/table';
import { $inTitle } from '@/app/editor/nodes/TitleNode';

class SlashOption extends MenuOption {
  label: string;
  Icon: typeof Type;
  keywords: string;
  run: ((editor: LexicalEditor) => void) | null;
  hint?: string;

  constructor(label: string, Icon: typeof Type, keywords: string, run: ((editor: LexicalEditor) => void) | null, hint?: string) {
    super(label);
    this.label = label;
    this.Icon = Icon;
    this.keywords = keywords;
    this.run = run;
    this.hint = hint;
  }
}

function setBlock(editor: LexicalEditor, createNode: () => ElementNode) {
  editor.update(() => {
    const selection = $getSelection();
    if ($isRangeSelection(selection)) {
      $setBlocksType(selection, createNode);
    }
  });
}

function headingOption(label: string, Icon: typeof Type, tag: HeadingTagType): SlashOption {
  return new SlashOption(label, Icon, `heading ${tag} title`, (editor) =>
    setBlock(editor, () => $createHeadingNode(tag)),
  );
}

export default function SlashMenuPlugin({ projectId, resolveProjectId, onClose, imagesUnavailable }: { projectId?: string; resolveProjectId?: () => Promise<string | undefined>; onClose?: () => void; imagesUnavailable?: string } = {}) {
  const [editor] = useLexicalComposerContext();
  const [queryString, setQueryString] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dismissed = useRef<string | null>(null);
  const triggerText = useRef('');

  const checkForTriggerMatch = useBasicTypeaheadTriggerMatch('/', { minLength: 0 });
  const trigger = useCallback((text: string, editor: LexicalEditor) => {
    triggerText.current = text;
    if ($inTitle() || dismissed.current === text) return null;
    dismissed.current = null;
    return checkForTriggerMatch(text, editor);
  }, [checkForTriggerMatch]);
  useEffect(() => editor.registerCommand(KEY_ESCAPE_COMMAND, () => {
    if (queryString !== null) dismissed.current = triggerText.current;
    return false;
  }, COMMAND_PRIORITY_HIGH), [editor, queryString]);

  const allOptions = useMemo(
    () => [
      new SlashOption('Text', Type, 'text paragraph normal plain', (e) =>
        setBlock(e, () => $createParagraphNode()),
      ),
      headingOption('Heading 1', Heading1, 'h1'),
      headingOption('Heading 2', Heading2, 'h2'),
      headingOption('Heading 3', Heading3, 'h3'),
      new SlashOption('Bulleted list', ListIcon, 'bullet unordered list ul', (e) =>
        e.dispatchCommand(INSERT_UNORDERED_LIST_COMMAND, undefined),
      ),
      new SlashOption('Numbered list', ListOrdered, 'number ordered list ol', (e) =>
        e.update(() => $setNumberedList(false)),
      ),
      new SlashOption('Multilevel list', ListTree, 'multilevel nested outline ordered list', (e) =>
        e.update(() => $setNumberedList(true)),
      ),
      new SlashOption('Check list', CheckSquare, 'check todo task list', (e) =>
        e.dispatchCommand(INSERT_CHECK_LIST_COMMAND, undefined),
      ),
      new SlashOption('Quote', Quote, 'quote blockquote cite', (e) =>
        setBlock(e, () => $createQuoteNode()),
      ),
      new SlashOption('Code block', SquareCode, 'code snippet pre', (e) =>
        setBlock(e, () => $createCodeNode('plain')),
      ),
      new SlashOption('Divider', Minus, 'divider horizontal rule hr separator', (e) =>
        e.dispatchCommand(INSERT_HORIZONTAL_RULE_COMMAND, undefined),
      ),
      imagesUnavailable
        ? new SlashOption('Image', ImageIcon, 'image photo picture upload',
          () => window.dispatchEvent(new CustomEvent('editor-image-error', { detail: imagesUnavailable })), 'Sign up')
        : new SlashOption('Image', ImageIcon, 'image photo picture upload', null),
      new SlashOption('Equation', Sigma, 'math equation ecuacion ecuación fórmula latex formula katex block display', (e) =>
        e.dispatchCommand(INSERT_EQUATION_COMMAND, { equation: '', inline: false }),
      ),
      new SlashOption('Inline equation', Radical, 'math equation ecuacion ecuación fórmula latex formula katex inline', (e) =>
        e.dispatchCommand(INSERT_EQUATION_COMMAND, { equation: '', inline: true }),
      ),
      new SlashOption('Graph', ChartSpline, 'graph plot function grafico gráfico funcion función chart latex', (e) =>
        e.dispatchCommand(INSERT_GRAPH_COMMAND, undefined),
      ),
      new SlashOption('Music', Music, 'music musica música score sheet abc notation partitura', (e) =>
        e.dispatchCommand(INSERT_MUSIC_COMMAND, undefined),
      ),
      new SlashOption('Embed', Video, 'embed tweet twitter x youtube video', (e) =>
        e.dispatchCommand(OPEN_EMBED_DIALOG_COMMAND, undefined),
      ),
      new SlashOption('Table', TableIcon, 'table grid rows columns tabla', (e) =>
        e.dispatchCommand(INSERT_TABLE_COMMAND, {
          rows: '3',
          columns: '3',
          includeHeaders: { rows: true, columns: false },
        }),
      ),
    ],
    [imagesUnavailable],
  );

  const options = useMemo(() => {
    const query = (queryString ?? '').toLowerCase();
    if (!query) return allOptions;
    const rank = (option: SlashOption) => option.label.toLowerCase().startsWith(query) ? 0 : 1;
    return allOptions
      .filter((option) => option.label.toLowerCase().includes(query) || option.keywords.includes(query))
      .sort((a, b) => rank(a) - rank(b));
  }, [allOptions, queryString]);

  const onSelectOption = useCallback(
    (option: SlashOption, textNodeContainingQuery: TextNode | null, closeMenu: () => void) => {
      editor.update(() => {
        textNodeContainingQuery?.remove();
        if (option.run) {
          option.run(editor);
        } else {
          fileInputRef.current?.click();
        }
        closeMenu();
      });
    },
    [editor],
  );

  const handleImageFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    insertImageWithUpload(editor, file, projectId, resolveProjectId);
  };

  return (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleImageFileChange}
        className="hidden"
      />
      <LexicalTypeaheadMenuPlugin<SlashOption>
        anchorClassName="editor-typeahead-anchor"
        commandPriority={COMMAND_PRIORITY_HIGH}
        onQueryChange={setQueryString}
        onClose={onClose}
        onSelectOption={onSelectOption}
        triggerFn={trigger}
        options={options}
        menuRenderFn={(anchorElementRef, { selectedIndex, selectOptionAndCleanUp, setHighlightedIndex }) =>
          anchorElementRef.current && options.length > 0
            ? createPortal(
                <TypeaheadMenu>
                  {options.map((option, index) => (
                    <li
                      key={option.key}
                      id={`typeahead-item-${index}`}
                      role="option"
                      aria-selected={selectedIndex === index}
                      className={'item-mention-menu-item slash-menu-item' + (selectedIndex === index ? ' selected' : '')}
                      onMouseEnter={() => setHighlightedIndex(index)}
                      onClick={() => selectOptionAndCleanUp(option)}
                    >
                      <option.Icon size={15} />
                      {option.label}
                      {option.hint && <span className="ml-auto text-xs text-muted-foreground">{option.hint}</span>}
                    </li>
                  ))}
                </TypeaheadMenu>,
                anchorElementRef.current,
              )
            : null
        }
      />
    </>
  );
}
