import { getCollection } from "./db";
import { MAX_SLIDES, type HeroSlide, type SlideInput } from "./hero-slide-rules";

type Row = Record<string, any>;
const iso = (v: unknown) => (v ? new Date(v as string).toISOString() : undefined);

function mapDoc(r: Row): HeroSlide {
  return {
    id: Number(r.id),
    desktopImage: String(r.desktopImage || ""),
    desktopWidth: Number(r.desktopWidth || 0),
    desktopHeight: Number(r.desktopHeight || 0),
    mobileImage: r.mobileImage || undefined,
    mobileWidth: r.mobileWidth ?? undefined,
    mobileHeight: r.mobileHeight ?? undefined,
    altText: r.altText || "",
    eyebrow: r.eyebrow || undefined,
    heading: r.heading || undefined,
    subtitle: r.subtitle || undefined,
    ctaLabel: r.ctaLabel || undefined,
    ctaHref: r.ctaHref || undefined,
    focalX: Number(r.focalX ?? 50),
    focalY: Number(r.focalY ?? 50),
    textTheme: r.textTheme === "dark" ? "dark" : "light",
    textPosition: r.textPosition === "center" ? "center" : r.textPosition === "right" ? "right" : "left",
    sortOrder: Number(r.sortOrder ?? 0),
    isActive: Boolean(r.isActive),
    startsAt: iso(r.startsAt),
    endsAt: iso(r.endsAt),
    updatedAt: iso(r.updatedAt),
  };
}

async function requireCol() {
  const col = await getCollection("hero_slides");
  if (!col) throw new Error("Hero slides need the database.");
  return col;
}

export async function listHeroSlides(): Promise<HeroSlide[]> {
  const col = await getCollection("hero_slides");
  if (!col) return [];
  const rows = await col.find({}).sort({ sortOrder: 1, id: 1 }).toArray();
  return rows.map(mapDoc);
}

export async function getActiveHeroSlides(): Promise<HeroSlide[]> {
  const col = await getCollection("hero_slides");
  if (!col) return [];
  const rows = await col.find({ isActive: true }).sort({ sortOrder: 1, id: 1 }).limit(MAX_SLIDES).toArray();
  return rows.map(mapDoc);
}

export async function createHeroSlide(s: SlideInput, actor: string): Promise<HeroSlide> {
  const col = await requireCol();
  const count = await col.countDocuments();
  if (count >= MAX_SLIDES) throw new Error(`At most ${MAX_SLIDES} slides. Remove one first.`);
  const top = await col.find({}).sort({ sortOrder: -1 }).limit(1).toArray();
  const maxIdDoc = await col.find({}).sort({ id: -1 }).limit(1).toArray();
  const nextOrder = top[0] ? Number(top[0].sortOrder ?? 0) + 1 : 0;
  const nextId = maxIdDoc[0] ? Number(maxIdDoc[0].id ?? 0) + 1 : 1;
  const doc = {
    ...s,
    id: nextId,
    sortOrder: nextOrder,
    updatedBy: actor,
    updatedAt: new Date().toISOString(),
  };
  await col.insertOne(doc);
  return mapDoc(doc);
}

export async function updateHeroSlide(id: number, s: SlideInput, actor: string): Promise<HeroSlide | null> {
  const col = await requireCol();
  const doc = await col.findOneAndUpdate(
    { id },
    { $set: { ...s, updatedBy: actor, updatedAt: new Date().toISOString() } },
    { returnDocument: "after" }
  );
  return doc ? mapDoc(doc) : null;
}

export async function setHeroSlideActive(id: number, active: boolean, actor: string): Promise<boolean> {
  const col = await requireCol();
  const res = await col.updateOne(
    { id },
    { $set: { isActive: active, updatedBy: actor, updatedAt: new Date().toISOString() } }
  );
  return res.matchedCount > 0;
}

export async function deleteHeroSlide(id: number): Promise<boolean> {
  const col = await requireCol();
  const res = await col.deleteOne({ id });
  return res.deletedCount > 0;
}

export async function reorderHeroSlides(ids: number[]): Promise<void> {
  const col = await requireCol();
  const now = new Date().toISOString();
  await Promise.all(
    ids.map((id, i) => col.updateOne({ id }, { $set: { sortOrder: i, updatedAt: now } }))
  );
}
