// The school's mailbox (docs/webmail.md): <slug>@danitex.org, read and
// written by the school's admins and the staff they let in. Every call goes
// through the typed client to the school's own address, which is how the
// API knows whose mailbox it is. The screens (features/school/Mail.tsx)
// call these and nothing else, so the API's shape lives in one file.
import { api } from "./client";
import type { components } from "./schema";

type S = components["schemas"];

export type MailSummary = S["WebmailSummaryBody"];
export type MailItem = S["WebmailItem"];
export type MailPerson = S["Person"];
export type MailFile = S["WebmailFile"];
export type MailDelivery = S["WebmailDelivery"];
export type MailSend = Omit<S["WebmailSendInBody"], "$schema">;
export type MailFileIn = S["WebmailFileIn"];
// The message as read: the list item's fields with its body, files and
// deliveries.
export type MailMessage = Omit<S["WebmailMessageOutBody"], "$schema">;

export type Folder = MailItem["folder"];
/** The folders a list can show; "all" is every folder but Trash, for search. */
export type ListFolder = Folder | "all";

export const mailApi = {
  summary: () => api.get("/api/v1/webmail"),
  list: (folder: ListFolder, q: string, before?: string) =>
    api.get("/api/v1/webmail/messages", { query: { folder, q: q || undefined, before: before || undefined, limit: 30 } }),
  read: (id: number, images: boolean): Promise<MailMessage> =>
    api.get("/api/v1/webmail/messages/{id}", { params: { id }, query: { images } }),
  mark: (id: number, change: { seen?: boolean; folder?: Folder }) =>
    api.patch("/api/v1/webmail/messages/{id}", change, { params: { id } }),
  deleteForGood: (id: number) => api.del("/api/v1/webmail/messages/{id}", { params: { id } }),
  empty: (folder: "trash" | "junk") => api.post("/api/v1/webmail/folders/{folder}/empty", undefined, { params: { folder } }),
  send: (body: MailSend) => api.post("/api/v1/webmail/send", body),
};
