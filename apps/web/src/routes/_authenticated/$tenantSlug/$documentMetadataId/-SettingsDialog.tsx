import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { Button } from "@syncspace/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@syncspace/ui/components/dialog";
import { Input } from "@syncspace/ui/components/input";
import { Label } from "@syncspace/ui/components/label";
import { Switch } from "@syncspace/ui/components/switch";
import { useMutation } from "convex/react";
import { Copy, Plus, Settings, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

type SettingsProps = {
  documentMetadataId: Id<"documentMetadata">;
  isPublic: boolean;
  checkedOptions: "boolean" | string[];
};

export function SettingsDialog({
  uncheckedFirst,
  onUncheckedFirstChange,
  ...props
}: SettingsProps & {
  uncheckedFirst: boolean;
  onUncheckedFirstChange: (value: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        render={<Button type="button" variant="ghost" size="icon" aria-label="Page settings" />}
      >
        <Settings aria-hidden />
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Page settings</DialogTitle>
          <DialogDescription>Sharing, row order and checkboxes of this page.</DialogDescription>
        </DialogHeader>
        <PublicSetting {...props} />
        <div className="flex items-center justify-between gap-4 rounded-lg border border-border/60 p-3">
          <div>
            <Label htmlFor="document-unchecked-first">Unchecked first</Label>
            <p id="document-unchecked-first-description" className="mt-1 text-muted-foreground">
              Shows unchecked rows at the top of the list. Only applies to you in this browser.
            </p>
          </div>
          <Switch
            id="document-unchecked-first"
            aria-describedby="document-unchecked-first-description"
            checked={uncheckedFirst}
            onCheckedChange={onUncheckedFirstChange}
          />
        </div>
        <CheckboxNamesForm {...props} onSaved={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function PublicSetting({ documentMetadataId, isPublic }: SettingsProps) {
  const updateSettings = useMutation(api.documentMetadata.updateSettings);
  const [isSaving, setIsSaving] = useState(false);

  async function handlePublicChange(value: boolean) {
    setIsSaving(true);
    try {
      await updateSettings({ documentMetadataId, public: value });
    } catch (error) {
      console.error("Failed to change the public setting:", error);
      toast.error("Changing the setting failed");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border/60 p-3">
      <div className="flex items-center justify-between gap-4">
        <div>
          <Label htmlFor="document-public">Public</Label>
          <p id="document-public-description" className="mt-1 text-muted-foreground">
            Anyone with the link can see and edit this list without signing in.
          </p>
        </div>
        <Switch
          id="document-public"
          aria-describedby="document-public-description"
          checked={isPublic}
          disabled={isSaving}
          onCheckedChange={(value) => void handlePublicChange(value)}
        />
      </div>
      {isPublic ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-start"
          onClick={() => {
            // This page's own address: visitors get only the list there
            navigator.clipboard.writeText(window.location.origin + window.location.pathname).then(
              () => toast.success("Link copied"),
              () => toast.error("Couldn't copy to the clipboard"),
            );
          }}
        >
          <Copy aria-hidden />
          Copy link
        </Button>
      ) : null}
    </div>
  );
}

function CheckboxNamesForm({
  documentMetadataId,
  checkedOptions,
  onSaved,
}: SettingsProps & { onSaved: () => void }) {
  const updateSettings = useMutation(api.documentMetadata.updateSettings);
  const [names, setNames] = useState(checkedOptions === "boolean" ? [] : checkedOptions);
  const [isSaving, setIsSaving] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) {
      return;
    }
    setIsSaving(true);
    try {
      // The server drops blanks and duplicates; without any names the checkboxes are plain
      await updateSettings({ documentMetadataId, checked: names });
      toast.success("Checkboxes saved");
      onSaved();
    } catch (error) {
      console.error("Failed to save the checkbox names:", error);
      toast.error("Saving the checkboxes failed");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 rounded-lg border border-border/60 p-3">
        <div>
          <p className="text-xs font-medium">Checkbox names</p>
          <p className="mt-1 text-muted-foreground">
            With names, clicking a checkbox goes through them in this order and then back to empty.
            Without names it's just checked or empty.
          </p>
        </div>
        {names.map((name, index) => (
          <div key={index} className="flex items-center gap-2">
            <Input
              type="text"
              value={name}
              placeholder="Name"
              aria-label={`Name ${index + 1}`}
              // Only rows added with the button start out empty
              autoFocus={name === ""}
              onChange={(event) =>
                setNames(names.map((other, i) => (i === index ? event.target.value : other)))
              }
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Remove name ${index + 1}`}
              className="shrink-0 text-muted-foreground"
              onClick={() => setNames(names.filter((_, i) => i !== index))}
            >
              <Trash2 aria-hidden />
            </Button>
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-start"
          onClick={() => setNames([...names, ""])}
        >
          <Plus aria-hidden />
          Add name
        </Button>
      </div>
      <DialogFooter>
        <Button type="submit" disabled={isSaving}>
          Save checkboxes
        </Button>
      </DialogFooter>
    </form>
  );
}
