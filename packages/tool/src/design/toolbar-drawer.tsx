// The toolbar as a drawer, from the side of the window its corner button is
// on, docked beside the page or, in Drawer mode, over it: icon tabs on top (the
// element, the notes and the design panels, Settings pinned at the end), the
// parts of the tab picked under them, its content, and two bars that stay:
// the picked element while there is one, and the dimmer. Its header holds the
// actions, first of them picking, which turns on and off: off, the page is
// used as usual, and the Element tab offers to start.

import {
  AlignVerticalSpaceAround,
  ArrowDown,
  ArrowUp,
  Bot,
  Check,
  Copy,
  Layers,
  LoaderCircle,
  MessageSquare,
  MousePointer2,
  ScanLine,
  SendHorizontal,
  Settings,
  SquareArrowOutUpRight,
  SquareDashedMousePointer,
  SquareRoundCorner,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { useState, type KeyboardEvent, type ReactNode } from "react";
import {
  cx,
  dangerButton,
  DRAWER_WIDTH,
  drawerIconButton,
  EmptyState,
  PartTabs,
  primaryButton,
  secondaryButton,
  SectionTabs,
  ToolDrawer,
  Wordmark,
  type PartTab,
  type SectionTab,
} from "surfacent-ui";
import type { Annotation } from "../types";
import { isUnsent } from "../utils/merge-session-feedback";
import { AspectPicker } from "./aspect-picker";
import { hasChanges, type AspectChanges } from "./aspects";
import { DesignPanel } from "./design-panel";
import { DESIGN_PANELS, type DesignPanelId } from "./design-panels";
import { useKeptDimmer } from "./dimmer";
import { DimmerControl } from "./dimmer-control";
import { MCP_LABEL, type McpState } from "./mcp-state";
import { usePushPage } from "./push-page";
import { SettingsPanel, type SettingsPanelProps, type SettingsPart } from "./settings-panel";

/** A tab of the drawer. */
export type DrawerSection = "element" | "notes" | DesignPanelId | "settings";

const DESIGN_ICONS: Record<DesignPanelId, LucideIcon> = {
  surface: Layers,
  corners: SquareRoundCorner,
  rhythm: AlignVerticalSpaceAround,
};

const ELEMENT_PARTS: PartTab[] = [
  { value: "style", label: "Style" },
  { value: "states", label: "States" },
  { value: "note", label: "Note" },
];

const SETTINGS_PARTS: { value: SettingsPart; label: string }[] = [
  { value: "general", label: "General" },
  { value: "agent", label: "Agent" },
];

const icon = (Icon: LucideIcon) => <Icon aria-hidden="true" absoluteStrokeWidth strokeWidth={1.5} />;

/** The element a note is being written for, new or saved, and what editing it does. */
export type ElementEditing = {
  /** The note's id: a new one resets the controls. */
  id: string;
  name: string;
  path: string;
  /** Its element on the page; null once it's gone. */
  target: Element | null;
  changes: AspectChanges;
  onChange: (changes: Record<string, string | null | undefined>) => void;
  onPreview: (key: string, value: string | null | undefined, tried?: string[]) => void;
  onParent?: () => void;
  onChild?: () => void;
  onOpenSource?: () => void;
  sourceFile?: string;
  selectedText?: string;
  /** What an agent is doing with a saved note. */
  status?: Annotation["status"];
  note: string;
  onNoteChange: (note: string) => void;
  /** Something to apply or save: the element's bar offers it. */
  dirty: boolean;
  placeholder: string;
  submitLabel: string;
  onSubmit: () => void;
  onCancel: () => void;
  onDelete?: () => void;
  deleteLabel?: string;
};

/** A note, numbered as its marker on the page. */
export type DrawerNote = { annotation: Annotation; number: number };

/** What an agent is doing with a note, in a word. */
const STATUS_WORD: Record<NonNullable<Annotation["status"]>, string> = {
  suggested: "Suggested",
  pending: "Sent",
  acknowledged: "Agent on it",
  resolved: "Done",
  dismissed: "Dismissed",
};

/** A note's words, or the intents it changes when it has none. */
function noteText(annotation: Annotation) {
  if (annotation.comment.trim()) return annotation.comment;
  const changes = Object.entries(annotation.aspects ?? {}).map(([aspect, value]) => `${aspect} ${value ?? "removed"}`);
  return changes.length ? changes.join(" · ") : annotation.element;
}

/** What an agent is doing with the note, above its field. */
function StatusLine({ editing }: { editing: ElementEditing }) {
  if (editing.status === "suggested") {
    return (
      <p className="m-0 flex items-start gap-1.5 text-ag-xs font-medium text-chrome-soft">
        <ScanLine aria-hidden="true" absoluteStrokeWidth strokeWidth={1.5} className="mt-px size-3.5 shrink-0 text-chrome-accent" />
        <span>
          Suggested:{" "}
          {Object.entries(editing.changes)
            .map(([aspect, value]) => `${aspect} ${value ?? "removed"}`)
            .join(" · ")}
        </span>
      </p>
    );
  }
  if (editing.status === "acknowledged" || editing.status === "pending") {
    const Icon = editing.status === "acknowledged" ? Bot : SendHorizontal;
    return (
      <p className="m-0 flex items-center gap-1.5 text-ag-xs font-medium text-chrome-soft">
        <Icon aria-hidden="true" absoluteStrokeWidth strokeWidth={1.5} className={cx("size-3.5 shrink-0", editing.status === "acknowledged" && "text-chrome-agent")} />
        {editing.status === "acknowledged" ? "An agent is on it" : "Sent to the agent"}
      </p>
    );
  }
  return null;
}

/** Whether the note says something: words, or an intent changed. */
const canSubmit = (editing: ElementEditing) => !!editing.note.trim() || hasChanges(editing.changes);

/** The note: its field (Enter saves, Esc cancels, ⌥↑ and ⌥↓ walk the element), and its actions. */
function NoteForm({ editing }: { editing: ElementEditing }) {
  const keys = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    event.stopPropagation();
    if (event.nativeEvent.isComposing) return;
    if (event.altKey && event.key === "ArrowUp" && editing.onParent) {
      event.preventDefault();
      editing.onParent();
    } else if (event.altKey && event.key === "ArrowDown" && editing.onChild) {
      event.preventDefault();
      editing.onChild();
    } else if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (canSubmit(editing)) editing.onSubmit();
    } else if (event.key === "Escape") editing.onCancel();
  };
  return (
    <div className="flex flex-col gap-3">
      <StatusLine editing={editing} />
      {editing.selectedText && (
        <blockquote className="m-0 border-l-2 border-chrome-strong py-0.5 pl-2 text-ag-xs italic text-chrome-soft">
          &ldquo;{editing.selectedText.slice(0, 80)}
          {editing.selectedText.length > 80 ? "..." : ""}&rdquo;
        </blockquote>
      )}
      <textarea
        aria-label="Note"
        placeholder={editing.placeholder}
        value={editing.note}
        rows={5}
        onChange={(event) => editing.onNoteChange(event.target.value)}
        onKeyDown={keys}
        className={cx(
          "block w-full resize-none rounded-lg border border-chrome-border bg-white/[0.03] px-2.5 py-2 font-chrome text-ag-sm text-chrome-text",
          "placeholder:text-chrome-text/30 focus:border-chrome-accent focus:bg-white/[0.06] focus:outline-none scrollbar-none"
        )}
      />
      <div className="flex items-center gap-1.5">
        {editing.onDelete && (
          <button type="button" className={cx(dangerButton, "-ml-2")} onClick={editing.onDelete}>
            {editing.deleteLabel ?? "Delete"}
          </button>
        )}
        <span className="flex-1" />
        <button type="button" className={secondaryButton} onClick={editing.onCancel}>
          Cancel
        </button>
        <button type="button" className={primaryButton} disabled={!canSubmit(editing)} onClick={editing.onSubmit}>
          {editing.submitLabel}
        </button>
      </div>
    </div>
  );
}

/** The notes on the page, as their markers number them: pressing one opens it in the Element tab. */
function NotesList({ notes, part, onOpen }: { notes: DrawerNote[]; part: string; onOpen: (annotation: Annotation) => void }) {
  if (!notes.length) {
    const [title, detail] =
      part === "unsent"
        ? ["Nothing to send", "Notes wait here until an agent takes them."]
        : part === "sent"
          ? ["Nothing sent yet", "Notes an agent took show here."]
          : ["No notes yet", "Pick an element on the page to start one."];
    return (
      <EmptyState icon={icon(MessageSquare)} title={title}>
        {detail}
      </EmptyState>
    );
  }
  return (
    <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
      {notes.map(({ annotation, number }) => (
        <li key={annotation.id}>
          <button
            type="button"
            onClick={() => onOpen(annotation)}
            className="flex min-h-9 w-full items-center gap-2.5 rounded-lg px-2 text-left transition-colors duration-150 hov:bg-chrome-control outline-chrome-focus fv:outline-2"
          >
            <span className="grid size-[18px] shrink-0 place-items-center rounded-full bg-[var(--surfacent-color-accent)] text-[10px] font-semibold text-white tabular-nums">
              {number}
            </span>
            <span className="min-w-0 flex-1 truncate text-ag-sm text-chrome-text">{noteText(annotation)}</span>
            <span className="shrink-0 text-ag-xs text-chrome-faint">{annotation.status ? STATUS_WORD[annotation.status] : "Not sent"}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/** The picked element, in view while there is one: walk to its parent or back, open its source, apply what changed. */
function ElementBar({ editing, hint, onShow }: { editing: ElementEditing; hint: string | null; onShow: () => void }) {
  return (
    <div className="flex w-full items-center gap-0.5 py-1.5">
      <button type="button" aria-label="Select parent element" title="Parent element (⌥↑)" disabled={!editing.onParent} onClick={editing.onParent} className={drawerIconButton}>
        {icon(ArrowUp)}
      </button>
      <button type="button" aria-label="Select child element" title="Back to child (⌥↓)" disabled={!editing.onChild} onClick={editing.onChild} className={drawerIconButton}>
        {icon(ArrowDown)}
      </button>
      <button
        type="button"
        onClick={onShow}
        title={editing.path}
        className="flex min-w-0 flex-1 flex-col rounded-md px-1.5 py-1 text-left transition-colors duration-150 hov:bg-chrome-control outline-chrome-focus fv:outline-2"
      >
        <span className="truncate text-ag-sm font-medium text-chrome-text">{editing.name}</span>
        <span className={cx("text-ag-xs", hint ? "line-clamp-2 text-chrome-soft" : "truncate text-chrome-faint")}>{hint ?? editing.path}</span>
      </button>
      {editing.onOpenSource && (
        <button type="button" aria-label="Open in editor" title={`Open ${editing.sourceFile ?? "the source"} in your editor`} onClick={editing.onOpenSource} className={drawerIconButton}>
          {icon(SquareArrowOutUpRight)}
        </button>
      )}
      {editing.dirty && canSubmit(editing) && (
        <button type="button" className={cx(primaryButton, "ml-1 min-h-7 px-3")} onClick={editing.onSubmit}>
          {editing.submitLabel}
        </button>
      )}
    </div>
  );
}

export function ToolbarDrawer({
  open,
  onClose,
  side,
  container,
  layer,
  section,
  onSectionChange,
  pick,
  mcpState,
  suggest,
  send,
  copy,
  clear,
  notice,
  editing,
  notes,
  onOpenNote,
  settings,
}: {
  open: boolean;
  onClose: () => void;
  side: "left" | "right";
  container?: HTMLElement | null;
  layer?: number;
  section: DrawerSection;
  onSectionChange: (section: DrawerSection) => void;
  /** Whether a click on the page picks an element, and turning that on or off. */
  pick: { picking: boolean; onPress: () => void };
  /** The MCP side's state, beside the title: none without a server to talk to. */
  mcpState: McpState | null;
  suggest: { working: boolean; disabled: boolean; label: string; onPress: () => void };
  /** Sending the unsent notes to a listening agent, when Auto send is off. */
  send: { count: number; onPress: () => void } | null;
  copy: { copied: boolean; onPress: () => void } | null;
  clear: (() => void) | null;
  /** Under the header: suggestions under review, or what the agent is doing. */
  notice?: ReactNode;
  editing: ElementEditing | null;
  notes: DrawerNote[];
  onOpenNote: (annotation: Annotation) => void;
  settings: Omit<SettingsPanelProps, "part">;
}) {
  const [parts, setParts] = useState<Partial<Record<DrawerSection, string>>>({});
  const [hint, setHint] = useState<string | null>(null);

  const unsent = notes.filter(({ annotation }) => isUnsent(annotation));
  const sent = notes.filter(({ annotation }) => !isUnsent(annotation));
  const panel = DESIGN_PANELS.find((entry) => entry.id === section);
  const sectionParts: PartTab[] =
    section === "element"
      ? editing
        ? ELEMENT_PARTS
        : []
      : section === "notes"
        ? [
            { value: "all", label: "All", count: notes.length },
            { value: "unsent", label: "Not sent", count: unsent.length },
            { value: "sent", label: "Sent", count: sent.length },
          ]
        : section === "settings"
          ? SETTINGS_PARTS
          : panel && panel.groups.length > 1
            ? panel.groups.map((group) => ({ value: group, label: group }))
            : [];
  const part = sectionParts.some((entry) => entry.value === parts[section]) ? parts[section]! : (sectionParts[0]?.value ?? "");

  const tabs: SectionTab[] = [
    { value: "element", label: editing ? `Element: ${editing.name}` : "Pick an element", text: "Element", icon: icon(MousePointer2) },
    { value: "notes", label: "Notes", icon: icon(MessageSquare), count: notes.length },
    ...DESIGN_PANELS.map((entry) => ({ value: entry.id, label: entry.label, text: entry.title, icon: icon(DESIGN_ICONS[entry.id]) })),
  ];
  const pinned: SectionTab[] = [
    { value: "settings", label: mcpState ? `Settings · MCP: ${MCP_LABEL[mcpState]}` : "Settings", text: "Settings", icon: icon(Settings) },
  ];

  let body: ReactNode;
  if (section === "element") {
    if (!editing) {
      body = (
        <EmptyState
          icon={icon(MousePointer2)}
          title="Pick an element on the page"
          action={
            !pick.picking && (
              <button type="button" title="Start picking (P)" onClick={pick.onPress} className={cx(secondaryButton, "[&_svg]:size-4")}>
                {icon(SquareDashedMousePointer)}
                Start picking
              </button>
            )
          }
        >
          Its style, states and note open here.
        </EmptyState>
      );
    } else if (part === "note") {
      body = <NoteForm key={editing.id} editing={editing} />;
    } else {
      body = (
        <AspectPicker
          key={`${editing.id}:${part}`}
          part={part === "states" ? "states" : "style"}
          element={editing.target}
          changes={editing.changes}
          onChange={editing.onChange}
          onPreview={editing.onPreview}
          onHint={setHint}
        />
      );
    }
  } else if (section === "notes") {
    body = <NotesList notes={part === "unsent" ? unsent : part === "sent" ? sent : notes} part={part} onOpen={onOpenNote} />;
  } else if (section === "settings") {
    body = <SettingsPanel {...settings} part={part as SettingsPart} />;
  } else {
    body = <DesignPanel key={`${section}:${part}`} panel={section} group={part || undefined} />;
  }

  const docked = !settings.settings.drawerMode;
  usePushPage(docked, open, side, DRAWER_WIDTH);
  useKeptDimmer();

  return (
    <ToolDrawer
      open={open}
      onClose={onClose}
      side={side}
      docked={docked}
      container={container}
      layer={layer}
      rootProps={{ "data-feedback-toolbar": true, "data-surfacent-toolbar": true }}
      title={<Wordmark />}
      closeLabel="Close surfacent"
      status={
        mcpState && (
          <span title={`MCP: ${MCP_LABEL[mcpState]}`} className="flex items-center gap-1.5 text-ag-xs font-medium text-chrome-soft">
            <span
              aria-hidden="true"
              className={cx(
                "size-1.5 rounded-full",
                mcpState === "not-connected" ? "bg-chrome-red" : mcpState === "not-listening" ? "bg-chrome-yellow" : "bg-chrome-agent shadow-[0_0_0_3px_rgb(97_85_245/0.25)]"
              )}
            />
            {MCP_LABEL[mcpState]}
          </span>
        )
      }
      actions={
        <>
          <button type="button" aria-label="Pick an element" title="Pick an element (P)" aria-pressed={pick.picking} onClick={pick.onPress} className={drawerIconButton}>
            {icon(SquareDashedMousePointer)}
          </button>
          {send && (
            <button type="button" aria-label={send.count === 1 ? "Send the note to the agent" : `Send ${send.count} notes to the agent`} title="Send to the agent" onClick={send.onPress} className={drawerIconButton}>
              {icon(SendHorizontal)}
            </button>
          )}
          <button type="button" aria-label={suggest.label} title={`${suggest.label} (S)`} aria-pressed={suggest.working} disabled={suggest.disabled} onClick={suggest.onPress} className={drawerIconButton}>
            {suggest.working ? <LoaderCircle aria-hidden="true" absoluteStrokeWidth strokeWidth={1.5} className="animate-spin" /> : icon(ScanLine)}
          </button>
          {copy && (
            <button type="button" aria-label="Copy feedback" title="Copy feedback (C)" onClick={copy.onPress} className={drawerIconButton}>
              {icon(copy.copied ? Check : Copy)}
            </button>
          )}
          {clear && (
            <button type="button" aria-label="Clear all" title="Clear all (X)" onClick={clear} className={cx(drawerIconButton, "hov:text-chrome-red")}>
              {icon(Trash2)}
            </button>
          )}
        </>
      }
      nav={
        <>
          {notice}
          <div className={cx(!sectionParts.length && "border-b border-chrome-divider pb-3")}>
            <SectionTabs label="Sections" items={tabs} pinned={pinned} value={section} onValueChange={(next) => onSectionChange(next as DrawerSection)} />
          </div>
          {sectionParts.length > 0 && (
            <PartTabs
              key={section}
              label={[...tabs, ...pinned].find((tab) => tab.value === section)!.label}
              items={sectionParts}
              value={part}
              onValueChange={(next) => setParts((last) => ({ ...last, [section]: next }))}
            />
          )}
        </>
      }
      context={editing && <ElementBar editing={editing} hint={section === "element" ? hint : null} onShow={() => onSectionChange("element")} />}
      footer={<DimmerControl />}
    >
      {body}
    </ToolDrawer>
  );
}
