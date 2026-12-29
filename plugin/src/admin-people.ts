/** The students of a class in the administration: the table, and what can be done with one of them. */
import type { AdminContext } from "./admin-view.js";
import { AdminError, changeStay, classesMeanwhile, moveStudent, nameProblem } from "./admin.js";
import { groupNote, rowIcon } from "./admin-rows.js";
import { text, admin } from "./admin-shared.js";
import type { FileChange } from "./changes.js";
import { EraseModal } from "./erase-modal.js";
import { FormModal, type FormField, type FormProblem } from "./form-modal.js";
import { cleanNickname, formatKeyFile, sortName, type Person } from "./key-file.js";
import { NotesService } from "./notes-service.js";
import { schoolYearOf } from "./notes.js";
import { classPaths, type AdminClass } from "./store.js";
import { isEmail } from "./untis-import.js";
import { json } from "./view-helpers.js";
import { Notice } from "obsidian";
import { type ClassMember, translations } from "../../src/core/index.js";

const t = admin.erase;
/** Columns a phone leaves out, so the icons stay in view; the dialog shows them. */
const MINOR = "classbinder-minor-column";

const labelOf = (ctx: AdminContext, id: string) => (ctx.showNames ? (ctx.names.get(id) ?? id) : id);

/** Like the class book: by last name. */
const sortOf = (ctx: AdminContext, id: string) => {
  const person = ctx.people.get(id);
  return ctx.showNames && person ? sortName(person) : id;
};

export function renderStudents(main: HTMLElement, ctx: AdminContext, c: AdminClass): void {
  if (c.members.length === 0) {
    groupNote(main, admin.noStudentsYet);
    return;
  }
  const table = main.createEl("table", { cls: "classbinder-admin-table" });
  table.createEl("caption", { cls: "classbinder-sr-only", text: admin.studentsCaption(c.name) });
  const head = table.createEl("thead").createEl("tr");
  // E-mail addresses are personal data like names: shown only when names are.
  const emailOf = (id: string) => ctx.people.get(id)?.email;
  const withEmail = ctx.showNames && c.members.some((m) => emailOf(m.studentId) !== undefined);
  const headers: [string, string?][] = [[admin.columns.name], ...(withEmail ? [[admin.emailLabel, MINOR] as [string, string]] : []), [admin.columns.id], [admin.columns.from, MINOR], [admin.columns.to, MINOR], [""]];
  for (const [h, cls] of headers) head.createEl("th", { text: h, cls: cls ?? "", attr: { scope: "col" } });
  const body = table.createEl("tbody");
  const sorted = [...c.members].sort((a, b) => Number(a.to !== undefined) - Number(b.to !== undefined) || sortOf(ctx, a.studentId).localeCompare(sortOf(ctx, b.studentId), "de", { numeric: true }));
  for (const m of sorted) {
    const tr = body.createEl("tr", { cls: "classbinder-row-link", attr: { tabindex: "0", "aria-label": admin.editPersonOf(labelOf(ctx, m.studentId)) } });
    if (m.to !== undefined) tr.addClass("classbinder-muted");
    // The row opens "edit" like the pencil at its end.
    const edit = () => editPerson(ctx, c, m);
    tr.addEventListener("click", (event) => {
      if (!(event.target as HTMLElement).closest(".classbinder-admin-menu")) edit();
    });
    tr.addEventListener("keydown", (event) => {
      if (event.target === tr && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        edit();
      }
    });
    tr.createEl("th", { text: labelOf(ctx, m.studentId), attr: { scope: "row" } });
    if (withEmail) tr.createEl("td", { cls: `classbinder-muted ${MINOR}`, text: emailOf(m.studentId) ?? text.empty });
    tr.createEl("td", { cls: "classbinder-mono", text: m.studentId });
    tr.createEl("td", { cls: MINOR, text: ctx.shownDate(m.from) });
    tr.createEl("td", { cls: MINOR, text: m.to ? ctx.shownDate(m.to) : text.empty });
    const cell = tr.createEl("td", { cls: "classbinder-admin-menu" });
    const who = labelOf(ctx, m.studentId);
    rowIcon(cell, "pencil", admin.editPersonOf(who), admin.editPerson, edit);
    const move = rowIcon(cell, "arrow-right-left", admin.movePersonOf(who), admin.move, () => moveForm(ctx, c, m));
    // Who has left cannot change class; the place stays, so the icons line up.
    move.toggleClass("is-absent", m.to !== undefined);
    move.disabled = m.to !== undefined;
    rowIcon(cell, "trash-2", t.personOf(who), t.person, () => void erasePerson(ctx, m)).addClass("classbinder-erase-icon");
  }
}

/** All there is to change about a student, in one dialog. Without the key file the names are locked and the dates can still be changed. */
const editPerson = (ctx: AdminContext, c: AdminClass, m: ClassMember): void =>
  void ctx.withKeyFileOrReason((fresh, reason) => personDialog(fresh, fresh.classes.find((x) => x.name === c.name) ?? c, m, reason));

function personFields(ctx: AdminContext, m: ClassMember, lockedBecause: string | null): FormField[] {
  const person = ctx.people.get(m.studentId);
  const isLocked = lockedBecause !== null;
  return [
    ...(isLocked ? [{ key: "locked", label: admin.namesLocked, description: lockedBecause, kind: "note" as const, value: "" }] : []),
    { key: "firstName", label: admin.firstNameLabel, kind: "text", value: person?.firstName ?? "", isLocked },
    { key: "lastName", label: admin.lastNameLabel, kind: "text", value: person?.lastName ?? "", isLocked },
    { key: "nickname", label: admin.nicknameLabel, description: admin.nicknameDescription, kind: "text", value: person?.nickname ?? "", isLocked },
    { key: "email", label: admin.emailLabel, description: admin.emailDescription, kind: "text", value: person?.email ?? "", isLocked },
    { key: "from", label: admin.fromLabel, kind: "date", value: m.from },
    { key: "to", label: admin.leaveDate, description: admin.leaveOpenDescription, kind: "date", value: m.to ?? "" },
  ];
}

function personDialog(ctx: AdminContext, c: AdminClass, m: ClassMember, lockedBecause: string | null): void {
  const id = m.studentId;
  const fields = personFields(ctx, m, lockedBecause);
  const isChanged = (v: Record<string, string>, ...keys: string[]) => fields.some((f) => keys.includes(f.key) && (v[f.key] ?? "") !== f.value);
  new FormModal(ctx.app, admin.personTitle(id), fields, text.saveChanges, async (v) => {
    // Only what was changed is written, both files in one step: all of it or nothing.
    const changes: FileChange[] = [];
    if (lockedBecause === null && isChanged(v, "firstName", "lastName", "nickname", "email")) {
      const people = peopleWith(ctx, id, v);
      if (!(people instanceof Map)) return people;
      changes.push({ path: ctx.keyFile, content: formatKeyFile(people) });
    }
    const [from, to] = [v.from ?? "", v.to ?? ""];
    const datesChanged = isChanged(v, "from", "to");
    if (datesChanged) {
      if (from === "") return { field: "from", message: admin.dateMissing };
      try {
        changes.push({ path: classPaths(ctx.store.root, c.name).members, content: json(changeStay(c.members, m, from, to)) });
      } catch (error) {
        if (error instanceof AdminError) return { field: "to", message: error.message };
        throw error;
      }
    }
    if (changes.length === 0) return null;
    await ctx.write(changes, admin.personChanged(id));
    const others = datesChanged ? classesMeanwhile(ctx.classes, c.name, id, from, to) : [];
    if (others.length > 0) new Notice(admin.alsoIn(labelOf(ctx, id), others));
    return null;
  }).open();
}

/** The key file with the typed details of one person, or what is wrong with them. */
function peopleWith(ctx: AdminContext, id: string, v: Record<string, string>): Map<string, Person> | FormProblem {
  const firstName = (v.firstName ?? "").trim();
  const lastName = (v.lastName ?? "").trim();
  if (lastName === "") return { field: "lastName", message: admin.lastNameMissing };
  const problem = nameProblem(`${firstName} ${lastName}`);
  if (problem) return { field: "lastName", message: problem };
  const email = (v.email ?? "").trim();
  if (email !== "" && !isEmail(email)) return { field: "email", message: admin.emailInvalid };
  const nickname = cleanNickname(v.nickname ?? "");
  return new Map(ctx.people).set(id, { lastName, firstName, ...(email === "" ? {} : { email }), ...(nickname === "" ? {} : { nickname }) });
}

/** Two questions, then the student is gone from every class and half-year. */
async function erasePerson(ctx: AdminContext, m: ClassMember): Promise<void> {
  const id = m.studentId;
  const label = labelOf(ctx, id);
  const info = await ctx.eraseInfo(id);
  if (typeof info === "string") return void new Notice(info);
  const courseName = (courseId: string): string => {
    const course = ctx.store.courses.courses.find((x) => x.id === courseId);
    return course ? `${course.className} · ${course.subject} · ${text.termShort(course.term)}` : courseId;
  };
  new EraseModal(ctx.app, { id, label, info, courseName, onErase: () => ctx.erase(id, label) }).open();
}

function moveForm(ctx: AdminContext, c: AdminClass, m: ClassMember): void {
  const targets = ctx.classes.filter((x) => x.name !== c.name && !x.info?.isArchived);
  if (targets.length === 0) return void new Notice(admin.noOtherClass);
  const fields: FormField[] = [
    { key: "target", label: admin.moveTarget, kind: "select", value: targets[0]!.name, options: targets.map((x) => [x.name, x.name] as const) },
    { key: "date", label: admin.moveDate, description: admin.moveDescription, kind: "date", value: ctx.today },
  ];
  new FormModal(ctx.app, admin.moveTitle(labelOf(ctx, m.studentId)), fields, admin.move, async (v) => {
    const target = targets.find((x) => x.name === v.target)!;
    try {
      const moved = moveStudent(c.members, target.members, m.studentId, v.date ?? "");
      await ctx.write(
        [
          { path: classPaths(ctx.store.root, c.name).members, content: json(moved.from) },
          { path: classPaths(ctx.store.root, target.name).members, content: json(moved.to) },
        ],
        admin.moved(labelOf(ctx, m.studentId), target.name),
      );
      const folders = Object.values(translations).flatMap((t) => (t ? [t.plugin.noteFiles.students] : []));
      const kept = await new NotesService(ctx.app).moveStudentNotes(ctx.notesFolder, schoolYearOf(ctx.term), m.studentId, c.name, target.name, folders);
      if (kept.skipped.length > 0) new Notice(admin.notesKeptName(kept.skipped.length));
      return null;
    } catch (error) {
      if (error instanceof AdminError) return error.message;
      throw error;
    }
  }).open();
}
