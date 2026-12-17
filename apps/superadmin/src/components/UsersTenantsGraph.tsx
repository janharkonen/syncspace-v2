import type { FunctionReturnType } from "convex/server";
import { api } from "@convex/_generated/api";
import { Button } from "@syncspace/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@syncspace/ui/components/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@syncspace/ui/components/dropdown-menu";
import { cn } from "@syncspace/ui/lib/utils";
import { useMutation } from "convex/react";
import { Plus, Trash2, VenetianMask, X } from "lucide-react";
import { type ReactNode, useMemo, useState } from "react";
import { toast } from "sonner";

type Graph = Exclude<FunctionReturnType<typeof api.superadmin.usersTenantsGraph>, "NOT_SUPERADMIN">;
type User = Graph["users"][number];
type Tenant = Graph["tenants"][number];
type Link = Graph["links"][number];

type NodeRef = { kind: "user"; id: User["_id"] } | { kind: "tenant"; id: Tenant["_id"] };
type Selection = NodeRef | { kind: "link"; id: Link["_id"] };

type DeleteTarget =
  | { kind: "user"; user: User }
  | { kind: "tenant"; tenant: Tenant }
  | { kind: "link"; link: Link; user: User; tenant: Tenant };

/** Height of one node card and the gap between cards, in px. */
const ROW_HEIGHT = 56;
const ROW_GAP = 10;
const ROW_PITCH = ROW_HEIGHT + ROW_GAP;

const sameNode = (a: NodeRef | null, b: NodeRef) => a?.kind === b.kind && a.id === b.id;
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/**
 * Users on the left, tenants on the right, and a line for every row in
 * linksUsersTenants. Hover a node or line to highlight it, click a node to pin
 * it and add or remove its links, and delete users and tenants from the cards.
 */
export function UsersTenantsGraph({
  currentUserId,
  impersonatingUserId,
  users,
  tenants,
  links,
}: Graph) {
  const [hovered, setHovered] = useState<Selection | null>(null);
  const [pinnedRaw, setPinned] = useState<NodeRef | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);

  const layout = useMemo(() => computeLayout(users, tenants, links), [users, tenants, links]);
  const { userOrder, tenantOrder, userY, tenantY, validLinks, height } = layout;
  const userById = useMemo(() => new Map(users.map((user) => [user._id, user])), [users]);
  const tenantById = useMemo(
    () => new Map(tenants.map((tenant) => [tenant._id, tenant])),
    [tenants],
  );

  // Forget a pinned node once it's deleted (here or by another superadmin).
  const pinned =
    pinnedRaw &&
    (pinnedRaw.kind === "user" ? userById.has(pinnedRaw.id) : tenantById.has(pinnedRaw.id))
      ? pinnedRaw
      : null;
  const selection = hovered ?? pinned;

  const isLinkActive = (link: Link) => {
    if (selection === null) return false;
    if (selection.kind === "link") return link._id === selection.id;
    return selection.kind === "user"
      ? link.userId === selection.id
      : link.tenantId === selection.id;
  };
  const activeLinks = validLinks.filter(isLinkActive);
  const activeUserIds = new Set(activeLinks.map((link) => link.userId));
  const activeTenantIds = new Set(activeLinks.map((link) => link.tenantId));
  if (selection?.kind === "user") activeUserIds.add(selection.id);
  if (selection?.kind === "tenant") activeTenantIds.add(selection.id);

  const nodeProps = (node: NodeRef) => ({
    onHoverChange: (isHovered: boolean) => setHovered(isHovered ? node : null),
    onClick: () => setPinned((current) => (sameNode(current, node) ? null : node)),
    pinned: sameNode(pinned, node),
  });

  const linkTarget = (link: Link): DeleteTarget => ({
    kind: "link",
    link,
    user: userById.get(link.userId)!,
    tenant: tenantById.get(link.tenantId)!,
  });

  const impersonatedUser = impersonatingUserId ? userById.get(impersonatingUserId) : undefined;

  if (users.length === 0 && tenants.length === 0) {
    return <p className="pt-16 text-center text-muted-foreground">No users or tenants yet.</p>;
  }

  return (
    <div className="mx-auto max-w-6xl">
      {impersonatedUser && <ImpersonationBanner user={impersonatedUser} />}

      <PinnedLinksBar
        pinned={pinned}
        links={validLinks}
        userById={userById}
        tenantById={tenantById}
        onRemoveLink={(link) => setDeleteTarget(linkTarget(link))}
        actions={
          pinned?.kind === "user" && pinned.id !== currentUserId ? (
            <ImpersonateButton
              userId={pinned.id}
              userName={userById.get(pinned.id)!.name || userById.get(pinned.id)!.email}
              isImpersonating={pinned.id === impersonatingUserId}
            />
          ) : null
        }
      />

      <div className="grid grid-cols-[minmax(0,18rem)_minmax(3rem,1fr)_minmax(0,18rem)]">
        <ColumnHeader title="Users" count={users.length} />
        <div className="flex items-end justify-center pb-3 text-xs text-muted-foreground">
          {plural(validLinks.length, "link")}
        </div>
        <ColumnHeader title="Tenants" count={tenants.length} />

        <div className="relative" style={{ height }}>
          {userOrder.map((user) => (
            <NodeCard
              key={user._id}
              side="left"
              top={userY.get(user._id)!}
              dimmed={selection !== null && !activeUserIds.has(user._id)}
              highlighted={activeUserIds.has(user._id)}
              title={user.name || "(no name)"}
              subtitle={user.email}
              badge={
                user._id === currentUserId
                  ? "you"
                  : user._id === impersonatingUserId
                    ? "impersonating"
                    : user.type === "superadmin"
                      ? "superadmin"
                      : undefined
              }
              count={layout.linkCountByUser.get(user._id) ?? 0}
              deleteLabel={`Delete user ${user.name || user.email}`}
              // Superadmins can't delete themselves (the backend refuses too).
              onDelete={
                user._id === currentUserId
                  ? undefined
                  : () => setDeleteTarget({ kind: "user", user })
              }
              {...nodeProps({ kind: "user", id: user._id })}
            />
          ))}
        </div>

        {/* Lines are drawn in a 0–100 wide box stretched to the middle column's width;
            non-scaling-stroke keeps the stroke width constant despite the stretch. */}
        <svg
          className="block w-full overflow-visible"
          style={{ height }}
          viewBox={`0 0 100 ${Math.max(height, 1)}`}
          preserveAspectRatio="none"
          aria-hidden
        >
          {[...validLinks]
            // Draw highlighted links last so they sit on top.
            .sort((a, b) => Number(isLinkActive(a)) - Number(isLinkActive(b)))
            .map((link) => {
              const y1 = userY.get(link.userId)! + ROW_HEIGHT / 2;
              const y2 = tenantY.get(link.tenantId)! + ROW_HEIGHT / 2;
              const d = `M 0 ${y1} C 50 ${y1}, 50 ${y2}, 100 ${y2}`;
              const active = isLinkActive(link);
              return (
                <g key={link._id}>
                  <path
                    d={d}
                    fill="none"
                    vectorEffect="non-scaling-stroke"
                    pointerEvents="none"
                    className={cn(
                      "transition-[stroke,stroke-opacity,stroke-width] duration-150",
                      active
                        ? "stroke-primary stroke-2"
                        : cn(
                            "stroke-muted-foreground stroke-[1.25]",
                            selection === null ? "[stroke-opacity:0.45]" : "[stroke-opacity:0.12]",
                          ),
                    )}
                  />
                  {/* Wide invisible stroke so the thin line is easy to hover and click. */}
                  <path
                    d={d}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={12}
                    vectorEffect="non-scaling-stroke"
                    pointerEvents="stroke"
                    className="cursor-pointer"
                    onMouseEnter={() => setHovered({ kind: "link", id: link._id })}
                    onMouseLeave={() => setHovered(null)}
                    onClick={() => setDeleteTarget(linkTarget(link))}
                  >
                    <title>Click to remove this link</title>
                  </path>
                </g>
              );
            })}
        </svg>

        <div className="relative" style={{ height }}>
          {tenantOrder.map((tenant) => (
            <NodeCard
              key={tenant._id}
              side="right"
              top={tenantY.get(tenant._id)!}
              dimmed={selection !== null && !activeTenantIds.has(tenant._id)}
              highlighted={activeTenantIds.has(tenant._id)}
              title={tenant.name}
              subtitle={`${tenant.slug} · ${tenant.documentType}`}
              count={layout.linkCountByTenant.get(tenant._id) ?? 0}
              deleteLabel={`Delete tenant ${tenant.name}`}
              onDelete={() => setDeleteTarget({ kind: "tenant", tenant })}
              {...nodeProps({ kind: "tenant", id: tenant._id })}
            />
          ))}
        </div>
      </div>

      <DeleteDialog
        target={deleteTarget}
        linkCountByUser={layout.linkCountByUser}
        linkCountByTenant={layout.linkCountByTenant}
        onClose={() => {
          setDeleteTarget(null);
          setHovered(null);
        }}
      />
    </div>
  );
}

/**
 * The pinned node's links as removable chips plus a menu to add a link, or a
 * usage hint when nothing is pinned.
 */
function PinnedLinksBar({
  pinned,
  links,
  userById,
  tenantById,
  onRemoveLink,
  actions,
}: {
  pinned: NodeRef | null;
  links: Link[];
  userById: Map<User["_id"], User>;
  tenantById: Map<Tenant["_id"], Tenant>;
  onRemoveLink: (link: Link) => void;
  /** Extra buttons for the pinned node, shown at the end of the bar. */
  actions?: ReactNode;
}) {
  if (pinned === null) {
    return (
      <p className="mb-4 flex min-h-8 items-center text-xs text-muted-foreground">
        Click a user or tenant to pin it and add or remove its links, or to impersonate a user.
        Click a line to remove that link.
      </p>
    );
  }
  const pinnedLinks = links.filter((link) =>
    pinned.kind === "user" ? link.userId === pinned.id : link.tenantId === pinned.id,
  );
  const pinnedName =
    pinned.kind === "user" ? userById.get(pinned.id)!.name : tenantById.get(pinned.id)!.name;
  return (
    <div className="mb-4 flex min-h-8 flex-wrap items-center gap-2 text-xs">
      <span className="font-medium">{pinnedName}</span>
      <span className="text-muted-foreground">
        {pinnedLinks.length === 0 ? "has no links" : "is linked to"}
      </span>
      {pinnedLinks.map((link) => {
        const otherName =
          pinned.kind === "user"
            ? tenantById.get(link.tenantId)!.name
            : userById.get(link.userId)!.name;
        return (
          <span
            key={link._id}
            className="flex items-center gap-1 rounded-full border border-border bg-card py-0.5 pr-0.5 pl-2.5"
          >
            {otherName}
            <Button
              variant="ghost"
              size="icon-xs"
              className="rounded-full"
              aria-label={`Remove link to ${otherName}`}
              onClick={() => onRemoveLink(link)}
            >
              <X />
            </Button>
          </span>
        );
      })}
      <AddLinkMenu
        pinned={pinned}
        pinnedLinks={pinnedLinks}
        users={[...userById.values()]}
        tenants={[...tenantById.values()]}
      />
      {actions && <div className="ml-auto">{actions}</div>}
    </div>
  );
}

/** Shown while the signed-in superadmin is impersonating someone in the web app. */
function ImpersonationBanner({ user }: { user: User }) {
  const setImpersonation = useMutation(api.superadmin.setImpersonation);
  const stop = async () => {
    try {
      await setImpersonation({ userId: null });
      toast.success("Stopped impersonating");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Stopping impersonation failed");
    }
  };
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-primary/40 bg-primary/10 px-4 py-2.5 text-sm">
      <VenetianMask className="size-4 shrink-0 text-primary" />
      <p className="min-w-0 flex-1">
        You're impersonating <span className="font-medium">{user.name || user.email}</span>{" "}
        <span className="text-muted-foreground">({user.email})</span>. The web app shows their
        tenants and documents, and everything you do there is done as them.
      </p>
      <Button variant="outline" size="sm" onClick={() => void stop()}>
        Stop impersonating
      </Button>
    </div>
  );
}

function ImpersonateButton({
  userId,
  userName,
  isImpersonating,
}: {
  userId: User["_id"];
  userName: string;
  isImpersonating: boolean;
}) {
  const setImpersonation = useMutation(api.superadmin.setImpersonation);
  const toggle = async () => {
    try {
      await setImpersonation({ userId: isImpersonating ? null : userId });
      toast.success(isImpersonating ? "Stopped impersonating" : `Now impersonating ${userName}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Changing impersonation failed");
    }
  };
  return (
    <Button
      variant={isImpersonating ? "outline" : "secondary"}
      size="xs"
      className="rounded-full"
      onClick={() => void toggle()}
    >
      <VenetianMask />
      {isImpersonating ? "Stop impersonating" : "Impersonate"}
    </Button>
  );
}

/** Lists the users (or tenants) the pinned node isn't linked to yet; picking one links them. */
function AddLinkMenu({
  pinned,
  pinnedLinks,
  users,
  tenants,
}: {
  pinned: NodeRef;
  pinnedLinks: Link[];
  users: User[];
  tenants: Tenant[];
}) {
  const createLink = useMutation(api.superadmin.createLink);
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "fi");

  const options =
    pinned.kind === "user"
      ? tenants
          .filter((tenant) => !pinnedLinks.some((link) => link.tenantId === tenant._id))
          .sort(byName)
          .map((tenant) => ({
            id: tenant._id,
            name: tenant.name,
            detail: tenant.slug,
            args: { userId: pinned.id, tenantId: tenant._id },
          }))
      : users
          .filter((user) => !pinnedLinks.some((link) => link.userId === user._id))
          .sort(byName)
          .map((user) => ({
            id: user._id,
            name: user.name || user.email,
            detail: user.email,
            args: { userId: user._id, tenantId: pinned.id },
          }));

  const add = async (option: (typeof options)[number]) => {
    try {
      await createLink(option.args);
      toast.success(`Linked ${option.name}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Adding the link failed");
    }
  };

  const noun = pinned.kind === "user" ? "tenant" : "user";
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="outline" size="xs" className="rounded-full" />}
        disabled={options.length === 0}
        title={options.length === 0 ? `Already linked to every ${noun}` : undefined}
      >
        <Plus />
        Link to {noun}
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-72">
        {options.map((option) => (
          <DropdownMenuItem key={option.id} onClick={() => void add(option)}>
            <div className="min-w-0">
              <div className="truncate font-medium">{option.name}</div>
              <div className="truncate text-muted-foreground">{option.detail}</div>
            </div>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function DeleteDialog({
  target,
  linkCountByUser,
  linkCountByTenant,
  onClose,
}: {
  target: DeleteTarget | null;
  linkCountByUser: Map<string, number>;
  linkCountByTenant: Map<string, number>;
  onClose: () => void;
}) {
  const deleteUser = useMutation(api.superadmin.deleteUser);
  const deleteTenant = useMutation(api.superadmin.deleteTenant);
  const deleteLink = useMutation(api.superadmin.deleteLink);
  const [isDeleting, setIsDeleting] = useState(false);
  // Keep showing the last target while the dialog animates closed.
  const [shownTarget, setShownTarget] = useState(target);
  if (target !== null && target !== shownTarget) {
    setShownTarget(target);
  }

  const copy = shownTarget && describeDelete(shownTarget, linkCountByUser, linkCountByTenant);

  const confirm = async () => {
    if (!target) return;
    setIsDeleting(true);
    try {
      if (target.kind === "user") await deleteUser({ userId: target.user._id });
      else if (target.kind === "tenant") await deleteTenant({ tenantId: target.tenant._id });
      else await deleteLink({ linkId: target.link._id });
      toast.success(copy!.done);
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Delete failed");
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && !isDeleting && onClose()}>
      <DialogContent>
        {copy && (
          <>
            <DialogHeader>
              <DialogTitle>{copy.title}</DialogTitle>
              <DialogDescription>{copy.description}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose render={<Button variant="outline" disabled={isDeleting} />}>
                Cancel
              </DialogClose>
              <Button variant="destructive" disabled={isDeleting} onClick={() => void confirm()}>
                {isDeleting ? "Deleting…" : copy.action}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function describeDelete(
  target: DeleteTarget,
  linkCountByUser: Map<string, number>,
  linkCountByTenant: Map<string, number>,
) {
  switch (target.kind) {
    case "user": {
      const { user } = target;
      const links = plural(linkCountByUser.get(user._id) ?? 0, "tenant link");
      return {
        title: `Delete user ${user.name || user.email}?`,
        description: `This deletes ${user.email} and their ${links}. Their Clerk account is not deleted, so if they sign in to the app again, a new user is created for them.`,
        action: "Delete user",
        done: `Deleted user ${user.name || user.email}`,
      };
    }
    case "tenant": {
      const { tenant } = target;
      const links = plural(linkCountByTenant.get(tenant._id) ?? 0, "user link");
      return {
        title: `Delete tenant ${tenant.name}?`,
        description: `This deletes the tenant (${tenant.slug}), its ${links} and all of its documents. This can't be undone.`,
        action: "Delete tenant",
        done: `Deleted tenant ${tenant.name}`,
      };
    }
    case "link":
      return {
        title: `Remove ${target.user.name || target.user.email} from ${target.tenant.name}?`,
        description: `The user loses access to this tenant and its documents. The user and the tenant themselves are not deleted.`,
        action: "Remove link",
        done: `Removed ${target.user.name || target.user.email} from ${target.tenant.name}`,
      };
  }
}

function ColumnHeader({ title, count }: { title: string; count: number }) {
  return (
    <h2 className="pb-3 text-sm font-semibold">
      {title} <span className="font-normal text-muted-foreground">({count})</span>
    </h2>
  );
}

function NodeCard({
  side,
  top,
  title,
  subtitle,
  badge,
  count,
  dimmed,
  highlighted,
  pinned,
  deleteLabel,
  onDelete,
  onHoverChange,
  onClick,
}: {
  side: "left" | "right";
  top: number;
  title: string;
  subtitle: string;
  badge?: string;
  count: number;
  dimmed: boolean;
  highlighted: boolean;
  pinned: boolean;
  deleteLabel: string;
  /** Omit to hide the delete button. */
  onDelete?: () => void;
  onHoverChange: (hovered: boolean) => void;
  onClick: () => void;
}) {
  return (
    // Hover and focus are tracked on the wrapper so moving onto the delete
    // button keeps the node highlighted.
    <div
      className={cn(
        "group absolute inset-x-0 transition-opacity duration-150",
        dimmed && "opacity-40",
      )}
      style={{ top, height: ROW_HEIGHT }}
      onMouseEnter={() => onHoverChange(true)}
      onMouseLeave={() => onHoverChange(false)}
      onFocus={() => onHoverChange(true)}
      onBlur={() => onHoverChange(false)}
    >
      <button
        type="button"
        onClick={onClick}
        aria-pressed={pinned}
        className={cn(
          "flex size-full items-center gap-3 rounded-lg border bg-card px-3 text-left shadow-sm transition-[border-color,box-shadow] duration-150 outline-none focus-visible:ring-2 focus-visible:ring-ring",
          onDelete && "pr-11",
          highlighted ? "border-primary" : "border-border",
          pinned && "ring-2 ring-primary/40",
        )}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-medium">{title}</span>
            {badge && (
              <span className="shrink-0 rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-primary uppercase">
                {badge}
              </span>
            )}
          </div>
          <div className="truncate text-xs text-muted-foreground">{subtitle}</div>
        </div>
        <span
          className={cn(
            "shrink-0 text-xs tabular-nums",
            count === 0 ? "text-destructive" : "text-muted-foreground",
          )}
          title={count === 0 ? "No links" : plural(count, "link")}
        >
          {count}
        </span>
      </button>
      {onDelete && (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={deleteLabel}
          title={deleteLabel}
          onClick={onDelete}
          className={cn(
            "absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 hover:text-destructive focus-visible:opacity-100",
            pinned && "opacity-100",
          )}
        >
          <Trash2 />
        </Button>
      )}
      {/* Connector dot where the lines attach. */}
      <span
        className={cn(
          "pointer-events-none absolute top-1/2 size-2 -translate-y-1/2 rounded-full border border-background",
          side === "left" ? "-right-1" : "-left-1",
          highlighted ? "bg-primary" : "bg-muted-foreground",
        )}
      />
    </div>
  );
}

/**
 * Orders both columns to reduce line crossings (a few rounds of the barycenter
 * heuristic: each node moves towards the average position of its neighbours)
 * and returns every card's top offset. Unlinked nodes go to the bottom.
 */
function computeLayout(users: User[], tenants: Tenant[], links: Link[]) {
  const userIds = new Set(users.map((user) => user._id));
  const tenantIds = new Set(tenants.map((tenant) => tenant._id));
  // Ignore links that point at a deleted user or tenant.
  const validLinks = links.filter(
    (link) => userIds.has(link.userId) && tenantIds.has(link.tenantId),
  );

  const tenantsOfUser = groupBy(validLinks, "userId", "tenantId");
  const usersOfTenant = groupBy(validLinks, "tenantId", "userId");

  const height = Math.max(users.length, tenants.length) * ROW_PITCH - ROW_GAP;
  // The shorter column is centred vertically against the longer one.
  const positions = <T extends { _id: string }>(order: T[]) => {
    const offset = (height - (order.length * ROW_PITCH - ROW_GAP)) / 2;
    return new Map(order.map((node, index) => [node._id, offset + index * ROW_PITCH]));
  };

  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, "fi");
  let userOrder = [...users].sort(byName);
  let tenantOrder = [...tenants].sort(byName);
  for (let round = 0; round < 4; round++) {
    tenantOrder = sortByBarycenter(tenantOrder, usersOfTenant, positions(userOrder));
    userOrder = sortByBarycenter(userOrder, tenantsOfUser, positions(tenantOrder));
  }

  return {
    userOrder,
    tenantOrder,
    userY: positions(userOrder) as Map<User["_id"], number>,
    tenantY: positions(tenantOrder) as Map<Tenant["_id"], number>,
    validLinks,
    height: Math.max(height, 0),
    linkCountByUser: new Map([...tenantsOfUser].map(([id, list]) => [id, list.length])),
    linkCountByTenant: new Map([...usersOfTenant].map(([id, list]) => [id, list.length])),
  };
}

function groupBy<K extends "userId" | "tenantId", V extends "userId" | "tenantId">(
  links: Link[],
  key: K,
  value: V,
) {
  const groups = new Map<Link[K], Link[V][]>();
  for (const link of links) {
    const list = groups.get(link[key]) ?? [];
    list.push(link[value]);
    groups.set(link[key], list);
  }
  return groups;
}

function sortByBarycenter<T extends { _id: string }>(
  nodes: T[],
  neighbours: Map<string, string[]>,
  neighbourY: Map<string, number>,
): T[] {
  const score = new Map(
    nodes.map((node, index) => {
      const ys = (neighbours.get(node._id) ?? []).map((id) => neighbourY.get(id) ?? 0);
      const barycenter =
        ys.length === 0 ? Number.POSITIVE_INFINITY : ys.reduce((a, b) => a + b, 0) / ys.length;
      return [node._id, { barycenter, index }];
    }),
  );
  return [...nodes].sort((a, b) => {
    const sa = score.get(a._id)!;
    const sb = score.get(b._id)!;
    // Infinity - Infinity is NaN, so compare explicitly; ties keep the previous order.
    if (sa.barycenter !== sb.barycenter) return sa.barycenter < sb.barycenter ? -1 : 1;
    return sa.index - sb.index;
  });
}
