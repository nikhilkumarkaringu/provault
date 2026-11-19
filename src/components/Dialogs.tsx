import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Button, Field, Modal } from "./ui";

interface DialogState {
  mode: "alert" | "confirm" | "prompt";
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string | null;
  destructive: boolean;
  defaultValue?: string;
  placeholder?: string;
}

interface DialogApi {
  alert: (title: string, message: string) => Promise<void>;
  confirm: (options: {
    title: string;
    message: string;
    confirmLabel?: string;
    destructive?: boolean;
  }) => Promise<boolean>;
  prompt: (options: {
    title: string;
    message?: string;
    defaultValue?: string;
    placeholder?: string;
    confirmLabel?: string;
  }) => Promise<string | null>;
}

const DialogContext = createContext<DialogApi | null>(null);

export function DialogProvider({ children }: { children: ReactNode }) {
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [promptValue, setPromptValue] = useState("");
  const resolver = useRef<((value: unknown) => void) | null>(null);

  const open = useCallback((state: DialogState) => {
    setPromptValue(state.defaultValue ?? "");
    return new Promise<unknown>((resolve) => {
      resolver.current = resolve;
      setDialog(state);
    });
  }, []);

  const close = useCallback(
    (confirmed: boolean) => {
      if (dialog?.mode === "prompt") {
        resolver.current?.(confirmed ? promptValue.trim() : null);
      } else {
        resolver.current?.(confirmed);
      }
      resolver.current = null;
      setDialog(null);
    },
    [dialog, promptValue],
  );

  const api = useMemo<DialogApi>(
    () => ({
      alert: async (title, message) => {
        await open({
          mode: "alert",
          title,
          message,
          confirmLabel: "OK",
          cancelLabel: null,
          destructive: false,
        });
      },
      confirm: async ({ title, message, confirmLabel = "Confirm", destructive = false }) => {
        const res = await open({
          mode: "confirm",
          title,
          message,
          confirmLabel,
          cancelLabel: "Cancel",
          destructive,
        });
        return Boolean(res);
      },
      prompt: async ({
        title,
        message = "",
        defaultValue = "",
        placeholder = "Enter new name",
        confirmLabel = "Save",
      }) => {
        const res = await open({
          mode: "prompt",
          title,
          message,
          defaultValue,
          placeholder,
          confirmLabel,
          cancelLabel: "Cancel",
          destructive: false,
        });
        return typeof res === "string" && res.length > 0 ? res : null;
      },
    }),
    [open],
  );

  return (
    <DialogContext.Provider value={api}>
      {children}
      <Modal open={dialog !== null} onClose={() => close(false)} title={dialog?.title ?? ""}>
        {dialog?.message ? (
          <p className="whitespace-pre-line text-sm leading-6 text-slate-600">{dialog.message}</p>
        ) : null}
        {dialog?.mode === "prompt" ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              close(true);
            }}
            className="flex flex-col gap-4"
          >
            <Field
              label="File Name"
              value={promptValue}
              onChange={setPromptValue}
              placeholder={dialog.placeholder}
              autoFocus
            />
            <div className="flex gap-2.5">
              <Button variant="outline" onClick={() => close(false)}>
                Cancel
              </Button>
              <Button type="submit">{dialog.confirmLabel}</Button>
            </div>
          </form>
        ) : (
          <div className="flex gap-2.5">
            {dialog?.cancelLabel ? (
              <Button variant="outline" onClick={() => close(false)}>
                {dialog.cancelLabel}
              </Button>
            ) : null}
            <Button
              variant={dialog?.destructive ? "danger" : "primary"}
              onClick={() => close(true)}
            >
              {dialog?.confirmLabel}
            </Button>
          </div>
        )}
      </Modal>
    </DialogContext.Provider>
  );
}

export function useDialog(): DialogApi {
  const context = useContext(DialogContext);
  if (!context) throw new Error("useDialog must be used inside DialogProvider.");
  return context;
}
