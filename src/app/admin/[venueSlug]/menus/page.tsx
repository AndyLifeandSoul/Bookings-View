import Link from "next/link";
import { Plus, Tag, SlidersHorizontal, UtensilsCrossed, ChefHat } from "lucide-react";
import { prisma } from "@/lib/db/client";
import { requireAdminVenue } from "@/lib/admin/require-admin-venue";
import { ActionForm } from "@/components/action-form";
import { SubmitButton } from "@/components/submit-button";
import { buttonStyles } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { MenuCategoryRow } from "./menu-category-row";
import { SortableList } from "@/components/sortable-list";
import { ModifierGroupCard } from "./modifier-group-card";
import { ItemRow } from "./item-row";
import { CollapsibleSection } from "./collapsible-section";
import { createMenuCategory, createModifierGroup, createItem, reorderMenuCategories } from "./actions";
import { SettingsHeader } from "@/components/settings-ui";

export const dynamic = "force-dynamic";

function EmptyState({ icon, label }: { icon: React.ReactNode; label: string }) {
  return (
    <Card className="flex flex-col items-center gap-2 py-8 text-center">
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-zinc-100 text-zinc-400">{icon}</span>
      <p className="text-sm text-zinc-500">{label}</p>
    </Card>
  );
}

export default async function MenusPage({ params }: { params: Promise<{ venueSlug: string }> }) {
  const { venueSlug } = await params;
  const { venue } = await requireAdminVenue(venueSlug);

  const [menus, categories, modifierGroups, items] = await Promise.all([
    prisma.menu.findMany({
      where: { venueId: venue.id },
      orderBy: { name: "asc" },
      include: {
        bookingTypes: { select: { id: true, name: true } },
        _count: { select: { itemPlacements: true } },
      },
    }),
    prisma.menuCategory.findMany({
      where: { venueId: venue.id },
      orderBy: { sortOrder: "asc" },
      include: { _count: { select: { items: true } } },
    }),
    prisma.modifierGroup.findMany({
      where: { venueId: venue.id },
      orderBy: { name: "asc" },
      include: {
        options: { select: { id: true, name: true, description: true, priceDeltaPence: true, sortOrder: true, active: true } },
        _count: { select: { itemGroups: true } },
      },
    }),
    prisma.menuItem.findMany({
      where: { venueId: venue.id },
      orderBy: [{ category: { sortOrder: "asc" } }, { sortOrder: "asc" }, { name: "asc" }],
    }),
  ]);

  return (
    <div className="flex flex-col gap-10">
      <SettingsHeader title="Food and drink menus" intro="Menus guests choose from when a booking needs a pre-order. Build the dishes once, then use them on any menu." help="menus" />
      <CollapsibleSection
        title="Menus"
        action={
          <Link href={`/admin/${venue.slug}/menus/new`} className={buttonStyles("primary", "sm")}>
            <Plus className="h-3.5 w-3.5" strokeWidth={2.25} />
            New menu
          </Link>
        }
      >
        {menus.length === 0 ? (
          <EmptyState icon={<UtensilsCrossed className="h-5 w-5" strokeWidth={1.75} />} label="No menus yet." />
        ) : (
          <Card padded={false} className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left text-sm">
                <thead className="border-b border-zinc-100 text-xs uppercase tracking-wide text-zinc-500">
                  <tr>
                    <th className="px-4 py-2.5">Name</th>
                    <th className="px-4 py-2.5">Used by</th>
                    <th className="px-4 py-2.5">Items</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5" />
                  </tr>
                </thead>
                <tbody>
                  {menus.map((menu) => (
                    <tr key={menu.id} className="border-b border-zinc-50 transition-colors last:border-0 hover:bg-[var(--accent-soft)]/40">
                      <td className="px-4 py-3 font-medium text-zinc-900">{menu.name}</td>
                      <td className="px-4 py-3 text-zinc-600">{menu.bookingTypes.length > 0 ? menu.bookingTypes.map((bt) => bt.name).join(", ") : "Not attached"}</td>
                      <td className="px-4 py-3 tabular-nums text-zinc-600">{menu._count.itemPlacements}</td>
                      <td className="px-4 py-3">
                        <Badge variant={menu.active ? "success" : "neutral"}>{menu.active ? "Active" : "Inactive"}</Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`/admin/${venue.slug}/menus/${menu.id}`}
                          className="text-sm font-medium text-zinc-600 underline decoration-dotted underline-offset-2 transition-colors hover:text-[var(--accent)]"
                        >
                          Manage
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </CollapsibleSection>

      <CollapsibleSection
        title="Categories"
        description="Shared across every menu at this venue - e.g. a Starters category applies the same way whether it is on the standard pre-order menu or a Christmas one."
      >
        <div className="flex flex-col gap-4">
          {categories.length > 0 ? (
            <div className="flex flex-col gap-2">
              <p className="text-sm text-zinc-500">Drag to reorder how categories appear on menus.</p>
              <Card padded={false} className="overflow-hidden">
                <SortableList
                  items={categories.map((category) => ({
                    id: category.id,
                    content: (
                      <MenuCategoryRow
                        id={category.id}
                        venueId={venue.id}
                        name={category.name}
                        itemCount={category._count.items}
                      />
                    ),
                  }))}
                  reorder={reorderMenuCategories.bind(null, venue.id)}
                />
              </Card>
            </div>
          ) : (
            <EmptyState icon={<Tag className="h-5 w-5" strokeWidth={1.75} />} label="No categories yet." />
          )}

          <Card>
            <ActionForm action={createMenuCategory} className="flex flex-wrap items-end gap-3">
              <input type="hidden" name="venueId" value={venue.id} />
              <label className="flex flex-col gap-1">
                <span className="text-sm font-medium text-zinc-700">New category name</span>
                <input
                  type="text"
                  name="name"
                  required
                  placeholder="Starters"
                  className="rounded-md border border-zinc-300 px-3 py-2"
                />
              </label>
              <SubmitButton label="Add category" pendingLabel="Adding…" className={buttonStyles("primary", "md")} />
            </ActionForm>
          </Card>
        </div>
      </CollapsibleSection>

      <CollapsibleSection
        title="Items"
        description="A venue's full item catalogue - DV8 Chips, a Chicken Burger, and so on - typed once here no matter how many menus it ends up on. Putting an existing item on a specific menu, or taking it off one, happens on that menu's own page."
      >
        <div className="flex flex-col gap-4">
          {items.length > 0 ? (
            <Card padded={false} className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <tbody>
                    {items.map((item) => (
                      <ItemRow key={item.id} item={item} venueId={venue.id} categories={categories} />
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ) : (
            <EmptyState icon={<ChefHat className="h-5 w-5" strokeWidth={1.75} />} label="No items yet." />
          )}

          <Card>
            <ActionForm action={createItem} className="flex flex-wrap items-end gap-3">
              <input type="hidden" name="venueId" value={venue.id} />
              <label className="flex flex-col gap-1">
                <span className="text-sm font-medium text-zinc-700">Name</span>
                <input
                  type="text"
                  name="name"
                  required
                  placeholder="Fish & chips"
                  className="w-44 rounded-md border border-zinc-300 px-3 py-2"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-sm font-medium text-zinc-700">Description</span>
                <input type="text" name="description" className="w-56 rounded-md border border-zinc-300 px-3 py-2" />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-sm font-medium text-zinc-700">Price (£)</span>
                <input
                  type="number"
                  name="pricePounds"
                  min={0}
                  step={0.01}
                  required
                  className="w-24 rounded-md border border-zinc-300 px-3 py-2"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-sm font-medium text-zinc-700">Dietary tags</span>
                <input
                  type="text"
                  name="dietaryTags"
                  placeholder="vegetarian, gf"
                  className="w-40 rounded-md border border-zinc-300 px-3 py-2"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-sm font-medium text-zinc-700">Category</span>
                <select name="categoryId" defaultValue="" className="w-40 rounded-md border border-zinc-300 px-3 py-2">
                  <option value="">Uncategorised</option>
                  {categories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-sm font-medium text-zinc-700">Order</span>
                <input
                  type="number"
                  name="sortOrder"
                  defaultValue={0}
                  className="w-20 rounded-md border border-zinc-300 px-3 py-2"
                />
              </label>
              <label className="flex items-center gap-1.5 pb-2">
                <input type="checkbox" name="active" defaultChecked className="h-4 w-4 rounded border-zinc-300" />
                <span className="text-sm font-medium text-zinc-700">Active</span>
              </label>
              <SubmitButton label="Add item" pendingLabel="Adding…" className={buttonStyles("primary", "md")} />
            </ActionForm>
          </Card>
        </div>
      </CollapsibleSection>

      <CollapsibleSection
        title="Item customisation"
        description="Reusable customisation steps (e.g. Toppings, Chip Variety, Cheese) - build them here, then attach the ones each item needs, in order, from that item's page. A customer sees these as the step-by-step picker when they tap an item that has any attached."
      >
        <div className="flex flex-col gap-4">
          {modifierGroups.length > 0 ? (
            <div className="flex flex-col gap-4">
              {modifierGroups.map((group) => (
                <ModifierGroupCard
                  key={group.id}
                  id={group.id}
                  venueId={venue.id}
                  name={group.name}
                  description={group.description}
                  active={group.active}
                  options={group.options}
                  itemCount={group._count.itemGroups}
                />
              ))}
            </div>
          ) : (
            <EmptyState icon={<SlidersHorizontal className="h-5 w-5" strokeWidth={1.75} />} label="No customisation steps yet." />
          )}

          <Card>
            <ActionForm action={createModifierGroup} className="flex flex-wrap items-end gap-3">
              <input type="hidden" name="venueId" value={venue.id} />
              <label className="flex flex-col gap-1">
                <span className="text-sm font-medium text-zinc-700">New step name</span>
                <input
                  type="text"
                  name="name"
                  required
                  placeholder="Cheese"
                  className="rounded-md border border-zinc-300 px-3 py-2"
                />
              </label>
              <SubmitButton label="Add step" pendingLabel="Adding…" className={buttonStyles("primary", "md")} />
            </ActionForm>
          </Card>
        </div>
      </CollapsibleSection>
    </div>
  );
}
