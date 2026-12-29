import type ClassbinderPlugin from "./main.js";
import { isNodeOf } from "./dom.js";
import type { AdminState } from "./admin-view.js";
import type { ConversationData } from "./conversation.js";
import type { DataSheet } from "./data-sheet.js";
import { CONVERSATION_VIEW } from "./conversation-view.js";
import { ItemView, Notice, type WorkspaceLeaf } from "obsidian";
import type { FileChange } from "./changes.js";
import { buildTable, type Sort, type Table } from "./table-model.js";
import { PARTICIPATION } from "./grade-book.js";
import { conversation, exportDataSheets, openPrint, previewDataSheet } from "./view-print.js";
import type { Person } from "./key-file.js";
import { resolveProfile, type Category, type Course, type Entries } from "../../src/core/index.js";
import { isTyping, today } from "./view-helpers.js";
import type { AdminClass, CourseData, StoreData } from "./store.js";
import { onLessonKey, renderLesson } from "./view-lesson.js";
import { parentPage, type AdminPage } from "./admin-areas.js";
import { type PrintWhat } from "./view-export.js";
import { renderAdminSection, renderFirstStep, renderNoCourses, renderSetup, startAdmin } from "./view-start.js";
import { renderAssessment, startAssessment } from "./view-assessment.js";
import { renderError, renderMessage, renderStatus } from "./view-widgets.js";
import { noGroups, type LoadedGroups } from "./groups-store.js";
import { leaveGroupsPage, renderGroupsSection } from "./groups-view.js";
import { leaveListPage, renderListsSection } from "./lists-view.js";
import { redrawForNewDay } from "./new-day.js";
import type { Checklist } from "./lists.js";
import type { MakeupCourse } from "./makeup.js";
import { holdTalk, renderNotesSection, writeNote, writeStudentNote } from "./view-notes.js";
import { renderPanel } from "./view-panel.js";
import { renderStats } from "./view-stats.js";
import { renderTabBar, renderToolbar } from "./view-toolbar.js";
import { renderTable } from "./view-table.js";
import { noTalks, type LoadedTalks } from "./talks-store.js";
import { keepLeftTalks, saveTalkQuietly } from "./talk-actions.js";
import { loadOpenTalk } from "./talk-state.js";
import type { TalkCourses } from "./talk-grades.js";
import type { TalkDraft } from "./talk-draft.js";
import { renderTalkPage } from "./talk-page.js";
import { fieldInUse } from "./talk-field.js";
import type { TextList } from "./text-list-store.js";
import type { StoreState } from "./store-setup.js";
import { backUpOncePerDay, isEditingSettings, loadLists, reloadCourse, reloadStore, rememberCourse, selectCourse } from "./view-data.js";
import { inOrder, reloadAfter, reloadKeepingStatus, saveEntries, setTermClosed, undoLast, writeChanges } from "./view-write.js";
import type { WriteOutcome } from "./dialog-save.js";
import { text, Mode, UndoStep } from "./view-shared.js";

export const VIEW_TYPE = "classbinder-grades";

export class GradesView extends ItemView {
  ready: Promise<void>;
  markReady!: () => void;
  store: StoreData | null = null;
  /** Whether the store folder holds a store; anything else shows the first-start page. */
  setupState: StoreState | null = null;
  data: CourseData | null = null;
  error: string | null = null;
  /** What the screen shows: the name, with the nickname in brackets where there is one. Shown only while names are. */
  names = new Map<string, string>();
  /** The official names only, for the grade sheets and as the base of printed lists. */
  officialNames = new Map<string, string>();
  people = new Map<string, Person>();
  sortKeys = new Map<string, string>();
  mode: Mode = { kind: "table" };
  readonly adminState: AdminState = { page: "class", className: null, tab: "students" };
  adminClasses: AdminClass[] = [];
  /** Classes put into the archive: still there to look at, never the one a choice falls back to. */
  archivedClasses: ReadonlySet<string> = new Set();
  /** The classes with their students, for the tab "Notizen". */
  notesClasses: AdminClass[] = [];
  /** The day the page was drawn for; a new day (after midnight, or when the window is used again) draws it again, as due dates move. */
  shownDay = today();
  /** The tick lists of the store and the sentences about files that could not be read. */
  lists: Checklist[] = [];
  listProblems: string[] = [];
  /** The groups of the store with the constellation rules, and the control on the page of a set that keeps the keyboard. */
  groups: LoadedGroups = noGroups();
  groupsFocus: string | null = null;
  /** The snippets offered for a remark. */
  snippets: TextList = { texts: [], isBroken: false };
  /** The talks of the store, the topics to choose from, what the open talk shows, and what is typed but not saved yet, per person. */
  talks: LoadedTalks = noTalks();
  topics: TextList = { texts: [], isBroken: false };
  talkCourses: TalkCourses | null = null;
  readonly talkDrafts = new Map<string, TalkDraft>();
  /** Hides everything known already (grades, remarks, earlier talks), while somebody looks at the screen; what is typed stays. */
  hidesTalkGrades = false;
  /** Whether the grades and remarks of a talk are unfolded on a phone, and the earlier talks that are unfolded. */
  unfoldsTalkGrades = false;
  readonly unfoldedTalks = new Set<string>();
  /** Draws the buttons of the open talk anew after it was saved in the background. */
  drawTalkState: (() => void) | null = null;
  /** Whether the students of the tab "Notizen" stand by their last talk instead of by name. */
  sortsByPause = false;
  /** Read when the print dialog opens: the courses the make-up list is worked out from. */
  makeupCourses: MakeupCourse[] = [];
  /** The filter of the open list page ("open" shows who still has something to do) and the class filter of the tabs "Listen" and "Gruppen" (null: the class of the grades); kept while the page is drawn again. */
  listFilter: "all" | "open" = "all";
  listsClass: string | null = null;
  /** The box of a list page that takes the focus when the page is drawn again after a tick. */
  listFocus: string | null = null;
  selectedId: string | null = null;
  sort: Sort = { column: "name", ascending: true };
  /** Detail columns per category, by course and category; unset: open when there is more than one assessment. */
  readonly expanded = new Map<string, boolean>();
  onlyHints = false;
  focusIndex = 0;
  restoreRowFocus = false;
  undoSteps: UndoStep[] = [];
  /** The change being saved, with those waiting behind it (inOrder in view-write.ts); null when all is saved. */
  saving: Promise<void> | null = null;
  /** reveal: a file the status can show in Finder or Explorer (an exported PDF). */
  status: { message: string; canUndo: boolean; reveal?: string } | null = null;
  results = new Map<string, string>();
  /** The results the entry list was opened with: what is missing in `results` now was cleared. */
  loadedResults = new Map<string, string>();
  /** Set while the notes of version 1.2 are being taken over (view-notes.ts). */
  takingOver = false;

  constructor(leaf: WorkspaceLeaf, readonly plugin: ClassbinderPlugin) {
    super(leaf);
    this.ready = new Promise((resolve) => (this.markReady = resolve));
  }

  getViewType(): string {
    return VIEW_TYPE;
  }

  getDisplayText(): string {
    return text.viewTitle;
  }

  getIcon(): string {
    return "graduation-cap";
  }

  async onOpen(): Promise<void> {
    this.contentEl.addClass("classbinder-view");
    this.contentEl.setAttr("lang", "de");
    this.registerDomEvent(this.contentEl, "keydown", (event) => this.onKeyDown(event));
    // A note that was removed because its entry stayed empty must not stay in the list.
    this.plugin.notes.onCleared = this.onNotesCleared;
    const newDay = () => {
      if (!this.store) return;
      const active = activeDocument.activeElement;
      const inView = active !== null && this.contentEl.contains(active);
      const typing = inView && ((isNodeOf(active, "HTMLInputElement") && !["checkbox", "button"].includes(active.type)) || isNodeOf(active, "HTMLTextAreaElement") || active.tagName === "SELECT");
      redrawForNewDay(this, today(), { typing, focusKey: inView ? (active.getAttribute("data-key") ?? null) : null });
    };
    this.registerDomEvent(window, "focus", newDay);
    this.registerInterval(window.setInterval(newDay, 60_000));
    // A talk is saved when the window goes to the background: a phone may end the app there without a word.
    this.registerDomEvent(this.contentEl.win, "blur", () => void this.saveTalkQuietly());
    this.registerDomEvent(this.contentEl.doc, "visibilitychange", () => void (this.contentEl.doc.hidden && this.saveTalkQuietly()));
    this.registerEvent(this.app.workspace.on("quit", (tasks) => tasks.add(() => this.saveTalkQuietly())));
    await this.reload(false);
    this.markReady();
  }

  private readonly onNotesCleared = (): void => {
    if (this.mode.kind === "notes") this.render();
  };

  async onClose(): Promise<void> {
    // A closed view must not be drawn by the notes service any more.
    if (this.plugin.notes.onCleared === this.onNotesCleared) this.plugin.notes.onCleared = null;
    await saveTalkQuietly(this);
  }

  private async saveTalkQuietly(): Promise<void> {
    await saveTalkQuietly(this);
    this.drawTalkState?.();
  }

  /** The date of the open talk was changed: what stands beside it goes by the date. */
  async redrawTalk(): Promise<void> {
    await loadOpenTalk(this);
    this.render();
  }

  // ── Loading and writing: the work lives in view-data.ts and view-write.ts ──

  reload(notify: boolean): Promise<void> {
    return reloadStore(this, notify);
  }

  loadLists(): Promise<void> {
    return loadLists(this);
  }

  isEditingSettings(): boolean {
    return isEditingSettings(this);
  }

  backUpOncePerDay(): Promise<void> {
    return backUpOncePerDay(this);
  }

  remember(course: Course): Promise<void> {
    return rememberCourse(this, course);
  }

  selectCourse(course: Course | undefined): Promise<void> {
    return inOrder(this, () => selectCourse(this, course));
  }

  reloadCourse(): Promise<void> {
    return reloadCourse(this);
  }

  /** A closed term can be read but not changed (unlock via the menu ⋯). */
  get isReadOnly(): boolean {
    return this.data !== null && this.plugin.settings.closedTerms.includes(this.data.course.term);
  }

  /** Says whether the change was saved. */
  write(changes: FileChange[], status: string): Promise<WriteOutcome> {
    return writeChanges(this, changes, status);
  }

  /** Settings and the administration affect the whole store; course files only the open course. */
  reloadAfter(paths: string[]): Promise<void> {
    return reloadAfter(this, paths);
  }

  /** Classes, names and register change in the administration, so everything is read again. */
  reloadKeepingStatus(): Promise<void> {
    return reloadKeepingStatus(this);
  }

  undo(): Promise<void> {
    return inOrder(this, () => undoLast(this));
  }

  setTermClosed(term: string, isClosed: boolean): Promise<void> {
    return setTermClosed(this, term, isClosed);
  }

  saveEntries(entries: Entries, status: string): Promise<WriteOutcome> {
    return saveEntries(this, entries, status);
  }

  // ── Public actions (commands) ──────────────────────────────────────────────

  startLesson(): void {
    if (this.isReadOnly) return void new Notice(text.termClosedNotice);
    const category = this.lessonCategory();
    if (!category) {
      new Notice(text.noGradeCategory);
      return;
    }
    this.mode = { kind: "lesson", date: today(), category };
    this.focusIndex = 0;
    this.status = null;
    this.render();
  }

  startStats(): void {
    this.mode = { kind: "stats" };
    this.status = null;
    this.render();
  }

  toggleNames(): void {
    this.plugin.settings.showNames = !this.plugin.settings.showNames;
    void this.plugin.saveData(this.plugin.settings);
    this.render();
  }

  lessonCategory(): Category | undefined {
    if (!this.data || !this.store) return undefined;
    const { categories } = resolveProfile(this.store.settings, this.data.course, "", this.store.gradeKeys).profile;
    const gradeCategories = categories.filter((c) => c.scale === "grade" && c.isActive);
    return gradeCategories.find((c) => c.id === PARTICIPATION) ?? gradeCategories[0];
  }

  // ── Rendering ──────────────────────────────────────────────────────────────

  table(): Table | null {
    if (!this.store || !this.data) return null;
    return buildTable(this.store, this.data, this.names, this.plugin.settings.showNames, this.sortKeys);
  }

  render(): void {
    this.shownDay = today();
    const backToField = this.mode.kind === "talk" ? fieldInUse(this.contentEl) : null;
    this.renderPage();
    backToField?.();
    keepLeftTalks(this);
    // An open conversation page follows every change here: grades, course, names shown or hidden.
    for (const leaf of this.app.workspace.getLeavesOfType(CONVERSATION_VIEW)) (leaf.view as { render?: () => void }).render?.();
  }

  renderPage(): void {
    const root = this.contentEl;
    root.empty();
    // Grading a lesson and entering an assessment are focused tasks of their own; they bring their own bar.
    const isTask = this.mode.kind === "lesson" || this.mode.kind === "assessment";
    const page = isTask ? root : renderTabBar(this, root);
    if (this.mode.kind === "admin") return renderAdminSection(this, page);
    if (this.error !== null) return renderError(this, page, this.error);
    if (this.setupState !== null && this.setupState !== "store") return renderSetup(this, page, this.setupState);
    const table = this.table();
    if (this.store && !this.data) return renderNoCourses(this, page);
    if (!this.store) return renderFirstStep(this, page.createDiv({ cls: "classbinder-message" }), { kind: "create-store" });
    if (!this.data || !table) return renderMessage(this, page, text.noCourses);
    if (this.mode.kind === "notes") return renderNotesSection(this, page);
    if (this.mode.kind === "lists") return renderListsSection(this, page);
    if (this.mode.kind === "groups") return renderGroupsSection(this, page);
    if (this.mode.kind === "talk") return renderTalkPage(this, page, this.mode);
    if (this.mode.kind === "lesson") return renderLesson(this, page, table, this.mode.date, this.mode.category);
    if (this.mode.kind === "assessment") return renderAssessment(this, page, table, this.mode.setup);
    if (this.mode.kind === "stats") return renderStats(this, page, table);
    renderToolbar(this, page, table);
    const body = page.createDiv({ cls: "classbinder-body" });
    renderTable(this, body, table);
    const selected = table.rows.find((r) => r.studentId === this.selectedId);
    if (selected) {
      body.addClass("has-panel");
      renderPanel(this, body, selected);
    }
    renderStatus(this, page);
  }

  courseName(): string {
    const { course } = this.data!;
    return `${course.className} ${course.subject}`;
  }

  /** Esc: from an administration sub page back to its area, from a talk back to its tab, otherwise out of the mode. */
  escape(): void {
    if (this.mode.kind === "talk" && this.mode.from === "notes") {
      this.mode = { kind: "notes" };
      this.status = null;
      return this.render();
    }
    if (this.mode.kind === "lists") return leaveListPage(this);
    if (this.mode.kind === "groups") return leaveGroupsPage(this);
    const parent = this.mode.kind === "admin" ? parentPage(this.adminState.page) : null;
    if (!parent) return this.leaveMode();
    this.adminState.page = parent;
    this.render();
  }

  leaveMode(): void {
    this.mode = { kind: "table" };
    this.status = null;
    this.render();
  }

  // ── Keyboard ───────────────────────────────────────────────────────────────

  onKeyDown(event: KeyboardEvent): void {
    const isUndo = (event.metaKey || event.ctrlKey) && !event.shiftKey && event.key.toLowerCase() === "z";
    if (isUndo && !isTyping(event.target) && this.undoSteps.length > 0) {
      event.preventDefault();
      void this.undo();
      return;
    }
    if (this.mode.kind === "lesson") onLessonKey(this, event);
    else if (event.key === "Escape" && (this.mode.kind === "assessment" || this.mode.kind === "stats" || this.mode.kind === "admin" || this.mode.kind === "talk" || (this.mode.kind === "lists" && this.mode.listId !== undefined) || (this.mode.kind === "groups" && (this.mode.setId ?? this.mode.rulesOf) !== undefined)) && !isTyping(event.target)) this.escape();
  }

  // The entry points of the commands and of the other views; the work lives in the view-*.ts modules.
  startAdmin(page?: AdminPage): Promise<void> {
    return startAdmin(this, page);
  }

  startAssessment(preselected?: string, studentId?: string, slotLabel?: string): void {
    startAssessment(this, preselected, studentId, slotLabel);
  }

  writeNote(): Promise<void> {
    return writeNote(this);
  }

  holdTalk(): Promise<void> {
    return holdTalk(this);
  }

  writeStudentNote(studentId: string): void {
    writeStudentNote(this, studentId);
  }

  openPrint(what: PrintWhat, studentId: string | null = null): void {
    openPrint(this, what, studentId);
  }

  exportDataSheets(studentId: string | null): void {
    exportDataSheets(this, studentId);
  }

  exportSheet(studentId: string): void {
    exportDataSheets(this, studentId);
  }

  previewSheet(): DataSheet | null {
    return previewDataSheet(this);
  }

  conversation(): ConversationData | null {
    return conversation(this);
  }
}

