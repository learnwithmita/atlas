/** Fades each top-level page in. A template remounts on navigation. */
export default function RootTemplate({ children }: { children: React.ReactNode }) {
  return <div className="route-enter flex-1 flex flex-col">{children}</div>;
}
