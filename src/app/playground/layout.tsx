import { PlaygroundShell } from "@/playground/PlaygroundShell";

export default function PlaygroundLayout({ children }: LayoutProps<"/playground">) {
  return <PlaygroundShell>{children}</PlaygroundShell>;
}
