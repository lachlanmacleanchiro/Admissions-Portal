import { prisma } from "@/lib/prisma";
import { sendTemplatedEmail, sendEmail, buildAppUrl } from "@/lib/email";
import { INTERNATIONAL_BANK_DETAILS, formatNzd, wireReference } from "@/lib/offers";
import { STAGE_STATUS_LABELS } from "@/lib/stages";
import type { ApplicationStageKey, OfferType } from "@/generated/prisma/client";

async function isEmailNotificationsEnabled(): Promise<boolean> {
  const row = await prisma.appSettings.findUnique({ where: { id: "singleton" } });
  return row?.emailNotificationsEnabled ?? false;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderTaskListHtml(tasks: { title: string }[]): string {
  return tasks.map((t) => `<li>${escapeHtml(t.title)}</li>`).join("");
}

export async function notifyStudentOfNewTasks(
  applicationId: string,
  tasks: { id: string; title: string; audience?: string }[]
): Promise<void> {
  const studentTasks = tasks.filter((t) => t.audience === undefined || t.audience === "STUDENT");
  if (studentTasks.length === 0) return;
  try {
    if (!(await isEmailNotificationsEnabled())) return;

    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      select: { student: { select: { email: true, firstName: true } } },
    });
    if (!application) return;

    await sendTemplatedEmail("TASKS_ASSIGNED", application.student.email, {
      firstName: application.student.firstName,
      taskList: renderTaskListHtml(studentTasks),
      portalUrl: buildAppUrl("/tasks"),
    });
  } catch (err) {
    console.error("notifyStudentOfNewTasks failed", err);
  }
}

export async function notifyStudentOfStageChange(
  applicationId: string,
  newStage: ApplicationStageKey
): Promise<void> {
  try {
    if (!(await isEmailNotificationsEnabled())) return;

    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      select: { student: { select: { email: true, firstName: true } } },
    });
    if (!application) return;

    await sendTemplatedEmail("STAGE_CHANGE_NOTIFICATION", application.student.email, {
      firstName: application.student.firstName,
      stageName: STAGE_STATUS_LABELS[newStage],
      portalUrl: buildAppUrl("/dashboard"),
    });
  } catch (err) {
    console.error("notifyStudentOfStageChange failed", err);
  }
}

export async function notifyStudentTaskReminder(
  applicationId: string
): Promise<{ sent: boolean; taskCount: number }> {
  const tasks = await prisma.task.findMany({
    // Student tasks only — internal (staff) tasks must never appear in a student email.
    where: { applicationId, audience: "STUDENT", isRequired: true, status: { not: "APPROVED" } },
    select: { id: true, title: true },
  });
  if (tasks.length === 0) return { sent: false, taskCount: 0 };

  try {
    if (!(await isEmailNotificationsEnabled())) {
      return { sent: false, taskCount: tasks.length };
    }

    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      select: { student: { select: { email: true, firstName: true } } },
    });
    if (!application) return { sent: false, taskCount: tasks.length };

    await sendTemplatedEmail("TASK_REMINDER", application.student.email, {
      firstName: application.student.firstName,
      taskList: renderTaskListHtml(tasks),
      portalUrl: buildAppUrl("/tasks"),
    });

    return { sent: true, taskCount: tasks.length };
  } catch (err) {
    console.error("notifyStudentTaskReminder failed", err);
    return { sent: false, taskCount: tasks.length };
  }
}

/**
 * Finds distinct application IDs that have at least one outstanding, required,
 * student-facing task due exactly `days` from now (by calendar date). Used to
 * drive an automatic "due soon" reminder, separate from the manual reminder
 * button (which sends immediately, listing all outstanding tasks).
 */
export async function findApplicationIdsWithTasksDueInDays(days: number): Promise<string[]> {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() + days);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);

  const tasks = await prisma.task.findMany({
    where: {
      audience: "STUDENT",
      isRequired: true,
      status: { notIn: ["APPROVED"] },
      dueDate: { gte: start, lt: end },
    },
    select: { applicationId: true },
    distinct: ["applicationId"],
  });

  return tasks.map((t) => t.applicationId);
}

function formatOfferType(type: OfferType): string {
  return type === "CONDITIONAL" ? "conditional" : "unconditional";
}

export async function notifyStudentOfApplicationDeclined(
  applicationId: string,
  note: string | null
): Promise<void> {
  try {
    if (!(await isEmailNotificationsEnabled())) return;

    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      select: { student: { select: { email: true, firstName: true } } },
    });
    if (!application) return;

    await sendTemplatedEmail("APPLICATION_DECLINED", application.student.email, {
      firstName: application.student.firstName,
      note: note ?? "",
    });
  } catch (err) {
    console.error("notifyStudentOfApplicationDeclined failed", err);
  }
}

export async function notifyStudentOfOffer(
  applicationId: string,
  offerType: OfferType,
  acceptanceDeadline: Date | null,
  academicYear?: number | null
): Promise<void> {
  try {
    if (!(await isEmailNotificationsEnabled())) return;

    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      select: { student: { select: { email: true, firstName: true } }, intakeYear: { select: { year: true } } },
    });
    if (!application) return;

    await sendTemplatedEmail("OFFER_ISSUED", application.student.email, {
      firstName: application.student.firstName,
      studentEmail: application.student.email,
      offerType: formatOfferType(offerType),
      academicYear: String(academicYear ?? application.intakeYear.year),
      conditionsHint: offerType === "CONDITIONAL" ? ", including the conditions you'll need to meet" : "",
      deadlineText: acceptanceDeadline
        ? `Please respond by <strong>${acceptanceDeadline.toLocaleDateString("en-NZ", { day: "numeric", month: "long", year: "numeric" })}</strong>.`
        : "",
      loginUrl: buildAppUrl("/login"),
      portalUrl: buildAppUrl("/offer"),
    });
  } catch (err) {
    console.error("notifyStudentOfOffer failed", err);
  }
}

export async function notifyAdminsOfOfferResponse(
  applicationId: string,
  offerType: OfferType,
  /** Past tense, e.g. "accepted", "declined". */
  responseVerb: string
): Promise<void> {
  try {
    if (!(await isEmailNotificationsEnabled())) return;

    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      select: { student: { select: { firstName: true, lastName: true } } },
    });
    if (!application) return;

    const recipients = await prisma.user.findMany({
      where: {
        role: "STAFF",
        isActive: true,
        OR: [
          { isGlobalAdmin: true },
          { staffPermissions: { some: { permissionKey: "ADVANCE_APPLICATION_STAGE", granted: true } } },
        ],
      },
      select: { email: true },
    });
    if (recipients.length === 0) return;

    const studentName = `${application.student.firstName} ${application.student.lastName}`;
    const applicantUrl = buildAppUrl(`/admin/applicants/${applicationId}`);

    await Promise.allSettled(
      recipients.map((r) =>
        sendTemplatedEmail("OFFER_RESPONSE_ADMIN", r.email, {
          studentName,
          responseVerb,
          offerType: formatOfferType(offerType),
          applicantUrl,
        })
      )
    );
  } catch (err) {
    console.error("notifyAdminsOfOfferResponse failed", err);
  }
}

export async function notifyAdminsOfDocumentUpload(
  applicationId: string,
  filename: string
): Promise<void> {
  try {
    if (!(await isEmailNotificationsEnabled())) return;

    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      select: { student: { select: { firstName: true, lastName: true } } },
    });
    if (!application) return;

    const recipients = await prisma.user.findMany({
      where: {
        role: "STAFF",
        isActive: true,
        OR: [
          { isGlobalAdmin: true },
          { staffPermissions: { some: { permissionKey: "VERIFY_DOCUMENTS", granted: true } } },
        ],
      },
      select: { email: true },
    });
    if (recipients.length === 0) return;

    const studentName = `${application.student.firstName} ${application.student.lastName}`;
    const applicantUrl = buildAppUrl(`/admin/applicants/${applicationId}/documents`);

    await Promise.allSettled(
      recipients.map((r) =>
        sendTemplatedEmail("DOCUMENT_UPLOADED_ADMIN", r.email, {
          studentName,
          filename,
          applicantUrl,
        })
      )
    );
  } catch (err) {
    console.error("notifyAdminsOfDocumentUpload failed", err);
  }
}

export async function notifyStudentOfDocumentRejection(
  applicationId: string,
  filename: string,
  note: string | null
): Promise<void> {
  try {
    if (!(await isEmailNotificationsEnabled())) return;

    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      select: { student: { select: { email: true, firstName: true } } },
    });
    if (!application) return;

    await sendTemplatedEmail("DOCUMENT_REJECTED", application.student.email, {
      firstName: application.student.firstName,
      filename,
      note: note ?? "",
      portalUrl: buildAppUrl("/documents"),
    });
  } catch (err) {
    console.error("notifyStudentOfDocumentRejection failed", err);
  }
}

export async function notifyAdminsOfAllTasksComplete(applicationId: string): Promise<void> {
  try {
    if (!(await isEmailNotificationsEnabled())) return;

    const [application, completedTasks] = await Promise.all([
      prisma.application.findUnique({
        where: { id: applicationId },
        select: { student: { select: { firstName: true, lastName: true } } },
      }),
      prisma.task.findMany({
        where: { applicationId, isRequired: true, status: "APPROVED" },
        select: { title: true },
      }),
    ]);
    if (!application) return;

    const recipients = await prisma.user.findMany({
      where: {
        role: "STAFF",
        isActive: true,
        OR: [
          { isGlobalAdmin: true },
          {
            staffPermissions: {
              some: { permissionKey: "REVIEW_TASK_SUBMISSIONS", granted: true },
            },
          },
        ],
      },
      select: { email: true },
    });
    if (recipients.length === 0) return;

    const studentName = `${application.student.firstName} ${application.student.lastName}`;
    const taskList = renderTaskListHtml(completedTasks);
    const applicantUrl = buildAppUrl(`/admin/applicants/${applicationId}`);

    await Promise.allSettled(
      recipients.map((r) =>
        sendTemplatedEmail("TASKS_ALL_COMPLETE_ADMIN", r.email, {
          studentName,
          taskList,
          applicantUrl,
        })
      )
    );
  } catch (err) {
    console.error("notifyAdminsOfAllTasksComplete failed", err);
  }
}

export async function notifyAdminsOfAccountDeletionRequest(
  applicationId: string,
  studentName: string,
  studentEmail: string
): Promise<void> {
  try {
    if (!(await isEmailNotificationsEnabled())) return;

    const recipients = await prisma.user.findMany({
      where: {
        role: "STAFF",
        isActive: true,
        OR: [
          { isGlobalAdmin: true },
          { staffPermissions: { some: { permissionKey: "WITHDRAW_APPLICATION", granted: true } } },
        ],
      },
      select: { email: true },
    });
    if (recipients.length === 0) return;

    const applicantUrl = buildAppUrl(`/admin/applicants/${applicationId}`);

    await Promise.allSettled(
      recipients.map((r) =>
        sendTemplatedEmail("ACCOUNT_DELETION_REQUESTED", r.email, {
          studentName,
          studentEmail,
          applicantUrl,
        })
      )
    );
  } catch (err) {
    console.error("notifyAdminsOfAccountDeletionRequest failed", err);
  }
}

export async function notifyAdminsOfBankTransferSubmitted(applicationId: string): Promise<void> {
  try {
    if (!(await isEmailNotificationsEnabled())) return;

    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      select: { student: { select: { firstName: true, lastName: true } } },
    });
    if (!application) return;

    const recipients = await prisma.user.findMany({
      where: {
        role: "STAFF",
        isActive: true,
        OR: [
          { isGlobalAdmin: true },
          { staffPermissions: { some: { permissionKey: "ADVANCE_APPLICATION_STAGE", granted: true } } },
        ],
      },
      select: { email: true },
    });
    if (recipients.length === 0) return;

    const studentName = `${application.student.firstName} ${application.student.lastName}`;
    const applicantUrl = buildAppUrl(`/admin/applicants/${applicationId}`);

    await Promise.allSettled(
      recipients.map((r) =>
        sendTemplatedEmail("BANK_TRANSFER_SUBMITTED_ADMIN", r.email, { studentName, applicantUrl })
      )
    );
  } catch (err) {
    console.error("notifyAdminsOfBankTransferSubmitted failed", err);
  }
}

export async function notifyStudentOfBankTransferApproved(applicationId: string): Promise<void> {
  try {
    if (!(await isEmailNotificationsEnabled())) return;

    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      select: { student: { select: { email: true, firstName: true } } },
    });
    if (!application) return;

    await sendTemplatedEmail("BANK_TRANSFER_APPROVED", application.student.email, {
      firstName: application.student.firstName,
      portalUrl: buildAppUrl("/offer"),
    });
  } catch (err) {
    console.error("notifyStudentOfBankTransferApproved failed", err);
  }
}

/**
 * Emails an international student a copy of the wire transfer instructions
 * after they accept their offer, so they have them to hand at their bank.
 */
export async function sendInternationalDepositInstructions(
  applicationId: string,
  signedEmail: string,
  depositAmount: number,
  academicYear: number
): Promise<void> {
  try {
    if (!(await isEmailNotificationsEnabled())) return;

    const application = await prisma.application.findUnique({
      where: { id: applicationId },
      select: { student: { select: { email: true, firstName: true, lastName: true } } },
    });
    if (!application) return;

    const { firstName, lastName, email } = application.student;
    const reference = wireReference(firstName, lastName);
    const rows = [...INTERNATIONAL_BANK_DETAILS, { label: "Payment reference", value: reference }]
      .map(
        (d) =>
          `<tr><td style="padding:6px 16px 6px 0; color:#777; vertical-align:top; white-space:nowrap;">${escapeHtml(d.label)}</td>` +
          `<td style="padding:6px 0; color:#222; font-weight:600;">${escapeHtml(d.value)}</td></tr>`
      )
      .join("");

    const bodyHtml = `<p>Kia ora ${escapeHtml(firstName)},</p>
<p>Thank you for accepting your offer of place at the New Zealand College of Chiropractic for the ${academicYear} academic year — we're delighted you'll be joining us.</p>
<p>To secure your place, please pay your enrolment deposit of <strong>${escapeHtml(formatNzd(depositAmount))}</strong> by international wire transfer using the details below. We've included them here so you have them handy when you visit your bank.</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="margin:16px 0; font-size:14px; border-collapse:collapse;">${rows}</table>
<table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="margin:16px 0;"><tr><td style="background-color:#FFF8ED; border:1px solid #EAD7AE; border-radius:8px; padding:12px 16px; color:#5c4510; font-size:14px;">
<strong>Important:</strong> use your first and last name — <strong>${escapeHtml(reference)}</strong> — as the payment reference, so we can match your transfer to your application.
</td></tr></table>
<p>Please allow for any fees your bank or intermediary banks may charge, so the full deposit reaches us. Once we've confirmed your transfer has arrived, we'll email you and update your offer in the student portal.</p>
<p>Please refer to Section 5.1 Enrolment Deposit and Refund Policy of the Student Handbook. If you have any questions, message the admissions team through the student portal.</p>
<p>Ngā mihi nui,<br/>The Admissions Team<br/>New Zealand College of Chiropractic</p>`;

    // Send to the address on the signed form, and the account email too if it's different.
    const recipients = Array.from(new Set([signedEmail.trim().toLowerCase(), email.toLowerCase()]));
    await Promise.allSettled(
      recipients.map((to) =>
        sendEmail({ to, subject: "Your NZCC enrolment deposit: wire transfer instructions", bodyHtml })
      )
    );
  } catch (err) {
    console.error("sendInternationalDepositInstructions failed", err);
  }
}
