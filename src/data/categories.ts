import { Category } from "@/types";
import rawCategories from "./custom-categories.json";

// Only published categories for the customer-facing frontend
export const CATEGORIES: Category[] = (rawCategories as Category[]).filter(
  (c) => c.status !== "Unpublished"
);
export const ALL_DISPLAY_CATEGORIES = CATEGORIES;
