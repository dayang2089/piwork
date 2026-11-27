"use client";

import { Loader2Icon, XIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useCallback, useId, useRef, useState } from "react";
import { toast } from "sonner";
import useSWR, { useSWRConfig } from "swr";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
} from "@/components/ui/field";
import { formatChatTitle } from "@/lib/chat/title";
import { fetcher } from "@/lib/utils";
import styles from "./delete-chat-dialog.module.css";

export type DeleteChatTarget = { id: string; title?: string };

export function DeleteChatDialog({
  chat,
  onClose,
  onDeleted,
}: {
  chat: DeleteChatTarget;
  onClose: () => void;
  onDeleted: (id: string) => void;
}) {
  const t = useTranslations();
  const { mutate } = useSWRConfig();
  const [deleteFiles, setDeleteFiles] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState(false);
  const pending = useRef(false);
  const checkboxId = useId();
  const hintId = useId();
  const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  const { data } = useSWR<{ title: string }>(
    chat.title ? null : `${basePath}/api/messages?chatId=${chat.id}`,
    fetcher,
    { revalidateOnFocus: false }
  );
  const title = formatChatTitle(
    chat.title || data?.title || t("chat.newChat"),
    t
  );

  const handleOpenChange = useCallback(
    (open: boolean) => {
      if (!(open || pending.current)) {
        onClose();
      }
    },
    [onClose]
  );

  const handleCheckedChange = useCallback(
    (checked: boolean | "indeterminate") => setDeleteFiles(checked === true),
    []
  );

  const handleDelete = useCallback(
    async (event: React.MouseEvent) => {
      event.preventDefault();
      if (pending.current) {
        return;
      }
      pending.current = true;
      setDeleting(true);
      setError(false);
      let fileCleanupFailed = false;
      try {
        const params = new URLSearchParams({
          deleteFiles: String(deleteFiles),
          id: chat.id,
        });
        const response = await fetch(`${basePath}/api/chat?${params}`, {
          method: "DELETE",
        });
        if (!response.ok) {
          throw new Error("chat-delete-failed");
        }
        const result = await response.json();
        fileCleanupFailed = result.fileCleanupFailed === true;
      } catch {
        pending.current = false;
        setDeleting(false);
        setError(true);
        return;
      }
      if (fileCleanupFailed) {
        toast.warning(t("chat.deleteChatFileCleanupFailed"));
      } else {
        toast.success(t("chat.chatDeleted"));
      }
      onDeleted(chat.id);
      onClose();
      // Refresh every mounted history/project list, including SWR Infinite keys.
      mutate(
        (key) =>
          typeof key === "string" &&
          (key.includes("/api/history") ||
            key.includes("/api/projects") ||
            (deleteFiles && key.includes("/api/library")))
      ).catch(() => undefined);
    },
    [basePath, chat.id, deleteFiles, mutate, onClose, onDeleted, t]
  );

  return (
    <AlertDialog onOpenChange={handleOpenChange} open>
      <AlertDialogContent
        className={styles.content}
        overlayClassName={styles.overlay}
      >
        <AlertDialogCancel
          aria-label={t("common.close")}
          className={styles.close}
          disabled={deleting}
          size="icon-sm"
          variant="ghost"
        >
          <XIcon />
        </AlertDialogCancel>
        <AlertDialogHeader className={styles.header}>
          <AlertDialogTitle className={styles.title}>
            {t("chat.deleteChatTitle")}
          </AlertDialogTitle>
          <AlertDialogDescription className={styles.description}>
            {t("chat.deleteChatDescription", { title })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <Field data-disabled={deleting} orientation="horizontal">
          <Checkbox
            aria-describedby={hintId}
            checked={deleteFiles}
            className={styles.checkbox}
            disabled={deleting}
            id={checkboxId}
            onCheckedChange={handleCheckedChange}
          />
          <FieldContent>
            <FieldLabel className={styles.label} htmlFor={checkboxId}>
              {t("chat.deleteChatFiles")}
            </FieldLabel>
            <FieldDescription className={styles.hint} id={hintId}>
              {t("chat.deleteChatFilesHint")}
            </FieldDescription>
          </FieldContent>
        </Field>
        {error ? (
          <p className={styles.error} role="alert">
            {t("chat.deleteChatFailed")}
          </p>
        ) : null}
        <AlertDialogFooter className={styles.footer}>
          <AlertDialogCancel disabled={deleting} size="lg" variant="secondary">
            {t("common.cancel")}
          </AlertDialogCancel>
          <AlertDialogAction
            aria-busy={deleting}
            disabled={deleting}
            onClick={handleDelete}
            size="lg"
            variant="destructive"
          >
            {deleting ? (
              <Loader2Icon className="animate-spin" data-icon="inline-start" />
            ) : null}
            {t(deleting ? "common.deleting" : "chat.deleteChatAction")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
