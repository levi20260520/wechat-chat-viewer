interface Props {
  sidebar: React.ReactNode
  children: React.ReactNode
}

export default function AppShell({ sidebar, children }: Props): JSX.Element {
  return (
    <div className="flex flex-1 overflow-hidden">
      {sidebar}
      <main className="flex-1 flex flex-col overflow-hidden">{children}</main>
    </div>
  )
}
