import { Link, useNavigate, useParams } from "@tanstack/react-router";
import { Button } from "@syncspace/ui/components/button";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@syncspace/ui/components/context-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@syncspace/ui/components/dialog";
import { Input } from "@syncspace/ui/components/input";
import { Label } from "@syncspace/ui/components/label";
import { useMutation, useQuery } from "convex/react";
import { Copy, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";

type DocumentTarget = { _id: Id<"documentMetadata">; name: string };

export function DocumentList({
  tenantSlug,
  onDocumentSelect,
}: {
  tenantSlug: string;
  /** Called after a document is opened, e.g. to close the mobile sidebar. */
  onDocumentSelect?: () => void;
}) {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const documentsServer = useQuery(api.documentMetadata.list, { tenantSlug });
  const documents = documentsServer?.filter((document) =>
    document.name.toLowerCase().includes(search.toLowerCase()),
  );
  const createDocument = useMutation(api.documentMetadata.create);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [newDocumentName, setNewDocumentName] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const { documentMetadataId: activeDocumentMetadataId } = useParams({ strict: false });
  const renameDocument = useMutation(api.documentMetadata.rename);
  const removeDocument = useMutation(api.documentMetadata.remove);
  const duplicateDocument = useMutation(api.documentMetadata.duplicate);
  const [renameTarget, setRenameTarget] = useState<DocumentTarget | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [isRenaming, setIsRenaming] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DocumentTarget | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  function handleDialogOpenChange(open: boolean) {
    setDialogOpen(open);
    if (!open) {
      setNewDocumentName("");
    }
  }

  async function handleCreateDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = newDocumentName.trim();
    if (!name || isCreating) {
      return;
    }
    setIsCreating(true);
    try {
      const documentMetadataId = await createDocument({ tenantSlug, name });
      handleDialogOpenChange(false);
      toast.success("Page created");
      void navigate({
        to: "/$tenantSlug/$documentMetadataId",
        params: { tenantSlug, documentMetadataId: documentMetadataId },
      });
      onDocumentSelect?.();
    } catch (error) {
      console.error("Failed to create document:", error);
      toast.error("Creating the page failed");
    } finally {
      setIsCreating(false);
    }
  }

  function openRenameDialog(document: DocumentTarget) {
    setRenameTarget(document);
    setRenameValue(document.name);
  }

  async function handleRenameDocument(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = renameValue.trim();
    if (!renameTarget || !name || isRenaming) {
      return;
    }
    setIsRenaming(true);
    try {
      await renameDocument({ documentMetadataId: renameTarget._id, name });
      setRenameTarget(null);
      toast.success("Page renamed");
    } catch (error) {
      console.error("Failed to rename document:", error);
      toast.error("Renaming the page failed");
    } finally {
      setIsRenaming(false);
    }
  }

  async function handleDeleteDocument() {
    if (!deleteTarget || isDeleting) {
      return;
    }
    setIsDeleting(true);
    try {
      // Leave the document before deleting it so its page doesn't query a missing document.
      if (deleteTarget._id === activeDocumentMetadataId) {
        const fallback = documentsServer?.find((document) => document._id !== deleteTarget._id);
        await (fallback
          ? navigate({
              to: "/$tenantSlug/$documentMetadataId",
              params: { tenantSlug, documentMetadataId: fallback._id },
            })
          : navigate({ to: "/$tenantSlug", params: { tenantSlug } }));
      }
      await removeDocument({ documentMetadataId: deleteTarget._id });
      setDeleteTarget(null);
      toast.success("Page deleted");
    } catch (error) {
      console.error("Failed to delete document:", error);
      toast.error("Deleting the page failed");
    } finally {
      setIsDeleting(false);
    }
  }

  async function handleDuplicateDocument(document: DocumentTarget) {
    try {
      const documentMetadataId = await duplicateDocument({ documentMetadataId: document._id });
      toast.success("Page duplicated");
      void navigate({
        to: "/$tenantSlug/$documentMetadataId",
        params: { tenantSlug, documentMetadataId },
      });
      onDocumentSelect?.();
    } catch (error) {
      console.error("Failed to duplicate document:", error);
      toast.error("Duplicating the page failed");
    }
  }

  return (
    <>
      <div className="shrink-0 border-b border-border/40 px-3 py-2">
        <Button type="button" className="w-full" onClick={() => setDialogOpen(true)}>
          <Plus aria-hidden />
          New page
        </Button>
      </div>
      <div className="shrink-0 border-b border-border/40 px-3 py-2">
        <div className="relative">
          <Input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search..."
            aria-label="Search"
            className="pr-8"
          />
          <Search
            className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
        </div>
      </div>
      <nav className="min-h-0 flex-1 overflow-y-auto py-2">
        <ul className="flex flex-col text-sm">
          {documents?.map((document) => (
            <li key={document._id}>
              <ContextMenu>
                <ContextMenuTrigger className="group/trigger block">
                  <Link
                    to="/$tenantSlug/$documentMetadataId"
                    params={{ tenantSlug, documentMetadataId: document._id }}
                    onClick={onDocumentSelect}
                    className="block px-6 py-2 wrap-break-word text-muted-foreground group-data-popup-open/trigger:bg-accent group-data-popup-open/trigger:text-foreground hover:bg-accent hover:text-foreground focus-visible:bg-accent focus-visible:text-foreground focus-visible:outline-none data-[status=active]:bg-accent/50 data-[status=active]:font-medium data-[status=active]:text-primary data-[status=active]:hover:bg-accent data-[status=active]:hover:text-foreground"
                  >
                    {document.name}
                  </Link>
                </ContextMenuTrigger>
                <ContextMenuContent>
                  <ContextMenuItem onClick={() => openRenameDialog(document)}>
                    <Pencil aria-hidden />
                    Rename
                  </ContextMenuItem>
                  <ContextMenuItem onClick={() => void handleDuplicateDocument(document)}>
                    <Copy aria-hidden />
                    Duplicate
                  </ContextMenuItem>
                  <ContextMenuSeparator />
                  <ContextMenuItem variant="destructive" onClick={() => setDeleteTarget(document)}>
                    <Trash2 aria-hidden />
                    Delete
                  </ContextMenuItem>
                </ContextMenuContent>
              </ContextMenu>
            </li>
          ))}
        </ul>
      </nav>
      <Dialog open={dialogOpen} onOpenChange={handleDialogOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New page</DialogTitle>
            <DialogDescription>Enter a name for the new page.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleCreateDocument} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="new-document-name">Name</Label>
              <Input
                id="new-document-name"
                value={newDocumentName}
                onChange={(event) => setNewDocumentName(event.target.value)}
                placeholder="Page name"
                autoFocus
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => handleDialogOpenChange(false)}
                disabled={isCreating}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isCreating || !newDocumentName.trim()}>
                Create
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog
        open={renameTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setRenameTarget(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename page</DialogTitle>
            <DialogDescription>Enter a new name for the page.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleRenameDocument} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="rename-document-name">Name</Label>
              <Input
                id="rename-document-name"
                value={renameValue}
                onChange={(event) => setRenameValue(event.target.value)}
                onFocus={(event) => event.target.select()}
                placeholder="Page name"
                autoFocus
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setRenameTarget(null)}
                disabled={isRenaming}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={
                  isRenaming || !renameValue.trim() || renameValue.trim() === renameTarget?.name
                }
              >
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open && !isDeleting) {
            setDeleteTarget(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete page?</DialogTitle>
            <DialogDescription>
              The page <span className="font-medium text-foreground">{deleteTarget?.name}</span>{" "}
              will be permanently deleted. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={isDeleting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => void handleDeleteDocument()}
              disabled={isDeleting}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
