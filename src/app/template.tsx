import { PageTransition } from "@/components/motion/PageTransition";

/** Re-mounts on every navigation; PageTransition fades in pages reached by in-app navigation. */
export default function Template({ children }: { children: React.ReactNode }) {
  return <PageTransition>{children}</PageTransition>;
}
