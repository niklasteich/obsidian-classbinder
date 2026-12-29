import { withoutDialog } from "./dialog-save.js";
import type { AdminContext } from "./admin-view.js";
import { FormModal, type FormField } from "./form-modal.js";
import { ImportModal } from "./import-modal.js";
import { Notice } from "obsidian";
import { addStudents, nameProblem, usualFirstDay } from "./admin.js";
import { applyImport } from "./untis-import.js";
import { assignSubjectForm, renderSubjects } from "./admin-subjects.js";
import { classPaths, REGISTER_PATH, type AdminClass } from "./store.js";
import { formatKeyFile } from "./key-file.js";
import { createStudentIds, takenStudentIds, type ClassInfo } from "../../src/core/index.js";
import { editClass } from "./admin-class-forms.js";
import { group, nextStepHint } from "./admin-rows.js";
import { renderStudents } from "./admin-people.js";
import { json } from "./view-helpers.js";
import { keyName } from "./admin-keys.js";
import { admin } from "./admin-shared.js";

async function setArchived(ctx: AdminContext, c: AdminClass, isArchived: boolean): Promise<void> {
  if (!c.info) return void new Notice(admin.needsClassInfo);
  const { isArchived: _old, ...rest } = c.info;
  const info: ClassInfo = isArchived ? { ...rest, isArchived: true } : rest;
  await ctx.write([{ path: classPaths(ctx.store.root, c.name).info, content: json(info) }], isArchived ? admin.classArchived(c.name) : admin.classUnarchived(c.name));
}

export function renderClass(main: HTMLElement, ctx: AdminContext, c: AdminClass): void {
  const head = main.createDiv({ cls: "classbinder-admin-head" });
  const title = head.createDiv();
  title.createEl("h3", { text: c.name });
  title.createDiv({ cls: "classbinder-muted", text: c.info ? [keyName(ctx, c.info.gradeKeyId), c.info.isArchived ? admin.archivedMark : null].filter(Boolean).join(" · ") : admin.needsClassInfo });
  // Both actions are buttons in the open: a menu of two entries hides what is worth seeing.
  const actions = head.createDiv({ cls: "classbinder-group-actions" });
  ctx.button(actions, { label: admin.editClassShort, icon: "pencil", onClick: () => editClass(ctx, c) });
  const isArchived = c.info?.isArchived === true;
  ctx.button(actions, {
    label: isArchived ? admin.unarchiveClass : admin.archiveClass,
    icon: isArchived ? "archive-restore" : "archive",
    onClick: () => void withoutDialog(setArchived(ctx, c, !isArchived)),
  });

  const courses = ctx.store.courses.courses.filter((x) => x.className === c.name);
  const canAssign = c.info !== null && ctx.store.subjects.subjects.length > 0;
  const subjects = group(
    main,
    admin.subjectsTab(courses.length),
    canAssign ? [{ label: admin.assignSubject, icon: "plus", isPrimary: true, onClick: () => assignSubjectForm(ctx, c) }] : [],
  );
  subjects.addClass("is-table");
  renderSubjects(subjects, ctx, c, courses);
  const students = group(main, admin.studentsTab(c.members.filter((m) => m.to === undefined).length), [
    { label: admin.addStudents, icon: "plus", isPrimary: true, onClick: () => addStudentsForm(ctx, c) },
    { label: admin.importStudents, icon: "file-input", onClick: () => withKeyFile(ctx, c, importDialog) },
  ]);
  students.addClass("is-table");
  renderStudents(students, ctx, c);
  void ctx.firstCourse(c).then((course) => {
    // With the subjects, not under the names: below a whole class nobody would see it.
    if (course) nextStepHint(subjects, admin.nextIsGrades, { label: admin.toGrades, icon: "award", onClick: () => ctx.openCourse(course) });
  });
}

// ── Students ───────────────────────────────────────────────────────────────

/** Opens a dialog that writes names, with the class as it is after the key file was read. */
const withKeyFile = (ctx: AdminContext, c: AdminClass, open: (ctx: AdminContext, c: AdminClass) => void): void =>
  void ctx.withKeyFile((fresh) => open(fresh, fresh.classes.find((x) => x.name === c.name) ?? c));

/** All IDs in use in any class list; with the register and the key file, a new ID must avoid them. */
const takenIds = (ctx: AdminContext) =>
  takenStudentIds(ctx.store.register, ctx.classes.flatMap((x) => x.members.map((m) => m.studentId)), [...ctx.names.keys()]);

const createIds = (ctx: AdminContext, count: number) => createStudentIds(count, takenIds(ctx), Math.random);

export const addStudentsForm = (ctx: AdminContext, c: AdminClass): void => withKeyFile(ctx, c, studentsDialog);

function studentsDialog(ctx: AdminContext, c: AdminClass): void {
  const fields: FormField[] = [
    { key: "names", label: admin.namesLabel, description: admin.namesDescription, kind: "textarea", value: "", placeholder: admin.namesPlaceholder },
    { key: "from", label: admin.fromLabel, kind: "date", value: usualFirstDay(c.members, ctx.today) },
  ];
  new FormModal(ctx.app, admin.addStudentsTitle(c.name), fields, admin.addStudents, async (v) => {
    const people = (v.names ?? "").split(/\r?\n/).map((n) => n.trim()).filter((n) => n !== "");
    if (people.length === 0) return admin.nameEmpty;
    const bad = people.map(nameProblem).find((p) => p !== null);
    if (bad) return bad;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.from ?? "")) return admin.dateMissing;
    const result = addStudents({ members: c.members, register: ctx.store.register, people: ctx.people }, people, v.from!, takenIds(ctx), Math.random);
    await ctx.write(
      [
        { path: classPaths(ctx.store.root, c.name).members, content: json(result.members) },
        { path: REGISTER_PATH(ctx.store.root), content: json(result.register) },
        { path: ctx.keyFile, content: formatKeyFile(result.people) },
      ],
      admin.studentsAdded(result.ids.length, c.name),
    );
    return null;
  }).open();
}

function importDialog(ctx: AdminContext, c: AdminClass): void {
  new ImportModal(ctx.app, c.name, { members: c.members, people: ctx.people }, ctx.shownDate, async (plan) => {
    const ids = createIds(ctx, plan.added.length);
    const result = applyImport(plan, { members: c.members, people: ctx.people }, { members: c.members, register: ctx.store.register }, ids, usualFirstDay(c.members, ctx.today));
    const emails = plan.known.filter((k) => k.isEmailChange).length + plan.added.filter((a) => a.email).length;
    await ctx.write(
      [
        { path: classPaths(ctx.store.root, c.name).members, content: json(result.members) },
        { path: REGISTER_PATH(ctx.store.root), content: json(result.register) },
        { path: ctx.keyFile, content: formatKeyFile(result.people) },
      ],
      admin.importDone(plan.added.length, emails, plan.leaving.length, c.name),
    );
  }).open();
}
