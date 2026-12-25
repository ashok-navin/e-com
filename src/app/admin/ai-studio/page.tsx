import { redirect } from "next/navigation";

/**
 * The AI image studio lives inside Add / Edit Product (next to the product's own photos),
 * not as a separate destination. Old links land on the product list.
 */
export default function AiStudioRedirect() {
  redirect("/admin/products");
}
