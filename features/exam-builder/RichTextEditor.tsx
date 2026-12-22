"use client";

import { EditorContent, useEditor, useEditorState } from "@tiptap/react";
import { BubbleMenu, FloatingMenu } from "@tiptap/react/menus";
import { Extension, mergeAttributes, Node, type Editor } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import { TextStyle } from "@tiptap/extension-text-style";
import Color from "@tiptap/extension-color";
import Highlight from "@tiptap/extension-highlight";
import { TableKit } from "@tiptap/extension-table";
import Image from "@tiptap/extension-image";
import Link from "@tiptap/extension-link";
import TextAlign from "@tiptap/extension-text-align";
import Placeholder from "@tiptap/extension-placeholder";
import {
  AlignCenter, AlignLeft, AlignRight, Bold, Check, Code2, Heading2,
  Highlighter, ImagePlus, Italic, Link2, List, ListOrdered, Minus, Plus, Redo2,
  RemoveFormatting, Strikethrough, Table2, Underline as UnderlineIcon, Undo2,
} from "@/lib/icons";
import { useCallback, useEffect, useRef, useState } from "react";
import styles from "./ExamTemplateBuilder.module.css";

type DocumentEntity = { type: string; id: string };
const documentSelectionKey = new PluginKey<DocumentEntity | null>("examDocumentSelection");

const documentSelection = Extension.create({
  name: "examDocumentSelection",
  addProseMirrorPlugins() {
    return [new Plugin<DocumentEntity | null>({
      key: documentSelectionKey,
      state: {
        init: () => null,
        apply(transaction, previous) {
          const next = transaction.getMeta(documentSelectionKey) as DocumentEntity | null | undefined;
          return next === undefined ? previous : next;
        },
      },
      props: {
        decorations(state) {
          const entity = documentSelectionKey.getState(state);
          if (!entity) return DecorationSet.empty;
          const matches: Decoration[] = [];
          state.doc.descendants((node, pos) => {
            if (node.type.name === "examEntity" && node.attrs.entityType === entity.type && node.attrs.entityId === entity.id) {
              matches.push(Decoration.node(pos, pos + node.nodeSize, { class: "documentEntitySelected" }));
              return false;
            }
          });
          return DecorationSet.create(state.doc, matches);
        },
      },
    })];
  },
});

const extensions = [
  documentSelection,
  Node.create({
    name: "documentPrefix",
    inline: true,
    group: "inline",
    atom: true,
    selectable: false,
    addAttributes() {
      return {
        text: {
          default: "",
          parseHTML: (element) => element.getAttribute("data-prefix-text") ?? element.textContent ?? "",
          renderHTML: (attributes) => ({ "data-prefix-text": attributes.text }),
        },
      };
    },
    parseHTML() { return [{ tag: 'span[data-document-prefix="true"]' }]; },
    renderHTML({ node, HTMLAttributes }) {
      return ["span", mergeAttributes(HTMLAttributes, { "data-document-prefix": "true", contenteditable: "false" }), node.attrs.text];
    },
  }),
  Node.create({
    name: "examEntity",
    group: "block",
    content: "block+",
    defining: true,
    isolating: true,
    addAttributes() {
      return {
        entityType: { default: "", parseHTML: (element) => element.getAttribute("data-entity-type"), renderHTML: (attributes) => ({ "data-entity-type": attributes.entityType }) },
        entityId: { default: "", parseHTML: (element) => element.getAttribute("data-entity-id"), renderHTML: (attributes) => ({ "data-entity-id": attributes.entityId }) },
        fieldKind: { default: "", parseHTML: (element) => element.getAttribute("data-field-kind"), renderHTML: (attributes) => attributes.fieldKind ? { "data-field-kind": attributes.fieldKind } : {} },
        subId: { default: "", parseHTML: (element) => element.getAttribute("data-sub-id"), renderHTML: (attributes) => attributes.subId ? { "data-sub-id": attributes.subId } : {} },
        locked: { default: false, parseHTML: (element) => element.getAttribute("contenteditable") === "false", renderHTML: (attributes) => attributes.locked ? { contenteditable: "false" } : {} },
        editField: { default: "", parseHTML: (element) => element.getAttribute("data-edit-field"), renderHTML: (attributes) => attributes.editField ? { "data-edit-field": attributes.editField } : {} },
        editGroup: { default: "", parseHTML: (element) => element.getAttribute("data-edit-group"), renderHTML: (attributes) => attributes.editGroup ? { "data-edit-group": attributes.editGroup } : {} },
      };
    },
    parseHTML() { return [{ tag: 'div[data-exam-entity="true"]' }]; },
    renderHTML({ HTMLAttributes }) { return ["div", mergeAttributes(HTMLAttributes, { "data-exam-entity": "true" }), 0]; },
  }),
  StarterKit.configure({ link: false, underline: false }),
  Underline,
  TextStyle,
  Color,
  Highlight.configure({ multicolor: true }),
  TableKit.configure({ table: { resizable: true } }),
  Image.configure({ allowBase64: false }),
  Link.configure({ openOnClick: false, autolink: true, linkOnPaste: true }),
  TextAlign.configure({ types: ["heading", "paragraph"] }),
  Placeholder.configure({ placeholder: "Bắt đầu nhập nội dung… hoặc gõ / để chèn khối" }),
];

type Props = {
  id: string;
  value: string;
  onChange: (html: string) => void;
  compact?: boolean;
  editable?: boolean;
  placeholder?: string;
  documentMode?: boolean;
  sharedToolbar?: boolean;
  editorLabel?: string;
  onEditorFocus?: (editor: Editor) => void;
  selectedDocumentEntity?: DocumentEntity;
  onEntitySelect?: (entityType: string, entityId: string, fieldKind?: string) => void;
  onEditRequest?: (request: { editField: string; editGroup: string; entityType: string; entityId: string }) => void;
};

function ToolButton({
  label,
  active,
  disabled,
  children,
  onClick,
}: {
  label: string;
  active?: boolean;
  disabled?: boolean;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      className={`${styles.editorTool} ${active ? styles.editorToolActive : ""}`}
      aria-label={label}
      title={label}
      aria-pressed={active ?? false}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function InlineMenu({ editor }: { editor: Editor }) {
  return (
    <div className={styles.inlineMenu}>
      <button type="button" aria-label="In đậm" onMouseDown={(event) => event.preventDefault()} onClick={() => editor.chain().focus().toggleBold().run()}><Bold size={14} /></button>
      <button type="button" aria-label="In nghiêng" onMouseDown={(event) => event.preventDefault()} onClick={() => editor.chain().focus().toggleItalic().run()}><Italic size={14} /></button>
      <button type="button" aria-label="Gạch chân" onMouseDown={(event) => event.preventDefault()} onClick={() => editor.chain().focus().toggleUnderline().run()}><UnderlineIcon size={14} /></button>
    </div>
  );
}

export function RichTextToolbar({ editor, disabled = false }: { editor: Editor | null; disabled?: boolean }) {
  const toolbarState = useEditorState({
    editor,
    selector: ({ editor: current }) => {
      if (!current) return null;
      const alignment = ["left", "center", "right", "justify"].find((value) => current.isActive({ textAlign: value })) ?? "left";
      return {
        paragraph: current.isActive("heading", { level: 2 }) ? "h2" : current.isActive("heading", { level: 3 }) ? "h3" : "p",
        bold: current.isActive("bold"),
        italic: current.isActive("italic"),
        underline: current.isActive("underline"),
        strike: current.isActive("strike"),
        bulletList: current.isActive("bulletList"),
        orderedList: current.isActive("orderedList"),
        alignment,
        highlight: current.isActive("highlight"),
        link: current.isActive("link"),
        table: current.isActive("table"),
        image: current.isActive("image"),
        textColor: current.getAttributes("textStyle").color as string | null,
        canUndo: current.can().undo(),
        canRedo: current.can().redo(),
      };
    },
  });
  const active = toolbarState ?? { paragraph: "p", bold: false, italic: false, underline: false, strike: false, bulletList: false, orderedList: false, alignment: "left", highlight: false, link: false, table: false, image: false, textColor: null, canUndo: false, canRedo: false };
  return (
    <fieldset disabled={disabled || !editor} className={styles.sharedToolbar}>
      <div className={styles.editorToolbar} role="toolbar" aria-label="Định dạng nội dung">
        <select className={styles.editorSelect} aria-label="Kiểu đoạn" value={active.paragraph} onChange={(event) => event.target.value === "p" ? editor?.chain().focus().setParagraph().run() : editor?.chain().focus().setHeading({ level: Number(event.target.value.slice(1)) as 2 | 3 }).run()}>
          <option value="p">Đoạn văn</option><option value="h2">Tiêu đề 2</option><option value="h3">Tiêu đề 3</option>
        </select>
        <span className={styles.toolDivider} />
        <ToolButton label="In đậm" active={active.bold} onClick={() => editor?.chain().focus().toggleBold().run()}><Bold size={14} /></ToolButton>
        <ToolButton label="In nghiêng" active={active.italic} onClick={() => editor?.chain().focus().toggleItalic().run()}><Italic size={14} /></ToolButton>
        <ToolButton label="Gạch chân" active={active.underline} onClick={() => editor?.chain().focus().toggleUnderline().run()}><UnderlineIcon size={14} /></ToolButton>
        <ToolButton label="Gạch ngang" active={active.strike} onClick={() => editor?.chain().focus().toggleStrike().run()}><Strikethrough size={14} /></ToolButton>
        <ToolButton label="Danh sách" active={active.bulletList} onClick={() => editor?.chain().focus().toggleBulletList().run()}><List size={15} /></ToolButton>
        <ToolButton label="Danh sách đánh số" active={active.orderedList} onClick={() => editor?.chain().focus().toggleOrderedList().run()}><ListOrdered size={15} /></ToolButton>
        <span className={styles.toolDivider} />
        <ToolButton label="Căn trái" active={active.alignment === "left"} onClick={() => editor?.chain().focus().setTextAlign("left").run()}><AlignLeft size={14} /></ToolButton>
        <ToolButton label="Căn giữa" active={active.alignment === "center"} onClick={() => editor?.chain().focus().setTextAlign("center").run()}><AlignCenter size={14} /></ToolButton>
        <ToolButton label="Căn phải" active={active.alignment === "right"} onClick={() => editor?.chain().focus().setTextAlign("right").run()}><AlignRight size={14} /></ToolButton>
        <label className={`${styles.colorTool} ${active.textColor ? styles.colorToolActive : ""}`} title={active.textColor ? `Màu chữ ${active.textColor}` : "Màu chữ mặc định"} data-active={Boolean(active.textColor)}><span>A</span><input aria-label="Màu chữ" type="color" value={/^#[0-9a-f]{6}$/i.test(active.textColor ?? "") ? active.textColor! : "#273244"} onChange={(event) => editor?.chain().focus().setColor(event.target.value).run()} /></label>
        <ToolButton label="Tô sáng" active={active.highlight} onClick={() => editor?.chain().focus().toggleHighlight({ color: "#d8eee3" }).run()}><Highlighter size={14} /></ToolButton>
        <ToolButton label="Thêm liên kết" active={active.link} onClick={() => {
          const href = window.prompt("Địa chỉ liên kết");
          if (href) editor?.chain().focus().extendMarkRange("link").setLink({ href }).run();
        }}><Link2 size={14} /></ToolButton>
        <ToolButton label="Bảng" active={active.table} onClick={() => editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}><Table2 size={14} /></ToolButton>
        <ToolButton label="Ảnh" active={active.image} onClick={() => {
          const src = window.prompt("Địa chỉ hình ảnh");
          if (src) editor?.chain().focus().setImage({ src, alt: "Hình minh họa" }).run();
        }}><ImagePlus size={14} /></ToolButton>
        <span className={styles.toolDivider} />
        <ToolButton label="Hoàn tác" disabled={!active.canUndo} onClick={() => editor?.chain().focus().undo().run()}><Undo2 size={14} /></ToolButton>
        <ToolButton label="Làm lại" disabled={!active.canRedo} onClick={() => editor?.chain().focus().redo().run()}><Redo2 size={14} /></ToolButton>
        <ToolButton label="Xóa định dạng" onClick={() => editor?.chain().focus().clearNodes().unsetAllMarks().run()}><RemoveFormatting size={14} /></ToolButton>
      </div>
    </fieldset>
  );
}

export default function RichTextEditor({ id, value, onChange, compact = false, editable = true, placeholder, documentMode = false, sharedToolbar = false, editorLabel, onEditorFocus, onEntitySelect, onEditRequest, selectedDocumentEntity }: Props) {
  const onChangeRef = useRef(onChange);
  const [slashOpen, setSlashOpen] = useState(false);
  const [slashPosition, setSlashPosition] = useState<number | null>(null);
  const slashTimer = useRef<number | null>(null);

  useEffect(() => { onChangeRef.current = onChange; }, [onChange]);

  const editor = useEditor({
    extensions: placeholder
      ? extensions.map((extension) => extension.name === "placeholder" ? Placeholder.configure({ placeholder }) : extension)
      : extensions,
    content: value || "<p></p>",
    editable,
    editorProps: editorLabel ? { attributes: { "aria-label": editorLabel, role: "textbox", "aria-multiline": "true" } } : {},
    immediatelyRender: false,
    shouldRerenderOnTransaction: false,
    onUpdate: ({ editor: current }) => onChangeRef.current(current.getHTML()),
  }, [id]);

  const selectedType = selectedDocumentEntity?.type;
  const selectedId = selectedDocumentEntity?.id;
  useEffect(() => {
    if (!editor || editor.isDestroyed || !documentMode) return;
    const entity = editable && selectedType && selectedId ? { type: selectedType, id: selectedId } : null;
    editor.view.dispatch(editor.state.tr.setMeta(documentSelectionKey, entity));
  }, [editor, documentMode, editable, selectedType, selectedId]);


  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const current = editor.getHTML();
    if (documentMode && editor.isFocused && value !== current) return;
    if (value !== current && !(value === "" && current === "<p></p>")) {
      editor.commands.setContent(value || "<p></p>", { emitUpdate: false });
    }
  }, [documentMode, editor, value]);

  useEffect(() => { if (editor && !editor.isDestroyed) editor.setEditable(editable, false); }, [editable, editor]);

  useEffect(() => () => {
    if (slashTimer.current !== null) window.clearTimeout(slashTimer.current);
  }, []);

  const insertCommand = useCallback((command: "paragraph" | "heading" | "bullet" | "ordered" | "quote" | "table") => {
    if (!editor) return;
    const chain = editor.chain().focus();
    if (slashPosition !== null) chain.deleteRange({ from: slashPosition, to: slashPosition + 1 });
    if (command === "paragraph") chain.setParagraph().run();
    if (command === "heading") chain.setHeading({ level: 2 }).run();
    if (command === "bullet") chain.toggleBulletList().run();
    if (command === "ordered") chain.toggleOrderedList().run();
    if (command === "quote") chain.toggleBlockquote().run();
    if (command === "table") chain.insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
    setSlashOpen(false);
    setSlashPosition(null);
  }, [editor, slashPosition]);

  if (!editor) return <div className={`${styles.richText} ${compact ? styles.richTextCompact : ""}`} aria-busy="true"><div className={styles.editorSkeleton}>Đang mở trình soạn thảo…</div></div>;


  return (
    <div className={`${styles.richText} ${compact ? styles.richTextCompact : ""} ${editable ? "" : styles.richTextReadOnly} ${documentMode ? styles.documentRichText : ""}`} data-editor-id={id} onFocus={() => { if (editable) onEditorFocus?.(editor); }} onClick={(event) => {
      const target = event.target instanceof HTMLElement ? event.target : null;
      const editAnchor = editable && documentMode ? target?.closest<HTMLElement>("[data-edit-field]") : null;
      if (editAnchor && onEditRequest) {
        const owner = editAnchor.closest<HTMLElement>('[data-entity-type="part"], [data-entity-type="section"], [data-entity-type="document-title"]');
        editor.commands.blur();
        onEditRequest({
          editField: editAnchor.dataset.editField ?? "",
          editGroup: editAnchor.dataset.editGroup ?? "",
          entityType: owner?.dataset.entityType ?? "document-title",
          entityId: owner?.dataset.entityId ?? "",
        });
      }
      const question = target?.closest<HTMLElement>('[data-entity-type="question"]');
      const section = target?.closest<HTMLElement>('[data-entity-type="section"]');
      const part = target?.closest<HTMLElement>('[data-entity-type="part"]');
      const field = target?.closest<HTMLElement>('[data-entity-type="field"]');
      const masthead = target?.closest<HTMLElement>('[data-entity-type="document-title"]');
      if (question) onEntitySelect?.("question", question.dataset.entityId ?? "", field?.dataset.fieldKind);
      else if (section) onEntitySelect?.("section", section.dataset.entityId ?? "", field?.dataset.fieldKind);
      else if (part) onEntitySelect?.("part", part.dataset.entityId ?? "", field?.dataset.fieldKind);
      else if (masthead) onEntitySelect?.("document-title", masthead.dataset.entityId ?? "");
      if (editable && documentMode) {
        const instructionLabel = target?.closest('[data-entity-type="paper-instructions-label"]');
        const paragraph = instructionLabel?.parentElement?.querySelector('[data-entity-type="field"] > p');
        if (paragraph) editor.commands.focus(editor.view.posAtDOM(paragraph, 0));
      }
    }}>
      {editable && !sharedToolbar && <RichTextToolbar editor={editor} />}
      <div className={styles.editorCanvas} onKeyDownCapture={(event) => {
        if (event.key === "/" && !event.shiftKey && editor.state.selection.empty) {
          const from = editor.state.selection.from;
          slashTimer.current = window.setTimeout(() => {
            setSlashPosition(from);
            setSlashOpen(true);
          }, 0);
        }
        if (event.key === "Escape") setSlashOpen(false);
      }}>
        {editable && <BubbleMenu editor={editor} shouldShow={({ state }) => !state.selection.empty}>
          <InlineMenu editor={editor} />
        </BubbleMenu>}
        {editable && <FloatingMenu editor={editor}>
          <div className={styles.floatingMenu}><button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => editor.chain().focus().setHeading({ level: 2 }).run()}><Heading2 size={13} />Tiêu đề</button><button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => editor.chain().focus().toggleBulletList().run()}><List size={13} />Danh sách</button><button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}><Table2 size={13} />Bảng</button></div>
        </FloatingMenu>}
        <EditorContent editor={editor} />
        {editable && slashOpen && <div className={styles.slashMenu} role="menu" aria-label="Lệnh nội dung">
          <div className={styles.slashMenuTitle}>Chèn khối nội dung <span>ESC</span></div>
          <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => insertCommand("paragraph")}><span><Minus size={14} /></span><span><b>Đoạn văn</b><small>Văn bản thông thường</small></span></button>
          <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => insertCommand("heading")}><span><Heading2 size={14} /></span><span><b>Tiêu đề</b><small>Tạo cấp nội dung mới</small></span></button>
          <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => insertCommand("bullet")}><span><List size={14} /></span><span><b>Danh sách</b><small>Danh sách không thứ tự</small></span></button>
          <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => insertCommand("ordered")}><span><ListOrdered size={14} /></span><span><b>Danh sách đánh số</b><small>Các bước theo thứ tự</small></span></button>
          <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => insertCommand("quote")}><span><Code2 size={14} /></span><span><b>Trích dẫn</b><small>Nội dung cần nhấn mạnh</small></span></button>
          <button type="button" onMouseDown={(event) => event.preventDefault()} onClick={() => insertCommand("table")}><span><Table2 size={14} /></span><span><b>Bảng</b><small>Thêm bảng 3 × 3</small></span><Check size={12} className={styles.slashAction} /></button>
        </div>}
      </div>
    </div>
  );
}
